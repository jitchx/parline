import type { Metadata } from "next";
import DocPageShell from "@/components/DocPageShell";

export const metadata: Metadata = {
  title: "Methodology — Parline",
  description:
    "How Parline normalizes NSE/BSE equities to 0.00%, computes alpha spread, detects decoupling, and aligns session timelines.",
};

export default function MethodologyPage() {
  return (
    <DocPageShell
      active="methodology"
      eyebrow="Engine Specification"
      title="How Parline measures relative strength"
      subtitle="Every curve, alpha badge, and decoupling signal on Parline is derived deterministically from normalized price series with zero black-box scoring."
      updatedAt="December 2026"
    >
      {/* 01: Normalization */}
      <section className="space-y-3">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          01 / 0.00% Par Normalization
        </h2>
        <p>
          Absolute rupee moves hide relative performance: a stock rising +0.80%
          while Nifty 50 rallies +1.60% is actually underperforming the market.
          Parline rebases both the benchmark and up to 3 comparison instruments
          to a shared <span className="font-mono font-medium text-zinc-950 dark:text-zinc-100">0.00%</span>{" "}
          starting anchor:
        </p>
        <div className="rounded-lg border border-zinc-200 bg-white px-4 py-3 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
          R(t) = ((P(t) − P_anchor) / P_anchor) × 100
        </div>
        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <p className="font-mono text-xs font-semibold text-zinc-950 dark:text-white">
              Session Open (default)
            </p>
            <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400">
              Anchors every series to its first valid trade in the selected
              window (09:15 IST for 1D, or period start for 5D/1M). Isolates
              pure intraday or window momentum without overnight gaps.
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <p className="font-mono text-xs font-semibold text-zinc-950 dark:text-white">
              Previous Close
            </p>
            <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400">
              Anchors each instrument to the prior official session close.
              Includes gap-ups and gap-downs in the relative race. Falls back to
              Session Open if upstream previous close is absent.
            </p>
          </div>
        </div>
      </section>

      {/* 02: Alpha Spread & Par Band */}
      <section className="space-y-3 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          02 / Alpha Spread (α) &amp; Par Band
        </h2>
        <p>
          At every timestamp, relative outperformance is computed as the
          arithmetic spread between the stock&apos;s normalized return and the
          benchmark&apos;s normalized return:
        </p>
        <div className="rounded-lg border border-zinc-200 bg-white px-4 py-3 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
          α(t) = R_stock(t) − R_benchmark(t)
        </div>
        <p>
          To keep minor tick jitter from flipping status labels every minute,
          Parline applies a{" "}
          <span className="font-mono font-medium text-zinc-950 dark:text-zinc-100">
            ±0.15%
          </span>{" "}
          par band: spreads within that band read as{" "}
          <strong className="font-medium text-zinc-950 dark:text-zinc-100">
            At par
          </strong>
          ; spreads above +0.15% classify as{" "}
          <strong className="font-medium text-emerald-700 dark:text-emerald-400">
            Beating
          </strong>
          ; spreads below −0.15% classify as{" "}
          <strong className="font-medium text-rose-700 dark:text-rose-400">
            Lagging
          </strong>
          .
        </p>
      </section>

      {/* 03: Decoupling & Inflections */}
      <section className="space-y-3 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          03 / Decoupling &amp; Crossover Detection
        </h2>
        <p>
          Decoupling highlights moments when a stock moves decisively opposite
          to the broader market rather than riding beta:
        </p>
        <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50/70 font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                <th className="px-4 py-2.5">Signal</th>
                <th className="px-4 py-2.5">Stock Condition</th>
                <th className="px-4 py-2.5">Benchmark Condition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 font-mono dark:divide-zinc-800/80">
              <tr>
                <td className="px-4 py-3 font-sans font-medium text-emerald-700 dark:text-emerald-400">
                  Bullish decoupling
                </td>
                <td className="px-4 py-3">≥ +0.35%</td>
                <td className="px-4 py-3">≤ −0.15%</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-sans font-medium text-rose-700 dark:text-rose-400">
                  Bearish decoupling
                </td>
                <td className="px-4 py-3">≤ −0.35%</td>
                <td className="px-4 py-3">≥ +0.15%</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Key Inflections in the terminal track the latest benchmark crossover
          using a ±0.12% hysteresis filter alongside each stock&apos;s peak lead
          or widest lag.
        </p>
      </section>

      {/* 04: Timeline Alignment & Data Cadence */}
      <section className="space-y-3 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          04 / Grid Alignment &amp; Feed Architecture
        </h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="font-medium text-zinc-950 dark:text-zinc-100">
              Benchmark-anchored timeline:
            </strong>{" "}
            Every stock aligns onto the benchmark&apos;s exact Unix timestamps
            in linear time. Internal missing bars forward-fill from the last
            valid trade; leading gaps before a stock&apos;s first trade stay{" "}
            <span className="font-mono">null</span> so pre-trade prices are
            never fabricated.
          </li>
          <li>
            <strong className="font-medium text-zinc-950 dark:text-zinc-100">
              Live SSE &amp; After-Hours Replay:
            </strong>{" "}
            During regular NSE/BSE hours (09:15–15:30 IST, Mon–Fri), 1D charts
            stream over Server-Sent Events every 25 seconds with single-flight
            backend caching. Outside market hours, Parline serves complete
            scrubbable replay snapshots from disk cache (or falls back to the
            latest IST session from 5-day 5-minute bars if upstream 1-minute
            data is empty).
          </li>
          <li>
            <strong className="font-medium text-zinc-950 dark:text-zinc-100">
              Timeframe granularity:
            </strong>{" "}
            <span className="font-mono">1D</span> uses 1-minute bars,{" "}
            <span className="font-mono">5D</span> uses 5-minute bars, and{" "}
            <span className="font-mono">1M</span> uses 15-minute bars sourced
            via Yahoo Finance v8 chart endpoints.
          </li>
        </ul>
      </section>
    </DocPageShell>
  );
}