"use client";

import { useActionState } from "react";
import { loginAction } from "@/app/actions";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(loginAction, null);
  return (
    <form action={formAction} className="glass-panel mx-auto mt-8 max-w-sm space-y-5 p-8">
      <div>
        <p className="eyebrow">Admin</p>
        <h1 className="mt-2 text-xl font-bold tracking-wide">ログイン</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">本の追加・編集とAIの機能は、管理者だけが使えます。</p>
      </div>
      <input
        type="password"
        name="password"
        required
        autoComplete="current-password"
        placeholder="パスワード"
        className="field"
      />
      {state?.error && <p className="text-sm text-rose-600">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "確認中…" : "ログイン"}
      </button>
    </form>
  );
}
