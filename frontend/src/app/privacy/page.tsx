import type { Metadata } from "next";
import DocPageShell from "@/components/DocPageShell";

export const metadata: Metadata = {
  title: "Privacy Policy — Parline",
  description:
    "Zero-login, zero-tracking privacy architecture for Parline by Axez.",
};

export default function PrivacyPage() {
  return (
    <DocPageShell
      active="privacy"
      eyebrow="Privacy Ledger"
      title="Zero accounts. Zero tracking."
      subtitle="Parline is engineered so you can inspect Indian equities and organize custom baskets without handing over an email address, portfolio login, or behavioral profile."
      updatedAt="December 2026"
    >
      {/* At-a-Glance Privacy Spec Table */}
      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="border-b border-zinc-200 bg-zinc-50/70 px-5 py-2.5 font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
          Data Collection Summary
        </div>
        <dl className="divide-y divide-zinc-100 text-xs dark:divide-zinc-800/80">
          <div className="grid grid-cols-1 gap-1 px-5 py-3.5 sm:grid-cols-3">
            <dt className="font-mono text-zinc-500 dark:text-zinc-400">
              User Accounts
            </dt>
            <dd className="font-medium text-zinc-950 dark:text-zinc-100 sm:col-span-2">
              None — Parline requires no login, email, phone number, or broker
              connection.
            </dd>
          </div>
          <div className="grid grid-cols-1 gap-1 px-5 py-3.5 sm:grid-cols-3">
            <dt className="font-mono text-zinc-500 dark:text-zinc-400">
              Cookies &amp; Trackers
            </dt>
            <dd className="font-medium text-zinc-950 dark:text-zinc-100 sm:col-span-2">
              None — no advertising pixels, cross-site cookies, or behavioral
              analytics scripts.
            </dd>
          </div>
          <div className="grid grid-cols-1 gap-1 px-5 py-3.5 sm:grid-cols-3">
            <dt className="font-mono text-zinc-500 dark:text-zinc-400">
              Browser Storage
            </dt>
            <dd className="font-medium text-zinc-950 dark:text-zinc-100 sm:col-span-2">
              Two local-only keys stored on your device:{" "}
              <span className="font-mono">parline-theme</span> and{" "}
              <span className="font-mono">parline-saved-baskets-v1</span>.
            </dd>
          </div>
          <div className="grid grid-cols-1 gap-1 px-5 py-3.5 sm:grid-cols-3">
            <dt className="font-mono text-zinc-500 dark:text-zinc-400">
              Upstream Proxy
            </dt>
            <dd className="font-medium text-zinc-950 dark:text-zinc-100 sm:col-span-2">
              Market quotes are fetched server-side by the Parline API — your
              browser never calls Yahoo Finance directly.
            </dd>
          </div>
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          01 / What stays strictly on your device
        </h2>
        <p>
          When you toggle Light/Dark theme or save a named custom basket in the
          Basket Workbench, Parline writes that preference exclusively to your
          browser&apos;s <span className="font-mono">localStorage</span>. Your
          custom basket names are never uploaded to a database or associated
          with an identity. Clearing site data in your browser removes all saved
          baskets and preferences immediately.
        </p>
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          02 / What touches the Parline API
        </h2>
        <p>
          To render normalized curves, the frontend requests ticker symbols,
          benchmark IDs, timeframe, and baseline mode from the Parline backend.
          During live sessions and after-hours replay, the backend caches
          anonymized market snapshots (keyed only by ticker combination and
          timeframe) so shared comparisons load fast without redundant upstream
          calls. Standard web server logs (such as IP address and request
          timestamps) may be retained briefly by hosting infrastructure strictly
          for uptime and abuse prevention.
        </p>
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          03 / Shareable URLs
        </h2>
        <p>
          When you use the Share button in the terminal, Parline copies the
          current URL containing the benchmark, ticker symbols, timeframe, and
          baseline in query parameters. No personal data or saved basket names
          are embedded in shared links.
        </p>
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          04 / Open-Source Verification
        </h2>
        <p>
          Parline is built by{" "}
          <a
            href="https://axez.in"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-zinc-950 underline decoration-zinc-300 underline-offset-4 hover:decoration-zinc-950 dark:text-white dark:decoration-zinc-700 dark:hover:decoration-white"
          >
            Axez
          </a>{" "}
          with its full frontend and backend source available publicly on{" "}
          <a
            href="https://github.com/jitchx/parline"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-zinc-950 underline decoration-zinc-300 underline-offset-4 hover:decoration-zinc-950 dark:text-white dark:decoration-zinc-700 dark:hover:decoration-white"
          >
            GitHub
          </a>
          . You can audit every network call and storage key directly in the
          repository or self-host your own instance.
        </p>
      </section>
    </DocPageShell>
  );
}