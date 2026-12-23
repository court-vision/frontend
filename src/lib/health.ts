/**
 * Client-side view of the backend's `GET /health` contract, read by the
 * Developer desk (`useDev.ts`).
 */

export interface HealthCheck {
  ok: boolean;
  latency_ms?: number;
  error?: string;
}

/** Body of `GET /health` — 200 when `status` is "ok", 503 when "degraded". */
export interface HealthBody {
  status: string;
  service?: string;
  version?: string;
  environment?: string;
  uptime_s?: number;
  checks?: Record<string, HealthCheck | undefined>;
}
