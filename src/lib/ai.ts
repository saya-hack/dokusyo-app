import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type {
  BetaContentBlock,
  BetaMessageParam,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { z } from "zod";
import type { Source } from "./books";

// AI の処理は「調べる」と「整理する」の2段階に分けている。
//   1. 調べる：Web 検索を使い、出典の URL 付きで調査メモを書かせる
//   2. 整理する：調査メモだけを材料に、決まった形（JSON）にまとめさせる
// 出典は、1 で実際に検索結果として返ってきた URL だけを残す。
// AI が検索結果にない URL を書いても、画面には出ない。

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

// Haiku は試験用。Web 検索は旧版（検索結果の絞り込み機能なし）だけが使え、
// 断られたときの自動切り替えにも対応していない
const IS_HAIKU = MODEL.startsWith("claude-haiku");

// 安全上の理由で断られたとき、サーバー側で別のモデルに切り替えて続ける設定
const BASE = IS_HAIKU
  ? { model: MODEL }
  : {
      model: MODEL,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default" as const,
    };

function webSearchTool(maxSearches: number) {
  const options = {
    name: "web_search" as const,
    max_uses: maxSearches,
    user_location: { type: "approximate" as const, country: "JP", timezone: "Asia/Tokyo" },
  };
  return IS_HAIKU
    ? { type: "web_search_20250305" as const, ...options }
    : { type: "web_search_20260209" as const, ...options };
}

export class AiError extends Error {}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

function toAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof Anthropic.AuthenticationError) {
    return new AiError("APIキーが正しく設定されていません。");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new AiError("AIの利用が混み合っています。少し待ってから試してください。");
  }
  if (error instanceof Anthropic.APIError) {
    return new AiError(`AIの呼び出しに失敗しました（${error.status ?? "接続エラー"}）。`);
  }
  return new AiError("AIの呼び出しに失敗しました。");
}

type Research = { notes: string; sources: Map<string, string> };

/** 費用を確かめるため、1回の呼び出しで使った量をサーバーのログに残す */
function logUsage(step: string, usage: {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null } | null;
}): void {
  console.info(
    `[ai-usage] model=${MODEL} step=${step} input=${usage.input_tokens} ` +
      `cache_read=${usage.cache_read_input_tokens ?? 0} output=${usage.output_tokens} ` +
      `web_search=${usage.server_tool_use?.web_search_requests ?? 0}`,
  );
}

function collect(blocks: BetaContentBlock[], research: Research): void {
  for (const block of blocks) {
    if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
      for (const result of block.content) {
        research.sources.set(result.url, result.title);
      }
    }
    if (block.type === "text") {
      research.notes += block.text;
      for (const citation of block.citations ?? []) {
        if (citation.type === "web_search_result_location") {
          research.sources.set(citation.url, citation.title ?? citation.url);
        }
      }
    }
  }
}

const RESEARCH_SYSTEM = `あなたは読書の調査担当です。Web検索で調べ、日本語で調査メモを書きます。
- 検索で確かめられた内容だけを書き、推測で補わない
- 各内容に、根拠にしたページのURLを添える
- 本の本文を長く引用しない`;

async function research(prompt: string, maxSearches: number): Promise<Research> {
  const result: Research = { notes: "", sources: new Map() };
  const messages: BetaMessageParam[] = [{ role: "user", content: prompt }];

  // 検索が長引くと pause_turn で一度止まるので、続きから再開する（最大3回）
  for (let i = 0; i < 3; i++) {
    const response = await getClient().beta.messages.create({
      ...BASE,
      max_tokens: 16000,
      system: RESEARCH_SYSTEM,
      tools: [webSearchTool(maxSearches)],
      messages,
      // 既定の考える深さはモデルごとに違う（Opus 5.5 は medium、Sonnet 5.5 は high）ため、明示してそろえる
      output_config: { effort: "medium" },
    });
    collect(response.content, result);
    logUsage("research", response.usage);

    if (response.stop_reason === "refusal") {
      throw new AiError("AIがこの依頼に応じませんでした。内容を変えて試してください。");
    }
    if (response.stop_reason !== "pause_turn") return result;
    messages.push({ role: "assistant", content: response.content });
  }
  return result;
}

