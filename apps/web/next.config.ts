import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@vash/engine", "@vash/schema"],
  // Native rendering library for server-side PNG export: load it as-is rather than bundling its binary.
  serverExternalPackages: ["@napi-rs/canvas"],
};

export default config;
