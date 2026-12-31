"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { saveTrip, type TripResult } from "@/app/trips/actions";
import type { ItineraryBlocks } from "@/lib/schemas";

const DELAY_MS = 800;

/**
 * Saves `blocks` shortly after they stop changing, one request at a time.
 * `flush` finishes any pending save now and says whether everything is stored.
 */
export function useAutosave(id: string, blocks: ItineraryBlocks, updatedAt: string) {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(blocks);
  const latest = useRef(blocks);
  const stored = useRef(blocks);
  const version = useRef(updatedAt);
  const inFlight = useRef<Promise<boolean> | null>(null);

  const flush = useCallback((): Promise<boolean> => {
    inFlight.current ??= (async () => {
      while (stored.current !== latest.current) {
        const snapshot = latest.current;
        const result = await saveTrip(id, version.current, snapshot).catch(
          (): TripResult => ({
            ok: false,
            error: "Couldn't reach the server. Your changes aren't saved yet.",
          }),
        );
        if (!result.ok) {
          setError(result.error);
          return false;
        }
        version.current = result.updatedAt;
        stored.current = snapshot;
        setSaved(snapshot);
        setError(null);
      }
      return true;
    })().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, [id]);

  const dirty = blocks !== saved;

  useEffect(() => {
    latest.current = blocks;
    if (blocks === stored.current) return;
    const timer = setTimeout(flush, DELAY_MS);
    return () => clearTimeout(timer);
  }, [blocks, flush]);

  // Leaving inside the app saves; closing the tab can only warn.
  useEffect(() => () => void flush(), [flush]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return { dirty, error, flush, version };
}
