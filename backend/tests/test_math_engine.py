import math

from core.aligner import RawPoint, RawSeries, align_series_to_grid, build_aligned_grid, clean_raw_points
from core.math_engine import compute_parline_snapshot, normalize_series


def test_clean_raw_points_drops_invalid_and_deduplicates():
    timestamps = [300, 100, 200, 200, 400, 500]
    closes = [103.0, None, 100.0, 101.5, float("nan"), -5.0]

    cleaned = clean_raw_points(timestamps, closes)

    assert cleaned == [
        RawPoint(timestamp=200, price=101.5),
        RawPoint(timestamp=300, price=103.0),
    ]


def test_aligner_forward_fills_internal_gaps_and_keeps_leading_none():
    master_timestamps = [100, 160, 220, 280]
    # Stock missed 100 (late open), missed 220 (thin volume), and has a fresh
    # live tick at 295 (+15s ahead of the benchmark's last bar at 280).
    stock = RawSeries(
        symbol="CESC.NS",
        previous_close=49.0,
        points=[
            RawPoint(timestamp=160, price=50.0),
            RawPoint(timestamp=295, price=55.0),
        ],
    )

    aligned = align_series_to_grid(master_timestamps, stock, trailing_tolerance_sec=60)

    assert aligned.prices == [None, 50.0, 50.0, 55.0]


def test_normalize_series_open_vs_prev_close_and_fallback():
    master = [100, 160]
    raw = RawSeries(
        symbol="TCS.NS",
        previous_close=100.0,
        points=[RawPoint(100, 105.0), RawPoint(160, 110.0)],
    )
    aligned = align_series_to_grid(master, raw)

    # Anchored at session open (105.0)
    norm_open, anchor_open, mode_open = normalize_series(aligned, baseline_mode="open")
    assert mode_open == "open"
    assert anchor_open == 105.0
    assert norm_open == [0.0, 4.76]

    # Anchored at previous close (100.0) to capture gap-up
    norm_prev, anchor_prev, mode_prev = normalize_series(aligned, baseline_mode="prev_close")
    assert mode_prev == "prev_close"
    assert anchor_prev == 100.0
    assert norm_prev == [5.0, 10.0]

    # Falls back to 'open' cleanly if previous_close is missing
    raw_no_prev = RawSeries(symbol="TCS.NS", previous_close=None, points=raw.points)
    aligned_no_prev = align_series_to_grid(master, raw_no_prev)
    norm_fb, _, mode_fb = normalize_series(aligned_no_prev, baseline_mode="prev_close")
    assert mode_fb == "open"
    assert norm_fb == [0.0, 4.76]


def test_bullish_decoupling_single_stock():
    bench = RawSeries(
        symbol="^NSEI",
        previous_close=24000.0,
        points=[RawPoint(100, 24000.0), RawPoint(160, 23880.0)],  # -0.50%
    )
    stock = RawSeries(
        symbol="TCS.NS",
        previous_close=4000.0,
        points=[RawPoint(100, 4000.0), RawPoint(160, 4040.0)],  # +1.00%
    )

    grid = build_aligned_grid(bench, [stock])
    snap = compute_parline_snapshot(grid, baseline_mode="open")
    tcs = snap.stocks[0]

    assert snap.benchmark.label == "Nifty 50"
    assert snap.benchmark.latest_return_pct == -0.5
    assert tcs.latest_return_pct == 1.0
    assert tcs.alpha_spread_pct == 1.5
    assert tcs.status == "beating"
    assert tcs.decoupling == "bullish_decoupling"
    assert tcs.plain_badge == "Rising against Nifty 50 (+1.50%)"
    assert "moving against the market" in snap.takeaway


def test_bearish_decoupling_single_stock():
    bench = RawSeries(
        symbol="^NSEI",
        previous_close=24000.0,
        points=[RawPoint(100, 24000.0), RawPoint(160, 24120.0)],  # +0.50%
    )
    stock = RawSeries(
        symbol="INFY.NS",
        previous_close=1500.0,
        points=[RawPoint(100, 1500.0), RawPoint(160, 1485.0)],  # -1.00%
    )

    grid = build_aligned_grid(bench, [stock])
    snap = compute_parline_snapshot(grid, baseline_mode="open")
    infy = snap.stocks[0]

    assert infy.alpha_spread_pct == -1.5
    assert infy.status == "lagging"
    assert infy.decoupling == "bearish_decoupling"
    assert infy.plain_badge == "Slipping against Nifty 50 (-1.50%)"


def test_multi_stock_race_identifies_leader_par_and_laggard():
    bench = RawSeries(
        symbol="^NSEI",
        previous_close=100.0,
        points=[RawPoint(100, 100.0), RawPoint(160, 101.0)],  # +1.00%
    )
    stocks = [
        RawSeries("RELIANCE.NS", 100.0, [RawPoint(100, 100.0), RawPoint(160, 103.0)]),  # +3.00%
        RawSeries("HDFCBANK.NS", 100.0, [RawPoint(100, 100.0), RawPoint(160, 101.1)]),  # +1.10% (par)
        RawSeries("CESC.NS", 100.0, [RawPoint(100, 100.0), RawPoint(160, 100.2)]),      # +0.20%
    ]

    grid = build_aligned_grid(bench, stocks)
    snap = compute_parline_snapshot(grid, baseline_mode="open")

    by_label = {s.label: s for s in snap.stocks}
    assert by_label["RELIANCE"].status == "beating"
    assert by_label["HDFCBANK"].status == "par"
    assert by_label["CESC"].status == "lagging"
    assert "RELIANCE (+3.00%) leads the pack" in snap.takeaway
    assert "CESC (+0.20%) trails behind" in snap.takeaway


def test_empty_grid_fails_gracefully():
    bench = RawSeries(symbol="^NSEI", previous_close=None, points=[])
    grid = build_aligned_grid(bench, [])
    snap = compute_parline_snapshot(grid)

    assert snap.benchmark.status == "unavailable"
    assert math.isnan(0.0) is False
    assert "Waiting for live Nifty 50" in snap.takeaway