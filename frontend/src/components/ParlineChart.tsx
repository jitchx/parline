"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type LineData,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
  type WhitespaceData,
} from "lightweight-charts";

import {
  BENCHMARK_COLOR,
  formatIstTick,
  formatIstTooltipTime,
  formatPrice,
  formatSignedPct,
  getStockColor,
} from "@/lib/format";
import type { ParlineSnapshot, SeriesStats, Timeframe } from "@/lib/types";

interface ParlineChartProps {
  snapshot: ParlineSnapshot | null;
  timeframe: Timeframe;
  loading?: boolean;
}

interface ScrubReadout {
  timestamp: number;
  benchmarkPct: number | null;
  stockPcts: Record<string, number | null>;
}

interface ManagedSeries {
  symbol: string;
  stockIndex: number;
  isBenchmark: boolean;
  api: ISeriesApi<"Line">;
}

function resolveStockStroke(index: number, isDark: boolean): string {
  if (index === 0 && isDark) return "#FAFAFA";
  return getStockColor(index);
}

function getChartThemeOptions(isDark: boolean) {
  return {
    layout: {
      background: {
        type: ColorType.Solid,
        color: isDark ? "#09090B" : "#FFFFFF",
      },
      textColor: isDark ? "#A1A1AA" : "#52525B",
    },
    grid: {
      vertLines: { color: isDark ? "#18181B" : "#F4F4F5" },
      horzLines: { color: isDark ? "#18181B" : "#F4F4F5" },
    },
    crosshair: {
      vertLine: {
        color: isDark ? "#52525B" : "#A1A1AA",
        labelBackgroundColor: isDark ? "#FAFAFA" : "#09090B",
      },
      horzLine: {
        color: isDark ? "#3F3F46" : "#D4D4D8",
        labelBackgroundColor: isDark ? "#FAFAFA" : "#09090B",
      },
    },
    rightPriceScale: {
      borderColor: isDark ? "#27272A" : "#E4E4E7",
    },
    timeScale: {
      borderColor: isDark ? "#27272A" : "#E4E4E7",
    },
  };
}

function buildSeriesData(
  timestamps: number[],
  values: Array<number | null>
): Array<LineData<Time> | WhitespaceData<Time>> {
  const points: Array<LineData<Time> | WhitespaceData<Time>> = [];
  const count = Math.min(timestamps.length, values.length);

  for (let i = 0; i < count; i += 1) {
    const time = timestamps[i] as UTCTimestamp;
    const val = values[i];
    if (val === null || val === undefined || Number.isNaN(val)) {
      points.push({ time });
    } else {
      points.push({ time, value: val });
    }
  }

  return points;
}

function extractLineValue(
  param: MouseEventParams<Time>,
  series: ISeriesApi<"Line">
): number | null {
  const datum = param.seriesData.get(series);
  if (datum && "value" in datum && typeof datum.value === "number") {
    return datum.value;
  }
  return null;
}

function derivePriceFromPct(
  anchorPrice: number | null,
  pct: number | null
): number | null {
  if (
    anchorPrice === null ||
    pct === null ||
    Number.isNaN(anchorPrice) ||
    Number.isNaN(pct)
  ) {
    return null;
  }
  return anchorPrice * (1 + pct / 100);
}

