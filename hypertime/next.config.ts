import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Nearly every page depends on who is signed in, so pages render per request.
  // Cache Components would force a Suspense boundary around each of them.
  cacheComponents: false,
  serverExternalPackages: ["sharp", "pg"],
  images: {
    qualities: [75, 88],
    minimumCacheTTL: 60 * 60 * 24,
    localPatterns: [{ pathname: "/art/**" }, { pathname: "/api/files/**" }],
    // Codex entries imported from the DC wiki keep their original image host.
    remotePatterns: [{ protocol: "https", hostname: "static.wikia.nocookie.net", pathname: "/marvel_dc/**" }],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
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
