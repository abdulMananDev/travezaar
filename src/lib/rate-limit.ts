import "server-only";

/**
 * Per-agency ceiling on AI drafts, so one tenant (or one stuck client) can't
 * run up the Gemini bill. Fixed windows counted in Upstash over its REST API.
 */
const WINDOWS = [
  { name: "minute", seconds: 60, max: limitFromEnv("DRAFTS_PER_MINUTE", 5) },
  { name: "day", seconds: 86_400, max: limitFromEnv("DRAFTS_PER_DAY", 100) },
] as const;

export type RateLimitResult =
  | { ok: true }
  | { ok: false; status: 429 | 503; message: string; retryAfter?: number };

export async function limitDrafts(tenantId: string): Promise<RateLimitResult> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    if (process.env.NODE_ENV !== "production") return { ok: true };
    // An unmetered paid endpoint is worse than a loud misconfiguration.
    console.error("[rate-limit] UPSTASH_REDIS_REST_URL / _TOKEN are not set");
    return {
      ok: false,
      status: 503,
      message: "Drafting isn't configured on this server yet.",
    };
  }

  const now = Math.floor(Date.now() / 1000);
  const keys = WINDOWS.map(
    (w) => `drafts:${tenantId}:${w.name}:${Math.floor(now / w.seconds)}`,
  );

  let counts: number[];
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(
        WINDOWS.flatMap((w, i) => [
          ["INCR", keys[i]],
          ["EXPIRE", keys[i], w.seconds],
        ]),
      ),
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`Upstash answered ${res.status}`);
    const results: { result?: unknown }[] = await res.json();
    counts = WINDOWS.map((_, i) => Number(results[i * 2]?.result));
    if (counts.some(Number.isNaN)) throw new Error("Unexpected Upstash reply");
  } catch (cause) {
    // A Redis outage shouldn't stop agents working; it is logged, not hidden.
    console.error("[rate-limit] check failed, allowing the draft", cause);
    return { ok: true };
  }

  // Longest window first: "try tomorrow" beats "try in a minute" if both apply.
  for (let i = WINDOWS.length - 1; i >= 0; i--) {
    const w = WINDOWS[i];
    if (counts[i] > w.max) {
      return {
        ok: false,
        status: 429,
        retryAfter: w.seconds - (now % w.seconds),
        message:
          w.name === "day"
            ? `Your agency has used its ${w.max} drafts for today.`
            : "Too many drafts at once. Try again in a minute.",
      };
    }
  }
  return { ok: true };
}

function limitFromEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}
