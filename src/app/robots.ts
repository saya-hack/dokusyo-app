import type { MetadataRoute } from "next";

// 個人のポートフォリオ用なので、検索エンジンにもAIにも載せない。
// 検索エンジンは巡回を止めると noindex（layout.tsx と next.config.ts）を読めず、URLだけが載ることがあるため、巡回は許して noindex で外す。
// AIの学習・回答用のクローラーは、巡回そのものを断る。
const AI_CRAWLERS = [
  "GPTBot",
  "ChatGPT-User",
  "OAI-SearchBot",
  "ClaudeBot",
  "Claude-User",
  "Claude-SearchBot",
  "anthropic-ai",
  "Google-Extended",
  "Applebot-Extended",
  "PerplexityBot",
  "Perplexity-User",
  "CCBot",
  "Bytespider",
  "Meta-ExternalAgent",
  "Amazonbot",
  "cohere-ai",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI_CRAWLERS, disallow: "/" },
      { userAgent: "*", allow: "/" },
    ],
  };
}
