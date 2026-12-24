"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";

import MarketBackdrop from "@/components/MarketBackdrop";
import { ParlineBrand } from "@/components/ParlineLogo";
import ThemeToggle from "@/components/ThemeToggle";
import { API_BASE_URL, fetchComparison } from "@/lib/api";
import {
  BASKETS_UPDATED_EVENT,
  deleteSavedBasket,
  getBenchmarkLabel,
  loadSavedBaskets,
  saveCustomBasket,
  type SavedBasket,
} from "@/lib/baskets";
import { formatPrice, formatSignedPct, MAX_STOCKS } from "@/lib/format";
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
  isSaved?: boolean;
}

type BasketFilter = "all" | "^NSEI" | "^BSESN" | "saved";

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

const BUILDER_SUGGESTIONS = [
  "RELIANCE",
  "TCS",
  "INFY",
  "HDFCBANK",
  "ICICIBANK",
  "SBIN",
  "TRENT",
  "BHARTIARTL",
];

const TIMEFRAME_OPTIONS: Timeframe[] = ["1D", "5D", "1M"];

function buildSparklinePath(
  values: Array<number | null>,
  width: number,
  height: number
): string {
  const clean = values.filter(
    (v): v is number => v !== null && !Number.isNaN(v)
  );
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

function stripExchangeSuffix(symbol: string): string {
  return symbol.replace(/\.(NS|BO)$/i, "");
}

function buildCompareHref(
  benchmark: string,
  stocks: string[],
  timeframe: Timeframe
): string {
  const params = new URLSearchParams({
    benchmark,
    stocks: stocks.join(","),
    tf: timeframe,
    baseline: "open",
  });
  return `/compare?${params.toString()}`;
}

function toLiveBasket(saved: SavedBasket): LiveBasket {
  const benchmarkLabel = getBenchmarkLabel(saved.benchmark);
  return {
    id: saved.id,
    shortLabel: saved.name,
    title: saved.name,
    benchmark: saved.benchmark,
    benchmarkLabel,
    stocks: saved.stocks,
    tickersDisplay: saved.stocks.map(stripExchangeSuffix),
    timeframe: saved.timeframe,
    thesis: `Saved in this browser · normalized against ${benchmarkLabel}`,
    href: buildCompareHref(saved.benchmark, saved.stocks, saved.timeframe),
    isSaved: true,
  };
}

export default function LandingPage() {
  const router = useRouter();

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [activeBasketId, setActiveBasketId] = useState<string>(
    LIVE_BASKETS[0].id
  );
  const [livePayload, setLivePayload] = useState<ComparisonPayload | null>(
    null
  );
  const [pulseLoading, setPulseLoading] = useState<boolean>(true);
  const [hoveredStock, setHoveredStock] = useState<string | null>(null);
  const [quickSymbol, setQuickSymbol] = useState<string>("");

  // Lower Basket Workbench + Local Storage Baskets State
  const [savedBaskets, setSavedBaskets] = useState<SavedBasket[]>([]);
  const [basketFilter, setBasketFilter] = useState<BasketFilter>("all");
  const [selectedWorkbenchId, setSelectedWorkbenchId] = useState<string>(
    LIVE_BASKETS[0].id
  );
  const [workbenchTimeframe, setWorkbenchTimeframe] = useState<Timeframe>(
    LIVE_BASKETS[0].timeframe
  );
  const [composerOpen, setComposerOpen] = useState<boolean>(false);
  const [customBasketName, setCustomBasketName] = useState<string>("");
  const [customBenchmark, setCustomBenchmark] = useState<string>("^NSEI");
  const [customTimeframe, setCustomTimeframe] = useState<Timeframe>("1D");
  const [customTickers, setCustomTickers] = useState<string[]>([
    "TCS.NS",
    "RELIANCE.NS",
  ]);
  const [customTickerInput, setCustomTickerInput] = useState<string>("");
  const [composerError, setComposerError] = useState<string | null>(null);

  const activeBasket = useMemo(
    () => LIVE_BASKETS.find((b) => b.id === activeBasketId) ?? LIVE_BASKETS[0],
    [activeBasketId]
  );

  const savedAsWorkbenchItems = useMemo(
    () => savedBaskets.map(toLiveBasket),
    [savedBaskets]
  );

  const filteredBaskets = useMemo(() => {
    if (basketFilter === "all") return LIVE_BASKETS;
    if (basketFilter === "saved") return savedAsWorkbenchItems;
    return LIVE_BASKETS.filter((b) => b.benchmark === basketFilter);
  }, [basketFilter, savedAsWorkbenchItems]);

  const selectedWorkbenchBasket = useMemo(() => {
    const inFiltered = filteredBaskets.find(
      (b) => b.id === selectedWorkbenchId
    );
    return inFiltered ?? filteredBaskets[0] ?? null;
  }, [filteredBaskets, selectedWorkbenchId]);

  // Forward legacy /?benchmark=... share URLs directly to /compare
  useEffect(() => {
    const search = window.location.search;
    if (search && search.includes("benchmark=")) {
      router.replace(`/compare${search}`);
    }
  }, [router]);

  // Load & sync browser-saved baskets
  useEffect(() => {
    const sync = () => setSavedBaskets(loadSavedBaskets());
    sync();
    window.addEventListener(BASKETS_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(BASKETS_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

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
    router.push(buildCompareHref("^NSEI", [sym], "1D"));
  };

  const handleSelectWorkbenchBasket = (basket: LiveBasket) => {
    setComposerOpen(false);
    setSelectedWorkbenchId(basket.id);
    setWorkbenchTimeframe(basket.timeframe);
  };

  const handleAddCustomTicker = (rawValue: string) => {
    const normalized = normalizeQuickTicker(rawValue);
    if (!normalized) return;
    setCustomTickers((prev) => {
      if (prev.includes(normalized) || prev.length >= MAX_STOCKS) return prev;
      return [...prev, normalized];
    });
    setCustomTickerInput("");
    setComposerError(null);
  };

  const handleCustomTickerSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleAddCustomTicker(customTickerInput);
  };

  const handleRemoveCustomTicker = (sym: string) => {
    setCustomTickers((prev) => prev.filter((item) => item !== sym));
  };

  const handleSaveCustomBasket = () => {
    if (!customBasketName.trim()) {
      setComposerError("Give your basket a name before saving.");
      return;
    }
    if (customTickers.length === 0) {
      setComposerError("Add at least one NSE/BSE symbol.");
      return;
    }
    const saved = saveCustomBasket({
      name: customBasketName,
      benchmark: customBenchmark,
      stocks: customTickers,
      timeframe: customTimeframe,
      baseline: "open",
    });
    if (!saved) return;

    setSavedBaskets(loadSavedBaskets());
    setCustomBasketName("");
    setComposerError(null);
    setComposerOpen(false);
    setBasketFilter("saved");
    setSelectedWorkbenchId(saved.id);
    setWorkbenchTimeframe(saved.timeframe);
  };

  const handleLaunchCustomBasket = () => {
    if (customTickers.length === 0) {
      router.push("/compare");
      return;
    }
    if (customBasketName.trim()) {
      saveCustomBasket({
        name: customBasketName,
        benchmark: customBenchmark,
        stocks: customTickers,
        timeframe: customTimeframe,
        baseline: "open",
      });
    }
    router.push(
      buildCompareHref(customBenchmark, customTickers, customTimeframe)
    );
  };

  const handleDeleteSaved = (id: string) => {
    const next = deleteSavedBasket(id);
    setSavedBaskets(next);
    if (selectedWorkbenchId === id) {
      setSelectedWorkbenchId(next[0]?.id ?? LIVE_BASKETS[0].id);
    }
  };

  const isLive = health?.market_status === "open";
  const snapshot = livePayload?.snapshot ?? null;

  const maxAbsAlpha = useMemo(() => {
    if (!snapshot) return 1.5;
    const alphas = snapshot.stocks.map((s) =>
      Math.abs(s.alpha_spread_pct ?? 0)
    );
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
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-zinc-950 transition-colors dark:bg-[#09090B] dark:text-zinc-50">
      {/* Top Navigation — Minimal, Zero Redundancy */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-[#FAFAFA]/90 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#09090B]/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="inline-flex items-center">
            <ParlineBrand size="md" />
          </Link>

          <div className="flex items-center gap-3">
            {health && (
              <div className="hidden items-center gap-2 text-xs sm:inline-flex">
                <span className="relative flex h-2 w-2">
                  {isLive && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      isLive
                        ? "bg-emerald-500"
                        : "bg-zinc-400 dark:bg-zinc-600"
                    }`}
                  />
                </span>
                <span className="font-medium text-zinc-800 dark:text-zinc-200">
                  {isLive ? "NSE Live" : "NSE Replay"}
                </span>
                {health.ist_time && (
                  <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {health.ist_time.slice(11)}
                  </span>
                )}
              </div>
            )}

            <ThemeToggle />

            <Link
              href="/compare"
              className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 sm:text-sm"
            >
              Open Terminal
            </Link>
          </div>
        </div>
      </header>

      {/* Interactive Hero Canvas Section */}
      <section className="relative overflow-hidden border-b border-zinc-200/90 dark:border-zinc-800/90">
        <MarketBackdrop />

        <div className="relative z-10 mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left Column: Thesis + Instant Ticker Jump */}
            <div className="lg:col-span-6 lg:pt-3">
              <p className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
                Indian Equity Relative Strength
              </p>

              <h1 className="mt-4 text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-5xl sm:leading-[1.08]">
                Measure real alpha against Nifty 50 and Sensex.
              </h1>

              <p className="mt-5 max-w-lg text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
                A green candle means nothing if the index ran twice as fast.
                Parline rebases any NSE or BSE ticker to a shared{" "}
                <span className="font-mono font-medium text-zinc-950 dark:text-zinc-100">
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
                    className="w-full rounded-lg border border-zinc-300 bg-white/95 px-4 py-3 font-mono text-sm text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-zinc-300"
                  />
                </div>
                <button
                  type="submit"
                  className="shrink-0 rounded-lg bg-zinc-950 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  Compare Now
                </button>
              </form>

              {/* Direct Clickable Ticker Jumps */}
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">
                  Quick check:
                </span>
                {QUICK_TICKER_PICKS.map((ticker) => (
                  <Link
                    key={ticker}
                    href={buildCompareHref("^NSEI", [`${ticker}.NS`], "1D")}
                    className="font-mono font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-emerald-700 hover:decoration-emerald-500 dark:text-zinc-300 dark:decoration-zinc-700 dark:hover:text-emerald-400 dark:hover:decoration-emerald-400"
                  >
                    {ticker}
                  </Link>
                ))}
              </div>

              {/* Secondary Status Note */}
              <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-zinc-200/80 pt-6 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                <span>Zero login</span>
                <span className="text-zinc-300 dark:text-zinc-700">·</span>
                <span>Live 25s SSE during 09:15–15:30 IST</span>
                <span className="text-zinc-300 dark:text-zinc-700">·</span>
                <span>NSE &amp; BSE normalized curves</span>
              </div>
            </div>

            {/* Right Column: Live Interactive Relative-Strength Pulse Board */}
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-xl border border-zinc-900/15 bg-white/95 shadow-[0_14px_40px_-20px_rgba(9,9,11,0.18)] backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-950/95 dark:shadow-[0_18px_50px_-22px_rgba(0,0,0,0.85)]">
                {/* Interactive Basket Tabs */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/80 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/70">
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
                              ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                              : "text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                          }`}
                        >
                          {basket.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  <span className="font-mono text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    {activeBasket.timeframe} · vs {activeBasket.benchmarkLabel}
                  </span>
                </div>

                {/* Benchmark Strip */}
                <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3 text-xs dark:border-zinc-800/80">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      Benchmark Par
                    </span>
                    <span className="font-semibold text-zinc-950 dark:text-zinc-100">
                      {snapshot?.benchmark.label ?? activeBasket.benchmarkLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className="text-zinc-500 dark:text-zinc-400">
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
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {snapshot
                        ? formatSignedPct(snapshot.benchmark.latest_return_pct)
                        : "—"}
                    </span>
                  </div>
                </div>

                {/* Live Interactive Diverging Alpha Rows + Sparklines */}
                <div className="divide-y divide-zinc-100 px-5 dark:divide-zinc-800/80">
                  {pulseLoading && !snapshot ? (
                    <div className="space-y-4 py-7">
                      {[0, 1, 2].map((idx) => (
                        <div
                          key={idx}
                          className="h-12 animate-pulse rounded-md bg-zinc-100 dark:bg-zinc-900"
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
                              buildCompareHref(
                                activeBasket.benchmark,
                                [stock.symbol],
                                activeBasket.timeframe
                              )
                            )
                          }
                          className={`group -mx-5 cursor-pointer px-5 py-4 transition-colors ${
                            isFocused
                              ? "bg-zinc-50 dark:bg-zinc-900/90"
                              : "hover:bg-zinc-50/70 dark:hover:bg-zinc-900/60"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div className="min-w-[105px]">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    isPositiveAlpha
                                      ? "bg-emerald-500"
                                      : "bg-rose-500"
                                  }`}
                                />
                                <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                                  {stock.label}
                                </span>
                              </div>
                              <p className="mt-0.5 pl-4 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                                {formatPrice(stock.latest_price, stock.symbol)}
                              </p>
                            </div>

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
                                    isPositiveAlpha ? "#10B981" : "#F43F5E"
                                  }
                                  strokeWidth="1.75"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </div>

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
                                <div className="h-4 w-px bg-zinc-300 dark:bg-zinc-700" />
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
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }`}
                                >
                                  {formatSignedPct(stock.alpha_spread_pct)} α
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                  {formatSignedPct(stock.latest_return_pct)} raw
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                      Live market feed warming up. Open the terminal to inspect
                      full curves.
                    </div>
                  )}
                </div>

                {/* Live Board Footer Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-950 px-5 py-3 text-xs text-zinc-300 dark:border-zinc-800 dark:bg-zinc-900">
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

      {/* Interactive Basket Workbench with Local Browser Persistence */}
      <section className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 sm:px-6 lg:px-8">
        {/* Workbench Header + Filter Strip */}
        <div className="flex flex-col justify-between gap-4 pb-6 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
              Basket Workbench
            </p>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              Inspect a basket or assemble your own
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Benchmark & Saved Filter Tabs */}
            <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "^NSEI", label: "Nifty 50" },
                  { id: "^BSESN", label: "Sensex" },
                  { id: "saved", label: `Saved (${savedBaskets.length})` },
                ] as Array<{ id: BasketFilter; label: string }>
              ).map((tab) => {
                const active = !composerOpen && basketFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setComposerOpen(false);
                      setBasketFilter(tab.id);
                    }}
                    className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                      active
                        ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                        : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setComposerError(null);
                setComposerOpen((prev) => !prev);
              }}
              className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                composerOpen
                  ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
                  : "border-zinc-900 bg-zinc-950 text-white hover:bg-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-500"
              }`}
            >
              {composerOpen ? "Close Composer" : "+ Custom Basket"}
            </button>
          </div>
        </div>

        {/* Two-Pane Architectural Workbench */}
        <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 lg:grid-cols-12">
          {/* Left Rail: Interactive Basket Directory */}
          <div className="border-b border-zinc-200 dark:border-zinc-800 lg:col-span-5 lg:border-r lg:border-b-0">
            <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-5 py-2.5 font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-900/50 dark:text-zinc-400">
              <span>
                {basketFilter === "saved" ? "Local Saved Baskets" : "Directory"}
              </span>
              <span>
                {basketFilter === "saved"
                  ? `${savedBaskets.length} Stored`
                  : `${filteredBaskets.length} Ready`}
              </span>
            </div>

            {filteredBaskets.length === 0 ? (
              <div className="flex min-h-[280px] flex-col items-start justify-center px-6 py-10">
                <p className="font-mono text-xs uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Browser Storage
                </p>
                <h3 className="mt-2 text-base font-semibold text-zinc-950 dark:text-white">
                  No saved baskets yet
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Name and save your custom NSE/BSE baskets right in this
                  browser—zero account required.
                </p>
                <button
                  type="button"
                  onClick={() => setComposerOpen(true)}
                  className="mt-5 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  Create &amp; Save Basket
                </button>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {filteredBaskets.map((basket, index) => {
                  const isSelected =
                    !composerOpen && selectedWorkbenchBasket?.id === basket.id;
                  return (
                    <div
                      key={basket.id}
                      onClick={() => handleSelectWorkbenchBasket(basket)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectWorkbenchBasket(basket);
                        }
                      }}
                      className={`group relative flex w-full cursor-pointer items-start justify-between gap-3 px-5 py-4 text-left transition-colors ${
                        isSelected
                          ? "bg-zinc-950 text-white dark:bg-zinc-900"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute inset-y-0 left-0 w-1 bg-emerald-500" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span
                            className={`truncate text-sm font-semibold tracking-tight ${
                              isSelected
                                ? "text-white"
                                : "text-zinc-950 dark:text-zinc-100"
                            }`}
                          >
                            {basket.title}
                          </span>
                        </div>
                        <p
                          className={`mt-1 truncate pl-6 font-mono text-xs ${
                            isSelected
                              ? "text-zinc-300"
                              : "text-zinc-500 dark:text-zinc-400"
                          }`}
                        >
                          {basket.tickersDisplay.join(" / ")}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <div className="text-right font-mono text-[11px]">
                          <p
                            className={
                              isSelected
                                ? "text-emerald-400"
                                : "text-zinc-600 dark:text-zinc-400"
                            }
                          >
                            {basket.benchmarkLabel}
                          </p>
                          <p className="text-zinc-400 dark:text-zinc-500">
                            {basket.timeframe}
                          </p>
                        </div>

                        {basket.isSaved && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSaved(basket.id);
                            }}
                            aria-label={`Delete ${basket.title}`}
                            className={`rounded p-1 text-xs transition-colors ${
                              isSelected
                                ? "text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
                                : "text-zinc-400 hover:bg-zinc-200 hover:text-rose-600 dark:hover:bg-zinc-800 dark:hover:text-rose-400"
                            }`}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Stage: Interactive Basket Inspector OR Custom Composer */}
          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
            {composerOpen || !selectedWorkbenchBasket ? (
              /* Custom Basket Composer */
              <div className="flex h-full flex-col justify-between gap-6">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Custom Basket Composer
                    </span>
                    <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {customTickers.length} / {MAX_STOCKS} Instruments
                    </span>
                  </div>

                  <h3 className="mt-2 text-xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                    Name and save a custom comparison
                  </h3>

                  {/* Basket Name Input */}
                  <div className="mt-5">
                    <label
                      htmlFor="custom-basket-name"
                      className="text-xs font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Basket Name (saved locally in this browser)
                    </label>
                    <input
                      id="custom-basket-name"
                      type="text"
                      maxLength={40}
                      value={customBasketName}
                      onChange={(e) => {
                        setCustomBasketName(e.target.value);
                        setComposerError(null);
                      }}
                      placeholder="e.g. Core IT Alpha, PSU Banks, My Watchlist"
                      className="mt-2 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-zinc-300"
                    />
                  </div>

                  {/* Benchmark + Window Row */}
                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Benchmark Par (0.00%)
                      </p>
                      <div className="mt-2 inline-flex w-full rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
                        {[
                          { symbol: "^NSEI", label: "Nifty 50" },
                          { symbol: "^BSESN", label: "Sensex" },
                        ].map((b) => (
                          <button
                            key={b.symbol}
                            type="button"
                            onClick={() => setCustomBenchmark(b.symbol)}
                            className={`flex-1 rounded-md py-1.5 font-medium transition-colors ${
                              customBenchmark === b.symbol
                                ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                                : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                            }`}
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Session Window
                      </p>
                      <div className="mt-2 inline-flex w-full rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900">
                        {TIMEFRAME_OPTIONS.map((tf) => (
                          <button
                            key={tf}
                            type="button"
                            onClick={() => setCustomTimeframe(tf)}
                            className={`flex-1 rounded-md py-1.5 font-medium transition-colors ${
                              customTimeframe === tf
                                ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                                : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                            }`}
                          >
                            {tf}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Add Ticker Form */}
                  <form
                    onSubmit={handleCustomTickerSubmit}
                    className="mt-5 flex gap-2"
                  >
                    <input
                      type="text"
                      value={customTickerInput}
                      onChange={(e) => setCustomTickerInput(e.target.value)}
                      disabled={customTickers.length >= MAX_STOCKS}
                      placeholder={
                        customTickers.length >= MAX_STOCKS
                          ? "Maximum 3 tickers selected"
                          : "Add NSE/BSE symbol (e.g. BAJFINANCE, CESC.BO)"
                      }
                      className="flex-1 rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-xs text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-zinc-300"
                    />
                    <button
                      type="submit"
                      disabled={
                        customTickers.length >= MAX_STOCKS ||
                        !customTickerInput.trim()
                      }
                      className="rounded-lg border border-zinc-200 bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-200 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                    >
                      Add
                    </button>
                  </form>

                  {/* Selected Tickers */}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {customTickers.map((sym) => (
                      <span
                        key={sym}
                        className="inline-flex items-center gap-2 rounded-md border border-zinc-300 bg-zinc-50 px-2.5 py-1 font-mono text-xs font-medium text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      >
                        {stripExchangeSuffix(sym)}
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomTicker(sym)}
                          aria-label={`Remove ${sym}`}
                          className="text-zinc-400 hover:text-rose-500"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    {customTickers.length === 0 && (
                      <span className="text-xs text-zinc-400 dark:text-zinc-500">
                        Pick up to 3 symbols below or type any NSE/BSE ticker.
                      </span>
                    )}
                  </div>

                  {/* Quick-Add Suggestions */}
                  {customTickers.length < MAX_STOCKS && (
                    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                      <span className="text-zinc-400 dark:text-zinc-500">
                        Quick add:
                      </span>
                      {BUILDER_SUGGESTIONS.filter(
                        (s) => !customTickers.includes(`${s}.NS`)
                      )
                        .slice(0, 6)
                        .map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => handleAddCustomTicker(sym)}
                            className="font-mono text-zinc-600 underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:decoration-zinc-700 dark:hover:text-white"
                          >
                            +{sym}
                          </button>
                        ))}
                    </div>
                  )}

                  {composerError && (
                    <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">
                      {composerError}
                    </p>
                  )}
                </div>

                {/* Save & Launch Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-5 dark:border-zinc-800/80">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    Stored privately in your browser (localStorage)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveCustomBasket}
                      className="rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                    >
                      Save Basket
                    </button>
                    <button
                      type="button"
                      onClick={handleLaunchCustomBasket}
                      className="rounded-lg bg-zinc-950 px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                    >
                      {customBasketName.trim()
                        ? "Save & Launch"
                        : "Launch Basket"}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Selected Curated or Saved Basket Inspector */
              <div className="flex h-full flex-col justify-between gap-6">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Benchmark: {selectedWorkbenchBasket.benchmarkLabel} (0.00%
                      Par)
                    </span>

                    <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900">
                      {TIMEFRAME_OPTIONS.map((tf) => (
                        <button
                          key={tf}
                          type="button"
                          onClick={() => setWorkbenchTimeframe(tf)}
                          className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                            workbenchTimeframe === tf
                              ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                              : "text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                          }`}
                        >
                          {tf}
                        </button>
                      ))}
                    </div>
                  </div>

                  <h3 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                    {selectedWorkbenchBasket.title}
                  </h3>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {selectedWorkbenchBasket.thesis}
                  </p>

                  {/* Constituents Breakdown */}
                  <div className="mt-6">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      Constituents (click any ticker to inspect solo)
                    </p>
                    <div className="mt-3 divide-y divide-zinc-100 border-y border-zinc-200 dark:divide-zinc-800/80 dark:border-zinc-800">
                      {selectedWorkbenchBasket.stocks.map((sym, idx) => (
                        <Link
                          key={sym}
                          href={buildCompareHref(
                            selectedWorkbenchBasket.benchmark,
                            [sym],
                            workbenchTimeframe
                          )}
                          className="group flex items-center justify-between py-2.5 text-sm transition-colors hover:text-emerald-600 dark:hover:text-emerald-400"
                        >
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs text-zinc-400 dark:text-zinc-500">
                              0{idx + 1}
                            </span>
                            <span className="font-semibold text-zinc-950 group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                              {selectedWorkbenchBasket.tickersDisplay[idx]}
                            </span>
                            <span className="font-mono text-xs text-zinc-400 dark:text-zinc-500">
                              {sym}
                            </span>
                          </div>
                          <span className="font-mono text-xs text-zinc-500 underline decoration-zinc-300 underline-offset-4 group-hover:text-emerald-600 group-hover:decoration-emerald-500 dark:text-zinc-400 dark:decoration-zinc-700 dark:group-hover:text-emerald-400">
                            Inspect
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomBasketName(
                          selectedWorkbenchBasket.isSaved
                            ? selectedWorkbenchBasket.title
                            : ""
                        );
                        setCustomBenchmark(selectedWorkbenchBasket.benchmark);
                        setCustomTickers(selectedWorkbenchBasket.stocks);
                        setCustomTimeframe(workbenchTimeframe);
                        setComposerError(null);
                        setComposerOpen(true);
                      }}
                      className="text-xs font-medium text-zinc-600 underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:decoration-zinc-700 dark:hover:text-white"
                    >
                      {selectedWorkbenchBasket.isSaved
                        ? "Edit basket"
                        : "Customize & save"}
                    </button>

                    {selectedWorkbenchBasket.isSaved && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteSaved(selectedWorkbenchBasket.id)
                        }
                        className="text-xs font-medium text-rose-600 underline decoration-rose-300 underline-offset-4 transition-colors hover:text-rose-700 dark:text-rose-400 dark:decoration-rose-500/40"
                      >
                        Delete
                      </button>
                    )}
                  </div>

                  <Link
                    href={buildCompareHref(
                      selectedWorkbenchBasket.benchmark,
                      selectedWorkbenchBasket.stocks,
                      workbenchTimeframe
                    )}
                    className="rounded-lg bg-zinc-950 px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 sm:text-sm"
                  >
                    Launch {selectedWorkbenchBasket.title}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* High-Contrast Institutional Footer */}
      <footer className="border-t border-zinc-900 bg-zinc-950 text-zinc-400 dark:border-zinc-800">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            {/* Brand Column */}
            <div className="md:col-span-5">
              <ParlineBrand size="md" forceDark />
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