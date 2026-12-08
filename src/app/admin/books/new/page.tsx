import { Suspense } from "react";
import { NewBookFlow } from "./NewBookFlow";
import { PageHeader } from "@/components/PageHeader";
import { UsageNote } from "@/components/UsageNote";
import { requireAdminPage } from "@/lib/auth";

// Web 検索を伴う AI の処理は数十秒かかることがあるため、処理時間の上限を延ばす
export const maxDuration = 300;

export default function NewBookPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">読み込み中…</p>}>
      <NewBook />
    </Suspense>
  );
}

async function NewBook() {
  await requireAdminPage();
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="New Book"
        title="本を追加"
        description="タイトルを入れると、Google Books で本を探します。見つからないときは、AIにWeb検索で詳しく探させられます。同じ名前の別の本と取り違えないよう、候補から選んで登録します。"
      >
        <UsageNote />
      </PageHeader>
      <NewBookFlow />
    </div>
  );
}