async function structure<T extends z.ZodType>(
  schema: T,
  system: string,
  input: string,
): Promise<z.infer<T>> {
  const response = await getClient().beta.messages.parse({
    ...BASE,
    max_tokens: 8000,
    system,
    messages: [{ role: "user", content: input }],
    output_config: { format: betaZodOutputFormat(schema), effort: "low" },
  });
  logUsage("structure", response.usage);
  if (response.stop_reason === "refusal") {
    throw new AiError("AIがこの依頼に応じませんでした。内容を変えて試してください。");
  }
  if (!response.parsed_output) {
    throw new AiError("AIの出力を読み取れませんでした。もう一度試してください。");
  }
  return response.parsed_output;
}

function sourcesText(sources: Map<string, string>): string {
  return [...sources].map(([url, title]) => `- ${title}: ${url}`).join("\n");
}

/** AI が挙げた URL のうち、検索結果に実際にあったものだけを残す */
function verifiedSources(urls: string[], found: Map<string, string>): Source[] {
  const seen = new Set<string>();
  const list: Source[] = [];
  for (const url of urls) {
    if (found.has(url) && !seen.has(url)) {
      seen.add(url);
      list.push({ url, title: found.get(url) ?? url });
    }
  }
  return list;
}

// ---- 本の候補を探す ----

const CandidatesSchema = z.object({
  candidates: z
    .array(
      z.object({
        title: z.string().describe("正式なタイトル"),
        author: z.string().describe("著者名。分からなければ空文字"),
        publisher: z.string().describe("出版社。分からなければ空文字"),
        year: z.string().describe("出版年。分からなければ空文字"),
        isbn: z.string().describe("ISBN-13（ハイフンなしの13桁）。調査メモで確かめられなければ空文字"),
        description: z.string().describe("内容の短い紹介（100字程度）"),
      }),
    )
    .describe("該当しそうな本。最大5件。見つからなければ空配列"),
});

export type Candidate = z.infer<typeof CandidatesSchema>["candidates"][number];

export async function findCandidates(title: string, author: string): Promise<Candidate[]> {
  try {
    const found = await research(
      `次の本を特定するため、Web検索で書誌情報を調べてください。
タイトル：${title}
${author ? `著者：${author}` : "著者：（指定なし）"}

同じタイトルや似たタイトルの別の本があれば、それも挙げてください。
各本について、正式なタイトル、著者、出版社、出版年、ISBN-13、内容の短い紹介を書いてください。
版によってISBNが違うので、どの版のISBNかを取り違えないでください。`,
      3,
    );
    const result = await structure(
      CandidatesSchema,
      "調査メモに書かれている本だけを、指定の形式で最大5件に整理してください。メモにない本を足さないでください。",
      `調査メモ：\n${found.notes}`,
    );
    return result.candidates.slice(0, 5);
  } catch (error) {
    throw toAiError(error);
  }
}

// ---- この本で学べること ----

const LearningsSchema = z.object({
  overview: z.string().describe("この本で学べることの要約（2〜3文）"),
  points: z.array(z.string()).describe("学べることを具体的に3〜6項目。各項目は1〜2文"),
  source_urls: z.array(z.string()).describe("根拠にした調査メモ中のURL"),
});

export async function summarizeLearnings(book: {
  title: string;
  author: string;
  publisher: string;
}): Promise<{ learnings: string; sources: Source[] }> {
  try {
    const found = await research(
      `本「${book.title}」（著者：${book.author || "不明"}、出版社：${book.publisher || "不明"}）について、
書評、レビュー記事、出版社の内容紹介をWeb検索で集め、この本から学べることを調べてください。
別の本と取り違えないよう、著者と出版社が一致するか確かめてください。`,
      5,
    );
    if (found.sources.size === 0) {
      throw new AiError("この本の書評などが検索で見つかりませんでした。");
    }
    const result = await structure(
      LearningsSchema,
      `調査メモだけを材料に、この本で学べることを整理してください。
- メモに書かれていないことは書かない
- 読む人が「何が身につくか」を具体的に想像できる書き方にする
- 調査の方法や限界（「レビューに基づく」「本文は確認できていない」など）は書かない。
  画面の出典の近くに決まった注意書きを別に表示するため
- source_urls には、使った内容の根拠となるURLを、メモの出典一覧から選んで入れる`,
      `調査メモ：\n${found.notes}\n\n出典一覧：\n${sourcesText(found.sources)}`,
    );
    const learnings = [result.overview, "", ...result.points.map((p) => `- ${p}`)].join("\n");
    return { learnings, sources: verifiedSources(result.source_urls, found.sources) };
  } catch (error) {
    throw toAiError(error);
  }
}

// ---- 公開ページに載る文章の共通ルール（自分への応用・リコメンドの理由） ----

