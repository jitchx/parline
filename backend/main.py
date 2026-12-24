from __future__ import annotations

import asyncio
import json
import os
import time
from contextlib import asynccontextmanager
from datetime import datetime, time as dt_time
from pathlib import Path
from typing import AsyncGenerator, Optional
from zoneinfo import ZoneInfo

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from adapters.replay_store import ReplayStore
from adapters.yahoo import Timeframe, YahooFinanceAdapter
from core.aligner import build_aligned_grid
from core.math_engine import BaselineMode, compute_parline_snapshot

IST = ZoneInfo("Asia/Kolkata")
MARKET_OPEN_IST = dt_time(9, 15)
MARKET_CLOSE_IST = dt_time(15, 30)

MAX_COMPARISON_STOCKS = 3
SSE_POLL_INTERVAL_SEC = 25
CLOSED_REPLAY_TTL_SEC = 900  # 15 min refresh window after hours

DATA_FILE = Path(__file__).resolve().parent / "data" / "nse_tickers.json"

adapter = YahooFinanceAdapter()
replay_store = ReplayStore()


def load_catalog() -> dict:
    """Load bundled benchmarks, sector presets, and NSE instruments."""
    with DATA_FILE.open("r", encoding="utf-8") as fh:
        return json.load(fh)


CATALOG = load_catalog()

CUSTOM_LABELS: dict[str, str] = {
    item["symbol"].upper(): item["label"]
    for item in (CATALOG.get("benchmarks", []) + CATALOG.get("instruments", []))
}


def get_market_clock() -> dict:
    """Return current IST clock and whether NSE/BSE regular equity session is open."""
    now_ist = datetime.now(IST)
    is_weekday = now_ist.weekday() < 5
    current_t = now_ist.time()
    is_open = is_weekday and (MARKET_OPEN_IST <= current_t <= MARKET_CLOSE_IST)

    return {
        "market_status": "open" if is_open else "closed",
        "is_open": is_open,
        "ist_time": now_ist.strftime("%Y-%m-%d %H:%M:%S IST"),
        "ist_short": now_ist.strftime("%I:%M:%S %p IST"),
    }


def parse_stock_list(stocks_param: str) -> list[str]:
    """Parse comma-separated stock tickers, deduplicate, and enforce max limit."""
    if not stocks_param.strip():
        return []
    parsed: list[str] = []
    seen: set[str] = set()
    for raw in stocks_param.split(","):
        sym = raw.strip().upper()
        if sym and sym not in seen:
            seen.add(sym)
            parsed.append(sym)
    if len(parsed) > MAX_COMPARISON_STOCKS:
        raise HTTPException(
            status_code=400,
            detail=f"You can compare up to {MAX_COMPARISON_STOCKS} stocks at a time.",
        )
    return parsed


def format_ist_timestamp(epoch: float) -> str:
    return datetime.fromtimestamp(epoch, tz=IST).strftime("%Y-%m-%d %H:%M:%S IST")

def _is_snapshot_complete(snapshot_dict: dict, expected_stocks: list[str]) -> bool:
    """Verify benchmark and every requested stock have valid return data."""
    bench = snapshot_dict.get("benchmark") or {}
    if bench.get("latest_return_pct") is None:
        return False
    stock_items = snapshot_dict.get("stocks") or []
    if len(stock_items) != len(expected_stocks):
        return False
    return all(item.get("latest_return_pct") is not None for item in stock_items)

