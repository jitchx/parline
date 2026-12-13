import type {
  BaselineMode,
  CatalogResponse,
  ComparisonPayload,
  SearchResponse,
  StreamDoneEvent,
  StreamErrorEvent,
  Timeframe,
} from "./types";

const RAW_API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export const API_BASE_URL = RAW_API_BASE.replace(/\/+$/, "");

export interface ComparisonQuery {
  benchmark: string;
  stocks: string[];
  timeframe: Timeframe;
  baseline: BaselineMode;
}

export interface StreamHandlers {
  onSnapshot: (payload: ComparisonPayload) => void;
  onDone?: (event: StreamDoneEvent) => void;
  onError?: (message: string, status?: number) => void;
}

function buildComparisonParams(query: ComparisonQuery): URLSearchParams {
  const params = new URLSearchParams();
  params.set("benchmark", query.benchmark.trim().toUpperCase());
  params.set(
    "stocks",
    query.stocks
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .join(",")
  );
  params.set("timeframe", query.timeframe);
  params.set("baseline", query.baseline);
  return params;
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body?.detail) {
        detail = body.detail;
      }
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export async function fetchCatalog(
  signal?: AbortSignal
): Promise<CatalogResponse> {
  return fetchJson<CatalogResponse>(`${API_BASE_URL}/api/catalog`, signal);
}

export async function searchInstruments(
  query: string,
  limit = 12,
  signal?: AbortSignal
): Promise<SearchResponse> {
  const params = new URLSearchParams({
    q: query.trim(),
    limit: String(limit),
  });
  return fetchJson<SearchResponse>(
    `${API_BASE_URL}/api/search?${params.toString()}`,
    signal
  );
}

export async function fetchComparison(
  query: ComparisonQuery,
  signal?: AbortSignal
): Promise<ComparisonPayload> {
  const params = buildComparisonParams(query);
  return fetchJson<ComparisonPayload>(
    `${API_BASE_URL}/api/compare?${params.toString()}`,
    signal
  );
}

/**
 * Subscribe to the FastAPI SSE comparison stream.
 * Returns a cleanup function that closes the underlying EventSource.
 */
export function subscribeToComparisonStream(
  query: ComparisonQuery,
  handlers: StreamHandlers
): () => void {
  const params = buildComparisonParams(query);
  const url = `${API_BASE_URL}/api/stream?${params.toString()}`;
  const source = new EventSource(url);
  let closed = false;

  const close = () => {
    if (!closed) {
      closed = true;
      source.close();
    }
  };

  source.addEventListener("snapshot", (event: Event) => {
    const msg = event as MessageEvent<string>;
    try {
      const payload = JSON.parse(msg.data) as ComparisonPayload;
      handlers.onSnapshot(payload);
    } catch {
      handlers.onError?.("Received malformed market snapshot from server.");
    }
  });

  source.addEventListener("done", (event: Event) => {
    const msg = event as MessageEvent<string>;
    let parsed: StreamDoneEvent = {
      reason: "replay_mode",
      market_status: "closed",
    };
    try {
      parsed = JSON.parse(msg.data) as StreamDoneEvent;
    } catch {
      // Fall back to default replay done metadata
    }
    close();
    handlers.onDone?.(parsed);
  });

  source.addEventListener("error", (event: Event) => {
    if (closed) return;

    // Structured server-sent `event: error` carries JSON in `data`
    if (event instanceof MessageEvent && typeof event.data === "string") {
      try {
        const parsed = JSON.parse(event.data) as StreamErrorEvent;
        close();
        handlers.onError?.(
          parsed.detail || "Unable to stream market data.",
          parsed.status
        );
        return;
      } catch {
        // Fall through to generic connection error
      }
    }

    // Native EventSource transport error (e.g., backend offline)
    if (source.readyState === EventSource.CLOSED) {
      close();
      handlers.onError?.("Disconnected from Parline API.");
    } else {
      handlers.onError?.(
        "Unable to reach Parline API. Make sure the backend server is running on port 8000."
      );
      close();
    }
  });

  return close;
}