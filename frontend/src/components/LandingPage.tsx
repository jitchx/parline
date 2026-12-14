"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import ParlineLogo from "@/components/ParlineLogo";
import { API_BASE_URL } from "@/lib/api";

interface HealthStatus {
  status: string;
  service?: string;
  market_status?: string;
  ist_time?: string;
}


const QUICK_LAUNCHERS = [
  {
    title: "IT Heavyweights",
    subtitle: "TCS, Infosys & HCL Tech vs Nifty 50",
    tag: "Sector Alpha",
    href: "/compare?benchmark=%5ENSEI&stocks=TCS.NS%2CINFY.NS%2CHCLTECH.NS&tf=1D&baseline=open",
    sampleSpread: "+1.42% α",
    positive: true,
  },
  {
    title: "Banking Leaders",
    subtitle: "HDFC Bank, ICICI Bank & SBI vs Nifty 50",
    tag: "Financials",
    href: "/compare?benchmark=%5ENSEI&stocks=HDFCBANK.NS%2CICICIBANK.NS%2CSBIN.NS&tf=1D&baseline=open",
    sampleSpread: "+0.88% α",
    positive: true,
  },
  {
    title: "Sectors vs Nifty",
    subtitle: "Nifty Bank, Nifty IT & Nifty Auto vs Nifty 50",
    tag: "Rotation",
    href: "/compare?benchmark=%5ENSEI&stocks=%5ENSEBANK%2C%5ECNXIT%2C%5ECNXAUTO&tf=5D&baseline=open",
    sampleSpread: "3 Indices",
    positive: true,
  },
  {
    title: "Market Bellwethers",
    subtitle: "Reliance, TCS & Bharti Airtel vs Sensex",
    tag: "Sensex",
    href: "/compare?benchmark=%5EBSESN&stocks=RELIANCE.NS%2CTCS.NS%2CBHARTIARTL.NS&tf=1M&baseline=open",
    sampleSpread: "30-Day View",
    positive: true,
  },
];

const PRINCIPLES = [
  {
    step: "01",
    title: "Anchor everything to 0.00%",
    body: "Raw rupee prices hide relative momentum. Parline rebases Nifty 50 or Sensex alongside up to three NSE/BSE stocks to a unified 0.00% starting line.",
  },
  {
    step: "02",
    title: "Measure true alpha spread",
    body: "A +1.2% green candle means little if Nifty gained +2.0%. Parline calculates exact point-by-point spread (stock minus benchmark) and flags decoupling.",
  },
  {
    step: "03",
    title: "Zero login, zero clutter",
    body: "No watchlists to configure, no indicator noise, and no paywalls. Open the terminal, pick up to three tickers, or share an exact comparison URL.",
  },
];

