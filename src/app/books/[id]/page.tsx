import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SourceList, TextBlock } from "@/components/TextBlock";
import { BookCover, StatusChip } from "@/components/ui";
import { isAdmin } from "@/lib/auth";
import { getBook } from "@/lib/books";
import { withTax } from "@/lib/openbd";

async function EditLink({ id }: { id: number }) {
  if (!(await isAdmin())) return null;
  return (
    <Link href={`/admin/books/${id}/edit`} className="btn-secondary">
      編集する
    </Link>
  );
}

function Section({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-panel">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-1.5 mb-4 text-lg font-bold tracking-wide">{title}</h2>
      {children}
    </section>
  );
}

export default function BookPage({ params }: PageProps<"/books/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">読み込み中…</p>}>
      <BookDetail params={params} />
    </Suspense>
  );
}

async function BookDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const book = await getBook(Number(id));
  if (!book) notFound();

  return (
    <article className="space-y-6">
      <Link href="/" className="inline-flex text-sm text-muted transition hover:text-foreground">
        ← 本の一覧
      </Link>

      <header className="glass-panel relative flex flex-col gap-6 overflow-hidden p-8 sm:flex-row sm:items-center">
        <span
          aria-hidden
          className="absolute -bottom-24 -left-10 size-72 rounded-full bg-gradient-to-tr from-teal-100/70 to-sky-200/60 blur-3xl"
        />
        <div className="relative flex flex-col items-start gap-2">
          <BookCover title={book.title} coverUrl={book.cover_url} size="lg" />
          {book.cover_url && (
            <a
              href={book.cover_link || "https://books.google.com/"}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] text-muted underline decoration-slate-300 underline-offset-2 hover:text-foreground"
            >
              表紙：Google Books
            </a>
          )}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip status={book.status} />
            {book.status === "done" && book.finished_on && (
              <span className="text-xs text-muted">{book.finished_on} 読了</span>
            )}
          </div>
          <h1 className="mt-3 text-2xl leading-snug font-bold tracking-wide sm:text-3xl">{book.title}</h1>
          <p className="mt-2 text-sm text-muted">
            {[book.author, book.publisher].filter(Boolean).join(" / ")}
          </p>
          {book.price && (
            <p className="mt-1 text-sm text-muted">
              定価 {withTax(book.price).toLocaleString("ja-JP")}円（税込）
            </p>
          )}
        </div>
        <div className="relative">
          <Suspense fallback={null}>
            <EditLink id={book.id} />
          </Suspense>
        </div>
      </header>

      <Section eyebrow="Learnings" title="この本で学べること">
        <TextBlock text={book.learnings} />
        <SourceList sources={book.sources} />
        {book.learnings.trim() && (
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Web上の書評・レビュー・内容紹介をもとにAIがまとめ、本人が確認したものです。本の内容をすべて確かめたものではありません。
          </p>
        )}
      </Section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section eyebrow="Impression" title="感想">
          <TextBlock text={book.impression} empty="まだ書いていません" />
        </Section>
        <Section eyebrow="Application" title="自分への応用">
          <TextBlock text={book.application} empty="まだありません" />
        </Section>
      </div>
    </article>
  );
}
