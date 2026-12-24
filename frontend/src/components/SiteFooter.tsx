import Link from "next/link";
import { ParlineBrand } from "@/components/ParlineLogo";

interface SiteFooterProps {
  isLive?: boolean | null;
}

const INDEX_LINKS = [
  {
    num: "01",
    label: "Open Terminal",
    meta: "/compare",
    href: "/compare",
    external: false,
  },
  {
    num: "02",
    label: "Methodology & Engine",
    meta: "/methodology",
    href: "/methodology",
    external: false,
  },
  {
    num: "03",
    label: "Source Code",
    meta: "github.com/jitchx/parline",
    href: "https://github.com/jitchx/parline",
    external: true,
  },
  {
    num: "04",
    label: "Privacy Policy",
    meta: "/privacy",
    href: "/privacy",
    external: false,
  },
  {
    num: "05",
    label: "Terms & Market Disclaimer",
    meta: "/terms",
    href: "/terms",
    external: false,
  },
];

export default function SiteFooter({ isLive = null }: SiteFooterProps) {
  return (
    <footer className="border-t border-zinc-200 bg-[#FAFAFA] text-zinc-600 transition-colors dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-400">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        {/* Outer Architectural Frame */}
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          {/* Band 1: Instrument Telemetry Spec Bar */}
          <div className="grid grid-cols-2 divide-x divide-y divide-zinc-200 border-b border-zinc-200 font-mono text-[11px] dark:divide-zinc-800 dark:border-zinc-800 sm:grid-cols-4 sm:divide-y-0">
            <div className="px-4 py-3">
              <p className="uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Exchanges
              </p>
              <p className="mt-0.5 font-medium text-zinc-900 dark:text-zinc-100">
                NSE (.NS) · BSE (.BO)
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Session Window
              </p>
              <p className="mt-0.5 font-medium text-zinc-900 dark:text-zinc-100">
                09:15 – 15:30 IST
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Normalization
              </p>
              <p className="mt-0.5 font-medium text-zinc-900 dark:text-zinc-100">
                0.00% Par Baseline
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Feed State
              </p>
              <div className="mt-0.5 flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isLive === true
                      ? "bg-emerald-500"
                      : isLive === false
                        ? "bg-zinc-400 dark:bg-zinc-500"
                        : "bg-emerald-500/80"
                  }`}
                />
                <span>
                  {isLive === true
                    ? "Live 25s SSE"
                    : isLive === false
                      ? "Session Replay"
                      : "25s SSE / Replay"}
                </span>
              </div>
            </div>
          </div>

          {/* Band 2: Asymmetric Colophon (Left) + Numbered Route Ledger (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left: Brand Thesis + Axez Studio Colophon Plate */}
            <div className="flex flex-col justify-between gap-8 p-6 sm:p-8 lg:col-span-7">
              <div>
                <Link href="/" className="inline-flex items-center">
                  <ParlineBrand size="lg" />
                </Link>
                <p className="mt-4 max-w-md text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Zero-login relative-strength terminal for Indian equities.
                  Built to separate genuine stock outperformance from broad
                  index drift.
                </p>
              </div>

              {/* Studio Colophon Plate (Option 1) */}
              <a
                href="https://axez.in"
                target="_blank"
                rel="noopener noreferrer"
                className="group block max-w-md rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 transition-colors hover:border-zinc-950 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-500 dark:hover:bg-zinc-900"
              >
                <div className="flex items-center justify-between gap-3 font-mono text-[11px]">
                  <span className="inline-flex items-center gap-2 uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-zinc-950 transition-colors group-hover:bg-emerald-500 dark:bg-zinc-100" />
                    An Axez Instrument
                  </span>
                  <span className="font-medium text-zinc-950 transition-colors group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                    axez.in ↗
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Designed and engineered inside{" "}
                  <span className="font-medium text-zinc-950 dark:text-zinc-100">
                    Axez
                  </span>
                  , an independent software and R&amp;D studio building focused,
                  open instruments.
                </p>
              </a>
            </div>

            {/* Right: Numbered Route Ledger */}
            <div className="border-t border-zinc-200 dark:border-zinc-800 lg:col-span-5 lg:border-t-0 lg:border-l">
              <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50/60 px-6 py-2.5 font-mono text-[11px] uppercase tracking-wider text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-500">
                <span>Index</span>
                <span>Reference</span>
              </div>

              <nav aria-label="Footer index" className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {INDEX_LINKS.map((item) => {
                  const content = (
                    <>
                      <div className="flex items-center gap-3.5">
                        <span className="font-mono text-[11px] text-zinc-400 transition-colors group-hover:text-emerald-600 dark:text-zinc-500 dark:group-hover:text-emerald-400">
                          {item.num}
                        </span>
                        <span className="text-sm font-medium text-zinc-900 transition-colors group-hover:text-zinc-950 dark:text-zinc-100 dark:group-hover:text-white">
                          {item.label}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-zinc-400 transition-colors group-hover:text-zinc-900 dark:text-zinc-500 dark:group-hover:text-zinc-200">
                        {item.meta} {item.external ? "↗" : "→"}
                      </span>
                    </>
                  );

                  const rowClasses =
                    "group flex items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60";

                  return item.external ? (
                    <a
                      key={item.num}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={rowClasses}
                    >
                      {content}
                    </a>
                  ) : (
                    <Link key={item.num} href={item.href} className={rowClasses}>
                      {content}
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>
        </div>

        {/* Band 3: Regulatory & Copyright Line */}
        <div className="mt-6 flex flex-col items-start justify-between gap-2 px-1 text-xs text-zinc-500 dark:text-zinc-500 sm:flex-row sm:items-center">
          <p>
            Informational equity analysis only — not SEBI-registered investment
            advice.
          </p>
          <p className="font-mono text-[11px]">
            © 2026{" "}
            <a
              href="https://axez.in"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-700 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-950 dark:text-zinc-300 dark:decoration-zinc-700 dark:hover:text-white"
            >
              Axez
            </a>{" "}
            · Open Source · Zero Tracking
          </p>
        </div>
      </div>
    </footer>
  );
}