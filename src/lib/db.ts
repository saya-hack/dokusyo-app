import "server-only";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";

// DATABASE_URL があれば Neon（本番）、なければ手元のファイルに保存する PGlite（開発用）を使う。
// どちらも PostgreSQL なので、同じ SQL がそのまま動く。

export type Row = Record<string, unknown>;
type Runner = (text: string, params?: unknown[]) => Promise<Row[]>;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS books (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    publisher TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'wishlist' CHECK (status IN ('wishlist', 'shelf', 'done')),
    learnings TEXT NOT NULL DEFAULT '',
    sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    impression TEXT NOT NULL DEFAULT '',
    application TEXT NOT NULL DEFAULT '',
    finished_on DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // あとから足した列。既存のデータベースにも追加されるよう、ここで足す
  `ALTER TABLE books ADD COLUMN IF NOT EXISTS isbn TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE books ADD COLUMN IF NOT EXISTS cover_url TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE books ADD COLUMN IF NOT EXISTS cover_link TEXT NOT NULL DEFAULT ''`,
  // 紙の本の定価（税抜、円）。openBD から取る。分からなければ NULL
  `ALTER TABLE books ADD COLUMN IF NOT EXISTS price INTEGER`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
    id SERIAL PRIMARY KEY,
    client TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS login_attempts_created_at ON login_attempts (created_at)`,
  `CREATE TABLE IF NOT EXISTS profile (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    content TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS recommendations (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL,
    sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    book_id INTEGER REFERENCES books(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // リコメンドの本の情報（Google Books と openBD から、提案を作るときに取る）
  `ALTER TABLE recommendations ADD COLUMN IF NOT EXISTS isbn TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE recommendations ADD COLUMN IF NOT EXISTS publisher TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE recommendations ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE recommendations ADD COLUMN IF NOT EXISTS cover_url TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE recommendations ADD COLUMN IF NOT EXISTS cover_link TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE recommendations ADD COLUMN IF NOT EXISTS price INTEGER`,
  `CREATE TABLE IF NOT EXISTS ai_usage (
    id SERIAL PRIMARY KEY,
    kind TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
];

async function createRunner(): Promise<Runner> {
  // E2Eテストでは、手元の .env.local に本番の DATABASE_URL があっても使わず、
  // 使い捨ての PGlite に書く。本番（Vercel）では、誤って設定されていたら起動させない
  const e2eDir = process.env.E2E_DATABASE_DIR;
  if (e2eDir && process.env.VERCEL) {
    throw new Error("E2E_DATABASE_DIR は Vercel では使えません");
  }
  const url = e2eDir ? undefined : process.env.DATABASE_URL;
  if (url) {
    const sql = neon(url);
    return async (text, params = []) => (await sql.query(text, params)) as Row[];
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = e2eDir || "./.data/pglite";
  mkdirSync(dirname(dir), { recursive: true });
  const local = new PGlite(dir);
  return async (text, params = []) => (await local.query<Row>(text, params)).rows;
}

// 開発中の再読み込みで接続が増えないよう、プロセス内で1つだけ保持する。
// テーブル定義を変えたときは、接続はそのままで定義だけ適用し直す
const globalForDb = globalThis as unknown as {
  dokushoDb?: Promise<Runner>;
  dokushoSchema?: { key: string; ready: Promise<void> };
};
const SCHEMA_KEY = SCHEMA.join(";");

async function getRunner(): Promise<Runner> {
  globalForDb.dokushoDb ??= createRunner();
  const run = await globalForDb.dokushoDb;
  if (globalForDb.dokushoSchema?.key !== SCHEMA_KEY) {
    globalForDb.dokushoSchema = {
      key: SCHEMA_KEY,
      ready: (async () => {
        for (const statement of SCHEMA) await run(statement);
      })(),
    };
  }
  await globalForDb.dokushoSchema.ready;
  return run;
}

export async function query<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  // ビルド時に事前生成せず、アクセスのたびにデータベースを読む
  await connection();
  const run = await getRunner();
  return (await run(text, params)) as T[];
}
