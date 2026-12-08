import "server-only";

// 表紙画像は Google Books API から取る。
// - 画像はダウンロードして保存せず、Google Books の URL をそのまま表示する
// - 規約に従い、表紙の近くに「Google Books」の表記と、その本のページへのリンクを出す
// - キーが未設定のときや見つからないときは空を返し、画面では表紙の代わりのタイルを出す

export type Cover = { url: string; link: string };

type Volume = {
  volumeInfo?: {
    title?: string;
    infoLink?: string;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    industryIdentifiers?: { type: string; identifier: string }[];
  };
};

/** 画面から送られてきた表紙の URL が、Google Books のものかを確かめる */
export function isGoogleBooksUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /^books.google.[a-z.]+$/.test(url.hostname);
  } catch {
    return false;
  }
}

/** 数字と X 以外を除いた ISBN。10桁か13桁でなければ空 */
export function normalizeIsbn(value: string): string {
  const digits = value.replace(/[^0-9Xx]/g, "").toUpperCase();
  return digits.length === 10 || digits.length === 13 ? digits : "";
}

async function search(q: string, key: string): Promise<Volume[]> {
  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  url.searchParams.set("q", q);
  url.searchParams.set("maxResults", "5");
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
