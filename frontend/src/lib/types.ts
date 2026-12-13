export type Timeframe = "1D" | "5D" | "1M";

export type BaselineMode = "open" | "prev_close";

export type RelativeStatus = "beating" | "lagging" | "par" | "unavailable";

export type DecouplingState =
  | "bullish_decoupling"
  | "bearish_decoupling"
  | "none";

export interface Instrument {
  symbol: string;
  label: string;
  name: string;
  sector: string;
}

export interface ComparisonPreset {
  id: string;
  label: string;
  description: string;
  benchmark: string;
  stocks: string[];
}

export interface CatalogResponse {
  benchmarks: Instrument[];
  presets: ComparisonPreset[];
  instruments: Instrument[];
}

export interface SearchResponse {
  results: Instrument[];
}

export interface SeriesStats {
  symbol: string;
  label: string;
  anchor_price: number | null;
  baseline_used: string;
  latest_price: number | null;
  latest_return_pct: number | null;
  session_high_pct: number | null;
  session_low_pct: number | null;
  alpha_spread_pct: number | null;
  status: RelativeStatus;
  decoupling: DecouplingState;
  plain_badge: string;
  normalized: Array<number | null>;
}

export interface ParlineSnapshot {
  timestamps: number[];
  baseline_mode: BaselineMode;
  benchmark: SeriesStats;
  stocks: SeriesStats[];
  takeaway: string;
}

export interface ComparisonMeta {
  market_status: "open" | "closed";
  mode: "live" | "replay";
  timeframe: Timeframe;
  baseline_mode: BaselineMode;
  last_updated_ist: string;
  last_updated_epoch: number;
  stale: boolean;
  source: "yahoo" | "replay_cache" | "replay_fallback";
}

export interface ComparisonPayload {
  meta: ComparisonMeta;
  snapshot: ParlineSnapshot;
}

export interface StreamDoneEvent {
  reason: string;
  market_status: "open" | "closed";
}

export interface StreamErrorEvent {
  detail: string;
  status: number;
}