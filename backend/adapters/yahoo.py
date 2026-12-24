from __future__ import annotations

import asyncio
import logging
import time
from dataclasses import dataclass
from datetime import datetime
from typing import Literal, Optional
from urllib.parse import quote
from zoneinfo import ZoneInfo

import httpx

from core.aligner import RawPoint, RawSeries, clean_raw_points

logger = logging.getLogger("parline.yahoo")

IST = ZoneInfo("Asia/Kolkata")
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


def _slice_latest_ist_session(points: list[RawPoint]) -> list[RawPoint]:
    """Keep only bars from the most recent IST trading date in a multi-day series."""
    if not points:
        return []
    latest_date = datetime.fromtimestamp(points[-1].timestamp, tz=IST).date()
    return [
        pt
        for pt in points
        if datetime.fromtimestamp(pt.timestamp, tz=IST).date() == latest_date
    ]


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
    request deduplication, concurrency throttling, and stale-while-error fallback.
    """

    def __init__(self, timeout_sec: float = 10.0, max_concurrency: int = 2) -> None:
        self._timeout = timeout_sec
        self._client: Optional[httpx.AsyncClient] = None
        self._cache: dict[tuple[str, Timeframe], tuple[float, RawSeries]] = {}
        self._inflight: dict[tuple[str, Timeframe], asyncio.Task[RawSeries]] = {}
        self._sem = asyncio.Semaphore(max_concurrency)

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

        # 1. Serve fresh non-empty cache immediately
        cached = self._cache.get(cache_key)
        if not force_refresh and cached is not None:
            fetched_at, cached_series = cached
            if cached_series.points and (now - fetched_at) < ttl:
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
            # Never cache empty responses so transient upstream hiccups self-heal
            if series.points:
                self._cache[cache_key] = (fetched_at, series)
            elif cached is not None and cached[1].points:
                return FetchResult(
                    series=cached[1],
                    fetched_at=cached[0],
                    from_cache=True,
                    stale=True,
                )
            return FetchResult(
                series=series,
                fetched_at=fetched_at,
                from_cache=False,
                stale=not bool(series.points),
            )
        except Exception as exc:
            # 3. Graceful degradation: return stale cached series if we have one
            if cached is not None and cached[1].points:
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
                logger.warning("Upstream fetch failed for %s (%s): %s", sym, timeframe, res)
                output[sym] = FetchResult(
                    series=RawSeries(symbol=sym, previous_close=None, points=[]),
                    fetched_at=time.time(),
                    from_cache=False,
                    stale=True,
                )
            else:
                output[sym] = res
        return output

    async def _request_chart(
        self,
        symbol: str,
        yf_range: str,
        yf_interval: str,
    ) -> RawSeries:
        encoded_symbol = quote(symbol, safe="")
        params = {
            "range": yf_range,
            "interval": yf_interval,
            "includePrePost": "false",
        }

        client = await self._get_client()
        last_error: Optional[Exception] = None

        async with self._sem:
            for attempt in range(2):
                for host in YAHOO_HOSTS:
                    url = f"{host}/v8/finance/chart/{encoded_symbol}"
                    try:
                        resp = await client.get(url, params=params)
                        if resp.status_code == 429 or resp.status_code >= 500:
                            last_error = RuntimeError(
                                f"HTTP {resp.status_code} from {host}"
                            )
                            await asyncio.sleep(0.5 * (attempt + 1))
                            continue
                        resp.raise_for_status()
                        payload = resp.json()
                        return self._parse_chart_payload(symbol, payload)
                    except Exception as exc:
                        last_error = exc
                        continue

                if attempt == 0:
                    await asyncio.sleep(0.8)

        raise YahooAdapterError(f"All Yahoo hosts failed for {symbol}: {last_error}")

    async def _fetch_upstream(self, symbol: str, timeframe: Timeframe) -> RawSeries:
        yf_range, yf_interval, _ = TIMEFRAME_CONFIG[timeframe]
        series = await self._request_chart(symbol, yf_range, yf_interval)

        # Fallback: Yahoo sometimes returns empty 1d/1m bars after hours or on holidays.
        # Pull 5d/5m and slice the latest IST trading session so replay still renders.
        if timeframe == "1D" and not series.points:
            logger.info(
                "Empty 1d/1m response for %s; falling back to latest IST session from 5d/5m",
                symbol,
            )
            fallback = await self._request_chart(symbol, "5d", "5m")
            latest_day_points = _slice_latest_ist_session(fallback.points)
            if latest_day_points:
                return RawSeries(
                    symbol=symbol,
                    previous_close=series.previous_close or fallback.previous_close,
                    points=latest_day_points,
                )

        return series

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