async def build_comparison_payload(
    benchmark: str,
    stocks: list[str],
    timeframe: Timeframe = "1D",
    baseline: BaselineMode = "open",
) -> dict:
    """
    Core orchestrator: fetch or load replay, align timestamps, compute relative
    strength & plain-English takeaway, and attach freshness metadata.
    """
    bench_sym = benchmark.strip().upper()
    if not bench_sym:
        raise HTTPException(status_code=400, detail="Benchmark symbol is required.")
    stock_syms = [s for s in stocks if s != bench_sym]
    clock = get_market_clock()
    is_live_session = clock["is_open"] and timeframe == "1D"

    session_key = replay_store.build_session_key(
        benchmark=bench_sym,
        stocks=stock_syms,
        timeframe=timeframe,
        baseline_mode=baseline,
    )

    # After hours: serve recent complete disk replay immediately
    if not is_live_session:
        cached_replay = replay_store.load_snapshot(
            session_key, max_age_sec=CLOSED_REPLAY_TTL_SEC
        )
        if cached_replay is not None and _is_snapshot_complete(
            cached_replay["snapshot"], stock_syms
        ):
            saved_at = float(cached_replay.get("saved_at", time.time()))
            return {
                "meta": {
                    "market_status": clock["market_status"],
                    "mode": "replay",
                    "timeframe": timeframe,
                    "baseline_mode": baseline,
                    "last_updated_ist": format_ist_timestamp(saved_at),
                    "last_updated_epoch": saved_at,
                    "stale": False,
                    "source": "replay_cache",
                },
                "snapshot": cached_replay["snapshot"],
            }

    # Fetch benchmark + comparison stocks concurrently through single-flight cache
    all_symbols = [bench_sym, *stock_syms]
    fetched = await adapter.fetch_many(all_symbols, timeframe=timeframe)
    bench_result = fetched[bench_sym]

    # Upstream failure fallback: serve last known disk replay if available
    if not bench_result.series.points:
        fallback_replay = replay_store.load_snapshot(session_key, max_age_sec=None)
        if fallback_replay is not None:
            saved_at = float(fallback_replay.get("saved_at", time.time()))
            return {
                "meta": {
                    "market_status": clock["market_status"],
                    "mode": "replay",
                    "timeframe": timeframe,
                    "baseline_mode": baseline,
                    "last_updated_ist": format_ist_timestamp(saved_at),
                    "last_updated_epoch": saved_at,
                    "stale": True,
                    "source": "replay_fallback",
                },
                "snapshot": fallback_replay["snapshot"],
            }
        raise HTTPException(
            status_code=503,
            detail=f"Market data temporarily unavailable for {bench_sym}.",
        )

    stock_series = [fetched[sym].series for sym in stock_syms]
    grid = build_aligned_grid(benchmark=bench_result.series, stocks=stock_series)
    snapshot = compute_parline_snapshot(
        grid=grid,
        baseline_mode=baseline,
        custom_labels=CUSTOM_LABELS,
    )
    snapshot_dict = snapshot.to_dict()

    is_complete = _is_snapshot_complete(snapshot_dict, stock_syms)

    # Persist only complete snapshots so partial upstream failures never poison disk cache
    if is_complete:
        replay_store.save_snapshot(
            session_key=session_key,
            snapshot_dict=snapshot_dict,
            market_status=clock["market_status"],
        )
    elif not is_live_session:
        fallback_replay = replay_store.load_snapshot(session_key, max_age_sec=None)
        if fallback_replay is not None and _is_snapshot_complete(
            fallback_replay["snapshot"], stock_syms
        ):
            saved_at = float(fallback_replay.get("saved_at", time.time()))
            return {
                "meta": {
                    "market_status": clock["market_status"],
                    "mode": "replay",
                    "timeframe": timeframe,
                    "baseline_mode": baseline,
                    "last_updated_ist": format_ist_timestamp(saved_at),
                    "last_updated_epoch": saved_at,
                    "stale": True,
                    "source": "replay_fallback",
                },
                "snapshot": fallback_replay["snapshot"],
            }

    any_stale = (not is_complete) or any(res.stale for res in fetched.values())
    latest_fetch = max(res.fetched_at for res in fetched.values())

    return {
        "meta": {
            "market_status": clock["market_status"],
            "mode": "live" if is_live_session else "replay",
            "timeframe": timeframe,
            "baseline_mode": baseline,
            "last_updated_ist": format_ist_timestamp(latest_fetch),
            "last_updated_epoch": latest_fetch,
            "stale": any_stale,
            "source": "yahoo",
        },
        "snapshot": snapshot_dict,
    }


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await adapter.close()


