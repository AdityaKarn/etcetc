import type { NextConfig } from "next";

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;
const isLocal = supabase ? ["localhost", "127.0.0.1"].includes(supabase.hostname) : false;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: supabase
      ? [new URL("/storage/v1/object/public/media/**", supabase.origin)]
      : [],
    // Only for a Supabase running on this machine during development.
    dangerouslyAllowLocalIP: isLocal,
    qualities: [60, 75, 85],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      // A booking link is private, so never pass it on.
      { source: "/booking/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
