"use client";

import { useActionState } from "react";
import { saveProfileAction } from "@/app/actions";

export function ProfileForm({ initial }: { initial: string }) {
  const [state, formAction, pending] = useActionState(saveProfileAction, null);
  return (
    <form action={formAction} className="glass-panel space-y-4">
      <textarea
        name="content"
        defaultValue={initial}
        rows={10}
        maxLength={5000}
        placeholder="例：IT業界で働いている。最近はAIを仕事にどう取り入れるかに関心がある。"
        className="field leading-7"
      />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "保存中…" : "保存"}
        </button>
        {state?.ok && <span className="text-sm text-emerald-700">保存しました</span>}
      </div>
    </form>
  );
}
