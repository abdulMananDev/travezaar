import "server-only";

import { NextResponse } from "next/server";

/**
 * Per-agency ceilings on AI calls, so one tenant (or one stuck client) can't
 * run up the Gemini bill. Fixed windows counted in Upstash over its REST API.
 * Revisions are smaller and come in bursts, so they get their own, higher limit.
 */
const LIMITS = {
  drafts: {
    minute: limitFromEnv("DRAFTS_PER_MINUTE", 5),
    day: limitFromEnv("DRAFTS_PER_DAY", 100),
  },
  revisions: {
    minute: limitFromEnv("REVISIONS_PER_MINUTE", 10),
    day: limitFromEnv("REVISIONS_PER_DAY", 300),
  },
};

export type RateLimitResult =
  | { ok: true }
  | { ok: false; status: 429 | 503; message: string; retryAfter?: number };

export async function limitAi(
  kind: keyof typeof LIMITS,
  tenantId: string,
): Promise<RateLimitResult> {
  const windows = [
    { name: "minute", seconds: 60, max: LIMITS[kind].minute },
    { name: "day", seconds: 86_400, max: LIMITS[kind].day },
  ];
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    if (process.env.NODE_ENV !== "production") return { ok: true };
    // An unmetered paid endpoint is worse than a loud misconfiguration.
    console.error("[rate-limit] UPSTASH_REDIS_REST_URL / _TOKEN are not set");
    return {
      ok: false,
      status: 503,
      message: "AI isn't configured on this server yet.",
    };
  }

  const now = Math.floor(Date.now() / 1000);
  const keys = windows.map(
    (w) => `${kind}:${tenantId}:${w.name}:${Math.floor(now / w.seconds)}`,
  );

  let counts: number[];
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(
        windows.flatMap((w, i) => [
          ["INCR", keys[i]],
          ["EXPIRE", keys[i], w.seconds],
        ]),
      ),
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`Upstash answered ${res.status}`);
    const results: { result?: unknown }[] = await res.json();
    counts = windows.map((_, i) => Number(results[i * 2]?.result));
    if (counts.some(Number.isNaN)) throw new Error("Unexpected Upstash reply");
  } catch (cause) {
    // A Redis outage shouldn't stop agents working; it is logged, not hidden.
    console.error("[rate-limit] check failed, allowing the call", cause);
    return { ok: true };
  }

  // Longest window first: "try tomorrow" beats "try in a minute" if both apply.
  for (let i = windows.length - 1; i >= 0; i--) {
    const w = windows[i];
    if (counts[i] > w.max) {
      return {
        ok: false,
        status: 429,
        retryAfter: w.seconds - (now % w.seconds),
        message:
          w.name === "day"
            ? `Your agency has used its ${w.max} ${kind} for today.`
            : `Too many ${kind} at once. Try again in a minute.`,
      };
    }
  }
  return { ok: true };
}

/** The refusal as a response, for route handlers. */
export function limitResponse(limit: Extract<RateLimitResult, { ok: false }>) {
  return NextResponse.json(
    { error: limit.message },
    {
      status: limit.status,
      headers: limit.retryAfter
        ? { "retry-after": String(limit.retryAfter) }
        : undefined,
    },
  );
}

function limitFromEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}
