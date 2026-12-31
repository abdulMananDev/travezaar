import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PDF export: both load files at runtime that bundling would lose.
  serverExternalPackages: ["playwright-core", "@sparticuz/chromium"],
  outputFileTracingIncludes: {
    "/trips/[[]id]/pdf": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
  images: {
    // Agency-uploaded images live in Supabase Storage; no scraped sources.
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }],
  },
};

export default nextConfig;
