import type { NextConfig } from "next";
import vercelConfig from "./vercel.json" with { type: "json" };

const frontendRewrites = vercelConfig.rewrites
  .filter(({ source }) => !source.startsWith("/api/"))
  .map(({ source, destination }) => ({
    source: source.replace(/\/\(\.\*\)$/, "/:path*"),
    destination,
  }));

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  rewrites: async () => frontendRewrites,
  experimental: {
    agentUpgrade: "security",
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
