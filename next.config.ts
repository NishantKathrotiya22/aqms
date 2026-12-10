import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"] },
    },
  },
  experimental: {
    serverActions: { bodySizeLimit: "11mb" }, // evidence uploads up to 10 MB
  },
};

export default nextConfig;
