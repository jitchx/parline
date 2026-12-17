"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";

import MarketBackdrop from "@/components/MarketBackdrop";
import ParlineLogo from "@/components/ParlineLogo";
import { API_BASE_URL, fetchComparison } from "@/lib/api";
import { formatPrice, formatSignedPct } from "@/lib/format";
import type { ComparisonPayload, SeriesStats, Timeframe } from "@/lib/types";

interface HealthStatus {
  status: string;
  service?: string;
  market_status?: string;
  ist_time?: string;
}

interface LiveBasket {
  id: string;
  shortLabel: string;
  title: string;
  benchmark: string;
  benchmarkLabel: string;
  stocks: string[];
  tickersDisplay: string[];
  timeframe: Timeframe;
  thesis: string;
  href: string;
}

const LIVE_BASKETS: LiveBasket[] = [
  {
    id: "it",
    shortLabel: "IT Heavyweights",
    title: "IT Heavyweights",
    benchmark: "^NSEI",
    benchmarkLabel: "NIFTY 50",
    stocks: ["TCS.NS", "INFY.NS", "HCLTECH.NS"],
    tickersDisplay: ["TCS", "INFY", "HCLTECH"],
    timeframe: "1D",
    thesis: "Large-cap IT exports measured against intraday index drift",
    href: "/compare?benchmark=%5ENSEI&stocks=TCS.NS%2CINFY.NS%2CHCLTECH.NS&tf=1D&baseline=open",
  },
  {
    id: "banks",
    shortLabel: "Banking Leaders",
    title: "Banking Leaders",
    benchmark: "^NSEI",
    benchmarkLabel: "NIFTY 50",
    stocks: ["HDFCBANK.NS", "ICICIBANK.NS", "SBIN.NS"],
    tickersDisplay: ["HDFCBANK", "ICICIBANK", "SBIN"],
    timeframe: "1D",
    thesis: "Private vs PSU heavyweights that drive index direction",
    href: "/compare?benchmark=%5ENSEI&stocks=HDFCBANK.NS%2CICICIBANK.NS%2CSBIN.NS&tf=1D&baseline=open",
  },
  {
    id: "sectors",
    shortLabel: "Sector Rotation",
    title: "Sector Rotation",
    benchmark: "^NSEI",
    benchmarkLabel: "NIFTY 50",
    stocks: ["^NSEBANK", "^CNXIT", "^CNXAUTO"],
    tickersDisplay: ["NIFTY BANK", "NIFTY IT", "NIFTY AUTO"],
    timeframe: "5D",
    thesis: "Five-session capital rotation across three core NSE sector indices",
    href: "/compare?benchmark=%5ENSEI&stocks=%5ENSEBANK%2C%5ECNXIT%2C%5ECNXAUTO&tf=5D&baseline=open",
  },
  {
    id: "bellwethers",
    shortLabel: "Sensex Bellwethers",
    title: "Sensex Bellwethers",
    benchmark: "^BSESN",
    benchmarkLabel: "SENSEX",
    stocks: ["RELIANCE.NS", "TCS.NS", "BHARTIARTL.NS"],
    tickersDisplay: ["RELIANCE", "TCS", "BHARTIARTL"],
    timeframe: "1M",
    thesis: "Thirty-day leadership check across index titans vs Sensex",
    href: "/compare?benchmark=%5EBSESN&stocks=RELIANCE.NS%2CTCS.NS%2CBHARTIARTL.NS&tf=1M&baseline=open",
  },
];

const QUICK_TICKER_PICKS = [
  "RELIANCE",
  "TCS",
  "HDFCBANK",
  "ZOMATO",
  "TRENT",
  "TATAMOTORS",
];

function buildSparklinePath(
  values: Array<number | null>,
  width: number,
  height: number
): string {
  const clean = values.filter((v): v is number => v !== null && !Number.isNaN(v));
  if (clean.length < 2) return "";

  const min = Math.min(...clean, 0);
  const max = Math.max(...clean, 0);
  const span = max - min || 1;
  const padY = 4;

  const points: string[] = [];
  const stepX = width / Math.max(clean.length - 1, 1);

  clean.forEach((v, i) => {
    const x = i * stepX;
    const norm = (v - min) / span;
    const y = height - padY - norm * (height - padY * 2);
    points.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  });

  return points.join(" ");
}

