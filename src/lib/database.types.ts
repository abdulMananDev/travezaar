/**
 * Hand-written to match supabase/migrations/0001_init.sql.
 * Regenerate once the project is linked:
 *   npx supabase gen types typescript --linked > src/lib/database.types.ts
 */
import type { ItineraryBlocks, TripBrief } from "@/lib/schemas";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "owner" | "agent";
export type ItineraryStatus = "draft" | "published" | "archived";

type Timestamps = { created_at: string };

export type TenantRow = Timestamps & {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  brand: Json;
  /** Client-facing trading name; falls back to `name`. */
  agency_name: string | null;
  /** Hex. Overrides the client-facing theme's accent. */
  accent_color: string | null;
  contact_email: string | null;
  contact_phone: string | null;
};

export type ProfileRow = Timestamps & {
  id: string;
  tenant_id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
};

export type HotelRow = Timestamps & {
  id: string;
  tenant_id: string;
  name: string;
  city: string;
  category: string | null;
  description: string | null;
  images: string[];
  inclusions: string[];
  updated_at: string;
};

export type ActivityRow = Timestamps & {
  id: string;
  tenant_id: string;
  name: string;
  city: string;
  description: string | null;
  images: string[];
  min_age: number | null;
  updated_at: string;
};

export type ThemeRow = Timestamps & {
  id: string;
  tenant_id: string | null;
  key: string;
  name: string;
  tokens: Json;
};

export type TripBriefRow = Timestamps & {
  id: string;
  tenant_id: string;
  created_by: string | null;
  client_name: string | null;
  trip_type: string | null;
  brief: TripBrief;
  is_template: boolean;
  template_label: string | null;
  updated_at: string;
};

export type ItineraryRow = Timestamps & {
  id: string;
  tenant_id: string;
  trip_brief_id: string | null;
  created_by: string | null;
  theme_id: string | null;
  title: string;
  blocks: ItineraryBlocks;
  status: ItineraryStatus;
  public_slug: string | null;
  version: number;
  published_at: string | null;
  updated_at: string;
};

export type ItineraryVersionRow = Timestamps & {
  id: string;
  tenant_id: string;
  itinerary_id: string;
  version: number;
  blocks: ItineraryBlocks;
  change_note: string | null;
  created_by: string | null;
};

type Table<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Partial<Row> & Pick<Row, Required>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      tenants: Table<TenantRow, "name" | "slug">;
      profiles: Table<ProfileRow, "id" | "tenant_id" | "email">;
      hotels: Table<HotelRow, "tenant_id" | "name" | "city">;
      activities: Table<ActivityRow, "tenant_id" | "name" | "city">;
      themes: Table<ThemeRow, "key" | "name">;
      trip_briefs: Table<TripBriefRow, "tenant_id" | "brief">;
      itineraries: Table<ItineraryRow, "tenant_id" | "title" | "blocks">;
      itinerary_versions: Table<
        ItineraryVersionRow,
        "tenant_id" | "itinerary_id" | "version" | "blocks"
      >;
    };
    Views: Record<string, never>;
    Functions: {
      current_tenant_id: { Args: Record<string, never>; Returns: string };
      get_published_itinerary: { Args: { p_slug: string }; Returns: Json };
    };
    Enums: {
      user_role: UserRole;
      itinerary_status: ItineraryStatus;
      trip_pace: "Relaxed" | "Balanced" | "Packed";
    };
    CompositeTypes: Record<string, never>;
  };
};
