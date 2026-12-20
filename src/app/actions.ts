"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  AiError,
  findCandidates,
  recommendBooks,
  suggestApplication,
  summarizeLearnings,
} from "@/lib/ai";
import { assertAdmin, logout, verifyPasswordAndLogin } from "@/lib/auth";
import {
  findBookDetails,
  findCover,
  isGoogleBooksUrl,
  normalizeForMatch,
  normalizeIsbn,
  searchBooks,
  type BookCandidate,
} from "@/lib/google-books";
import { findListPrice } from "@/lib/openbd";
import {
  consumeUsage,
  deleteBook,
  deleteRecommendation,
  getBook,
  getProfile,
  getRecommendation,
  insertBook,
  insertRecommendations,
  isStatus,
  linkRecommendation,
  listBooks,
  listRecommendations,
  saveProfile,
  setCover,
  setPrice,
  STATUS_LABELS,
  updateBook,
  type RecommendationDetails,
  type Source,
} from "@/lib/books";

// Server Action は画面を通さず直接呼ばれることもあるので、
// 変更や AI の呼び出しをする処理は、すべて先頭で管理者かどうかを確かめる。

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

const LIMIT_MESSAGE = "今日のAI利用回数の上限に達しました。明日また試してください。";

function text(formData: FormData, key: string, max = 20000): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

async function runAi<T>(kind: string, task: () => Promise<T>): Promise<ActionResult<T>> {
  await assertAdmin();
  if (!process.env.ANTHROPIC_API_KEY) {
    return { ok: false, error: "APIキー（ANTHROPIC_API_KEY）が設定されていません。" };
  }
  if (!(await consumeUsage(kind))) return { ok: false, error: LIMIT_MESSAGE };
  revalidatePath("/", "layout"); // 画面の「今日のAI利用」を更新する
  try {
    return { ok: true, data: await task() };
  } catch (error) {
    console.error(error);
    const message = error instanceof AiError ? error.message : "処理に失敗しました。";
    return { ok: false, error: message };
  }
}

// ---- ログイン ----

export async function loginAction(
  _prev: { error: string } | null,
  formData: FormData,
): Promise<{ error: string } | null> {
  const result = await verifyPasswordAndLogin(text(formData, "password", 200));
  if (result === "locked") {
    return { error: "ログインの失敗が続いたため、しばらくログインできません。15分ほどたってから試してください。" };
  }
  if (result === "wrong") {
    await new Promise((resolve) => setTimeout(resolve, 1000)); // 総当たりを遅らせる
    return { error: "パスワードが違います。" };
  }
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  await logout();
  redirect("/");
}

// ---- 本の追加 ----

/** まず Google Books で探す。速く、AI の利用回数も料金も使わない */
export async function searchBooksAction(
  title: string,
  author: string,
): Promise<ActionResult<BookCandidate[]>> {
  await assertAdmin();
  const t = title.trim().slice(0, 200);
  if (!t) return { ok: false, error: "タイトルを入れてください。" };
  try {
    return { ok: true, data: await searchBooks(t, author.trim().slice(0, 100)) };
  } catch (error) {
    console.warn("[search] Google Books での検索に失敗しました", error);
    return { ok: false, error: "Google Books で探せませんでした。「AIで詳しく探す」を試してください。" };
  }
}

/** Google Books で見つからないときに、AI の Web 検索で詳しく探す */
export async function findCandidatesAction(
  title: string,
  author: string,
): Promise<ActionResult<BookCandidate[]>> {
  const t = title.trim().slice(0, 200);
  if (!t) return { ok: false, error: "タイトルを入れてください。" };
  return runAi("candidates", async () => {
    const candidates = await findCandidates(t, author.trim().slice(0, 100));
    // 版違いを見分けやすいよう、候補ごとの表紙を同時に探して一緒に返す
    return Promise.all(
      candidates.map(async (c) => ({
        ...c,
        cover: await findCover({ isbn: c.isbn, title: c.title, author: c.author }),
      })),
    );
  });
}

