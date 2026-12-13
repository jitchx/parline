from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from typing import Literal, Optional
from urllib.parse import quote

import httpx

from core.aligner import RawSeries, clean_raw_points

Timeframe = Literal["1D", "5D", "1M"]

TIMEFRAME_CONFIG: dict[Timeframe, tuple[str, str, int]] = {
    # timeframe: (yahoo_range, yahoo_interval, cache_ttl_seconds)
    "1D": ("1d", "1m", 20),
    "5D": ("5d", "5m", 180),
    "1M": ("1mo", "15m", 300),
}

YAHOO_HOSTS = (
    "https://query1.finance.yahoo.com",
    "https://query2.finance.yahoo.com",
)

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
}


@dataclass(frozen=True)
class FetchResult:
    """Wrapper holding the parsed RawSeries plus cache/freshness metadata."""

    series: RawSeries
    fetched_at: float
    from_cache: bool
    stale: bool = False


class YahooAdapterError(RuntimeError):
    """Raised when upstream Yahoo Finance fails and no stale cache exists."""


class YahooFinanceAdapter:
    """
    Async Yahoo Finance v8 chart fetcher with TTL caching, single-flight
    request deduplication, and stale-while-error fallback.
    """

    def __init__(self, timeout_sec: float = 10.0) -> None:
        self._timeout = timeout_sec
        self._client: Optional[httpx.AsyncClient] = None
        self._cache: dict[tuple[str, Timeframe], tuple[float, RawSeries]] = {}
        self._inflight: dict[tuple[str, Timeframe], asyncio.Task[RawSeries]] = {}

    async def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                headers=DEFAULT_HEADERS,
                timeout=self._timeout,
                follow_redirects=True,
            )
        return self._client

    async def close(self) -> None:
        if self._client is not None and not self._client.is_closed:
            await self._client.aclose()
            self._client = None

    async def fetch_series(
        self,
        symbol: str,
        timeframe: Timeframe = "1D",
        force_refresh: bool = False,
    ) -> FetchResult:
        """
        Fetch a cleaned RawSeries for a symbol/timeframe using shared cache
        and single-flight deduplication.
        """
        clean_symbol = symbol.strip().upper()
        if timeframe not in TIMEFRAME_CONFIG:
            raise ValueError(f"Unsupported timeframe: {timeframe}")

        _, _, ttl = TIMEFRAME_CONFIG[timeframe]
        cache_key = (clean_symbol, timeframe)
        now = time.time()

        # 1. Serve fresh cache immediately
        cached = self._cache.get(cache_key)
        if not force_refresh and cached is not None:
            fetched_at, cached_series = cached
            if (now - fetched_at) < ttl:
                return FetchResult(
                    series=cached_series,
                    fetched_at=fetched_at,
                    from_cache=True,
                    stale=False,
                )

        # 2. Single-flight deduplication: piggyback on any in-flight request
        task = self._inflight.get(cache_key)
        if task is None:
            task = asyncio.create_task(self._fetch_upstream(clean_symbol, timeframe))
            self._inflight[cache_key] = task

        try:
            series = await task
            fetched_at = time.time()
            self._cache[cache_key] = (fetched_at, series)
            return FetchResult(
                series=series,
                fetched_at=fetched_at,
                from_cache=False,
                stale=False,
            )
        except Exception as exc:
            # 3. Graceful degradation: return stale cached series if we have one
            if cached is not None:
                fetched_at, cached_series = cached
                return FetchResult(
                    series=cached_series,
                    fetched_at=fetched_at,
                    from_cache=True,
                    stale=True,
                )
            raise YahooAdapterError(
                f"Failed to fetch {clean_symbol} ({timeframe}): {exc}"
            ) from exc
        finally:
            if self._inflight.get(cache_key) is task:
                self._inflight.pop(cache_key, None)

    async def fetch_many(
        self,
        symbols: list[str],
        timeframe: Timeframe = "1D",
        force_refresh: bool = False,
    ) -> dict[str, FetchResult]:
        """Fetch multiple symbols concurrently while respecting single-flight cache."""
        unique_symbols = list(dict.fromkeys(s.strip().upper() for s in symbols if s.strip()))
        results = await asyncio.gather(
            *(self.fetch_series(sym, timeframe, force_refresh) for sym in unique_symbols),
            return_exceptions=True,
        )

        output: dict[str, FetchResult] = {}
        for sym, res in zip(unique_symbols, results):
            if isinstance(res, Exception):
                output[sym] = FetchResult(
                    series=RawSeries(symbol=sym, previous_close=None, points=[]),
                    fetched_at=time.time(),
                    from_cache=False,
                    stale=True,
                )
            else:
                output[sym] = res
        return output

    async def _fetch_upstream(self, symbol: str, timeframe: Timeframe) -> RawSeries:
        yf_range, yf_interval, _ = TIMEFRAME_CONFIG[timeframe]
        encoded_symbol = quote(symbol, safe="")
        params = {
            "range": yf_range,
            "interval": yf_interval,
            "includePrePost": "false",
        }

        client = await self._get_client()
        last_error: Optional[Exception] = None

        for host in YAHOO_HOSTS:
            url = f"{host}/v8/finance/chart/{encoded_symbol}"
            try:
                resp = await client.get(url, params=params)
                if resp.status_code == 429 or resp.status_code >= 500:
                    last_error = RuntimeError(f"HTTP {resp.status_code} from {host}")
                    continue
                resp.raise_for_status()
                payload = resp.json()
                return self._parse_chart_payload(symbol, payload)
            except Exception as exc:
                last_error = exc
                continue

        raise YahooAdapterError(f"All Yahoo hosts failed for {symbol}: {last_error}")

    @staticmethod
    def _parse_chart_payload(symbol: str, payload: dict) -> RawSeries:
        chart = payload.get("chart") or {}
        if chart.get("error"):
            err = chart["error"]
            raise YahooAdapterError(
                f"Yahoo API error for {symbol}: {err.get('code')} - {err.get('description')}"
            )

        results = chart.get("result") or []
        if not results:
            return RawSeries(symbol=symbol, previous_close=None, points=[])

        first = results[0] or {}
        meta = first.get("meta") or {}
        raw_prev_close = meta.get("chartPreviousClose") or meta.get("previousClose")
        previous_close: Optional[float] = None
        if raw_prev_close is not None:
            try:
                val = float(raw_prev_close)
                if val > 0:
                    previous_close = val
            except (TypeError, ValueError):
                previous_close = None

        timestamps = first.get("timestamp") or []
        indicators = (first.get("indicators") or {}).get("quote") or []
        closes = indicators[0].get("close", []) if indicators else []

        points = clean_raw_points(timestamps, closes)
        return RawSeries(
            symbol=symbol,
            previous_close=previous_close,
            points=points,
        )


async def _smoke_test() -> None:
    """Quick CLI check: fetch Nifty 50 + TCS and run them through Parline's math engine."""
    from core.aligner import build_aligned_grid
    from core.math_engine import compute_parline_snapshot

    adapter = YahooFinanceAdapter()
    try:
        data = await adapter.fetch_many(["^NSEI", "TCS.NS", "RELIANCE.NS"], timeframe="1D")
        grid = build_aligned_grid(
            benchmark=data["^NSEI"].series,
            stocks=[data["TCS.NS"].series, data["RELIANCE.NS"].series],
        )
        snap = compute_parline_snapshot(grid, baseline_mode="open")
        print(f"Points aligned : {len(snap.timestamps)}")
        print(f"Benchmark      : {snap.benchmark.label} ({snap.benchmark.latest_return_pct}%)")
        for s in snap.stocks:
            print(f"  - {s.label:<10} : {s.latest_return_pct}% | {s.plain_badge}")
        print(f"Takeaway       : {snap.takeaway}")
    finally:
        await adapter.close()


if __name__ == "__main__":
    asyncio.run(_smoke_test())