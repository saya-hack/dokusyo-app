import "server-only";
import { normalizeIsbn } from "@/lib/google-books";

// 紙の本の定価は openBD（https://openbd.jp/）から取る。出版社が登録した書誌情報で、API キーは不要。
// 定価は基本的に変わらないので、登録時などに一度取って保存し、表示のたびには取りに行かない。

type Price = { PriceType?: string; PriceAmount?: string };
type OpenBdRecord = {
  onix?: { ProductSupply?: { SupplyDetail?: { Price?: Price[] } } };
} | null;

/** ISBN から紙の本の定価（税抜、円）を返す。見つからなければ null */
export async function findListPrice(isbn: string): Promise<number | null> {
  const value = normalizeIsbn(isbn);
  if (!value) return null;
  try {
    const res = await fetch(`https://api.openbd.jp/v1/get?isbn=${value}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      console.warn(`[price] openBD ${res.status}`);
      return null;
    }
    const [record] = (await res.json()) as OpenBdRecord[];
    const prices = record?.onix?.ProductSupply?.SupplyDetail?.Price ?? [];
    // ONIX の価格の種類：01 は税抜の定価、02 は税込の定価
    const excluded = prices.find((p) => p.PriceType === "01");
    const included = prices.find((p) => p.PriceType === "02");
    const amount = excluded
      ? Number(excluded.PriceAmount)
      : included
        ? Math.round((Number(included.PriceAmount) * 10) / 11)
        : NaN;
    return Number.isInteger(amount) && amount > 0 ? amount : null;
  } catch (error) {
    console.warn("[price] 取得に失敗しました", error);
    return null;
  }
}

/** 税込の価格（消費税10%、1円未満は切り捨て） */
export function withTax(price: number): number {
  return Math.floor((price * 11) / 10);
}
