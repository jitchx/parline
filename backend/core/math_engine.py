from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Literal, Optional

from .aligner import AlignedGrid, AlignedSeries

BaselineMode = Literal["open", "prev_close"]
RelativeStatus = Literal["beating", "lagging", "par", "unavailable"]
DecouplingState = Literal["bullish_decoupling", "bearish_decoupling", "none"]

# Thresholds (in percentage points) tuned for beginner readability
PAR_BAND_PCT = 0.15
DECOUPLING_STOCK_MIN_PCT = 0.35
DECOUPLING_BENCH_MIN_PCT = 0.15

DEFAULT_INDEX_LABELS: dict[str, str] = {
    "^NSEI": "Nifty 50",
    "^BSESN": "Sensex",
    "^NSEBANK": "Nifty Bank",
    "^CNXIT": "Nifty IT",
    "^CNXAUTO": "Nifty Auto",
    "^CNXPHARMA": "Nifty Pharma",
    "^CNXFMCG": "Nifty FMCG",
    "^CNXMETAL": "Nifty Metal",
    "^CNXENERGY": "Nifty Energy",
    "^CNXREALTY": "Nifty Realty",
}


@dataclass(frozen=True)
class SeriesStats:
    """Computed relative-strength payload for a single ticker or benchmark."""

    symbol: str
    label: str
    anchor_price: Optional[float]
    baseline_used: str
    latest_price: Optional[float]
    latest_return_pct: Optional[float]
    session_high_pct: Optional[float]
    session_low_pct: Optional[float]
    alpha_spread_pct: Optional[float]
    status: RelativeStatus
    decoupling: DecouplingState
    plain_badge: str
    normalized: list[Optional[float]]


@dataclass(frozen=True)
class ParlineSnapshot:
    """Full JSON-ready computation output streamed to the frontend."""

    timestamps: list[int]
    baseline_mode: BaselineMode
    benchmark: SeriesStats
    stocks: list[SeriesStats]
    takeaway: str

    def to_dict(self) -> dict:
        return asdict(self)


def format_symbol_label(
    symbol: str,
    custom_labels: Optional[dict[str, str]] = None,
) -> str:
    """Turn raw Yahoo symbols ('^NSEI', 'TCS.NS') into clean display names."""
    if custom_labels and symbol in custom_labels:
        return custom_labels[symbol]
    if symbol in DEFAULT_INDEX_LABELS:
        return DEFAULT_INDEX_LABELS[symbol]
    for suffix in (".NS", ".BO"):
        if symbol.endswith(suffix):
            return symbol[: -len(suffix)]
    return symbol


def format_signed_pct(value: float) -> str:
    """Format a percentage with an explicit sign (e.g., '+1.42%', '-0.35%')."""
    if abs(value) < 0.005:
        return "0.00%"
    sign = "+" if value > 0 else ""
    return f"{sign}{value:.2f}%"


def _first_valid_price(prices: list[Optional[float]]) -> Optional[float]:
    for price in prices:
        if price is not None and price > 0:
            return price
    return None


def _last_valid_value(values: list[Optional[float]]) -> Optional[float]:
    for val in reversed(values):
        if val is not None:
            return val
    return None


def normalize_series(
    series: AlignedSeries,
    baseline_mode: BaselineMode = "open",
) -> tuple[list[Optional[float]], Optional[float], str]:
    """
    Normalize a price series to percentage change anchored at 0.00%.

    - 'open' anchors to the first valid trade in the selected window.
    - 'prev_close' anchors to the official previous session close (falling back
      to 'open' if previous_close is missing from the upstream feed).
    """
    anchor: Optional[float] = None
    baseline_used = baseline_mode

    if (
        baseline_mode == "prev_close"
        and series.previous_close is not None
        and series.previous_close > 0
    ):
        anchor = series.previous_close
        baseline_used = "prev_close"
    else:
        anchor = _first_valid_price(series.prices)
        baseline_used = "open"

    if anchor is None or anchor <= 0:
        return ([None] * len(series.prices), None, baseline_used)

    normalized: list[Optional[float]] = []
    for price in series.prices:
        if price is None:
            normalized.append(None)
        else:
            pct = ((price - anchor) / anchor) * 100.0
            normalized.append(round(pct, 2))

    return (normalized, round(anchor, 2), baseline_used)


