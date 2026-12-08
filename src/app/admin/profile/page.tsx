import { Suspense } from "react";
import { ProfileForm } from "./ProfileForm";
import { PageHeader } from "@/components/PageHeader";
import { requireAdminPage } from "@/lib/auth";
import { getProfile } from "@/lib/books";

export default function ProfilePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">読み込み中…</p>}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  await requireAdminPage();
  const content = await getProfile();
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Profile"
        title="自分について"
        description="自分への応用とリコメンドを、自分の状況に合わせるために使います。この内容そのものは公開画面に出ません。"
      />
      <p className="glass rounded-2xl border-amber-200/80 bg-amber-50/60 px-5 py-3.5 text-sm leading-7 text-amber-900">
        リコメンドの理由は公開画面に載り、ここに書いた内容が反映されます。公開されてもよい範囲で書いてください。
      </p>
      <ProfileForm initial={content} />
    </div>
  );
}
