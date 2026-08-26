import type { ItineraryBlocks } from "@/lib/schemas";

/**
 * The contract every client-facing theme renders against. Themes receive
 * already-fetched data and nothing else — no Supabase client, no async — so a
 * second theme can be added without touching the data-fetching layer.
 */
export type ThemeBranding = {
  agencyName: string;
  logoUrl: string | null;
  /** Tenant hex; themes fall back to their own accent when null or invalid. */
  accentColor: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
};

export type ItineraryThemeProps = {
  blocks: ItineraryBlocks;
  branding: ThemeBranding;
};

export const THEME_KEYS = ["docket", "atlas", "postcard"] as const;
export type ThemeKey = (typeof THEME_KEYS)[number];

/**
 * A tenant-supplied colour lands in a CSS custom property, so it is validated
 * as a hex literal rather than trusted into the stylesheet.
 */
export function safeAccent(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed)
    ? trimmed
    : null;
}
