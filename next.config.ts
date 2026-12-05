import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  /**
   * PGlite ships WebAssembly and resolves it relative to its own package.
   * Bundling it breaks that resolution, so it stays external and is required
   * at runtime like any other node module.
   */
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default config;
