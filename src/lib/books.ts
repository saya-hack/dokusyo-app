import "server-only";
import { query } from "./db";

export const STATUSES = ["wishlist", "shelf", "done"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  wishlist: "購入予定",
  shelf: "本棚",
  done: "読了",
};

export function isStatus(value: unknown): value is Status {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

export type Source = { title: string; url: string };

export type Book = {
  id: number;
  title: string;
  author: string;
  publisher: string;
  description: string;
  isbn: string;
  cover_url: string;
  cover_link: string;
  /** 紙の本の定価（税抜、円）。分からなければ null */
  price: number | null;
  status: Status;
  learnings: string;
  sources: Source[];
  impression: string;
  application: string;
  finished_on: string | null;
  updated_at: string;
};

export type Recommendation = {
  id: number;
  title: string;
  author: string;
  reason: string;
  sources: Source[];
  book_id: number | null;
  created_at: string;
} & RecommendationDetails;

/** リコメンドの本の情報。Google Books で見つからなかったときは空（定価は null） */
export type RecommendationDetails = {
  isbn: string;
  publisher: string;
  description: string;
  cover_url: string;
  cover_link: string;
  price: number | null;
};

const RECOMMENDATION_COLUMNS = `id, title, author, reason, sources, book_id, created_at::text AS created_at,
    isbn, publisher, description, cover_url, cover_link, price`;

// 日付はドライバーごとに型が変わらないよう、SQL で文字列にしてから受け取る
const BOOK_COLUMNS = `id, title, author, publisher, description, isbn, cover_url, cover_link, price, status, learnings, sources,
  impression, application, finished_on::text AS finished_on, updated_at::text AS updated_at`;

export async function listBooks(): Promise<Book[]> {
  return query<Book>(
    `SELECT ${BOOK_COLUMNS} FROM books
     ORDER BY finished_on DESC NULLS LAST, updated_at DESC`,
  );
}

export async function getBook(id: number): Promise<Book | null> {
  if (!Number.isInteger(id)) return null;
  const rows = await query<Book>(`SELECT ${BOOK_COLUMNS} FROM books WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function insertBook(input: {
  title: string;
  author: string;
  publisher: string;
  description: string;
  isbn: string;
  status: Status;
}): Promise<number> {
  const rows = await query<{ id: number }>(
    `INSERT INTO books (title, author, publisher, description, isbn, status)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [input.title, input.author, input.publisher, input.description, input.isbn, input.status],
  );
  return rows[0].id;
}

export async function setCover(id: number, cover: { url: string; link: string } | null): Promise<void> {
  await query(`UPDATE books SET cover_url = $2, cover_link = $3 WHERE id = $1`, [
    id,
    cover?.url ?? "",
    cover?.link ?? "",
  ]);
}

export async function setPrice(id: number, price: number | null): Promise<void> {
  await query(`UPDATE books SET price = $2 WHERE id = $1`, [id, price]);
}

export async function updateBook(
  id: number,
  input: {
    title: string;
    author: string;
    isbn: string;
    status: Status;
    learnings: string;
    sources: Source[];
    impression: string;
    application: string;
    finished_on: string | null;
  },
): Promise<void> {
  await query(
    `UPDATE books SET title = $2, author = $3, status = $4, learnings = $5, sources = $6::jsonb,
       impression = $7, application = $8, finished_on = $9::date, isbn = $10, updated_at = now()
     WHERE id = $1`,
    [
      id,
      input.title,
      input.author,
      input.status,
      input.learnings,
      JSON.stringify(input.sources),
      input.impression,
      input.application,
      input.finished_on,
      input.isbn,
    ],
  );
}

export async function deleteBook(id: number): Promise<void> {
  await query(`DELETE FROM books WHERE id = $1`, [id]);
}

export async function getProfile(): Promise<string> {
  const rows = await query<{ content: string }>(`SELECT content FROM profile WHERE id = 1`);
  return rows[0]?.content ?? "";
}

export async function saveProfile(content: string): Promise<void> {
  await query(
    `INSERT INTO profile (id, content, updated_at) VALUES (1, $1, now())
     ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, updated_at = now()`,
    [content],
  );
}

export async function listRecommendations(): Promise<Recommendation[]> {
  return query<Recommendation>(
    `SELECT ${RECOMMENDATION_COLUMNS} FROM recommendations ORDER BY created_at DESC, id ASC`,
  );
}

export async function insertRecommendations(
  items: ({ title: string; author: string; reason: string; sources: Source[] } & RecommendationDetails)[],
): Promise<void> {
  for (const item of items) {
    await query(
      `INSERT INTO recommendations (title, author, reason, sources, isbn, publisher, description, cover_url, cover_link, price)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, $10)`,
      [
        item.title,
        item.author,
        item.reason,
        JSON.stringify(item.sources),
        item.isbn,
        item.publisher,
        item.description,
        item.cover_url,
        item.cover_link,
        item.price,
      ],
    );
  }
}

export async function getRecommendation(id: number): Promise<Recommendation | null> {
  const rows = await query<Recommendation>(
    `SELECT ${RECOMMENDATION_COLUMNS} FROM recommendations WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function linkRecommendation(id: number, bookId: number): Promise<void> {
  await query(`UPDATE recommendations SET book_id = $2 WHERE id = $1`, [id, bookId]);
}

export async function deleteRecommendation(id: number): Promise<void> {
  await query(`DELETE FROM recommendations WHERE id = $1`, [id]);
}

// ---- AI の利用回数（1日の上限） ----

export function dailyLimit(): number {
  const value = Number(process.env.AI_DAILY_LIMIT ?? "20");
  return Number.isFinite(value) && value > 0 ? value : 20;
}

/** 日本時間の今日、AIを使った回数 */
export async function usageToday(): Promise<number> {
  const rows = await query<{ count: string | number }>(
    `SELECT count(*) AS count FROM ai_usage
     WHERE created_at >= (date_trunc('day', now() AT TIME ZONE 'Asia/Tokyo') AT TIME ZONE 'Asia/Tokyo')`,
  );
  return Number(rows[0]?.count ?? 0);
}

/** 上限内なら利用を記録して true を返す。失敗した呼び出しも回数に数える */
export async function consumeUsage(kind: string): Promise<boolean> {
  if ((await usageToday()) >= dailyLimit()) return false;
  await query(`INSERT INTO ai_usage (kind) VALUES ($1)`, [kind]);
  return true;
}
