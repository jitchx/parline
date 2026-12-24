import type { BaselineMode, Timeframe } from "@/lib/types";

export interface SavedBasket {
  id: string;
  name: string;
  benchmark: string;
  stocks: string[];
  timeframe: Timeframe;
  baseline: BaselineMode;
  createdAt: number;
}

const STORAGE_KEY = "parline-saved-baskets-v1";
export const BASKETS_UPDATED_EVENT = "parline-baskets-updated";

function isValidTimeframe(val: unknown): val is Timeframe {
  return val === "1D" || val === "5D" || val === "1M";
}

function isValidBaseline(val: unknown): val is BaselineMode {
  return val === "open" || val === "prev_close";
}

function notifyListeners() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(BASKETS_UPDATED_EVENT));
  }
}

export function loadSavedBaskets(): SavedBasket[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item): item is SavedBasket =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.benchmark === "string" &&
        Array.isArray(item.stocks) &&
        item.stocks.every((s: unknown) => typeof s === "string") &&
        isValidTimeframe(item.timeframe) &&
        isValidBaseline(item.baseline)
    );
  } catch {
    return [];
  }
}

function persistBaskets(baskets: SavedBasket[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(baskets));
    notifyListeners();
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function saveCustomBasket(input: {
  name: string;
  benchmark: string;
  stocks: string[];
  timeframe: Timeframe;
  baseline?: BaselineMode;
}): SavedBasket | null {
  const cleanName = input.name.trim();
  const cleanStocks = Array.from(
    new Set(input.stocks.map((s) => s.trim().toUpperCase()).filter(Boolean))
  ).slice(0, 3);

  if (!cleanName || cleanStocks.length === 0) return null;

  const existing = loadSavedBaskets();
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `basket-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const nextBasket: SavedBasket = {
    id,
    name: cleanName,
    benchmark: input.benchmark.trim().toUpperCase(),
    stocks: cleanStocks,
    timeframe: input.timeframe,
    baseline: input.baseline ?? "open",
    createdAt: Date.now(),
  };

  // Replace if a basket with the same name (case-insensitive) already exists
  const filtered = existing.filter(
    (b) => b.name.toLowerCase() !== cleanName.toLowerCase()
  );
  persistBaskets([nextBasket, ...filtered]);
  return nextBasket;
}

export function deleteSavedBasket(id: string): SavedBasket[] {
  const next = loadSavedBaskets().filter((b) => b.id !== id);
  persistBaskets(next);
  return next;
}

export function getBenchmarkLabel(symbol: string): string {
  const upper = symbol.toUpperCase();
  if (upper === "^BSESN") return "SENSEX";
  if (upper === "^NSEI") return "NIFTY 50";
  return upper.replace(/^\^/, "");
}