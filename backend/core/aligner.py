from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class RawPoint:
    """A single validated (unix_timestamp, close_price) observation."""

    timestamp: int
    price: float


@dataclass(frozen=True)
class RawSeries:
    """Cleaned raw series for a single ticker or index."""

    symbol: str
    previous_close: Optional[float]
    points: list[RawPoint]


@dataclass(frozen=True)
class AlignedSeries:
    """Prices aligned 1-to-1 with an AlignedGrid's master timestamps."""

    symbol: str
    previous_close: Optional[float]
    prices: list[Optional[float]]


@dataclass(frozen=True)
class AlignedGrid:
    """Synchronized benchmark + stock price matrix on a shared timeline."""

    timestamps: list[int]
    benchmark: AlignedSeries
    stocks: list[AlignedSeries]


def clean_raw_points(
    timestamps: list[int],
    closes: list[Optional[float]],
) -> list[RawPoint]:
    """
    Strip null/NaN/non-positive prices, deduplicate identical timestamps
    (keeping the latest value), and return chronologically sorted points.
    """
    deduped: dict[int, float] = {}
    for ts, price in zip(timestamps, closes):
        if ts is None or price is None:
            continue
        try:
            val = float(price)
        except (TypeError, ValueError):
            continue
        if math.isnan(val) or math.isinf(val) or val <= 0.0:
            continue
        deduped[int(ts)] = val

    return [RawPoint(timestamp=ts, price=deduped[ts]) for ts in sorted(deduped)]


def align_series_to_grid(
    master_timestamps: list[int],
    raw_series: RawSeries,
    trailing_tolerance_sec: int = 60,
) -> AlignedSeries:
    """
    Align a ticker's points onto the benchmark's master timestamps in O(N + M).

    - Internal missing candles are forward-filled from the last known trade.
    - Leading gaps (before the stock's first trade of the window) remain None
      so we never fabricate pre-trade prices.
    - On the final live bar, if the stock has a fresher tick within
      `trailing_tolerance_sec` ahead of the benchmark's timestamp, we include it
      so live intraday quotes don't lag by a full minute.
    """
    if not master_timestamps:
        return AlignedSeries(
            symbol=raw_series.symbol,
            previous_close=raw_series.previous_close,
            prices=[],
        )

    pts = raw_series.points
    n_pts = len(pts)
    n_grid = len(master_timestamps)

    aligned_prices: list[Optional[float]] = []
    idx = 0
    last_known: Optional[float] = None

    for grid_pos, target_ts in enumerate(master_timestamps):
        is_last_bar = grid_pos == n_grid - 1
        cutoff_ts = target_ts + trailing_tolerance_sec if is_last_bar else target_ts

        while idx < n_pts and pts[idx].timestamp <= cutoff_ts:
            last_known = pts[idx].price
            idx += 1

        aligned_prices.append(last_known)

    return AlignedSeries(
        symbol=raw_series.symbol,
        previous_close=raw_series.previous_close,
        prices=aligned_prices,
    )


def build_aligned_grid(
    benchmark: RawSeries,
    stocks: list[RawSeries],
) -> AlignedGrid:
    """
    Build a unified timeline anchored to the benchmark's valid timestamps
    and align every comparison stock onto that exact grid.
    """
    master_timestamps = [pt.timestamp for pt in benchmark.points]

    aligned_benchmark = AlignedSeries(
        symbol=benchmark.symbol,
        previous_close=benchmark.previous_close,
        prices=[pt.price for pt in benchmark.points],
    )

    aligned_stocks = [
        align_series_to_grid(master_timestamps, stock) for stock in stocks
    ]

    return AlignedGrid(
        timestamps=master_timestamps,
        benchmark=aligned_benchmark,
        stocks=aligned_stocks,
    )