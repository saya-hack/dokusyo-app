"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { createBookAction, findCandidatesAction, searchBooksAction, type ActionResult } from "@/app/actions";
import { submitKeepingInput, useInputState } from "@/components/form";
import type { BookCandidate } from "@/lib/google-books";
import { BookCover, Panel } from "@/components/ui";

function StepBadge({ n }: { n: number }) {
  return (
    <span className="flex size-6 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-violet-400 text-xs font-bold text-white shadow">
      {n}
    </span>
  );
}

const STATUS_OPTIONS = [
  { value: "wishlist", label: "購入予定" },
  { value: "shelf", label: "本棚" },
  { value: "done", label: "読了" },
];

function StatusSelect() {
  return (
    <select name="status" defaultValue="shelf" className="field w-auto">
      {STATUS_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

const CALL_FAILED = "処理に失敗しました。通信とログインの状態を確かめて、もう一度試してください。";
// 途中で失敗したときは、本だけ先に登録されていることがある
const CREATE_FAILED =
  "登録の途中で失敗しました。ログインが切れていないか、本の一覧に登録されていないかを確かめてから、もう一度試してください。";

// 失敗しても画面ごとエラー表示に替わらないよう、ここで受けてメッセージにする
async function createBook(prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    return await createBookAction(prev, formData);
  } catch (error) {
    unstable_rethrow(error); // 登録後の画面の移動は、そのまま通す
    return { ok: false, error: CREATE_FAILED };
  }
}

export function NewBookFlow() {
  const [title, setTitle, titleRef] = useInputState("");
  const [author, setAuthor, authorRef] = useInputState("");
  const [candidates, setCandidates] = useState<BookCandidate[] | null>(null);
  // 候補をどちらで探したか。Google Books で見つからなければ AI で詳しく探せる
  const [source, setSource] = useState<"books" | "ai" | null>(null);
  const [error, setError] = useState("");
  const [searching, startSearch] = useTransition();
  const [searchingAi, startAiSearch] = useTransition();
  const [manual, setManual] = useState(false);
  const [createState, createAction, creating] = useActionState(createBook, null);
  const submitCreate = submitKeepingInput(createAction);

  function search() {
    setError("");
    setCandidates(null);
    setSource(null);
    startSearch(async () => {
      const result = await searchBooksAction(title, author).catch(() => ({
        ok: false as const,
        error: CALL_FAILED,
      }));
      setSource("books");
      if (result.ok) setCandidates(result.data);
      else {
        setCandidates([]);
        setError(result.error);
      }
    });
  }

  function searchWithAi() {
    setError("");
    startAiSearch(async () => {
      const result = await findCandidatesAction(title, author).catch(() => ({
        ok: false as const,
        error: CALL_FAILED,
      }));
      if (result.ok) {
        setCandidates(result.data);
        setSource("ai");
      } else setError(result.error);
    });
  }

  return (
    <div className="space-y-6">
      <Panel icon={<StepBadge n={1} />} title="タイトルから本を探す">
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto]">
          <input
            ref={titleRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="タイトル"
            className="field"
          />
          <input
            ref={authorRef}
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="著者（任意）"
            className="field"
          />
          <button
            type="button"
            onClick={search}
            disabled={searching || searchingAi || !title.trim()}
            className="btn-primary"
          >
            {searching ? "検索中…" : "探す"}
          </button>
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
      </Panel>

      {candidates && (
        <Panel icon={<StepBadge n={2} />} title="登録する本を選ぶ">
          <p className="text-xs text-muted">
            {source === "ai" ? "AIがWeb検索で探した候補です。" : "Google Books で見つかった候補です。"}
          </p>
          {candidates.length === 0 && <p className="text-sm text-muted">見つかりませんでした。</p>}
          {candidates.map((c, i) => (
            <form
              key={i}
              action={createAction}
              onSubmit={submitCreate}
              className="flex items-start gap-4 rounded-xl bg-white/50 p-4 transition hover:bg-white/75"
            >
              <BookCover title={c.title} coverUrl={c.cover?.url} />
              <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-[15px] leading-snug font-semibold">{c.title}</p>
              <p className="text-xs text-muted">
                {[c.author, c.publisher, c.year, c.isbn && `ISBN ${c.isbn}`].filter(Boolean).join(" / ")}
              </p>
              <p className="text-sm leading-6 text-slate-600">{c.description}</p>
              <input type="hidden" name="title" value={c.title} />
              <input type="hidden" name="author" value={c.author} />
              <input type="hidden" name="publisher" value={c.publisher} />
              <input type="hidden" name="description" value={c.description} />
              <input type="hidden" name="isbn" value={c.isbn} />
              <input type="hidden" name="cover_url" value={c.cover?.url ?? ""} />
              <input type="hidden" name="cover_link" value={c.cover?.link ?? ""} />
              <div className="flex items-center gap-2 pt-1">
                <StatusSelect />
                <button type="submit" disabled={creating} className="btn-primary px-4 py-2">
                  この本を登録
                </button>
              </div>
              </div>
            </form>
          ))}
          {source === "books" && (
            <div className="flex flex-wrap items-center gap-3 border-t border-white/70 pt-4">
              <p className="text-sm text-muted">目的の本が無いときは</p>
              <button
                type="button"
                onClick={searchWithAi}
                disabled={searchingAi}
                className="btn-secondary px-4 py-2"
              >
                {searchingAi ? "AIが探しています…" : "✦ AIで詳しく探す"}
              </button>
              <p className="text-xs text-muted">
                {searchingAi ? "Web検索で探しています。数十秒かかることがあります。" : "数十秒かかり、AIの利用を1回使います。"}
              </p>
            </div>
          )}
        </Panel>
      )}

      <section className="glass rounded-2xl px-6 py-4">
        <button
          type="button"
          onClick={() => setManual((v) => !v)}
          aria-expanded={manual}
          className="text-sm text-muted underline decoration-slate-300 underline-offset-4 hover:text-foreground"
        >
          候補にない場合は手入力で登録する
        </button>
        {/* 閉じても入力が消えないよう、外さずに隠す */}
        <form
          action={createAction}
          onSubmit={submitCreate}
          hidden={!manual}
          className="mt-4 grid gap-3 sm:grid-cols-2"
        >
          <input name="title" required placeholder="タイトル" className="field" />
          <input name="author" placeholder="著者" className="field" />
          <input name="publisher" placeholder="出版社" className="field" />
          <input name="isbn" placeholder="ISBN（任意）" className="field" />
          <div className="flex items-center gap-2">
            <StatusSelect />
            <button type="submit" disabled={creating} className="btn-secondary">
              {creating ? "登録中…" : "登録"}
            </button>
          </div>
        </form>
      </section>

      {createState && !createState.ok && (
        <p role="alert" className="glass rounded-2xl px-4 py-3 text-sm text-rose-600">
          {createState.error}
        </p>
      )}

      <p className="px-2 text-xs text-muted">
        登録すると編集画面に移ります。そこで「この本で学べること」をAIにまとめさせられます。
      </p>
    </div>
  );
}
