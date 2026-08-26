import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Agency-uploaded images live in Supabase Storage; no scraped sources.
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }],
  },
};

export default nextConfig;
