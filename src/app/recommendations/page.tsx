import Link from "next/link";
import { Suspense } from "react";
import { RecommendButton } from "./RecommendButton";
import { SourceList } from "@/components/TextBlock";
import { BookCover } from "@/components/ui";
import { UsageNote } from "@/components/UsageNote";
import { PageHeader } from "@/components/PageHeader";
import {
  addRecommendationToWishlistAction,
  deleteRecommendationAction,
} from "@/app/actions";
import { isAdmin } from "@/lib/auth";
import { listRecommendations, type Recommendation } from "@/lib/books";
import { withTax } from "@/lib/openbd";

// Web 検索を伴う AI の処理は数十秒かかることがあるため、処理時間の上限を延ばす
export const maxDuration = 300;

function AdminControls({ rec }: { rec: Recommendation }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {rec.book_id ? (
        <Link href={`/admin/books/${rec.book_id}/edit`} className="chip text-emerald-700">
          ✓ 購入予定に追加済み
        </Link>
      ) : (
        <form action={addRecommendationToWishlistAction.bind(null, rec.id)}>
          <button type="submit" className="btn-secondary px-4 py-1.5 text-xs">
            ＋ 購入予定に追加
          </button>
        </form>
      )}
      <form action={deleteRecommendationAction.bind(null, rec.id)} className="ml-auto">
        <button type="submit" className="rounded-full px-3 py-1.5 text-xs text-muted transition hover:text-rose-600">
          削除
        </button>
      </form>
    </div>
  );
}

async function RecommendationList() {
  const [recs, admin] = await Promise.all([listRecommendations(), isAdmin()]);
  return (
    <div className="space-y-6">
      {admin && (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
          <RecommendButton />
          <UsageNote />
        </div>
      )}
      {recs.length === 0 && <p className="text-sm text-muted">まだリコメンドはありません。</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {recs.map((rec) => (
          <div key={rec.id} className="glass-card flex flex-col">
            <div className="flex items-start gap-4">
              <div className="flex shrink-0 flex-col items-start gap-1.5">
                <BookCover title={rec.title} coverUrl={rec.cover_url} />
                {rec.cover_url && (
                  <a
                    href={rec.cover_link || "https://books.google.com/"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[10px] text-muted underline decoration-slate-300 underline-offset-2 hover:text-foreground"
                  >
                    表紙：Google Books
                  </a>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[15px] leading-snug font-semibold">{rec.title}</p>
                {rec.author && <p className="mt-1 text-xs text-muted">{rec.author}</p>}
                {rec.price && (
                  <p className="mt-1 text-xs text-muted">定価 {withTax(rec.price).toLocaleString("ja-JP")}円（税込）</p>
                )}
              </div>
            </div>
            <p className="mt-4 text-sm leading-7 text-slate-600">{rec.reason}</p>
            <SourceList sources={rec.sources} />
            {admin && <AdminControls rec={rec} />}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function RecommendationsPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Recommendations"
        title="関心に合う本"
        description="これまでに登録した本と、自分の関心をもとに、AIが次に読む本を理由付きで提案したものです。提案した本は、Web検索で実在を確かめています。"
      />
      <Suspense fallback={<p className="text-sm text-muted">読み込み中…</p>}>
        <RecommendationList />
      </Suspense>
    </div>
  );
}
