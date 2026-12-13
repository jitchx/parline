import type { RelativeStatus, Timeframe } from "./types";

export const MAX_STOCKS = 3;

/**
 * Editorial monochrome-first chart palette.
 * Benchmark stays neutral slate (dashed) so stock curves stand out cleanly.
 */
export const BENCHMARK_COLOR = "#71717A"; // Zinc 500

export const STOCK_COLORS = [
  "#09090B", // Ink Black (Primary stock)
  "#2563EB", // Cobalt Blue (Second stock)
  "#EA580C", // Burnt Ember (Third stock)
] as const;

export function getStockColor(index: number): string {
  return STOCK_COLORS[index % STOCK_COLORS.length];
}

export function isIndexSymbol(symbol?: string): boolean {
  return Boolean(symbol && symbol.trim().startsWith("^"));
}

const inrNumberFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPrice(
  price: number | null | undefined,
  symbol?: string
): string {
  if (price === null || price === undefined || Number.isNaN(price)) {
    return "—";
  }
  const formatted = inrNumberFormatter.format(price);
  return isIndexSymbol(symbol) ? formatted : `₹${formatted}`;
}

export function formatSignedPct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  if (Math.abs(value) < 0.005) {
    return "0.00%";
  }
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

const istTimeOnly = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const istDateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const istDateOnly = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
});

export function formatIstTick(
  unixSeconds: number,
  timeframe: Timeframe
): string {
  const date = new Date(unixSeconds * 1000);
  if (timeframe === "1D") {
    return istTimeOnly.format(date);
  }
  if (timeframe === "1M") {
    return istDateOnly.format(date);
  }
  return istDateTime.format(date);
}

export function formatIstTooltipTime(
  unixSeconds: number,
  timeframe: Timeframe
): string {
  const date = new Date(unixSeconds * 1000);
  if (timeframe === "1D") {
    return `${istTimeOnly.format(date)} IST`;
  }
  return `${istDateTime.format(date)} IST`;
}

export interface StatusStyle {
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  valueText: string;
}

export function getStatusStyle(status: RelativeStatus): StatusStyle {
  switch (status) {
    case "beating":
      return {
        badgeBg: "bg-emerald-50",
        badgeText: "text-emerald-800",
        badgeBorder: "border-emerald-200",
        valueText: "text-emerald-700",
      };
    case "lagging":
      return {
        badgeBg: "bg-rose-50",
        badgeText: "text-rose-800",
        badgeBorder: "border-rose-200",
        valueText: "text-rose-700",
      };
    case "par":
      return {
        badgeBg: "bg-zinc-100",
        badgeText: "text-zinc-700",
        badgeBorder: "border-zinc-200",
        valueText: "text-zinc-800",
      };
    default:
      return {
        badgeBg: "bg-zinc-50",
        badgeText: "text-zinc-500",
        badgeBorder: "border-zinc-200",
        valueText: "text-zinc-500",
      };
  }
}