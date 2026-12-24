"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ComparisonCards from "@/components/ComparisonCards";
import ComparisonMatrix from "@/components/ComparisonMatrix";
import ParlineChart from "@/components/ParlineChart";
import { ParlineBrand } from "@/components/ParlineLogo";
import ThemeToggle from "@/components/ThemeToggle";
import TickerSearch from "@/components/TickerSearch";
import {
  fetchCatalog,
  fetchComparison,
  subscribeToComparisonStream,
} from "@/lib/api";
import {
  BASKETS_UPDATED_EVENT,
  deleteSavedBasket,
  getBenchmarkLabel,
  loadSavedBaskets,
  saveCustomBasket,
  type SavedBasket,
} from "@/lib/baskets";
import { MAX_STOCKS } from "@/lib/format";
import type {
  BaselineMode,
  CatalogResponse,
  ComparisonPayload,
  ComparisonPreset,
  Instrument,
  Timeframe,
} from "@/lib/types";

const DEFAULT_BENCHMARK = "^NSEI";
const DEFAULT_STOCKS = ["TCS.NS", "RELIANCE.NS"];
const DEFAULT_TIMEFRAME: Timeframe = "1D";
const DEFAULT_BASELINE: BaselineMode = "open";

const FALLBACK_BENCHMARKS: Instrument[] = [
  {
    symbol: "^NSEI",
    label: "Nifty 50",
    name: "NIFTY 50 Index",
    sector: "Index",
  },
  {
    symbol: "^BSESN",
    label: "Sensex",
    name: "S&P BSE Sensex",
    sector: "Index",
  },
];

const TIMEFRAMES: Timeframe[] = ["1D", "5D", "1M"];

const BASELINES: Array<{ value: BaselineMode; label: string }> = [
  { value: "open", label: "Session Open" },
  { value: "prev_close", label: "Prev Close" },
];

function isValidTimeframe(val: string | null): val is Timeframe {
  return val === "1D" || val === "5D" || val === "1M";
}

function isValidBaseline(val: string | null): val is BaselineMode {
  return val === "open" || val === "prev_close";
}

function stripSuffix(symbol: string): string {
  return symbol.replace(/\.(NS|BO)$/i, "");
}

