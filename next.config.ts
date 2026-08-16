import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Pins the workspace root to this project (a stray lockfile elsewhere on
  // the machine would otherwise make Turbopack guess the wrong root).
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
