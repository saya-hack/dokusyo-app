import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";

// 管理者は本人1人だけなので、環境変数のパスワード1つでログインする。
// ログイン状態は、有効期限と署名を入れた Cookie で持つ。

const COOKIE_NAME = "dokusho_session";
const SESSION_DAYS = 14;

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

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return false;
  const [expires, signature] = token.split(".");
  if (!expires || !signature) return false;
  if (!safeEqual(sign(expires), signature)) return false;
  await connection(); // 現在時刻はアクセスのたびに読む
  return Number(expires) > Date.now();
}

/** 管理者でなければログイン画面へ移す。画面の表示で使う */
export async function requireAdminPage(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

/** 管理者でなければ例外にする。Server Action の先頭で必ず呼ぶ */
export async function assertAdmin(): Promise<void> {
  if (!(await isAdmin())) throw new Error("ログインが必要です");
}

export async function verifyPasswordAndLogin(password: string): Promise<boolean> {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) throw new Error("ADMIN_PASSWORD が設定されていません");
  if (!safeEqual(password, expected)) return false;

  const expires = String(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  (await cookies()).set(COOKIE_NAME, `${expires}.${sign(expires)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return true;
}

export async function logout(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}