function normalizeQuickTicker(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return "";
  if (
    cleaned.startsWith("^") ||
    cleaned.endsWith(".NS") ||
    cleaned.endsWith(".BO")
  ) {
    return cleaned;
  }
  return `${cleaned}.NS`;
}

export default function LandingPage() {
  const router = useRouter();

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [activeBasketId, setActiveBasketId] = useState<string>(LIVE_BASKETS[0].id);
  const [livePayload, setLivePayload] = useState<ComparisonPayload | null>(null);
  const [pulseLoading, setPulseLoading] = useState<boolean>(true);
  const [hoveredStock, setHoveredStock] = useState<string | null>(null);
  const [quickSymbol, setQuickSymbol] = useState<string>("");

  const activeBasket = useMemo(
    () => LIVE_BASKETS.find((b) => b.id === activeBasketId) ?? LIVE_BASKETS[0],
    [activeBasketId]
  );

  // Forward legacy /?benchmark=... share URLs directly to /compare
  useEffect(() => {
    const search = window.location.search;
    if (search && search.includes("benchmark=")) {
      router.replace(`/compare${search}`);
    }
  }, [router]);

  // Fetch live NSE market status from backend /health
  useEffect(() => {
    const controller = new AbortController();

    fetch(`${API_BASE_URL}/health`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: HealthStatus | null) => {
        if (data) setHealth(data);
      })
      .catch(() => {
        // Silently degrade if backend is booting
      });

    return () => controller.abort();
  }, []);

  // Fetch real live/replay comparison data for the active interactive hero board
  useEffect(() => {
    const controller = new AbortController();
    setPulseLoading(true);
    setHoveredStock(null);

    fetchComparison(
      {
        benchmark: activeBasket.benchmark,
        stocks: activeBasket.stocks,
        timeframe: activeBasket.timeframe,
        baseline: "open",
      },
      controller.signal
    )
      .then((data) => {
        setLivePayload(data);
        setPulseLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setPulseLoading(false);
      });

    return () => controller.abort();
  }, [activeBasket]);

  const handleQuickCompare = (e: FormEvent) => {
    e.preventDefault();
    const sym = normalizeQuickTicker(quickSymbol);
    if (!sym) {
      router.push("/compare");
      return;
    }
    const params = new URLSearchParams({
      benchmark: "^NSEI",
      stocks: sym,
      tf: "1D",
      baseline: "open",
    });
    router.push(`/compare?${params.toString()}`);
  };

  const isLive = health?.market_status === "open";
  const snapshot = livePayload?.snapshot ?? null;

  const maxAbsAlpha = useMemo(() => {
    if (!snapshot) return 1.5;
    const alphas = snapshot.stocks.map((s) => Math.abs(s.alpha_spread_pct ?? 0));
    return Math.max(...alphas, 0.75);
  }, [snapshot]);

  const focusedStock: SeriesStats | null = useMemo(() => {
    if (!snapshot || snapshot.stocks.length === 0) return null;
    if (hoveredStock) {
      return (
        snapshot.stocks.find((s) => s.symbol === hoveredStock) ??
        snapshot.stocks[0]
      );
    }
    return snapshot.stocks[0];
  }, [snapshot, hoveredStock]);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-zinc-950">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-[#FAFAFA]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <ParlineLogo className="h-7 w-7 shrink-0" />
              <span className="text-lg font-semibold tracking-tight text-zinc-950">
                Parline
              </span>
            </Link>

            <nav className="hidden items-center gap-6 text-sm text-zinc-600 md:flex">
              <Link
                href="/compare"
                className="transition-colors hover:text-zinc-950"
              >
                Terminal
              </Link>
              <a
                href="#baskets"
                className="transition-colors hover:text-zinc-950"
              >
                Baskets
              </a>
              <Link
                href="/compare?benchmark=%5ENSEI&stocks=%5ENSEBANK%2C%5ECNXIT%2C%5ECNXAUTO&tf=5D&baseline=open"
                className="transition-colors hover:text-zinc-950"
              >
                Sector Rotation
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-4">
            {health && (
              <div className="hidden items-center gap-2 text-xs sm:inline-flex">
                <span className="relative flex h-2 w-2">
                  {isLive && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      isLive ? "bg-emerald-500" : "bg-zinc-400"
                    }`}
                  />
                </span>
                <span className="font-medium text-zinc-800">
                  {isLive ? "NSE Live" : "NSE Replay"}
                </span>
                {health.ist_time && (
                  <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                    {health.ist_time.slice(11)}
                  </span>
                )}
              </div>
            )}

            <Link
              href="/compare"
              className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 sm:text-sm"
            >
              Open Terminal
            </Link>
          </div>
        </div>
      </header>

      {/* Interactive Hero Canvas Section */}
      <section className="relative overflow-hidden border-b border-zinc-200/90">
        <MarketBackdrop />

        <div className="relative z-10 mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left Column: Thesis + Instant Ticker Jump */}
            <div className="lg:col-span-6 lg:pt-3">
              <p className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-zinc-500">
                Indian Equity Relative Strength
              </p>

              <h1 className="mt-4 text-4xl font-semibold tracking-tight text-zinc-950 sm:text-5xl sm:leading-[1.08]">
                Measure real alpha against Nifty 50 and Sensex.
              </h1>

              <p className="mt-5 max-w-lg text-base leading-relaxed text-zinc-600">
                A green candle means nothing if the index ran twice as fast.
                Parline rebases any NSE or BSE ticker to a shared{" "}
                <span className="font-mono font-medium text-zinc-950">
                  0.00%
                </span>{" "}
                par line so outperformance and decoupling show up immediately.
              </p>

              {/* Interactive Instant Ticker Entry */}
              <form
                onSubmit={handleQuickCompare}
                className="mt-8 flex max-w-lg flex-col gap-2.5 sm:flex-row"
              >
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={quickSymbol}
                    onChange={(e) => setQuickSymbol(e.target.value)}
                    placeholder="Enter NSE ticker (e.g. TCS, TRENT, ZOMATO)"
                    aria-label="Enter NSE ticker to compare against Nifty 50"
                    className="w-full rounded-lg border border-zinc-300 bg-white/95 px-4 py-3 font-mono text-sm text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="shrink-0 rounded-lg bg-zinc-950 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
                >
                  Compare Now
                </button>
              </form>

              {/* Direct Clickable Ticker Jumps */}
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                <span className="text-zinc-500">Quick check:</span>
                {QUICK_TICKER_PICKS.map((ticker) => (
                  <Link
                    key={ticker}
                    href={`/compare?benchmark=%5ENSEI&stocks=${ticker}.NS&tf=1D&baseline=open`}
                    className="font-mono font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-emerald-700 hover:decoration-emerald-500"
                  >
                    {ticker}
                  </Link>
                ))}
              </div>

              {/* Secondary Direct Action */}
              <div className="mt-8 flex flex-wrap items-center gap-6 border-t border-zinc-200/80 pt-6 text-sm">
                <Link
                  href="/compare?benchmark=%5ENSEI&stocks=%5ENSEBANK%2C%5ECNXIT%2C%5ECNXAUTO&tf=5D&baseline=open"
                  className="font-medium text-zinc-950 underline decoration-zinc-400 underline-offset-4 transition-colors hover:decoration-zinc-950"
                >
                  Explore Sector Rotation
                </Link>
                <span className="text-zinc-300">|</span>
                <span className="text-xs text-zinc-500">
                  Zero login · Live 25s SSE during 09:15–15:30 IST
                </span>
              </div>
            </div>

            {/* Right Column: Live Interactive Relative-Strength Pulse Board */}
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-xl border border-zinc-900/15 bg-white/95 shadow-[0_14px_40px_-20px_rgba(9,9,11,0.18)] backdrop-blur-sm">
                {/* Interactive Basket Tabs */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/80 px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {LIVE_BASKETS.map((basket) => {
                      const active = basket.id === activeBasket.id;
                      return (
                        <button
                          key={basket.id}
                          type="button"
                          onClick={() => setActiveBasketId(basket.id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? "bg-zinc-950 text-white"
                              : "text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950"
                          }`}
                        >
                          {basket.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  <span className="font-mono text-[11px] font-medium text-zinc-500">
                    {activeBasket.timeframe} · vs {activeBasket.benchmarkLabel}
                  </span>
                </div>

                {/* Benchmark Strip */}
                <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                      Benchmark Par
                    </span>
                    <span className="font-semibold text-zinc-950">
                      {snapshot?.benchmark.label ?? activeBasket.benchmarkLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className="text-zinc-500">
                      {snapshot
                        ? formatPrice(
                            snapshot.benchmark.latest_price,
                            snapshot.benchmark.symbol
                          )
                        : "—"}
                    </span>
                    <span
                      className={`font-semibold ${
                        (snapshot?.benchmark.latest_return_pct ?? 0) >= 0
                          ? "text-emerald-600"
                          : "text-rose-600"
                      }`}
                    >
                      {snapshot
                        ? formatSignedPct(snapshot.benchmark.latest_return_pct)
                        : "—"}
                    </span>
                  </div>
                </div>

                {/* Live Interactive Diverging Alpha Rows + Sparklines */}
                <div className="divide-y divide-zinc-100 px-5">
                  {pulseLoading && !snapshot ? (
                    <div className="space-y-4 py-7">
                      {[0, 1, 2].map((idx) => (
                        <div
                          key={idx}
                          className="h-12 animate-pulse rounded-md bg-zinc-100"
                        />
                      ))}
                    </div>
                  ) : snapshot ? (
                    snapshot.stocks.map((stock) => {
                      const alpha = stock.alpha_spread_pct ?? 0;
                      const isPositiveAlpha = alpha >= 0;
                      const barPct = Math.min(
                        (Math.abs(alpha) / maxAbsAlpha) * 100,
                        100
                      );
                      const sparkPath = buildSparklinePath(
                        stock.normalized,
                        92,
                        28
                      );
                      const isFocused = focusedStock?.symbol === stock.symbol;

                      return (
                        <div
                          key={stock.symbol}
                          onMouseEnter={() => setHoveredStock(stock.symbol)}
                          onClick={() =>
                            router.push(
                              `/compare?benchmark=${encodeURIComponent(
                                activeBasket.benchmark
                              )}&stocks=${encodeURIComponent(
                                stock.symbol
                              )}&tf=${activeBasket.timeframe}&baseline=open`
                            )
                          }
                          className={`group -mx-5 cursor-pointer px-5 py-4 transition-colors ${
                            isFocused ? "bg-zinc-50" : "hover:bg-zinc-50/70"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4">
                            {/* Left: Label + Real INR Price */}
                            <div className="min-w-[105px]">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    isPositiveAlpha
                                      ? "bg-emerald-500"
                                      : "bg-rose-500"
                                  }`}
                                />
                                <span className="text-sm font-semibold text-zinc-950">
                                  {stock.label}
                                </span>
                              </div>
                              <p className="mt-0.5 pl-4 font-mono text-xs tabular-nums text-zinc-500">
                                {formatPrice(stock.latest_price, stock.symbol)}
                              </p>
                            </div>

                            {/* Center: Real Normalized Sparkline */}
                            <div className="hidden sm:block">
                              <svg
                                width="92"
                                height="28"
                                viewBox="0 0 92 28"
                                fill="none"
                                className="overflow-visible"
                              >
                                <path
                                  d={sparkPath}
                                  stroke={
                                    isPositiveAlpha ? "#059669" : "#E11D48"
                                  }
                                  strokeWidth="1.75"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </div>

                            {/* Right: Diverging Par Bar + Exact Alpha */}
                            <div className="flex flex-1 items-center justify-end gap-3">
                              <div className="hidden w-28 items-center sm:flex">
                                <div className="flex w-1/2 justify-end pr-0.5">
                                  {!isPositiveAlpha && (
                                    <div
                                      className="h-2 rounded-l-sm bg-rose-500 transition-all duration-300"
                                      style={{ width: `${barPct}%` }}
                                    />
                                  )}
                                </div>
                                <div className="h-4 w-px bg-zinc-300" />
                                <div className="flex w-1/2 justify-start pl-0.5">
                                  {isPositiveAlpha && (
                                    <div
                                      className="h-2 rounded-r-sm bg-emerald-500 transition-all duration-300"
                                      style={{ width: `${barPct}%` }}
                                    />
                                  )}
                                </div>
                              </div>

                              <div className="min-w-[82px] text-right font-mono tabular-nums">
                                <p
                                  className={`text-sm font-semibold ${
                                    isPositiveAlpha
                                      ? "text-emerald-600"
                                      : "text-rose-600"
                                  }`}
                                >
                                  {formatSignedPct(stock.alpha_spread_pct)} α
                                </p>
                                <p className="text-[11px] text-zinc-500">
                                  {formatSignedPct(stock.latest_return_pct)} raw
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-10 text-center text-xs text-zinc-500">
                      Live market feed warming up. Open the terminal to inspect
                      full curves.
                    </div>
                  )}
                </div>

                {/* Live Board Footer Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-950 px-5 py-3 text-xs text-zinc-300">
                  <p className="truncate">
                    {focusedStock ? (
                      <>
                        <span className="font-semibold text-white">
                          {focusedStock.label}
                        </span>{" "}
                        is{" "}
                        {(focusedStock.alpha_spread_pct ?? 0) >= 0 ? (
                          <span className="font-mono text-emerald-400">
                            outperforming{" "}
                            {formatSignedPct(focusedStock.alpha_spread_pct)}
                          </span>
                        ) : (
                          <span className="font-mono text-rose-400">
                            lagging{" "}
                            {formatSignedPct(focusedStock.alpha_spread_pct)}
                          </span>
                        )}{" "}
                        vs{" "}
                        {snapshot?.benchmark.label ??
                          activeBasket.benchmarkLabel}
                      </>
                    ) : (
                      activeBasket.thesis
                    )}
                  </p>
                  <Link
                    href={activeBasket.href}
                    className="shrink-0 font-medium text-white underline decoration-zinc-600 underline-offset-4 transition-colors hover:decoration-white"
                  >
                    Open Full Chart
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Comparison Ledger (No Cards) */}
      <section
        id="baskets"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="flex flex-col justify-between gap-2 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-zinc-500">
              Curated Comparisons
            </p>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-950">
              Jump straight into a comparison
            </h2>
          </div>
          <Link
            href="/compare"
            className="text-sm font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-zinc-950 hover:decoration-zinc-950"
          >
            Build a custom basket
          </Link>
        </div>

        {/* Architectural Hairline Ledger Rows */}
        <div className="border-t border-zinc-300">
          {LIVE_BASKETS.map((basket, index) => (
            <Link
              key={basket.id}
              href={basket.href}
              className="group grid grid-cols-1 items-center gap-3 border-b border-zinc-200 py-5 transition-colors hover:bg-zinc-950 hover:px-4 hover:text-white sm:grid-cols-12 sm:gap-4"
            >
              <div className="flex items-baseline gap-4 sm:col-span-4">
                <span className="font-mono text-xs text-zinc-400 group-hover:text-zinc-500">
                  0{index + 1}
                </span>
                <div>
                  <h3 className="text-base font-semibold tracking-tight text-zinc-950 group-hover:text-white">
                    {basket.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500 group-hover:text-zinc-400">
                    {basket.thesis}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-zinc-700 group-hover:text-zinc-200 sm:col-span-4">
                {basket.tickersDisplay.map((sym, i) => (
                  <span key={sym} className="inline-flex items-center gap-3">
                    <span>{sym}</span>
                    {i < basket.tickersDisplay.length - 1 && (
                      <span className="text-zinc-300 group-hover:text-zinc-700">
                        /
                      </span>
                    )}
                  </span>
                ))}
              </div>

              <div className="flex items-center justify-between gap-4 sm:col-span-4 sm:justify-end">
                <div className="font-mono text-xs text-zinc-500 group-hover:text-zinc-400">
                  vs {basket.benchmarkLabel} · {basket.timeframe}
                </div>
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-950 underline decoration-zinc-300 underline-offset-4 group-hover:text-emerald-400 group-hover:decoration-emerald-400">
                  Launch
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* High-Contrast Institutional Footer */}
      <footer className="border-t border-zinc-900 bg-zinc-950 text-zinc-400">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            {/* Brand Column */}
            <div className="md:col-span-5">
              <div className="flex items-center gap-2.5">
                <ParlineLogo className="h-7 w-7 shrink-0" />
                <span className="text-lg font-semibold tracking-tight text-white">
                  Parline
                </span>
              </div>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-zinc-400">
                Minimalist, zero-login relative-strength terminal for Indian
                equities. Built to separate real stock outperformance from broad
                index movement.
              </p>
              <div className="mt-5 flex items-center gap-2.5 font-mono text-xs">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isLive ? "bg-emerald-500" : "bg-zinc-600"
                  }`}
                />
                <span className="text-zinc-300">
                  {isLive
                    ? "NSE Regular Session Active"
                    : "After-Hours Session Replay Active"}
                </span>
              </div>
            </div>

            {/* Terminal Column */}
            <div className="md:col-span-2">
              <h4 className="font-mono text-xs font-medium uppercase tracking-wider text-zinc-200">
                Terminal
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link
                    href="/compare"
                    className="transition-colors hover:text-white"
                  >
                    Compare Stocks
                  </Link>
                </li>
                <li>
                  <Link
                    href="/compare?benchmark=%5ENSEI&stocks=TCS.NS%2CRELIANCE.NS&tf=1D&baseline=open"
                    className="transition-colors hover:text-white"
                  >
                    Nifty 50 Par
                  </Link>
                </li>
                <li>
                  <Link
                    href="/compare?benchmark=%5EBSESN&stocks=HDFCBANK.NS%2CICICIBANK.NS&tf=1D&baseline=open"
                    className="transition-colors hover:text-white"
                  >
                    Sensex Par
                  </Link>
                </li>
                <li>
                  <Link
                    href="/compare?benchmark=%5ENSEI&stocks=%5ENSEBANK%2C%5ECNXIT%2C%5ECNXAUTO&tf=5D&baseline=open"
                    className="transition-colors hover:text-white"
                  >
                    Sector Rotation
                  </Link>
                </li>
              </ul>
            </div>

            {/* Baskets Column */}
            <div className="md:col-span-2">
              <h4 className="font-mono text-xs font-medium uppercase tracking-wider text-zinc-200">
                Baskets
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm">
                {LIVE_BASKETS.map((b) => (
                  <li key={b.id}>
                    <Link
                      href={b.href}
                      className="transition-colors hover:text-white"
                    >
                      {b.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Data & Feed Spec Column */}
            <div className="md:col-span-3">
              <h4 className="font-mono text-xs font-medium uppercase tracking-wider text-zinc-200">
                Market Data Spec
              </h4>
              <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-zinc-400">
                <li>Exchanges: NSE (.NS) &amp; BSE (.BO)</li>
                <li>Session Window: 09:15 – 15:30 IST (Mon–Fri)</li>
                <li>Baseline: 0.00% Session Open or Prev Close</li>
                <li>Feed: Yahoo Finance v8 · 25s SSE Live / Disk Replay</li>
              </ul>
            </div>
          </div>

          {/* Bottom Legal / Copyright Bar */}
          <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-zinc-800/90 pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center">
            <p>
              Parline · Open-source relative-strength engine. Zero accounts,
              zero tracking.
            </p>
            <p>
              Market figures normalized for informational analysis only. Not
              SEBI-registered investment advice.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}