"use client";

import { useState, useTransition } from "react";
import { recommendAction } from "@/app/actions";

export function RecommendButton() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");

  function run() {
    setMessage("");
    start(async () => {
      const result = await recommendAction();
      setMessage(result.ok ? `${result.data}冊を提案しました。` : result.error);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={run} disabled={pending} className="btn-primary">
        {pending ? "探しています…" : "✦ AIにリコメンドしてもらう"}
      </button>
      {pending && <span className="text-xs text-muted">1分ほどかかることがあります</span>}
      {message && <span className="text-sm text-slate-600">{message}</span>}
    </div>
  );
}
