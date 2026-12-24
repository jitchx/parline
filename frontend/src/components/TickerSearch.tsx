"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { searchInstruments } from "@/lib/api";
import { MAX_STOCKS, getStockColor } from "@/lib/format";
import type { Instrument } from "@/lib/types";

interface TickerSearchProps {
  benchmark: string;
  selectedStocks: string[];
  instruments: Instrument[];
  onAddStock: (symbol: string) => void;
  onRemoveStock: (symbol: string) => void;
}

function getDisplayLabel(symbol: string, instruments: Instrument[]): string {
  const match = instruments.find(
    (item) => item.symbol.toUpperCase() === symbol.toUpperCase()
  );
  if (match) return match.label;
  return symbol.replace(/\.(NS|BO)$/i, "");
}

function normalizeCustomTicker(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (cleaned.length < 2 || cleaned.length > 20) return null;
  if (!/^[A-Z0-9^&._-]+$/.test(cleaned)) return null;
  if (
    cleaned.startsWith("^") ||
    cleaned.endsWith(".NS") ||
    cleaned.endsWith(".BO")
  ) {
    return cleaned;
  }
  return `${cleaned}.NS`;
}

export default function TickerSearch({
  benchmark,
  selectedStocks,
  instruments,
  onAddStock,
  onRemoveStock,
}: TickerSearchProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Instrument[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const isFull = selectedStocks.length >= MAX_STOCKS;

  const excludedSet = useMemo(() => {
    return new Set([
      benchmark.toUpperCase(),
      ...selectedStocks.map((s) => s.toUpperCase()),
    ]);
  }, [benchmark, selectedStocks]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!open || isFull) return;

    const trimmed = query.trim();
    if (!trimmed) {
      setResults(
        instruments
          .filter((item) => !excludedSet.has(item.symbol.toUpperCase()))
          .slice(0, 10)
      );
      setSearching(false);
      setActiveIndex(0);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchInstruments(trimmed, 10, controller.signal);
        const filtered = res.results.filter(
          (item) => !excludedSet.has(item.symbol.toUpperCase())
        );
        setResults(filtered);
        setActiveIndex(0);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        const lower = trimmed.toLowerCase();
        const fallback = instruments
          .filter(
            (item) =>
              !excludedSet.has(item.symbol.toUpperCase()) &&
              (item.label.toLowerCase().includes(lower) ||
                item.symbol.toLowerCase().includes(lower) ||
                item.name.toLowerCase().includes(lower) ||
                item.sector.toLowerCase().includes(lower))
          )
          .slice(0, 10);
        setResults(fallback);
        setActiveIndex(0);
      } finally {
        setSearching(false);
      }
    }, 120);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, isFull, instruments, excludedSet]);

  const customOption = useMemo<Instrument | null>(() => {
    const candidate = normalizeCustomTicker(query);
    if (!candidate) return null;
    if (excludedSet.has(candidate)) return null;
    if (results.some((r) => r.symbol.toUpperCase() === candidate)) return null;

    return {
      symbol: candidate,
      label: candidate.replace(/\.(NS|BO)$/i, ""),
      name: `Fetch custom symbol (${candidate})`,
      sector: "Custom",
    };
  }, [query, excludedSet, results]);

  const displayedOptions = useMemo(() => {
    return customOption ? [...results, customOption] : results;
  }, [results, customOption]);

  const handleSelect = (symbol: string) => {
    if (isFull) return;
    onAddStock(symbol.toUpperCase());
    setQuery("");
    setActiveIndex(0);
    if (selectedStocks.length + 1 >= MAX_STOCKS) {
      setOpen(false);
    } else {
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }

    if (event.key === "Backspace" && !query && selectedStocks.length > 0) {
      onRemoveStock(selectedStocks[selectedStocks.length - 1]);
      return;
    }

    if (!open || displayedOptions.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % displayedOptions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(
        (prev) => (prev - 1 + displayedOptions.length) % displayedOptions.length
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const chosen = displayedOptions[activeIndex];
      if (chosen) {
        handleSelect(chosen.symbol);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex min-h-[44px] flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 transition-colors focus-within:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:focus-within:border-zinc-500">
        {/* Selected Stock Pills */}
        {selectedStocks.map((symbol, idx) => (
          <span
            key={symbol}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                idx === 0 ? "bg-zinc-950 dark:bg-zinc-50" : ""
              }`}
              style={
                idx === 0
                  ? undefined
                  : { backgroundColor: getStockColor(idx) }
              }
            />
            <span>{getDisplayLabel(symbol, instruments)}</span>
            <button
              type="button"
              onClick={() => onRemoveStock(symbol)}
              aria-label={`Remove ${symbol}`}
              className="ml-0.5 rounded p-0.5 text-zinc-400 transition-colors hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              <svg
                className="h-3 w-3"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              >
                <path d="M3 3l6 6M9 3l-6 6" />
              </svg>
            </button>
          </span>
        ))}

        {/* Inline Search Input */}
        <div className="flex min-w-[160px] flex-1 items-center gap-2">
          <svg
            className="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="9" cy="9" r="5.5" />
            <path d="M13.5 13.5L17 17" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            disabled={isFull}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              isFull
                ? `Max ${MAX_STOCKS} picks active — remove one to swap`
                : "Add NSE stock or sector (e.g. TCS, INFY, Nifty Bank)..."
            }
            className="w-full bg-transparent py-1 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none disabled:cursor-not-allowed disabled:text-zinc-400 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:disabled:text-zinc-600"
          />
        </div>

        <span className="font-mono text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
          {selectedStocks.length}/{MAX_STOCKS}
        </span>
      </div>

      {/* Dropdown Menu */}
      {open && !isFull && (
        <div className="absolute left-0 right-0 z-30 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-lg shadow-zinc-950/5 dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-black/50">
          {searching && displayedOptions.length === 0 ? (
            <div className="px-3.5 py-2.5 text-xs text-zinc-500 dark:text-zinc-400">
              Searching NSE tickers...
            </div>
          ) : displayedOptions.length === 0 ? (
            <div className="px-3.5 py-2.5 text-xs text-zinc-500 dark:text-zinc-400">
              No matching tickers found. Type an exact NSE symbol (like CESC) to
              fetch it directly.
            </div>
          ) : (
            displayedOptions.map((item, idx) => {
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={item.symbol}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(item.symbol)}
                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors ${
                    isHighlighted
                      ? "bg-zinc-100 dark:bg-zinc-900"
                      : "bg-white hover:bg-zinc-50 dark:bg-zinc-950 dark:hover:bg-zinc-900/70"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {item.label}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                        {item.symbol}
                      </span>
                    </div>
                    <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {item.name}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                    {item.sector}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}