app = FastAPI(
    title="Parline API",
    description="Zero-login Indian stock market relative-strength comparison engine.",
    version="0.1.0",
    lifespan=lifespan,
)

raw_origins = os.getenv("PARLINE_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check() -> dict:
    clock = get_market_clock()
    return {
        "status": "ok",
        "service": "parline-backend",
        "market_status": clock["market_status"],
        "ist_time": clock["ist_time"],
    }


@app.get("/api/catalog")
async def get_catalog() -> dict:
    return CATALOG


@app.get("/api/search")
async def search_instruments(
    q: str = Query(default="", max_length=50),
    limit: int = Query(default=12, ge=1, le=50),
) -> dict:
    term = q.strip().lower()
    instruments = CATALOG.get("instruments", [])

    if not term:
        return {"results": instruments[:limit]}

    scored: list[tuple[int, dict]] = []
    for item in instruments:
        label = item["label"].lower()
        symbol = item["symbol"].lower()
        name = item["name"].lower()
        sector = item.get("sector", "").lower()

        if label.startswith(term) or symbol.startswith(term):
            scored.append((0, item))
        elif term in label or term in name:
            scored.append((1, item))
        elif term in sector:
            scored.append((2, item))

    scored.sort(key=lambda pair: (pair[0], pair[1]["label"]))
    return {"results": [item for _, item in scored[:limit]]}


@app.get("/api/compare")
async def compare_snapshot(
    benchmark: str = Query(default="^NSEI"),
    stocks: str = Query(default="TCS.NS,RELIANCE.NS"),
    timeframe: Timeframe = Query(default="1D"),
    baseline: BaselineMode = Query(default="open"),
) -> dict:
    stock_list = parse_stock_list(stocks)
    return await build_comparison_payload(
        benchmark=benchmark,
        stocks=stock_list,
        timeframe=timeframe,
        baseline=baseline,
    )


def _sse_event(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, separators=(',', ':'))}\n\n"


@app.get("/api/stream")
async def stream_comparison(
    request: Request,
    benchmark: str = Query(default="^NSEI"),
    stocks: str = Query(default="TCS.NS,RELIANCE.NS"),
    timeframe: Timeframe = Query(default="1D"),
    baseline: BaselineMode = Query(default="open"),
) -> StreamingResponse:
    """
    Server-Sent Events stream for live 1D sessions.
    Sends an immediate snapshot, continues pushing every 25s during live IST
    market hours, or emits a clean 'done' event after sending a replay snapshot.
    """
    stock_list = parse_stock_list(stocks)

    async def event_generator() -> AsyncGenerator[str, None]:
        while True:
            if await request.is_disconnected():
                break

            try:
                payload = await build_comparison_payload(
                    benchmark=benchmark,
                    stocks=stock_list,
                    timeframe=timeframe,
                    baseline=baseline,
                )
                yield _sse_event("snapshot", payload)

                # If market is closed or timeframe isn't live 1D, close cleanly
                # so the frontend switches to scrubbable replay without idle sockets.
                if payload["meta"]["mode"] != "live":
                    yield _sse_event(
                        "done",
                        {
                            "reason": "replay_mode",
                            "market_status": payload["meta"]["market_status"],
                        },
                    )
                    break
            except HTTPException as exc:
                yield _sse_event("error", {"detail": exc.detail, "status": exc.status_code})
                break
            except Exception as exc:
                yield _sse_event("error", {"detail": str(exc), "status": 500})
                break

            # Wait in short increments so disconnects exit immediately
            for _ in range(SSE_POLL_INTERVAL_SEC):
                if await request.is_disconnected():
                    return
                await asyncio.sleep(1)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )