import "server-only";

import { GoogleGenAI, type Schema } from "@google/genai";

/**
 * Gemini client. Model IDs move fast — `gemini-2.5-*` is already retired for
 * new keys — so the id is env-overridable and the default is what this project
 * verified against.
 *
 * Cost discipline (CLAUDE.md): the draft model does prose + structure in one
 * call; the slice handed to it is capped hard in lib/ai/library.ts rather than
 * letting a big agency library inflate every request.
 */
const DRAFT_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.6-flash";

/** Enough for ~14 days of blocks; beyond that the brief is the problem. */
const MAX_OUTPUT_TOKENS = 8000;

let client: GoogleGenAI | null = null;

function gemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set");
  }
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

export type Usage = { model: string; inputTokens: number; outputTokens: number };

export class GenerationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** One structured call. The caller still validates the JSON it gets back. */
export async function generateJson({
  system,
  payload,
  schema,
}: {
  system: string;
  payload: string;
  schema: Schema;
}): Promise<{ json: unknown; usage: Usage }> {
  let response;
  try {
    response = await gemini().models.generateContent({
      model: DRAFT_MODEL,
      contents: payload,
      config: {
        systemInstruction: system,
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.4,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
      },
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    // Quota and key problems are the agent's to see, not a generic 500.
    const status = /quota|RESOURCE_EXHAUSTED|429/i.test(message) ? 429 : 502;
    throw new GenerationError(
      status === 429
        ? "Gemini quota exhausted. Try again shortly."
        : `Gemini call failed: ${message.slice(0, 200)}`,
      status,
    );
  }

  const text = response.text?.trim();
  if (!text) throw new GenerationError("Gemini returned an empty reply.", 502);

  try {
    return {
      json: JSON.parse(text),
      usage: {
        model: DRAFT_MODEL,
        inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
      },
    };
  } catch {
    throw new GenerationError("Gemini returned malformed JSON.", 502);
  }
}