export async function createBookAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await assertAdmin();
  const title = text(formData, "title", 200);
  const status = formData.get("status");
  if (!title) return { ok: false, error: "タイトルは必須です。" };
  if (!isStatus(status)) return { ok: false, error: "状態が正しくありません。" };
  const author = text(formData, "author", 200);
  const isbn = normalizeIsbn(text(formData, "isbn", 20));
  const id = await insertBook({
    title,
    author,
    publisher: text(formData, "publisher", 200),
    description: text(formData, "description", 1000),
    isbn,
    status,
  });
  // 候補から選んだときは、候補の一覧で見せた表紙をそのまま使う。手入力のときはここで探す
  const coverUrl = text(formData, "cover_url", 1000);
  const coverLink = text(formData, "cover_link", 1000);
  const [cover, price] = await Promise.all([
    isGoogleBooksUrl(coverUrl)
      ? { url: coverUrl, link: isGoogleBooksUrl(coverLink) ? coverLink : "" }
      : findCover({ isbn, title, author }),
    findListPrice(isbn),
  ]);
  await setCover(id, cover);
  await setPrice(id, price);
  revalidatePath("/");
  redirect(`/admin/books/${id}/edit`);
}

// ---- 本の編集 ----

export async function summarizeAction(
  bookId: number,
): Promise<ActionResult<{ learnings: string; sources: Source[] }>> {
  await assertAdmin();
  const book = await getBook(bookId);
  if (!book) return { ok: false, error: "本が見つかりません。" };
  return runAi("learnings", () => summarizeLearnings(book));
}

export async function applicationAction(
  bookId: number,
  learnings: string,
  impression: string,
): Promise<ActionResult<string>> {
  await assertAdmin();
  const book = await getBook(bookId);
  if (!book) return { ok: false, error: "本が見つかりません。" };
  if (!impression.trim()) return { ok: false, error: "先に感想を書いてください。" };
  const profile = await getProfile();
  return runAi("application", () =>
    suggestApplication({
      title: book.title,
      learnings: learnings.slice(0, 5000),
      impression: impression.slice(0, 5000),
      profile,
    }),
  );
}

function parseSources(raw: string): Source[] {
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value
      .filter(
        (s): s is Source =>
          typeof s?.url === "string" && typeof s?.title === "string" && /^https?:\/\//.test(s.url),
      )
      .slice(0, 20);
  } catch {
    return [];
  }
}

export async function saveBookAction(
  bookId: number,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  await assertAdmin();
  const title = text(formData, "title", 200);
  const status = formData.get("status");
  if (!title) return { ok: false, error: "タイトルは必須です。" };
  if (!isStatus(status)) return { ok: false, error: "状態が正しくありません。" };
  const finished = text(formData, "finished_on", 10);
  const isbn = normalizeIsbn(text(formData, "isbn", 20));
  const before = await getBook(bookId);
  await updateBook(bookId, {
    title,
    author: text(formData, "author", 200),
    status,
    learnings: text(formData, "learnings"),
    isbn,
    sources: parseSources(text(formData, "sources")),
    impression: text(formData, "impression"),
    application: text(formData, "application"),
    finished_on: /^\d{4}-\d{2}-\d{2}$/.test(finished) ? finished : null,
  });
  // ISBN が変わったときと、まだ定価が無いときだけ openBD に問い合わせる
  if (!isbn) await setPrice(bookId, null);
  else if (isbn !== before?.isbn || before?.price == null) await setPrice(bookId, await findListPrice(isbn));
  revalidatePath("/");
  revalidatePath(`/books/${bookId}`);
  // 編集画面も更新する。古い内容がブラウザに残っていると、次に開いたときに保存前の内容が出てしまう
  revalidatePath(`/admin/books/${bookId}/edit`);
  // 保存したら、公開画面での見え方を確かめられるよう詳細ページへ移る
  redirect(`/books/${bookId}`);
}

/** 編集中の ISBN・タイトル・著者で表紙を探し直す。AI は使わない */
export async function refreshCoverAction(
  bookId: number,
  input: { isbn: string; title: string; author: string },
): Promise<ActionResult<string>> {
  await assertAdmin();
  const saved = await getBook(bookId);
  if (!saved) return { ok: false, error: "本が見つかりません。" };
  const book = {
    isbn: normalizeIsbn(input.isbn.slice(0, 20)),
    title: input.title.trim().slice(0, 200) || saved.title,
    author: input.author.trim().slice(0, 200),
  };
  if (!process.env.GOOGLE_BOOKS_API_KEY) {
    return { ok: false, error: "Google Books のAPIキー（GOOGLE_BOOKS_API_KEY）が設定されていません。" };
  }
  const cover = await findCover(book);
  await setCover(bookId, cover);
  revalidatePath("/");
  revalidatePath(`/books/${bookId}`);
  revalidatePath(`/admin/books/${bookId}/edit`);
  return cover ? { ok: true, data: cover.url } : { ok: false, error: "表紙が見つかりませんでした。" };
}

