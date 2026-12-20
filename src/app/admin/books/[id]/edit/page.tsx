import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookEditor } from "./BookEditor";
import { PageHeader } from "@/components/PageHeader";
import { UsageNote } from "@/components/UsageNote";
import { requireAdminPage } from "@/lib/auth";
import { getBook } from "@/lib/books";

// Web 検索を伴う AI の処理は数十秒かかることがあるため、処理時間の上限を延ばす
export const maxDuration = 300;

export default function EditBookPage({ params }: PageProps<"/admin/books/[id]/edit">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">読み込み中…</p>}>
      <EditBook params={params} />
    </Suspense>
  );
}

async function EditBook({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const book = await getBook(Number(id));
  if (!book) notFound();

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Edit" title="本を編集">
        <div className="flex flex-wrap items-center gap-4">
          <UsageNote />
          <Link href={`/books/${book.id}`} className="btn-secondary px-4 py-1.5 text-xs">
            公開画面を見る ↗
          </Link>
        </div>
      </PageHeader>
      {/* 保存された内容が変わったら、古い内容の入力欄を使い回さずに作り直す */}
      <BookEditor key={book.updated_at} book={book} />
    </div>
  );
}
