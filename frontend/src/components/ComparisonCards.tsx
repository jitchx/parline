"use client";

import {
  BENCHMARK_COLOR,
  formatPrice,
  formatSignedPct,
  getStockColor,
} from "@/lib/format";
import type { ParlineSnapshot, SeriesStats } from "@/lib/types";

interface ComparisonCardsProps {
  snapshot: ParlineSnapshot | null;
  loading?: boolean;
}

function getReturnColorClass(value: number | null): string {
  if (value === null || Math.abs(value) < 0.005) {
    return "text-zinc-700 dark:text-zinc-300";
  }
  return value > 0
    ? "text-emerald-700 dark:text-emerald-400"
    : "text-rose-700 dark:text-rose-400";
}

function getAlphaThemeClasses(alpha: number | null) {
  if (alpha !== null && alpha > 0.15) {
    return {
      badge:
        "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
      value: "text-emerald-700 dark:text-emerald-400",
    };
  }
  if (alpha !== null && alpha < -0.15) {
    return {
      badge:
        "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300",
      value: "text-rose-700 dark:text-rose-400",
    };
  }
  return {
    badge:
      "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300",
    value: "text-zinc-600 dark:text-zinc-400",
  };
}

function DecouplingTag({ state }: { state: SeriesStats["decoupling"] }) {
  if (state === "bullish_decoupling") {
    return (
      <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
        Bullish decoupling
      </span>
    );
  }
  if (state === "bearish_decoupling") {
    return (
      <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
        Bearish decoupling
      </span>
    );
  }
  return null;
}

export default function ComparisonCards({
  snapshot,
  loading = false,
}: ComparisonCardsProps) {
  if (loading && !snapshot) {
    return (
      <section className="space-y-4">
        <div className="h-14 animate-pulse rounded-xl border border-zinc-200 bg-zinc-100/70 dark:border-zinc-800 dark:bg-zinc-900/70" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-36 animate-pulse rounded-xl border border-zinc-200 bg-zinc-100/60 dark:border-zinc-800 dark:bg-zinc-900/60"
            />
          ))}
        </div>
      </section>
    );
  }

  if (!snapshot) return null;

  const { benchmark, stocks, takeaway } = snapshot;

  return (
    <section className="space-y-4">
      {/* Plain-English Takeaway Callout */}
      <div className="flex flex-col gap-1.5 rounded-xl border border-zinc-200 bg-zinc-950 px-4 py-3.5 text-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-start gap-2.5 sm:items-center">
          <span className="mt-0.5 shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-zinc-300 sm:mt-0">
            Readout
          </span>
          <p className="text-sm leading-relaxed text-zinc-100">{takeaway}</p>
        </div>
      </div>

      {/* Benchmark + Stock Scorecards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Benchmark Reference Card */}
        <article className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-0.5 w-3.5 shrink-0"
                  style={{ borderTop: `2px dashed ${BENCHMARK_COLOR}` }}
                />
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {benchmark.label}
                </h3>
              </div>
              <span className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400">
                Benchmark
              </span>
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="font-mono text-xl font-semibold tabular-nums text-zinc-950 dark:text-white">
                {formatSignedPct(benchmark.latest_return_pct)}
              </span>
              <span className="font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                {formatPrice(benchmark.latest_price, benchmark.symbol)}
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-zinc-200/80 pt-2.5 font-mono text-[11px] tabular-nums text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <span>Low {formatSignedPct(benchmark.session_low_pct)}</span>
            <span>High {formatSignedPct(benchmark.session_high_pct)}</span>
          </div>
        </article>

        {/* Individual Comparison Stock Cards */}
        {stocks.map((stock, idx) => {
          const alphaStyle = getAlphaThemeClasses(stock.alpha_spread_pct);

          return (
            <article
              key={stock.symbol}
              className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        idx === 0 ? "bg-zinc-950 dark:bg-zinc-50" : ""
                      }`}
                      style={
                        idx === 0
                          ? undefined
                          : { backgroundColor: getStockColor(idx) }
                      }
                    />
                    <h3 className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                      {stock.label}
                    </h3>
                  </div>
                  <DecouplingTag state={stock.decoupling} />
                </div>

                {/* Primary Return + Price */}
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span
                    className={`font-mono text-xl font-semibold tabular-nums ${getReturnColorClass(
                      stock.latest_return_pct
                    )}`}
                  >
                    {formatSignedPct(stock.latest_return_pct)}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                    {formatPrice(stock.latest_price, stock.symbol)}
                  </span>
                </div>

                {/* Plain-English Relative Strength Badge */}
                <div className="mt-2.5">
                  <span
                    className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${alphaStyle.badge}`}
                  >
                    {stock.plain_badge}
                  </span>
                </div>
              </div>

              {/* Footer: Session Range & Alpha Spread */}
              <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-2.5 font-mono text-[11px] tabular-nums text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                <span>
                  Range {formatSignedPct(stock.session_low_pct)} /{" "}
                  {formatSignedPct(stock.session_high_pct)}
                </span>
                <span className={`font-medium ${alphaStyle.value}`}>
                  α {formatSignedPct(stock.alpha_spread_pct)}
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}