// 「自分について」には私的な事情も書けるため、公開される文章へ持ち出す範囲をここで絞る
const PUBLIC_TEXT_RULE = `- この文章は公開ページに載る。「自分について」の内容は一般的な言い方にとどめ、
  個人を特定できる情報や、健康・家族などの私的な事情は書かない`;

// ---- 自分への応用 ----

const ApplicationSchema = z.object({
  points: z
    .array(z.string())
    .describe("応用の仕方をちょうど3項目。どんな場面で、何をするかが分かるように1〜2文で"),
});

const APPLICATION_COUNT = 3;

export async function suggestApplication(input: {
  title: string;
  learnings: string;
  impression: string;
  profile: string;
}): Promise<string> {
  try {
    const result = await structure(
      ApplicationSchema,
      `読書で得た知識を、読んだ本人が自分の生活や仕事にどう応用できるかを提案してください。
- 本人の感想に書かれた関心や気づきを優先する
- 「自分について」の内容に合わせ、本人の状況で実際にできることにする
- 長期目線で、この先何年も仕事や生活の中で繰り返し使える考え方・習慣にする。
  今週だけ・今の作業だけで終わる一回きりの行動にはしない
- 転職活動（応募・面接・選考など）のような、期間の限られた目的には結びつけない
- 一般論で終わらせず、どんな場面で何をするかを具体的に書く
- ちょうど${APPLICATION_COUNT}項目にし、似た内容を重ねない
${PUBLIC_TEXT_RULE}`,
      `本：${input.title}

この本で学べること：
${input.learnings || "（未記入）"}

本人の感想：
${input.impression || "（未記入）"}

自分について：
${input.profile || "（未登録）"}`,
    );
    // 項目数は指示で決めているが、多く返ってきた場合も3項目に収める
    return result.points
      .slice(0, APPLICATION_COUNT)
      .map((p) => `- ${p}`)
      .join("\n");
  } catch (error) {
    throw toAiError(error);
  }
}

// ---- リコメンド ----

const RecommendSchema = z.object({
  items: z
    .array(
      z.object({
        title: z.string(),
        author: z.string(),
        reason: z.string().describe("この人に勧める理由（2〜3文）"),
        source_urls: z.array(z.string()).describe("本の実在と内容を確かめたURL"),
      }),
    )
    .describe("勧める本を3冊"),
});

export async function recommendBooks(input: {
  profile: string;
  books: { title: string; author: string; status: string; impression: string }[];
  /** これまでに提案した本。同じ本を何度も勧めないよう、候補から外させる */
  recommended: { title: string; author: string }[];
}): Promise<{ title: string; author: string; reason: string; sources: Source[] }[]> {
  try {
    const recommendedList =
      input.recommended.map((r) => `- ${r.title}（${r.author || "著者不明"}）`).join("\n") || "（まだなし）";
    const bookList =
      input.books
        .map(
          (b) =>
            `- ${b.title}（${b.author || "著者不明"}、${b.status}）${
              b.impression ? `感想：${b.impression.slice(0, 200)}` : ""
            }`,
        )
        .join("\n") || "（まだ登録なし）";

    const found = await research(
      `次の人に、次に読む本を3冊勧めたいです。Web検索で候補を探し、実在すること、内容、著者を確かめてください。
すでに登録されている本と、これまでに提案した本は除いてください（版や副題の表記が違うだけの同じ本も除く）。

自分について：
${input.profile || "（未登録）"}

登録済みの本：
${bookList}

これまでに提案した本：
${recommendedList}`,
      6,
    );
    const result = await structure(
      RecommendSchema,
      `調査メモだけを材料に、勧める本を3冊整理してください。
- メモで実在と内容を確かめられた本だけを選ぶ
${PUBLIC_TEXT_RULE.replace("この文章", "理由")}
- 理由には本の内容と、この人に合う点だけを書く。出典・調べ方・確認の程度
  （「複数の出典で確認できる」「〜とされている」など）には触れない。
  画面では出典を別に表示し、Web検索で確かめた旨も見出しの説明に書いてあるため
- source_urls には、メモの出典一覧からその本の根拠となるURLを入れる`,
      `調査メモ：\n${found.notes}\n\n出典一覧：\n${sourcesText(found.sources)}`,
    );
    return result.items
      .map((item) => ({
        title: item.title,
        author: item.author,
        reason: item.reason,
        sources: verifiedSources(item.source_urls, found.sources),
      }))
      .filter((item) => item.sources.length > 0); // 実在を確かめられなかった本は出さない
  } catch (error) {
    throw toAiError(error);
  }
}
