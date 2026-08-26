import "server-only";

import { GoogleGenAI } from "@google/genai";

/**
 * Gemini client. Model IDs move fast — `gemini-2.5-*` is already retired for
 * new keys — so the id is env-overridable and the default is what this project
 * verified against.
 *
 * Cost discipline (CLAUDE.md): the draft model does prose + structure in one
 * call; the slice handed to it is capped hard in lib/ai/library.ts rather than
 * letting a big agency library inflate every request.
 */
export const DRAFT_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.6-flash";

/** Enough for ~14 days of blocks; beyond that the brief is the problem. */
export const MAX_OUTPUT_TOKENS = 8000;

let client: GoogleGenAI | null = null;

export function gemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set");
  }
  client ??= new GoogleGenAI({ apiKey });
  return client;
}
