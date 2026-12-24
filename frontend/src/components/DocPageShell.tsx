import Link from "next/link";
import { ParlineBrand } from "@/components/ParlineLogo";
import SiteFooter from "@/components/SiteFooter";
import ThemeToggle from "@/components/ThemeToggle";

interface DocPageShellProps {
  active: "methodology" | "privacy" | "terms";
  eyebrow: string;
  title: string;
  subtitle: string;
  updatedAt: string;
  children: React.ReactNode;
}

const DOC_TABS = [
  { id: "methodology", label: "Methodology", href: "/methodology" },
  { id: "privacy", label: "Privacy", href: "/privacy" },
  { id: "terms", label: "Terms", href: "/terms" },
] as const;

export default function DocPageShell({
  active,
  eyebrow,
  title,
  subtitle,
  updatedAt,
  children,
}: DocPageShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-zinc-950 transition-colors dark:bg-[#09090B] dark:text-zinc-50">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-[#FAFAFA]/90 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#09090B]/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="inline-flex items-center">
            <ParlineBrand size="md" />
          </Link>

          <div className="flex items-center gap-3">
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

      {/* Main Editorial Reader */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {/* Sub-navigation between Reference Docs */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-6 dark:border-zinc-800">
          <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            {DOC_TABS.map((tab) => {
              const isCurrent = tab.id === active;
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                    isCurrent
                      ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                      : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>

          <Link
            href="/"
            className="font-mono text-xs text-zinc-500 underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:decoration-zinc-700 dark:hover:text-white"
          >
            ← Back to Home
          </Link>
        </div>

        {/* Document Header */}
        <header className="mt-10 border-b border-zinc-200 pb-8 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            <span>{eyebrow}</span>
            <span>Updated {updatedAt}</span>
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
            {subtitle}
          </p>
        </header>

        {/* Document Body */}
        <article className="mt-10 space-y-10 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          {children}
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}