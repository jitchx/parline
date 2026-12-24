"use client";

import { useMemo } from "react";

import {
  BENCHMARK_COLOR,
  formatIstTooltipTime,
  formatPrice,
  formatSignedPct,
  getStockColor,
} from "@/lib/format";
import type { ParlineSnapshot, SeriesStats, Timeframe } from "@/lib/types";

interface ComparisonMatrixProps {
  snapshot: ParlineSnapshot | null;
  timeframe: Timeframe;
}

interface InflectionEvent {
  id: string;
  symbol: string;
  label: string;
  stockIndex: number;
  timestamp: number;
  kind: "crossed_above" | "crossed_below" | "peak_alpha" | "max_lag";
  headline: string;
  detail: string;
}

function derivePrice(
  anchor: number | null,
  pct: number | null
): number | null {
  if (
    anchor === null ||
    pct === null ||
    Number.isNaN(anchor) ||
    Number.isNaN(pct)
  ) {
    return null;
  }
  return anchor * (1 + pct / 100);
}

function getReturnTextColor(val: number | null): string {
  if (val === null || Math.abs(val) < 0.005) {
    return "text-zinc-700 dark:text-zinc-300";
  }
  return val > 0
    ? "text-emerald-700 dark:text-emerald-400"
    : "text-rose-700 dark:text-rose-400";
}

function getAlphaTextColor(val: number | null): string {
  if (val === null || Math.abs(val) <= 0.15) {
    return "text-zinc-600 dark:text-zinc-400";
  }
  return val > 0
    ? "text-emerald-700 dark:text-emerald-400"
    : "text-rose-700 dark:text-rose-400";
}

function extractInflections(snapshot: ParlineSnapshot): InflectionEvent[] {
  const events: InflectionEvent[] = [];
  const { timestamps, benchmark, stocks } = snapshot;

  if (timestamps.length < 3) return events;

  stocks.forEach((stock: SeriesStats, idx: number) => {
    const count = Math.min(
      timestamps.length,
      benchmark.normalized.length,
      stock.normalized.length
    );

    let lastSide: "above" | "below" | null = null;
    let lastCrossEvent: InflectionEvent | null = null;

    let bestSpread = -Infinity;
    let bestSpreadTime: number | null = null;

    let worstSpread = Infinity;
    let worstSpreadTime: number | null = null;

    for (let i = 0; i < count; i += 1) {
      const sPct = stock.normalized[i];
      const bPct = benchmark.normalized[i];
      if (sPct === null || bPct === null) continue;

      const spread = sPct - bPct;
      const ts = timestamps[i];

      if (spread > bestSpread) {
        bestSpread = spread;
        bestSpreadTime = ts;
      }
      if (spread < worstSpread) {
        worstSpread = spread;
        worstSpreadTime = ts;
      }

      if (spread > 0.12) {
        if (lastSide === "below") {
          lastCrossEvent = {
            id: `${stock.symbol}-cross-up-${ts}`,
            symbol: stock.symbol,
            label: stock.label,
            stockIndex: idx,
            timestamp: ts,
            kind: "crossed_above",
            headline: `${stock.label} broke above ${benchmark.label}`,
            detail: `Flipped into relative outperformance (${formatSignedPct(spread)} α)`,
          };
        }
        lastSide = "above";
      } else if (spread < -0.12) {
        if (lastSide === "above") {
          lastCrossEvent = {
            id: `${stock.symbol}-cross-down-${ts}`,
            symbol: stock.symbol,
            label: stock.label,
            stockIndex: idx,
            timestamp: ts,
            kind: "crossed_below",
            headline: `${stock.label} slipped below ${benchmark.label}`,
            detail: `Lost relative strength vs index (${formatSignedPct(spread)} α)`,
          };
        }
        lastSide = "below";
      }
    }

    if (lastCrossEvent) {
      events.push(lastCrossEvent);
    }

    if (bestSpreadTime !== null && bestSpread > 0.15) {
      events.push({
        id: `${stock.symbol}-peak-${bestSpreadTime}`,
        symbol: stock.symbol,
        label: stock.label,
        stockIndex: idx,
        timestamp: bestSpreadTime,
        kind: "peak_alpha",
        headline: `${stock.label} peak relative lead`,
        detail: `Widest outperformance at ${formatSignedPct(bestSpread)} vs ${benchmark.label}`,
      });
    } else if (worstSpreadTime !== null && worstSpread < -0.15) {
      events.push({
        id: `${stock.symbol}-lag-${worstSpreadTime}`,
        symbol: stock.symbol,
        label: stock.label,
        stockIndex: idx,
        timestamp: worstSpreadTime,
        kind: "max_lag",
        headline: `${stock.label} widest relative lag`,
        detail: `Trailed ${benchmark.label} by ${formatSignedPct(worstSpread)}`,
      });
    }
  });

  return events.sort((a, b) => b.timestamp - a.timestamp).slice(0, 6);
}

