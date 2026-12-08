import Link from "next/link";
import { Suspense } from "react";
import { BookCover, SectionHeading, StatusChip } from "@/components/ui";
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
    <Link href={`/books/${book.id}`} className="glass-card group flex gap-4">
      <BookCover title={book.title} coverUrl={book.cover_url} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <StatusChip status={book.status} />
          {book.status === "done" && book.finished_on && (
            <span className="text-[11px] text-muted">{book.finished_on}</span>
          )}
        </div>
        <p className="mt-1.5 line-clamp-2 font-semibold leading-snug">{book.title}</p>
        {book.author && <p className="mt-0.5 text-xs text-muted">{book.author}</p>}
        {firstPoint && (
          <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-slate-600">{firstPoint}</p>
        )}
      </div>
    </Link>
  );
}

export default function Home() {
  return (
    <div className="space-y-12">
      <section className="glass-panel relative overflow-hidden px-8 py-10">
        <span
          aria-hidden
          className="absolute -top-24 -right-16 size-72 rounded-full bg-gradient-to-br from-sky-200/70 to-violet-200/60 blur-3xl"
        />
        <p className="eyebrow relative">Reading Notes</p>
        <h1 className="relative mt-3 text-2xl leading-snug font-bold tracking-wide sm:text-3xl">
          本から学べることと、
          <br className="sm:hidden" />
          その活かし方を記録する
        </h1>
        <p className="relative mt-4 max-w-2xl text-sm leading-7 text-slate-600">
          本から学べることをAIが書評などをもとにまとめ、読んだあとの感想から、自分への応用を考える読書記録です。
        </p>
      </section>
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
    <div className="space-y-12">
      {STATUSES.map((status) => {
        const list = books.filter((b) => b.status === status);
        if (list.length === 0) return null;
        return (
          <section key={status}>
            <SectionHeading title={STATUS_LABELS[status]} count={list.length} />
            <div className="grid gap-4 sm:grid-cols-2">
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