export default function LandingPage() {
  const router = useRouter();
  const [health, setHealth] = useState<HealthStatus | null>(null);

  // Forward legacy /?benchmark=... share URLs directly to /compare
  useEffect(() => {
    const search = window.location.search;
    if (search && search.includes("benchmark=")) {
      router.replace(`/compare${search}`);
    }
  }, [router]);

  // Fetch live NSE market open/closed state from backend /health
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
        // Silently degrade if backend is waking up
      });

    return () => controller.abort();
  }, []);

  const isLive = health?.market_status === "open";

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950">
      {/* Top Navigation */}
      <header className="border-b border-zinc-200/80 bg-[#FAFAFA]/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <ParlineLogo className="h-7 w-7 shrink-0" />
            <span className="text-lg font-semibold tracking-tight text-zinc-950">
              Parline
            </span>
            <span className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-600">
              NSE / BSE
            </span>
          </div>

          <div className="flex items-center gap-3">
            {health && (
              <div className="hidden items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs sm:inline-flex">
                <span className="relative flex h-2 w-2">
                  {isLive && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      isLive ? "bg-emerald-500" : "bg-zinc-400"
                    }`}
                  />
                </span>
                <span className="font-medium text-zinc-800">
                  {isLive ? "NSE Live · Market Open" : "NSE Closed · Replay Ready"}
                </span>
              </div>
            )}

            <Link
              href="/compare"
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 sm:text-sm"
            >
              Open Terminal
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {/* Hero Split */}
        <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-700">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-950" />
              Open-Source Relative Strength Engine
            </div>

            <h1 className="mt-5 text-3xl font-semibold tracking-tight text-zinc-950 sm:text-5xl sm:leading-[1.1]">
              Is your stock actually beating the market?
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-600 sm:text-lg">
              Isolated green and red candles lie. Parline anchors Indian equities
              and sector indices against{" "}
              <span className="font-medium text-zinc-900">Nifty 50</span> or{" "}
              <span className="font-medium text-zinc-900">Sensex</span> from a
              shared <span className="font-mono text-zinc-900">0.00%</span>{" "}
              baseline—so outperformance and decoupling are unmistakable in
              seconds.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/compare"
                className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-5 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800"
              >
                Launch Comparison Engine
                <span aria-hidden="true">→</span>
              </Link>

              <Link
                href="/compare?benchmark=%5ENSEI&stocks=%5ENSEBANK%2C%5ECNXIT%2C%5ECNXAUTO&tf=1D&baseline=open"
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
              >
                Explore Sector Rotation
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-500">
              <span>• Zero sign-up required</span>
              <span>• Live 25s SSE stream (09:15–15:30 IST)</span>
              <span>• Custom NSE &amp; BSE symbols</span>
            </div>
          </div>

          {/* Right: Editorial Preview Card */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
              {/* Mock Window Top Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-5 py-3.5 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
                    <span className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-zinc-500" />
                    Nifty 50 <span className="font-mono">+0.42%</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-950">
                    <span className="h-2 w-2 rounded-full bg-zinc-950" />
                    TCS <span className="font-mono">+1.84%</span>
                    <span className="font-mono text-[11px] text-emerald-700">
                      (+1.42% α)
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-950">
                    <span className="h-2 w-2 rounded-full bg-blue-600" />
                    RELIANCE <span className="font-mono">-0.31%</span>
                    <span className="font-mono text-[11px] text-rose-700">
                      (-0.73% α)
                    </span>
                  </span>
                </div>
                <span className="font-mono text-[11px] text-zinc-400">
                  0.00% Par
                </span>
              </div>

              {/* Clean SVG Curve Illustration */}
              <div className="px-5 pt-5 pb-3">
                <svg
                  viewBox="0 0 520 210"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-auto w-full"
                  role="img"
                  aria-label="Normalized relative strength comparison chart preview"
                >
                  {/* Subtle Grid Lines */}
                  <line x1="0" y1="35" x2="520" y2="35" stroke="#F4F4F5" />
                  <line x1="0" y1="75" x2="520" y2="75" stroke="#F4F4F5" />
                  <line
                    x1="0"
                    y1="115"
                    x2="520"
                    y2="115"
                    stroke="#D4D4D8"
                    strokeDasharray="3 3"
                  />
                  <line x1="0" y1="155" x2="520" y2="155" stroke="#F4F4F5" />
                  <line x1="0" y1="190" x2="520" y2="190" stroke="#F4F4F5" />

                  {/* Par Label */}
                  <rect x="466" y="105" width="48" height="19" rx="4" fill="#71717A" />
                  <text
                    x="490"
                    y="118"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    0.00%
                  </text>

                  {/* Benchmark Dashed Curve (Nifty 50) */}
                  <path
                    d="M12 115 L52 112 L94 118 L138 110 L182 106 L226 109 L270 102 L314 105 L358 98 L402 101 L456 95"
                    stroke="#71717A"
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    fill="none"
                  />

                  {/* Stock 1 Curve (Outperforming - Ink Black) */}
                  <path
                    d="M12 115 L52 104 L94 98 L138 84 L182 88 L226 70 L270 62 L314 66 L358 48 L402 42 L456 32"
                    stroke="#09090B"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  <circle cx="456" cy="32" r="3.5" fill="#09090B" />

                  {/* Stock 2 Curve (Lagging - Cobalt Blue) */}
                  <path
                    d="M12 115 L52 121 L94 119 L138 128 L182 134 L226 130 L270 142 L314 149 L358 154 L402 162 L456 168"
                    stroke="#2563EB"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  <circle cx="456" cy="168" r="3.5" fill="#2563EB" />
                </svg>
              </div>

              {/* Plain-English Readout Strip inside Preview */}
              <div className="border-t border-zinc-100 bg-zinc-950 px-5 py-3 text-xs text-zinc-200">
                <span className="mr-2 rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                  Readout
                </span>
                TCS is outperforming Nifty 50 by +1.42%, while Reliance shows
                bearish decoupling (-0.73% behind benchmark).
              </div>
            </div>
          </div>
        </section>

        {/* Quick-Launch Presets */}
        <section className="mt-16 border-t border-zinc-200/80 pt-12">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-950 sm:text-xl">
                Jump straight into a comparison
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                Pre-configured NSE baskets normalized against Nifty 50 and
                Sensex.
              </p>
            </div>
            <Link
              href="/compare"
              className="text-xs font-medium text-zinc-700 underline-offset-4 hover:text-zinc-950 hover:underline sm:text-sm"
            >
              Or pick custom NSE/BSE tickers →
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {QUICK_LAUNCHERS.map((card) => (
              <Link
                key={card.title}
                href={card.href}
                className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 transition-all hover:border-zinc-900 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                      {card.tag}
                    </span>
                    <span className="font-mono text-xs text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-950">
                      →
                    </span>
                  </div>
                  <h3 className="mt-3.5 text-base font-semibold text-zinc-950">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                    {card.subtitle}
                  </p>
                </div>

                <div className="mt-5 border-t border-zinc-100 pt-3 font-mono text-[11px] text-zinc-500">
                  Launch basket · {card.sampleSpread}
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Methodology / How It Works */}
        <section className="mt-16 border-t border-zinc-200/80 pt-12">
          <h2 className="text-lg font-semibold tracking-tight text-zinc-950 sm:text-xl">
            How Parline works
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            {PRINCIPLES.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-zinc-200 bg-white p-5"
              >
                <span className="font-mono text-xs font-medium text-zinc-400">
                  {item.step}
                </span>
                <h3 className="mt-2 text-base font-semibold text-zinc-950">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-200/80">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-6 text-xs text-zinc-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>
            Parline · Open-source relative-strength engine for Indian equities.
          </p>
          <p>
            Normalized % comparison via Yahoo Finance (IST 09:15–15:30). For
            informational use only.
          </p>
        </div>
      </footer>
    </div>
  );
}