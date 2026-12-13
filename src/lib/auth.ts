import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { query } from "@/lib/db";

// 管理者は本人1人だけなので、環境変数のパスワード1つでログインする。
// ログイン状態は、有効期限と署名を入れた Cookie で持つ。

const COOKIE_NAME = "dokusho_session";
const SESSION_DAYS = 14;

// 総当たり対策：15分のあいだに同じ接続元から5回、全体で30回失敗したら、ログインを受け付けない。
// ただし全体の上限は、以前ログインに成功したブラウザには当てない。他人がわざと失敗を重ねて本人を締め出せないようにするため
const LOCK_MINUTES = 15;
const MAX_FAILURES_PER_CLIENT = 5;
const MAX_FAILURES_TOTAL = 30;

// ログインに成功したブラウザに残す印。有効期限と署名を入れる（ログイン状態の Cookie とは署名の対象を分ける）
const TRUSTED_COOKIE_NAME = "dokusho_trusted";
const TRUSTED_DAYS = 180;

// 本番では短いパスワードを受け付けない
const MIN_PASSWORD_LENGTH = 16;

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error("SESSION_SECRET が設定されていないか、短すぎます（32文字以上）");
  }
  return value;
}

function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  // 長さの違いで比較時間が変わらないよう、ハッシュにそろえてから比べる
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** 「有効期限.署名」の形の Cookie を確かめる。prefix は署名の対象に付ける前置き */
async function isValidSignedExpiry(token: string | undefined, prefix: string): Promise<boolean> {
  if (!token) return false;
  const [expires, signature] = token.split(".");
  // 期限は数字だけ。前置きを付けた値を別の Cookie に流用されないよう、先に形を確かめる
  if (!expires || !signature || !/^\d+$/.test(expires)) return false;
  if (!safeEqual(sign(prefix + expires), signature)) return false;
  await connection(); // 現在時刻はアクセスのたびに読む
  return Number(expires) > Date.now();
}

export async function isAdmin(): Promise<boolean> {
  return isValidSignedExpiry((await cookies()).get(COOKIE_NAME)?.value, "");
}

/** 管理者でなければログイン画面へ移す。画面の表示で使う */
export async function requireAdminPage(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

/** 管理者でなければ例外にする。Server Action の先頭で必ず呼ぶ */
export async function assertAdmin(): Promise<void> {
  if (!(await isAdmin())) throw new Error("ログインが必要です");
}

/** 接続元の識別子。IPアドレスそのものは保存せず、署名用の鍵でハッシュにしたものを使う */
async function clientKey(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return sign("login:" + ip);
}

/**
 * 以前ログインに成功したブラウザか。印の署名と有効期限を確かめる。
 * 印はサーバーに記録しないので、個別には取り消せない。すべて無効にするには SESSION_SECRET を変える
 */
async function isTrustedBrowser(): Promise<boolean> {
  return isValidSignedExpiry((await cookies()).get(TRUSTED_COOKIE_NAME)?.value, "trusted:");
}

async function isLocked(client: string, trusted: boolean): Promise<boolean> {
  const [row] = await query<{ mine: string; total: string }>(
    `SELECT count(*) FILTER (WHERE client = $1) AS mine, count(*) AS total
       FROM login_attempts WHERE created_at > now() - make_interval(mins => $2)`,
    [client, LOCK_MINUTES],
  );
  if (Number(row.mine) >= MAX_FAILURES_PER_CLIENT) return true;
  return !trusted && Number(row.total) >= MAX_FAILURES_TOTAL;
}

async function recordFailure(client: string): Promise<void> {
  await query("INSERT INTO login_attempts (client) VALUES ($1)", [client]);
  await query("DELETE FROM login_attempts WHERE created_at < now() - interval '1 day'");
}

export type LoginResult = "ok" | "wrong" | "locked";

export async function verifyPasswordAndLogin(password: string): Promise<LoginResult> {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) throw new Error("ADMIN_PASSWORD が設定されていません");
  if (process.env.NODE_ENV === "production" && expected.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD は${MIN_PASSWORD_LENGTH}文字以上にしてください`);
  }

  const client = await clientKey();
  if (await isLocked(client, await isTrustedBrowser())) return "locked";
  if (!safeEqual(password, expected)) {
    await recordFailure(client);
    return "wrong";
  }
  await query("DELETE FROM login_attempts WHERE client = $1", [client]);

  const cookieStore = await cookies();
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  } as const;
  const expires = String(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  cookieStore.set(COOKIE_NAME, `${expires}.${sign(expires)}`, {
    ...cookieOptions,
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  // ログアウトしても印は残す。次に締め出されたときも、このブラウザからは入れる
  const trustedExpires = String(Date.now() + TRUSTED_DAYS * 24 * 60 * 60 * 1000);
  cookieStore.set(TRUSTED_COOKIE_NAME, `${trustedExpires}.${sign("trusted:" + trustedExpires)}`, {
    ...cookieOptions,
    maxAge: TRUSTED_DAYS * 24 * 60 * 60,
  });
  return "ok";
}

export async function logout(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}
