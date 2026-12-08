import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { BookCover, SectionHeading } from "@/components/ui";
import { listBooks, STATUS_LABELS, STATUSES, type Book } from "@/lib/books";

function BookCard({ book }: { book: Book }) {
  // 一覧では要約ではなく、具体的な「学べること」の最初の項目を見せる
  const firstPoint =
    book.learnings
      .split("\n")
      .find((l) => l.trim().startsWith("- "))
      ?.trim()
      .slice(2) ?? "";
  return (
    <Link href={`/books/${book.id}`} className="glass-card group flex min-w-0 items-start gap-4">
      <BookCover title={book.title} coverUrl={book.cover_url} />
      <div className="min-w-0 flex-1">
        {/* 区分（購入予定など）は一覧の見出しで分かるため、カードには出さない */}
        <p className="line-clamp-3 text-[15px] leading-snug font-semibold">{book.title}</p>
        {book.author && <p className="mt-1 truncate text-xs text-muted">{book.author}</p>}
        {book.status === "done" && book.finished_on && (
          <p className="mt-1 text-xs text-muted tabular-nums">{book.finished_on} 読了</p>
        )}
        {firstPoint && (
          <p className="mt-2.5 line-clamp-2 text-[13px] leading-relaxed text-slate-600">{firstPoint}</p>
        )}
      </div>
    </Link>
  );
}

export default function Home() {
  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Reading Notes"
        title="本から学べることの記録"
        description="書評をもとに学べることをAIがまとめ、感想から自分への活かし方を考えます。"
      />
      <Suspense fallback={<p className="text-sm text-muted">読み込み中…</p>}>
        <BookShelves />
      </Suspense>
    </div>
  );
}

async function BookShelves() {
  const books = await listBooks();
  if (books.length === 0) {
    return <p className="text-sm text-muted">まだ本が登録されていません。</p>;
  }
  return (
    <div className="space-y-10">
      {STATUSES.map((status) => {
        const list = books.filter((b) => b.status === status);
        if (list.length === 0) return null;
        return (
          <section key={status}>
            <SectionHeading title={STATUS_LABELS[status]} count={list.length} />
            <div className="grid gap-4 md:grid-cols-2">
              {list.map((book) => (
                <BookCard key={book.id} book={book} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
