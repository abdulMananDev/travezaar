import type { ComponentType } from "react";

import { DocketTheme } from "@/components/themes/docket/DocketTheme";
import type { ItineraryThemeProps, ThemeKey } from "@/lib/themes/types";

/**
 * Theme key → renderer. `atlas` and `postcard` are seeded in the themes table
 * but not built yet, so they resolve to docket rather than 500ing a published
 * link. Register them here when they exist; nothing else changes.
 */
const THEMES: Partial<Record<ThemeKey, ComponentType<ItineraryThemeProps>>> = {
  docket: DocketTheme,
};

export const DEFAULT_THEME: ThemeKey = "docket";

export function resolveTheme(
  key: string | null | undefined,
): ComponentType<ItineraryThemeProps> {
  return THEMES[key as ThemeKey] ?? THEMES[DEFAULT_THEME]!;
}
