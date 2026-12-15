import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@vash/engine", "@vash/schema"],
  // Native rendering library for server-side PNG export: load it as-is rather than bundling its binary.
  serverExternalPackages: ["@napi-rs/canvas"],
  // The captions speech model: its folder names carry the version, so a browser can keep the files for good.
  async headers() {
    return [{ source: "/models/:path*", headers: [{ key: "cache-control", value: "public, max-age=31536000, immutable" }] }];
  },
};

export default config;