def classify_relative_move(
    stock_return: Optional[float],
    bench_return: Optional[float],
    bench_label: str,
) -> tuple[Optional[float], RelativeStatus, DecouplingState, str]:
    """
    Compute alpha spread, relative status, decoupling state, and a crisp
    beginner-friendly badge string.
    """
    if stock_return is None or bench_return is None:
        return (None, "unavailable", "none", "Waiting for data")

    alpha = round(stock_return - bench_return, 2)

    # Detect decoupling (stock moving meaningfully opposite to the market)
    decoupling: DecouplingState = "none"
    if (
        stock_return >= DECOUPLING_STOCK_MIN_PCT
        and bench_return <= -DECOUPLING_BENCH_MIN_PCT
    ):
        decoupling = "bullish_decoupling"
    elif (
        stock_return <= -DECOUPLING_STOCK_MIN_PCT
        and bench_return >= DECOUPLING_BENCH_MIN_PCT
    ):
        decoupling = "bearish_decoupling"

    # Classify relative performance against the benchmark
    if abs(alpha) <= PAR_BAND_PCT:
        status: RelativeStatus = "par"
        badge = f"At par with {bench_label}"
    elif alpha > 0:
        status = "beating"
        badge = (
            f"Rising against {bench_label} ({format_signed_pct(alpha)})"
            if decoupling == "bullish_decoupling"
            else f"Beating {bench_label} by {format_signed_pct(alpha)}"
        )
    else:
        status = "lagging"
        badge = (
            f"Slipping against {bench_label} ({format_signed_pct(alpha)})"
            if decoupling == "bearish_decoupling"
            else f"Lagging {bench_label} by {abs(alpha):.2f}%"
        )

    return (alpha, status, decoupling, badge)


def build_plain_takeaway(
    benchmark: SeriesStats,
    stocks: list[SeriesStats],
) -> str:
    """
    Generate one calm, plain-English sentence summarizing the current race.
    """
    if benchmark.latest_return_pct is None:
        return f"Waiting for live {benchmark.label} market data."

    bench_str = f"{benchmark.label} ({format_signed_pct(benchmark.latest_return_pct)})"
    valid_stocks = [s for s in stocks if s.alpha_spread_pct is not None]

    if not valid_stocks:
        direction = (
            "up"
            if benchmark.latest_return_pct > 0
            else "down"
            if benchmark.latest_return_pct < 0
            else "flat"
        )
        if stocks:
            missing = ", ".join(s.label for s in stocks)
            return (
                f"{benchmark.label} is {direction} at "
                f"{format_signed_pct(benchmark.latest_return_pct)} — "
                f"intraday quotes temporarily unavailable for {missing}."
            )
        return (
            f"{benchmark.label} is {direction} at "
            f"{format_signed_pct(benchmark.latest_return_pct)} — add up to 3 stocks to compare."
        )

    # Single-stock comparison
    if len(valid_stocks) == 1:
        s = valid_stocks[0]
        stock_str = f"{s.label} ({format_signed_pct(s.latest_return_pct or 0.0)})"
        if s.decoupling == "bullish_decoupling":
            return (
                f"{stock_str} is moving against the market, climbing while "
                f"{bench_str} is in the red."
            )
        if s.decoupling == "bearish_decoupling":
            return (
                f"{stock_str} is moving against the market, slipping even as "
                f"{bench_str} trends higher."
            )
        if s.status == "par":
            return f"{stock_str} is tracking closely in line with {bench_str}."
        if s.status == "beating":
            return (
                f"{stock_str} is outpacing {bench_str} by "
                f"{format_signed_pct(s.alpha_spread_pct or 0.0)}."
            )
        return (
            f"{stock_str} is trailing {bench_str} by "
            f"{abs(s.alpha_spread_pct or 0.0):.2f}%."
        )

    # Multi-stock comparison: spotlight the leader (prioritizing bullish decoupling)
    leader = max(valid_stocks, key=lambda s: s.alpha_spread_pct or float("-inf"))
    laggard = min(valid_stocks, key=lambda s: s.alpha_spread_pct or float("inf"))

    leader_str = f"{leader.label} ({format_signed_pct(leader.latest_return_pct or 0.0)})"
    laggard_str = f"{laggard.label} ({format_signed_pct(laggard.latest_return_pct or 0.0)})"

    if leader.decoupling == "bullish_decoupling":
        return (
            f"{leader_str} is breaking away from a weak market, beating "
            f"{bench_str} by {format_signed_pct(leader.alpha_spread_pct or 0.0)}."
        )

    if leader.status == "beating" and laggard.status == "lagging":
        return (
            f"{leader_str} leads the pack against {bench_str} "
            f"({format_signed_pct(leader.alpha_spread_pct or 0.0)}), while "
            f"{laggard_str} trails behind."
        )

    if leader.status == "beating":
        return (
            f"{leader_str} is leading the race, outpacing {bench_str} by "
            f"{format_signed_pct(leader.alpha_spread_pct or 0.0)}."
        )

    if laggard.status == "lagging":
        return (
            f"All tracked picks are trailing {bench_str}, with {laggard_str} "
            f"lagging the furthest ({format_signed_pct(laggard.alpha_spread_pct or 0.0)})."
        )

    return f"All tracked picks are moving closely in line with {bench_str}."


