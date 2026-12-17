import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Keep review/build output separate from an already-running local dev server.
  distDir:
    process.env.LYORA_ISOLATED_BUILD === "1" ? ".local/next-review" : ".next",
  typescript: {
    tsconfigPath:
      process.env.LYORA_ISOLATED_BUILD === "1"
        ? "tsconfig.review.json"
        : "tsconfig.json",
  },
  serverExternalPackages: ["pg", "pdfkit"],
  outputFileTracingIncludes: { "/api/admin/*": ["./public/fonts/**/*"] },
  // Preview mail and local database/browser artifacts must never enter deployments.
  outputFileTracingExcludes: {
    "/*": ["./.local/**/*", "./.env", "./.env.*"],
    "next-server": ["./.local/**/*", "./.env", "./.env.*"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;