export default function ParlineDashboard() {
  const [initialized, setInitialized] = useState(false);

  const [benchmark, setBenchmark] = useState<string>(DEFAULT_BENCHMARK);
  const [stocks, setStocks] = useState<string[]>(DEFAULT_STOCKS);
  const [timeframe, setTimeframe] = useState<Timeframe>(DEFAULT_TIMEFRAME);
  const [baseline, setBaseline] = useState<BaselineMode>(DEFAULT_BASELINE);

  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [payload, setPayload] = useState<ComparisonPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState<number>(0);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // Local browser saved baskets state
  const [savedBaskets, setSavedBaskets] = useState<SavedBasket[]>([]);
  const [saveDrawerOpen, setSaveDrawerOpen] = useState<boolean>(false);
  const [basketNameInput, setBasketNameInput] = useState<string>("");
  const [justSavedName, setJustSavedName] = useState<string | null>(null);

  // 1. Hydrate initial query parameters from URL once on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    const urlBench = params.get("benchmark")?.trim().toUpperCase();
    if (urlBench) {
      setBenchmark(urlBench);
    }

    const urlStocks = params.get("stocks");
    if (urlStocks !== null) {
      const parsed = Array.from(
        new Set(
          urlStocks
            .split(",")
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean)
        )
      ).slice(0, MAX_STOCKS);
      setStocks(parsed);
    }

    const urlTf = params.get("tf")?.trim().toUpperCase() ?? null;
    if (isValidTimeframe(urlTf)) {
      setTimeframe(urlTf);
    }

    const urlBaseline = params.get("baseline")?.trim().toLowerCase() ?? null;
    if (isValidBaseline(urlBaseline)) {
      setBaseline(urlBaseline);
    }

    setInitialized(true);
  }, []);

  // Sync browser-saved baskets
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

  // 2. Keep shareable URL query parameters in sync with active controls
  useEffect(() => {
    if (!initialized) return;

    const params = new URLSearchParams();
    params.set("benchmark", benchmark);
    params.set("stocks", stocks.join(","));
    params.set("tf", timeframe);
    params.set("baseline", baseline);

    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, "", nextUrl);
  }, [initialized, benchmark, stocks, timeframe, baseline]);

  // 3. Load bundled catalog (benchmarks, presets, searchable NSE instruments)
  useEffect(() => {
    const controller = new AbortController();

    fetchCatalog(controller.signal)
      .then((data) => setCatalog(data))
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
      });

    return () => controller.abort();
  }, []);

  // 4. Fetch comparison data (SSE stream for 1D, REST snapshot for 5D/1M)
  useEffect(() => {
    if (!initialized) return;

    const query = { benchmark, stocks, timeframe, baseline };
    setLoading(true);
    setError(null);

    if (timeframe === "1D") {
      const unsubscribe = subscribeToComparisonStream(query, {
        onSnapshot: (incoming) => {
          setPayload(incoming);
          setLoading(false);
          setError(null);
        },
        onDone: () => {
          setLoading(false);
        },
        onError: (message) => {
          setError(message);
          setLoading(false);
        },
      });

      return () => unsubscribe();
    }

    const controller = new AbortController();
    fetchComparison(query, controller.signal)
      .then((incoming) => {
        setPayload(incoming);
        setLoading(false);
        setError(null);
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load market comparison."
        );
        setLoading(false);
      });

    return () => controller.abort();
  }, [initialized, benchmark, stocks, timeframe, baseline, refreshNonce]);

  const benchmarks = useMemo(
    () => catalog?.benchmarks ?? FALLBACK_BENCHMARKS,
    [catalog]
  );

  const presets = useMemo(() => catalog?.presets ?? [], [catalog]);
  const instruments = useMemo(() => catalog?.instruments ?? [], [catalog]);

  const activePresetId = useMemo(() => {
    const normalizedCurrent = stocks.map((s) => s.toUpperCase()).join(",");
    const match = presets.find(
      (preset) =>
        preset.benchmark.toUpperCase() === benchmark.toUpperCase() &&
        preset.stocks.map((s) => s.toUpperCase()).join(",") === normalizedCurrent
    );
    return match?.id ?? null;
  }, [presets, benchmark, stocks]);

  const activeSavedBasket = useMemo(() => {
    const normalizedCurrent = [...stocks]
      .map((s) => s.toUpperCase())
      .sort()
      .join(",");
    return (
      savedBaskets.find(
        (b) =>
          b.benchmark.toUpperCase() === benchmark.toUpperCase() &&
          [...b.stocks]
            .map((s) => s.toUpperCase())
            .sort()
            .join(",") === normalizedCurrent
      ) ?? null
    );
  }, [savedBaskets, benchmark, stocks]);

  useEffect(() => {
    if (activeSavedBasket) {
      setSaveDrawerOpen(false);
    }
  }, [activeSavedBasket]);

  const handleBenchmarkChange = useCallback((nextBench: string) => {
    const upper = nextBench.toUpperCase();
    setBenchmark(upper);
    setStocks((prev) => prev.filter((sym) => sym.toUpperCase() !== upper));
  }, []);

  const handleAddStock = useCallback((symbol: string) => {
    const upper = symbol.toUpperCase();
    setStocks((prev) => {
      if (prev.includes(upper) || prev.length >= MAX_STOCKS) return prev;
      return [...prev, upper];
    });
  }, []);

  const handleRemoveStock = useCallback((symbol: string) => {
    const upper = symbol.toUpperCase();
    setStocks((prev) => prev.filter((sym) => sym !== upper));
  }, []);

  const handleSelectPreset = useCallback((preset: ComparisonPreset) => {
    setBenchmark(preset.benchmark.toUpperCase());
    setStocks(preset.stocks.map((s) => s.toUpperCase()).slice(0, MAX_STOCKS));
  }, []);

  const handleSelectSavedBasket = useCallback((basket: SavedBasket) => {
    setBenchmark(basket.benchmark.toUpperCase());
    setStocks(basket.stocks.map((s) => s.toUpperCase()).slice(0, MAX_STOCKS));
    setTimeframe(basket.timeframe);
    setBaseline(basket.baseline);
  }, []);

  const handleDeleteSavedBasket = useCallback((id: string) => {
    setSavedBaskets(deleteSavedBasket(id));
  }, []);

  const handleSaveCurrentBasket = (e: FormEvent) => {
    e.preventDefault();
    const saved = saveCustomBasket({
      name: basketNameInput,
      benchmark,
      stocks,
      timeframe,
      baseline,
    });
    if (!saved) return;

    setSavedBaskets(loadSavedBaskets());
    setBasketNameInput("");
    setSaveDrawerOpen(false);
    setJustSavedName(saved.name);
    setTimeout(() => setJustSavedName(null), 2200);
  };

  const handleCopyShareLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard unavailable in insecure context
    }
  }, []);

  const meta = payload?.meta ?? null;
  const isLive = meta?.mode === "live";

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950 transition-colors dark:bg-[#09090B] dark:text-zinc-50">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        {/* Top Header Bar */}
        <header className="flex flex-col gap-3 border-b border-zinc-200/90 pb-5 dark:border-zinc-800/90 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              href="/"
              aria-label="Parline Home"
              className="inline-flex items-center transition-opacity hover:opacity-80"
            >
              <ParlineBrand size="md" />
            </Link>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              See whether a stock is beating or lagging the broader Indian
              market at a glance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Market Status Pill */}
            <div className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
              <span className="relative flex h-2 w-2">
                {isLive && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    isLive
                      ? "bg-emerald-500"
                      : meta?.stale
                        ? "bg-amber-500"
                        : "bg-zinc-400 dark:bg-zinc-600"
                  }`}
                />
              </span>
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                {meta
                  ? isLive
                    ? "Live · Market Open"
                    : meta.stale
                      ? "Cached Replay · Stale"
                      : "Replay · Market Closed"
                  : "Connecting..."}
              </span>
              {meta?.last_updated_ist && (
                <span className="hidden border-l border-zinc-200 pl-2 font-mono text-[11px] tabular-nums text-zinc-500 dark:border-zinc-800 dark:text-zinc-400 md:inline">
                  {meta.last_updated_ist}
                </span>
              )}
            </div>

            <ThemeToggle />

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => setRefreshNonce((n) => n + 1)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
            >
              <svg
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M16.5 10a6.5 6.5 0 1 1-1.6-4.25" />
                <path d="M16.5 3.5v3.25h-3.25" />
              </svg>
              Refresh
            </button>

            {/* Save Custom Basket Button — hidden when already saved */}
            {stocks.length > 0 && !activeSavedBasket && (
              <button
                type="button"
                onClick={() => setSaveDrawerOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  saveDrawerOpen
                    ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
                    : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
                }`}
              >
                Save Basket
              </button>
            )}

            {/* Shareable Link Button */}
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-900 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:border-white dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {copiedLink ? "Link copied" : "Share"}
            </button>
          </div>
        </header>

        {/* Inline Save Named Basket Bar */}
        {saveDrawerOpen && stocks.length > 0 && !activeSavedBasket && (
          <form
            onSubmit={handleSaveCurrentBasket}
            className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
              <input
                type="text"
                autoFocus
                maxLength={40}
                value={basketNameInput}
                onChange={(e) => setBasketNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setSaveDrawerOpen(false);
                }}
                placeholder="Name this basket (e.g. Core IT, Midcap Momentum)..."
                className="w-full max-w-sm rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-400 dark:focus:bg-zinc-900"
              />
              <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {stocks.map(stripSuffix).join(" / ")} · vs{" "}
                {getBenchmarkLabel(benchmark)} · {timeframe}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSaveDrawerOpen(false)}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!basketNameInput.trim()}
                className="rounded-lg bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-40 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                Save to Browser
              </button>
            </div>
          </form>
        )}

        {/* Controls Section */}
        <section className="space-y-3">
          {/* Row 1: Benchmark, Timeframe, and Baseline Segmented Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Benchmark Switcher */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Benchmark
              </span>
              <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
                {benchmarks.map((item) => {
                  const active =
                    item.symbol.toUpperCase() === benchmark.toUpperCase();
                  return (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => handleBenchmarkChange(item.symbol)}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                          : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Controls: Baseline + Timeframe */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Baseline Mode */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Zero at
                </span>
                <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
                  {BASELINES.map((item) => {
                    const active = baseline === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setBaseline(item.value)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                            : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                        }`}
                      >
                        {item.value === "open" && timeframe !== "1D"
                          ? "Period Start"
                          : item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Timeframe Switcher */}
              <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
                {TIMEFRAMES.map((tf) => {
                  const active = timeframe === tf;
                  return (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTimeframe(tf)}
                      className={`rounded-md px-3 py-1 font-mono text-xs font-medium transition-colors ${
                        active
                          ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                          : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                      }`}
                    >
                      {tf}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 2: Ticker Search Input + Selected Pills */}
          <TickerSearch
            benchmark={benchmark}
            selectedStocks={stocks}
            instruments={instruments}
            onAddStock={handleAddStock}
            onRemoveStock={handleRemoveStock}
          />

          {/* Row 3: One-Click Sector & Heavyweight Presets */}
          {presets.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Presets
              </span>
              {presets.map((preset) => {
                const isActive = preset.id === activePresetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.description}
                    onClick={() => handleSelectPreset(preset)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      isActive
                        ? "border-zinc-900 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                        : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Row 4: Browser-Saved Custom Baskets */}
          {savedBaskets.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Saved
              </span>
              {savedBaskets.map((basket) => {
                const isActive = basket.id === activeSavedBasket?.id;
                return (
                  <div
                    key={basket.id}
                    className={`inline-flex items-center overflow-hidden rounded-lg border text-xs font-medium transition-colors ${
                      isActive
                        ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
                        : "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSavedBasket(basket)}
                      title={`${basket.stocks.map(stripSuffix).join(", ")} vs ${getBenchmarkLabel(basket.benchmark)} (${basket.timeframe})`}
                      className="px-2.5 py-1 transition-colors hover:opacity-80"
                    >
                      {basket.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedBasket(basket.id)}
                      aria-label={`Delete saved basket ${basket.name}`}
                      className={`border-l px-1.5 py-1 text-[11px] transition-colors ${
                        isActive
                          ? "border-emerald-500/60 hover:bg-emerald-700 dark:border-emerald-600/40 dark:hover:bg-emerald-400"
                          : "border-zinc-200 text-zinc-400 hover:bg-zinc-100 hover:text-rose-600 dark:border-zinc-800 dark:text-zinc-500 dark:hover:bg-zinc-900 dark:hover:text-rose-400"
                      }`}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Error Alert */}
        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => setRefreshNonce((n) => n + 1)}
              className="rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-medium text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900"
            >
              Retry
            </button>
          </div>
        )}

        {/* Interactive Normalized Chart */}
        <ParlineChart
          snapshot={payload?.snapshot ?? null}
          timeframe={timeframe}
          loading={loading}
        />

        {/* Plain-English Readout & Scorecards */}
        <ComparisonCards
          snapshot={payload?.snapshot ?? null}
          loading={loading}
        />

        {/* Side-by-Side INR Breakdown & Session Inflections */}
        <ComparisonMatrix
          snapshot={payload?.snapshot ?? null}
          timeframe={timeframe}
        />

        {/* Minimal Footer */}
        <footer className="flex flex-col items-start justify-between gap-2 border-t border-zinc-200/80 pt-4 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400 sm:flex-row sm:items-center">
          <p>
            Parline · Open-source relative-strength engine for Indian equities.
          </p>
          <p>
            Normalized % comparison via Yahoo Finance (IST 09:15–15:30). For
            informational use only.
          </p>
        </footer>
      </div>
    </div>
  );
}