def compute_parline_snapshot(
    grid: AlignedGrid,
    baseline_mode: BaselineMode = "open",
    custom_labels: Optional[dict[str, str]] = None,
) -> ParlineSnapshot:
    """
    Run full Parline math on an AlignedGrid and return a frontend-ready snapshot.
    """
    bench_label = format_symbol_label(grid.benchmark.symbol, custom_labels)
    bench_norm, bench_anchor, bench_baseline = normalize_series(
        grid.benchmark, baseline_mode
    )
    bench_valid = [v for v in bench_norm if v is not None]
    bench_latest_pct = _last_valid_value(bench_norm)
    bench_latest_price = _last_valid_value(grid.benchmark.prices)

    bench_stats = SeriesStats(
        symbol=grid.benchmark.symbol,
        label=bench_label,
        anchor_price=bench_anchor,
        baseline_used=bench_baseline,
        latest_price=round(bench_latest_price, 2) if bench_latest_price else None,
        latest_return_pct=bench_latest_pct,
        session_high_pct=max(bench_valid) if bench_valid else None,
        session_low_pct=min(bench_valid) if bench_valid else None,
        alpha_spread_pct=0.0 if bench_latest_pct is not None else None,
        status="par" if bench_latest_pct is not None else "unavailable",
        decoupling="none",
        plain_badge="Market baseline",
        normalized=bench_norm,
    )

    stock_stats_list: list[SeriesStats] = []
    for stock in grid.stocks:
        label = format_symbol_label(stock.symbol, custom_labels)
        norm, anchor, baseline_used = normalize_series(stock, baseline_mode)
        valid_vals = [v for v in norm if v is not None]
        latest_pct = _last_valid_value(norm)
        latest_price = _last_valid_value(stock.prices)

        alpha, status, decoupling, badge = classify_relative_move(
            latest_pct, bench_latest_pct, bench_label
        )

        stock_stats_list.append(
            SeriesStats(
                symbol=stock.symbol,
                label=label,
                anchor_price=anchor,
                baseline_used=baseline_used,
                latest_price=round(latest_price, 2) if latest_price else None,
                latest_return_pct=latest_pct,
                session_high_pct=max(valid_vals) if valid_vals else None,
                session_low_pct=min(valid_vals) if valid_vals else None,
                alpha_spread_pct=alpha,
                status=status,
                decoupling=decoupling,
                plain_badge=badge,
                normalized=norm,
            )
        )

    takeaway = build_plain_takeaway(bench_stats, stock_stats_list)

    return ParlineSnapshot(
        timestamps=grid.timestamps,
        baseline_mode=baseline_mode,
        benchmark=bench_stats,
        stocks=stock_stats_list,
        takeaway=takeaway,
    )