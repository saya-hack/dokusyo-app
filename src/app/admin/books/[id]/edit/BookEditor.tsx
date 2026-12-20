"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import {
  applicationAction,
  deleteBookAction,
  refreshCoverAction,
  saveBookAction,
  summarizeAction,
  type ActionResult,
} from "@/app/actions";
import type { Book, Source } from "@/lib/books";
import { submitKeepingInput, useReady } from "@/components/form";
import { BookCover, Panel } from "@/components/ui";

const STATUS_OPTIONS = [
  { value: "wishlist", label: "購入予定" },
  { value: "shelf", label: "本棚" },
  { value: "done", label: "読了" },
];

const SAVE_FAILED =
  "保存できませんでした。入力した内容は残っています。ログインが切れていたら、別のタブでログインして保存し直してください。";
const CALL_FAILED = "処理に失敗しました。通信とログインの状態を確かめて、もう一度試してください。";

export function BookEditor({ book }: { book: Book }) {
  const ready = useReady();
  const [learnings, setLearnings] = useState(book.learnings);
  const [sources, setSources] = useState<Source[]>(book.sources);
  const [impression, setImpression] = useState(book.impression);
  const [application, setApplication] = useState(book.application);
  const [aiError, setAiError] = useState("");
  const [summarizing, startSummarize] = useTransition();
  const [applying, startApply] = useTransition();
  const [deleting, startDelete] = useTransition();
  const [coverUrl, setCoverUrl] = useState(book.cover_url);
  const [coverMessage, setCoverMessage] = useState("");
  const [coverLoading, startCover] = useTransition();
  const [saveState, saveAction, saving] = useActionState(
    async (prev: ActionResult | null, formData: FormData): Promise<ActionResult> => {
      try {
        return await saveBookAction(book.id, prev, formData);
      } catch (error) {
        unstable_rethrow(error); // 保存後の画面の移動は、そのまま通す
        return { ok: false, error: SAVE_FAILED };
      }
    },
    null,
  );

  function summarize() {
    if (learnings.trim() && !confirm("今の「学べること」を、AIのまとめで置き換えます。よろしいですか。")) {
      return;
    }
    setAiError("");
    startSummarize(async () => {
      const result = await summarizeAction(book.id).catch(() => ({ ok: false as const, error: CALL_FAILED }));
      if (result.ok) {
        setLearnings(result.data.learnings);
        setSources(result.data.sources);
      } else setAiError(result.error);
    });
  }

  function suggest() {
    if (application.trim() && !confirm("今の「自分への応用」を、AIの提案で置き換えます。よろしいですか。")) {
      return;
    }
    setAiError("");
    startApply(async () => {
      const result = await applicationAction(book.id, learnings, impression).catch(() => ({
        ok: false as const,
        error: CALL_FAILED,
      }));
      if (result.ok) setApplication(result.data);
      else setAiError(result.error);
    });
  }

  function refreshCover(event: React.MouseEvent<HTMLButtonElement>) {
    // 保存前でも、入力中の ISBN・タイトル・著者で探せるようにする
    const form = event.currentTarget.form;
    const value = (name: string) => String(form ? (new FormData(form).get(name) ?? "") : "");
    setCoverMessage("");
    startCover(async () => {
      const result = await refreshCoverAction(book.id, {
        isbn: value("isbn"),
        title: value("title"),
        author: value("author"),
      }).catch(() => ({ ok: false as const, error: CALL_FAILED }));
      if (result.ok) {
        setCoverUrl(result.data);
        setCoverMessage("表紙を更新しました");
      } else {
        setCoverMessage(result.error);
      }
    });
  }

  function remove() {
    if (!confirm(`「${book.title}」を削除します。元に戻せません。よろしいですか。`)) return;
    startDelete(() => deleteBookAction(book.id));
  }

  const busy = summarizing || applying;

  return (
    // 保存中に書き足した文章は保存されずに消えるので、終わるまで操作できないようにする
    <form action={saveAction} onSubmit={submitKeepingInput(saveAction)} inert={saving} className="space-y-6">
      <Panel title="基本情報">
        <div className="flex flex-col gap-6 sm:flex-row">
        <div className="flex shrink-0 flex-col items-center gap-2">
          <BookCover title={book.title} coverUrl={coverUrl} size="lg" />
          <button
            type="button"
            onClick={refreshCover}
            disabled={coverLoading}
            className="btn-secondary px-3 py-1 text-xs"
          >
            {coverLoading ? "探しています…" : "表紙を探し直す"}
          </button>
          {coverMessage && <p className="max-w-32 text-center text-[11px] text-muted">{coverMessage}</p>}
        </div>
        <div className="grid flex-1 content-start gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5 text-xs font-medium text-muted">
            タイトル
            <input name="title" defaultValue={book.title} required className="field" />
          </label>
          <label className="block space-y-1.5 text-xs font-medium text-muted">
            著者
            <input name="author" defaultValue={book.author} className="field" />
          </label>
          <label className="block space-y-1.5 text-xs font-medium text-muted">
            状態
            <select name="status" defaultValue={book.status} className="field">
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5 text-xs font-medium text-muted">
            読了日
            <input
              type="date"
              name="finished_on"
              defaultValue={book.finished_on ?? ""}
              className="field"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-medium text-muted sm:col-span-2">
            ISBN（「表紙を探し直す」で使います）
            <input name="isbn" defaultValue={book.isbn} inputMode="numeric" placeholder="9784..." className="field" />
          </label>
        </div>
        </div>
        {book.description && <p className="text-sm leading-7 text-slate-600">{book.description}</p>}
      </Panel>

      <Panel title="この本で学べること">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={summarize} disabled={busy} className="btn-secondary">
            {summarizing ? "まとめています…" : "✦ AIで書評からまとめる"}
          </button>
          {summarizing && (
            <span className="text-xs text-muted">Web検索で書評を集めています。1分ほどかかることがあります。終わるまで、この欄は編集できません。</span>
          )}
        </div>
        <textarea
          name="learnings"
          readOnly={!ready || summarizing}
          value={learnings}
          onChange={(e) => setLearnings(e.target.value)}
          rows={10}
          placeholder="「- 」で始めた行は箇条書きで表示されます"
          className={`field leading-7 ${summarizing ? "opacity-60" : ""}`}
        />
        <input type="hidden" name="sources" value={JSON.stringify(sources)} />
        {sources.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-muted">出典（検索結果で確かめられたもの）</p>
            <ul className="mt-2 space-y-1.5 rounded-xl bg-white/40 p-3 text-xs">
              {sources.map((s) => (
                <li key={s.url} className="flex items-start gap-2">
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="break-all text-slate-600 underline decoration-slate-300 underline-offset-2"
                  >
                    {s.title}
                  </a>
                  <button
                    type="button"
                    onClick={() => setSources(sources.filter((x) => x.url !== s.url))}
                    className="shrink-0 rounded-full px-2 text-muted transition hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`${s.title} を出典から外す`}
                  >
                    外す
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>

      <Panel title="感想">
        <textarea
          name="impression"
          readOnly={!ready}
          value={impression}
          onChange={(e) => setImpression(e.target.value)}
          rows={6}
          placeholder="読んで考えたこと、印象に残ったこと"
          className="field leading-7"
        />
      </Panel>

      <Panel title="自分への応用">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={suggest}
            disabled={busy || !impression.trim()}
            className="btn-secondary"
          >
            {applying ? "考えています…" : "✦ AIで応用を考える"}
          </button>
          <span className="text-xs text-muted">
            {applying ? "終わるまで、この欄は編集できません" : "感想と「自分について」の内容をもとにします"}
          </span>
        </div>
        <textarea
          name="application"
          readOnly={!ready || applying}
          value={application}
          onChange={(e) => setApplication(e.target.value)}
          rows={6}
          className={`field leading-7 ${applying ? "opacity-60" : ""}`}
        />
      </Panel>

      {aiError && (
        <p className="glass rounded-2xl px-4 py-3 text-sm text-rose-600">{aiError}</p>
      )}

      <div className="glass-strong sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-full py-2.5 pr-2.5 pl-3">
        <button type="submit" disabled={saving || busy} className="btn-primary">
          {saving ? "保存中…" : "保存"}
        </button>
        {saveState && !saveState.ok && (
          <span role="alert" className="min-w-0 flex-1 text-sm text-rose-600">
            {saveState.error}
          </span>
        )}
        <button type="button" onClick={remove} disabled={deleting} className="btn-danger ml-auto">
          削除
        </button>
      </div>
    </form>
  );
}
