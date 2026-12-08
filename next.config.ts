import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 開発用のデータベース（PGlite）はWebAssemblyを使うため、バンドルせずそのまま読み込む
  serverExternalPackages: ["@electric-sql/pglite"],
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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
