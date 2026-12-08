import "server-only";

// Google Books API を使う処理（本の候補探しと表紙画像）。AI は使わない。
// - 表紙画像はダウンロードして保存せず、Google Books の URL をそのまま表示する
// - 規約に従い、表紙の近くに「Google Books」の表記と、その本のページへのリンクを出す
// - キーが未設定のときや見つからないときは空を返し、画面では表紙の代わりのタイルを出す

export type Cover = { url: string; link: string };

type Volume = {
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    description?: string;
    infoLink?: string;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    industryIdentifiers?: { type: string; identifier: string }[];
  };
};

/** 画面から送られてきた表紙の URL が、Google Books のものかを確かめる */
export function isGoogleBooksUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /^books\.google\.[a-z.]+$/.test(url.hostname);
  } catch {
    return false;
  }
}

/** 数字と X 以外を除いた ISBN。10桁か13桁でなければ空 */
export function normalizeIsbn(value: string): string {
  const digits = value.replace(/[^0-9Xx]/g, "").toUpperCase();
  return digits.length === 10 || digits.length === 13 ? digits : "";
}

async function search(q: string, key: string, maxResults = 5): Promise<Volume[]> {
  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  url.searchParams.set("q", q);
  url.searchParams.set("maxResults", String(maxResults));
  url.searchParams.set("key", key);
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    console.warn(`[cover] Google Books ${res.status}`);
    return [];
  }
  const data = (await res.json()) as { items?: Volume[] };
  return data.items ?? [];
}

function toCover(volume: Volume | undefined): Cover | null {
  const info = volume?.volumeInfo;
  const image = info?.imageLinks?.thumbnail ?? info?.imageLinks?.smallThumbnail;
  if (!image) return null;
  return {
    // http で返ることがあるので https にそろえ、ページの角が折れた効果を外す
    url: image.replace(/^http:/, "https:").replace("&edge=curl", ""),
    link: (info?.infoLink ?? "").replace(/^http:/, "https:"),
  };
}

export async function findCover(input: {
  isbn: string;
  title: string;
  author: string;
}): Promise<Cover | null> {
  const key = process.env.GOOGLE_BOOKS_API_KEY;
  if (!key) return null;
  try {
    // ISBN が分かれば ISBN で探す。なければタイトルと著者で探し、最初に画像のある本を使う
    const isbn = normalizeIsbn(input.isbn);
    if (isbn) {
      const cover = toCover((await search(`isbn:${isbn}`, key))[0]);
      if (cover) return cover;
    }
    const q = [`intitle:${input.title}`, input.author ? `inauthor:${input.author}` : ""]
      .filter(Boolean)
      .join(" ");
    for (const volume of await search(q, key)) {
      const cover = toCover(volume);
      if (cover) return cover;
    }
    return null;
  } catch (error) {
    console.warn("[cover] 取得に失敗しました", error);
    return null;
  }
}

// ---- 本の候補探し ----

export type BookCandidate = {
  title: string;
  author: string;
  publisher: string;
  year: string;
  isbn: string;
  description: string;
  cover: Cover | null;
};

// 人名に多い異体字。Unicode の正規化（NFKC）ではそろわないため、比較のときだけ通常の字に読み替える
// 例：同じ本でも、紙の版は「山崎康司」、電子版は「山﨑康司」で登録されていることがある
const VARIANT_CHARS: Record<string, string> = {
  "﨑": "崎",
  "髙": "高",
  "𠮷": "吉",
  "德": "徳",
  "邊": "辺",
  "邉": "辺",
  "濵": "浜",
  "濱": "浜",
  "齋": "斎",
  "齊": "斉",
  "櫻": "桜",
  "廣": "広",
  "國": "国",
};

/** 表記ゆれ（全角半角・記号・空白・人名の異体字）を除いた比較用の文字列 */
export function normalizeForMatch(value: string): string {
  return [...value.normalize("NFKC")]
    .map((char) => VARIANT_CHARS[char] ?? char)
    .join("")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, "");
}

function shorten(value: string, max: number): string {
  const plain = value.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  return plain.length > max ? plain.slice(0, max) + "…" : plain;
}

