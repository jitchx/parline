import type { Metadata } from "next";
import DocPageShell from "@/components/DocPageShell";

export const metadata: Metadata = {
  title: "Terms & Market Disclaimer — Parline",
  description:
    "Terms of use, data accuracy caveats, and Indian equity market disclaimer for Parline.",
};

export default function TermsPage() {
  return (
    <DocPageShell
      active="terms"
      eyebrow="Terms & Disclaimer"
      title="Terms of use & market disclaimer"
      subtitle="Clear terms governing the use of Parline's relative-strength terminal, market data feeds, and open-source software."
      updatedAt="December 2026"
    >
      {/* Prominent Non-Advisory Notice */}
      <section className="rounded-xl border border-zinc-900 bg-zinc-950 p-5 text-zinc-200 dark:border-zinc-700 dark:bg-zinc-900">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-400">
          Important Regulatory Notice
        </p>
        <p className="mt-2 text-sm leading-relaxed text-zinc-100">
          Parline and Axez are <strong>not</strong> SEBI-registered investment
          advisers, research analysts, or stockbrokers. Nothing displayed on
          this site—including alpha spreads, decoupling labels, plain-English
          readouts, or curated baskets—constitutes financial, investment,
          trading, or tax advice, or a solicitation to buy or sell any security.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          01 / Informational Purpose Only
        </h2>
        <p>
          Parline is an analytical visualization instrument designed solely for
          educational and informational comparison of historical and intraday
          price performance. You are solely responsible for your own investment
          decisions and should verify live execution prices through your
          brokerage platform or official exchange feeds (NSE / BSE) before
          placing any trade.
        </p>
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          02 / Data Accuracy, Delays &amp; Replay Mode
        </h2>
        <p>
          Market quotes are retrieved from third-party public endpoints (Yahoo
          Finance v8) and normalized by Parline&apos;s computation engine.
          Because upstream feeds can experience rate limits, intraday latency,
          missing 1-minute candles, unadjusted corporate actions (splits,
          bonuses, dividends), or holiday schedule gaps, Parline makes no
          guarantee regarding the completeness, timeliness, or accuracy of any
          displayed figure. Outside regular IST trading hours (09:15–15:30 IST),
          the terminal operates in Replay Mode using cached session snapshots.
        </p>
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          03 / Acceptable Use
        </h2>
        <p>
          Parline is provided free of login walls for interactive human use. Do
          not deploy automated scrapers, high-frequency polling scripts, or
          denial-of-service traffic against the public API endpoints. If you
          need programmatic access or custom polling intervals, clone and
          self-host the open-source repository.
        </p>
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          04 / &ldquo;As-Is&rdquo; Software &amp; Limitation of Liability
        </h2>
        <p>
          This software and hosted service are provided &ldquo;as is&rdquo;
          without warranty of any kind, express or implied. To the fullest
          extent permitted by applicable law, Axez and Parline&apos;s
          contributors shall not be liable for any direct, indirect, incidental,
          or financial losses arising from reliance on data, charts, outages, or
          computational errors on this platform.
        </p>
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <h2 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          05 / Intellectual Property &amp; Source Code
        </h2>
        <p>
          Parline&apos;s source code is published openly at{" "}
          <a
            href="https://github.com/jitchx/parline"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-zinc-950 underline decoration-zinc-300 underline-offset-4 hover:decoration-zinc-950 dark:text-white dark:decoration-zinc-700 dark:hover:decoration-white"
          >
            github.com/jitchx/parline
          </a>
          . Index and exchange names (such as Nifty 50, Sensex, NSE, and BSE)
          are trademarks of their respective owners and are used strictly for
          factual market identification.
        </p>
      </section>
    </DocPageShell>
  );
}