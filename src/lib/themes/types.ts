import type { PublicItineraryBlocks } from "@/lib/schemas";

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
  blocks: PublicItineraryBlocks;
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

/** Black or white, whichever reads better on a tenant's colour (WCAG contrast). */
export function readableOn(hex: string): "#ffffff" | "#101418" {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.057
    ? "#ffffff"
    : "#101418";
}

/** Image and logo URLs come from tenant data; only https is rendered. */
export function safeImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}
