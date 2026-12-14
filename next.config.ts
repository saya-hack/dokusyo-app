import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 開発用のデータベース（PGlite）はWebAssemblyを使うため、バンドルせずそのまま読み込む
  serverExternalPackages: ["@electric-sql/pglite"],
  /* config options here */
  cacheComponents: true,
  // 検索エンジンに載せない。ページ以外（画像・robots.txt など）にも効くよう、すべての応答に付ける
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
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