export async function deleteBookAction(bookId: number): Promise<void> {
  await assertAdmin();
  await deleteBook(bookId);
  revalidatePath("/");
  redirect("/");
}

// ---- 自分について ----

export async function saveProfileAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  await assertAdmin();
  await saveProfile(text(formData, "content", 5000));
  return { ok: true, data: undefined };
}

// ---- リコメンド ----

/**
 * リコメンドの本の情報（ISBN・表紙・定価など）を探す。AI の提案には書名と著者しかないため、
 * Google Books で同じ本を探し、その ISBN で openBD から定価を取る。見つからなければ空にする
 */
async function lookupRecommendationDetails(title: string, author: string): Promise<RecommendationDetails> {
  const details = await findBookDetails(title, author).catch((error) => {
    console.warn("[recommend] 本の情報の取得に失敗しました", error);
    return null;
  });
  const isbn = details?.isbn ?? "";
  return {
    isbn,
    publisher: details?.publisher ?? "",
    description: details?.description ?? "",
    cover_url: details?.cover?.url ?? "",
    cover_link: details?.cover?.link ?? "",
    price: await findListPrice(isbn),
  };
}

export async function recommendAction(): Promise<ActionResult<number>> {
  await assertAdmin();
  const [profile, books, recommended] = await Promise.all([getProfile(), listBooks(), listRecommendations()]);
  const result = await runAi("recommend", () =>
    recommendBooks({
      profile,
      books: books.map((b) => ({
        title: b.title,
        author: b.author,
        status: STATUS_LABELS[b.status],
        impression: b.impression,
      })),
      recommended: recommended.map((r) => ({ title: r.title, author: r.author })),
    }),
  );
  if (!result.ok) return result;
  if (result.data.length === 0) {
    return { ok: false, error: "実在を確かめられる本が見つかりませんでした。もう一度試してください。" };
  }
  // 3冊ぶんを同時に探す。AI の利用回数は使わない（Google Books と openBD は無料）
  const withDetails = await Promise.all(
    result.data.map(async (item) => ({
      ...item,
      ...(await lookupRecommendationDetails(item.title, item.author)),
    })),
  );

  // AI が指示を守らずに同じ本を出すこともあるため、保存の前にも確かめる。
  // 登録済みの本・これまでの提案・今回の中で、ISBN か表記ゆれを除いた書名が同じものは保存しない
  const seenIsbns = new Set([...books, ...recommended].map((b) => b.isbn).filter(Boolean));
  const seenTitles = new Set([...books, ...recommended].map((b) => normalizeForMatch(b.title)));
  const fresh = withDetails.filter((item) => {
    const title = normalizeForMatch(item.title);
    if ((item.isbn && seenIsbns.has(item.isbn)) || seenTitles.has(title)) return false;
    if (item.isbn) seenIsbns.add(item.isbn);
    seenTitles.add(title);
    return true;
  });
  if (fresh.length === 0) {
    return { ok: false, error: "これまでと違う本が見つかりませんでした。もう一度試してください。" };
  }
  await insertRecommendations(fresh);
  revalidatePath("/recommendations");
  return { ok: true, data: fresh.length };
}

export async function addRecommendationToWishlistAction(id: number): Promise<void> {
  await assertAdmin();
  const rec = await getRecommendation(id);
  if (!rec || rec.book_id) return;
  // 提案を作るときに取った本の情報（ISBN・表紙・定価など）をそのまま使う。
  // Google Books で見つからなかった本は、表紙だけ書名から探し直し、定価は出さない
  const bookId = await insertBook({
    title: rec.title,
    author: rec.author,
    publisher: rec.publisher,
    description: rec.description,
    isbn: rec.isbn,
    status: "wishlist",
  });
  await setCover(
    bookId,
    rec.cover_url
      ? { url: rec.cover_url, link: rec.cover_link }
      : await findCover({ isbn: rec.isbn, title: rec.title, author: rec.author }),
  );
  await setPrice(bookId, rec.price);
  await linkRecommendation(id, bookId);
  revalidatePath("/");
  revalidatePath("/recommendations");
}

export async function deleteRecommendationAction(id: number): Promise<void> {
  await assertAdmin();
  await deleteRecommendation(id);
  revalidatePath("/recommendations");
}