function toCandidate(volume: Volume): BookCandidate | null {
  const info = volume.volumeInfo;
  if (!info?.title) return null;
  const ids = info.industryIdentifiers ?? [];
  const isbn =
    normalizeIsbn(ids.find((id) => id.type === "ISBN_13")?.identifier ?? "") ||
    normalizeIsbn(ids.find((id) => id.type === "ISBN_10")?.identifier ?? "");
  return {
    title: info.subtitle ? `${info.title}――${info.subtitle}` : info.title,
    author: (info.authors ?? []).join("、"),
    publisher: info.publisher ?? "",
    year: (info.publishedDate ?? "").slice(0, 4),
    isbn,
    description: shorten(info.description ?? "", 200),
    cover: toCover(volume),
  };
}

/**
 * タイトル（と著者）で本を探し、登録の候補を返す。
 * Google Books の結果には関係のない本や、紙と電子の重複が混ざるため、
 * タイトルが合わないものを外し、同じ本は1件にまとめて ISBN や出版社のある情報を優先する。
 */
export async function searchBooks(title: string, author: string): Promise<BookCandidate[]> {
  const key = process.env.GOOGLE_BOOKS_API_KEY;
  if (!key) throw new Error("GOOGLE_BOOKS_API_KEY が設定されていません");
  // タイトル指定の検索と、普通の検索を同時に行う。片方にしか出ない版（ISBN 付きの紙の本など）を拾うため
  const strict = [`intitle:${title}`, author ? `inauthor:${author}` : ""].filter(Boolean).join(" ");
  const loose = [title, author].filter(Boolean).join(" ");
  const volumes = (await Promise.all([search(strict, key, 20), search(loose, key, 20)])).flat();

  const wanted = normalizeForMatch(title);
  const merged = new Map<string, BookCandidate>();
  for (const volume of volumes) {
    const c = toCandidate(volume);
    if (!c || !normalizeForMatch(c.title).includes(wanted)) continue;
    // 著者も ISBN も無いものは、図書館の目録などの断片的な情報なので候補にしない
    if (!c.author && !c.isbn) continue;
    const id = normalizeForMatch(c.title) + "|" + normalizeForMatch(c.author.split("、")[0] ?? "");
    const prev = merged.get(id);
    if (!prev) {
      merged.set(id, c);
      continue;
    }
    // 重複は、欠けている項目を互いに補い合って1件にする
    merged.set(id, {
      title: prev.title,
      author: prev.author || c.author,
      publisher: prev.publisher || c.publisher,
      year: prev.year || c.year,
      isbn: prev.isbn || c.isbn,
      description: c.description.length > prev.description.length ? c.description : prev.description,
      cover: prev.cover ?? c.cover,
    });
  }
  return [...merged.values()].slice(0, 5);
}

/** 副題を除いた書名。AI と Google Books で副題の付け方（有無や区切りの記号）が違うことがあるため */
function mainTitle(title: string): string {
  return title.split(/――|—|―|─|～|〜|:|：|\s[-－]/)[0].trim();
}

/**
 * 書名と著者から、1冊の本の詳しい情報（ISBN・表紙・出版社など）を探す。リコメンドの本を購入予定に追加するときに使う。
 * 人が候補を選ばないため、同じ書名の別の本を取り違えないよう、著者名が一致する候補だけを使う。
 * 見つからなければ null。
 */
export async function findBookDetails(title: string, author: string): Promise<BookCandidate | null> {
  const wantedAuthor = normalizeForMatch(author);
  // 著者欄は「〇〇 著、△△ 訳」のような書き方もあるため、Google Books の著者のだれかが含まれていれば一致とみなす
  const authorMatches = (c: BookCandidate) =>
    !wantedAuthor ||
    c.author
      .split("、")
      .map(normalizeForMatch)
      .some((name) => name.length >= 2 && (wantedAuthor.includes(name) || name.includes(wantedAuthor)));

  // まず副題込みの書名で探し、見つからなければ副題を除いた書名で探す
  const titles = [...new Set([title, mainTitle(title)])].filter((t) => normalizeForMatch(t).length >= 2);
  for (const t of titles) {
    // 著者欄の書き方が揃っていないため、検索には書名だけを使い、著者は結果を絞るのに使う
    const matched = (await searchBooks(t, "")).filter(authorMatches);
    const best = matched.find((c) => c.isbn) ?? matched[0];
    if (best) return best;
  }
  return null;
}