export default function ParlineChart({
  snapshot,
  timeframe,
  loading = false,
}: ParlineChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesMapRef = useRef<ManagedSeries[]>([]);
  const timeframeRef = useRef<Timeframe>(timeframe);
  const lastViewKeyRef = useRef<string>("");

  const [scrub, setScrub] = useState<ScrubReadout | null>(null);
  const [isDark, setIsDark] = useState<boolean>(false);

  useEffect(() => {
    timeframeRef.current = timeframe;
  }, [timeframe]);

  // 1. Initialize chart instance & observe dark/light class changes live
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialDark = document.documentElement.classList.contains("dark");
    setIsDark(initialDark);
    const theme = getChartThemeOptions(initialDark);

    const chart = createChart(container, {
      autoSize: true,
      layout: {
        ...theme.layout,
        fontFamily:
          "var(--font-geist-sans), -apple-system, BlinkMacSystemFont, sans-serif",
        fontSize: 12,
        attributionLogo: true,
      },
      grid: theme.grid,
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          ...theme.crosshair.vertLine,
          width: 1,
          style: LineStyle.Dashed,
        },
        horzLine: {
          ...theme.crosshair.horzLine,
          width: 1,
          style: LineStyle.Dashed,
        },
      },
      rightPriceScale: {
        ...theme.rightPriceScale,
        scaleMargins: {
          top: 0.14,
          bottom: 0.14,
        },
      },
      timeScale: {
        ...theme.timeScale,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 5,
        tickMarkFormatter: (time: Time) => {
          if (typeof time === "number") {
            return formatIstTick(time, timeframeRef.current);
          }
          return "";
        },
      },
      localization: {
        priceFormatter: (price: number) => formatSignedPct(price),
        timeFormatter: (time: Time) => {
          if (typeof time === "number") {
            return formatIstTooltipTime(time, timeframeRef.current);
          }
          return "";
        },
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: {
          time: true,
          price: false,
        },
      },
    });

    const handleCrosshairMove = (param: MouseEventParams<Time>) => {
      if (
        !param.point ||
        typeof param.time !== "number" ||
        param.point.x < 0 ||
        param.point.y < 0
      ) {
        setScrub(null);
        return;
      }

      let benchmarkPct: number | null = null;
      const stockPcts: Record<string, number | null> = {};

      for (const item of seriesMapRef.current) {
        const val = extractLineValue(param, item.api);
        if (item.isBenchmark) {
          benchmarkPct = val;
        } else {
          stockPcts[item.symbol] = val;
        }
      }

      setScrub({
        timestamp: param.time,
        benchmarkPct,
        stockPcts,
      });
    };

    chart.subscribeCrosshairMove(handleCrosshairMove);
    chartRef.current = chart;

    const observer = new MutationObserver(() => {
      const nextDark = document.documentElement.classList.contains("dark");
      setIsDark(nextDark);
      const nextTheme = getChartThemeOptions(nextDark);
      chart.applyOptions(nextTheme);

      for (const item of seriesMapRef.current) {
        if (!item.isBenchmark) {
          item.api.applyOptions({
            color: resolveStockStroke(item.stockIndex, nextDark),
          });
        }
      }
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => {
      observer.disconnect();
      chart.unsubscribeCrosshairMove(handleCrosshairMove);
      chart.remove();
      chartRef.current = null;
      seriesMapRef.current = [];
    };
  }, []);

  // 2. Refresh X-axis IST formatting whenever timeframe switches
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    chart.applyOptions({
      timeScale: {
        tickMarkFormatter: (time: Time) => {
          if (typeof time === "number") {
            return formatIstTick(time, timeframe);
          }
          return "";
        },
      },
      localization: {
        timeFormatter: (time: Time) => {
          if (typeof time === "number") {
            return formatIstTooltipTime(time, timeframe);
          }
          return "";
        },
      },
    });
  }, [timeframe]);

  // 3. Render benchmark + stock series whenever snapshot updates
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    for (const existing of seriesMapRef.current) {
      chart.removeSeries(existing.api);
    }
    seriesMapRef.current = [];
    setScrub(null);

    if (!snapshot || snapshot.timestamps.length === 0) {
      return;
    }

    const currentDark = document.documentElement.classList.contains("dark");
    const managed: ManagedSeries[] = [];

    const benchSeries = chart.addSeries(LineSeries, {
      color: BENCHMARK_COLOR,
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 4,
      title: snapshot.benchmark.label,
    });

    benchSeries.setData(
      buildSeriesData(snapshot.timestamps, snapshot.benchmark.normalized)
    );

    benchSeries.createPriceLine({
      price: 0,
      color: currentDark ? "#52525B" : "#A1A1AA",
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      axisLabelVisible: true,
      title: "Par",
    });

    managed.push({
      symbol: snapshot.benchmark.symbol,
      stockIndex: -1,
      isBenchmark: true,
      api: benchSeries,
    });

    snapshot.stocks.forEach((stock: SeriesStats, idx: number) => {
      const stockSeries = chart.addSeries(LineSeries, {
        color: resolveStockStroke(idx, currentDark),
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 4,
        title: stock.label,
      });

      stockSeries.setData(
        buildSeriesData(snapshot.timestamps, stock.normalized)
      );

      managed.push({
        symbol: stock.symbol,
        stockIndex: idx,
        isBenchmark: false,
        api: stockSeries,
      });
    });

    seriesMapRef.current = managed;

    const viewKey = [
      snapshot.benchmark.symbol,
      snapshot.stocks.map((s) => s.symbol).join(","),
      timeframe,
      snapshot.baseline_mode,
    ].join("|");

    if (lastViewKeyRef.current !== viewKey) {
      chart.timeScale().fitContent();
      lastViewKeyRef.current = viewKey;
    }
  }, [snapshot, timeframe]);

  const legendItems = useMemo(() => {
    if (!snapshot) return [];

    const activeBenchPct = scrub
      ? scrub.benchmarkPct
      : snapshot.benchmark.latest_return_pct;

    const activeBenchPrice = scrub
      ? derivePriceFromPct(snapshot.benchmark.anchor_price, scrub.benchmarkPct)
      : snapshot.benchmark.latest_price;

    const items = [
      {
        symbol: snapshot.benchmark.symbol,
        label: snapshot.benchmark.label,
        color: BENCHMARK_COLOR,
        dashed: true,
        price: activeBenchPrice,
        anchorPrice: snapshot.benchmark.anchor_price,
        returnPct: activeBenchPct,
        alphaPct: null as number | null,
      },
    ];

    snapshot.stocks.forEach((stock, idx) => {
      const activeStockPct = scrub
        ? (scrub.stockPcts[stock.symbol] ?? null)
        : stock.latest_return_pct;

      const activeStockPrice = scrub
        ? derivePriceFromPct(stock.anchor_price, activeStockPct)
        : stock.latest_price;

      const alphaPct =
        activeStockPct !== null && activeBenchPct !== null
          ? Number((activeStockPct - activeBenchPct).toFixed(2))
          : null;

      items.push({
        symbol: stock.symbol,
        label: stock.label,
        color: resolveStockStroke(idx, isDark),
        dashed: false,
        price: activeStockPrice,
        anchorPrice: stock.anchor_price,
        returnPct: activeStockPct,
        alphaPct,
      });
    });

    return items;
  }, [snapshot, scrub, isDark]);

  const hasData = Boolean(snapshot && snapshot.timestamps.length > 0);

  return (
    <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      {/* Live & Scrubbed Price + Return Strip */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-zinc-100 px-4 py-3 dark:border-zinc-800/80 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {legendItems.map((item) => (
            <div
              key={item.symbol}
              className="flex items-center gap-2 text-xs sm:text-sm"
            >
              <span
                className="inline-block h-0.5 w-4 shrink-0"
                style={{
                  borderTop: item.dashed
                    ? `2px dashed ${item.color}`
                    : `2.5px solid ${item.color}`,
                }}
              />
              <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                {item.label}
              </span>
              <span className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                {formatPrice(item.price, item.symbol)}
              </span>
              <span className="font-mono font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                {formatSignedPct(item.returnPct)}
              </span>
              {item.alphaPct !== null && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    item.alphaPct > 0.15
                      ? "text-emerald-700 dark:text-emerald-400"
                      : item.alphaPct < -0.15
                        ? "text-rose-700 dark:text-rose-400"
                        : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  ({formatSignedPct(item.alphaPct)} α)
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
          {scrub ? (
            <span className="rounded bg-zinc-900 px-2 py-0.5 text-[11px] text-white dark:bg-zinc-100 dark:text-zinc-950">
              {formatIstTooltipTime(scrub.timestamp, timeframe)}
            </span>
          ) : snapshot ? (
            <span>
              {snapshot.baseline_mode === "prev_close"
                ? "Zeroed at prev close"
                : timeframe === "1D"
                  ? "Zeroed at session open"
                  : "Zeroed at period start"}
            </span>
          ) : null}
        </div>
      </div>

      {/* Chart Canvas Area */}
      <div className="relative h-[360px] w-full sm:h-[440px]">
        <div ref={containerRef} className="h-full w-full" />

        {loading && !hasData && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/80 dark:bg-zinc-950/80">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Loading market curves...
            </p>
          </div>
        )}

        {!loading && !hasData && (
          <div className="absolute inset-0 flex items-center justify-center bg-white dark:bg-zinc-950">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No session points available for this selection.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Anchor & Axis Context Strip */}
      {snapshot && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-zinc-100 bg-zinc-50/60 px-4 py-2 text-[11px] text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-900/50 dark:text-zinc-400 sm:px-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
            <span className="font-sans font-medium text-zinc-600 dark:text-zinc-300">
              0.00% Anchors:
            </span>
            <span>
              {snapshot.benchmark.label}{" "}
              {formatPrice(
                snapshot.benchmark.anchor_price,
                snapshot.benchmark.symbol
              )}
            </span>
            {snapshot.stocks.map((stock) => (
              <span key={stock.symbol}>
                {stock.label}{" "}
                {formatPrice(stock.anchor_price, stock.symbol)}
              </span>
            ))}
          </div>
          <span>Drag to pan · Scroll to zoom · Hover to inspect ₹ &amp; α</span>
        </div>
      )}
    </section>
  );
}