export default function ComparisonMatrix({
  snapshot,
  timeframe,
}: ComparisonMatrixProps) {
  const inflections = useMemo(() => {
    if (!snapshot) return [];
    return extractInflections(snapshot);
  }, [snapshot]);

  if (!snapshot) return null;

  const { benchmark, stocks } = snapshot;

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Side-by-Side Comparison Matrix */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 lg:col-span-8">
        <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800/80 sm:px-5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
              Session Breakdown
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Exact INR levels, normalized move, and benchmark alpha
            </p>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            {timeframe} Window
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-100 bg-zinc-50/70 font-medium text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-900/50 dark:text-zinc-400">
                <th className="px-4 py-2.5 sm:px-5">Instrument</th>
                <th className="px-3 py-2.5 text-right">Anchor</th>
                <th className="px-3 py-2.5 text-right">Last</th>
                <th className="px-3 py-2.5 text-right">Move</th>
                <th className="px-3 py-2.5 text-right">Alpha (α)</th>
                <th className="px-4 py-2.5 text-right sm:px-5">
                  Session Low – High
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 font-mono tabular-nums dark:divide-zinc-800/80">
              {/* Benchmark Row */}
              <tr className="bg-zinc-50/40 text-zinc-700 dark:bg-zinc-900/40 dark:text-zinc-300">
                <td className="px-4 py-3 font-sans sm:px-5">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-0.5 w-3.5 shrink-0"
                      style={{ borderTop: `2px dashed ${BENCHMARK_COLOR}` }}
                    />
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {benchmark.label}
                    </span>
                    <span className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400">
                      Bench
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3 text-right text-zinc-500 dark:text-zinc-400">
                  {formatPrice(benchmark.anchor_price, benchmark.symbol)}
                </td>
                <td className="px-3 py-3 text-right font-medium text-zinc-900 dark:text-zinc-100">
                  {formatPrice(benchmark.latest_price, benchmark.symbol)}
                </td>
                <td
                  className={`px-3 py-3 text-right font-medium ${getReturnTextColor(
                    benchmark.latest_return_pct
                  )}`}
                >
                  {formatSignedPct(benchmark.latest_return_pct)}
                </td>
                <td className="px-3 py-3 text-right text-zinc-400 dark:text-zinc-500">
                  0.00%
                </td>
                <td className="px-4 py-3 text-right text-zinc-500 dark:text-zinc-400 sm:px-5">
                  {formatPrice(
                    derivePrice(
                      benchmark.anchor_price,
                      benchmark.session_low_pct
                    ),
                    benchmark.symbol
                  )}{" "}
                  –{" "}
                  {formatPrice(
                    derivePrice(
                      benchmark.anchor_price,
                      benchmark.session_high_pct
                    ),
                    benchmark.symbol
                  )}
                </td>
              </tr>

              {/* Stock Rows */}
              {stocks.map((stock, idx) => {
                const lowPrice = derivePrice(
                  stock.anchor_price,
                  stock.session_low_pct
                );
                const highPrice = derivePrice(
                  stock.anchor_price,
                  stock.session_high_pct
                );

                return (
                  <tr
                    key={stock.symbol}
                    className="transition-colors hover:bg-zinc-50/70 dark:hover:bg-zinc-900/60"
                  >
                    <td className="px-4 py-3 font-sans sm:px-5">
                      <div className="flex items-center gap-2">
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
                        <span className="font-semibold text-zinc-950 dark:text-zinc-100">
                          {stock.label}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right text-zinc-500 dark:text-zinc-400">
                      {formatPrice(stock.anchor_price, stock.symbol)}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-zinc-950 dark:text-zinc-100">
                      {formatPrice(stock.latest_price, stock.symbol)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-medium ${getReturnTextColor(
                        stock.latest_return_pct
                      )}`}
                    >
                      {formatSignedPct(stock.latest_return_pct)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-semibold ${getAlphaTextColor(
                        stock.alpha_spread_pct
                      )}`}
                    >
                      {formatSignedPct(stock.alpha_spread_pct)}
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-500 dark:text-zinc-400 sm:px-5">
                      {formatPrice(lowPrice, stock.symbol)} –{" "}
                      {formatPrice(highPrice, stock.symbol)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right: Key Session Inflections */}
      <div className="flex flex-col rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 lg:col-span-4">
        <div className="border-b border-zinc-100 px-4 py-3 dark:border-zinc-800/80 sm:px-5">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
            Key Inflections
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Crossovers &amp; peak relative spread vs {benchmark.label}
          </p>
        </div>

        <div className="flex-1 divide-y divide-zinc-100 px-4 dark:divide-zinc-800/80 sm:px-5">
          {inflections.length === 0 ? (
            <div className="flex h-full min-h-[140px] items-center justify-center py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Stocks tracked closely in line with {benchmark.label} during this
              window.
            </div>
          ) : (
            inflections.map((ev) => (
              <div key={ev.id} className="flex items-start gap-3 py-3">
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    ev.stockIndex === 0 ? "bg-zinc-950 dark:bg-zinc-50" : ""
                  }`}
                  style={
                    ev.stockIndex === 0
                      ? undefined
                      : { backgroundColor: getStockColor(ev.stockIndex) }
                  }
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {ev.headline}
                    </p>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
                      {formatIstTooltipTime(ev.timestamp, timeframe)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {ev.detail}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}