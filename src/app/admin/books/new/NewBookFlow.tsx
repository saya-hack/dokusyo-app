"use client";

import { useState, useTransition } from "react";
import { createBookAction, findCandidatesAction, searchBooksAction } from "@/app/actions";
import type { BookCandidate } from "@/lib/google-books";
import { BookCover } from "@/components/ui";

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

export function NewBookFlow() {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [candidates, setCandidates] = useState<BookCandidate[] | null>(null);
  // 候補をどちらで探したか。Google Books で見つからなければ AI で詳しく探せる
  const [source, setSource] = useState<"books" | "ai" | null>(null);
  const [error, setError] = useState("");
  const [searching, startSearch] = useTransition();
  const [searchingAi, startAiSearch] = useTransition();
  const [manual, setManual] = useState(false);

  function search() {
    setError("");
    setCandidates(null);
    setSource(null);
    startSearch(async () => {
      const result = await searchBooksAction(title, author);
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
      const result = await findCandidatesAction(title, author);
      if (result.ok) {
        setCandidates(result.data);
        setSource("ai");
      } else setError(result.error);
    });
  }

  return (
    <div className="space-y-6">
      <section className="glass-panel space-y-4">
        <h2 className="flex items-center gap-2.5 text-base font-bold"><StepBadge n={1} />タイトルから本を探す</h2>
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto]">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="タイトル"
            className="field"
          />
          <input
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
      </section>

      {candidates && (
        <section className="glass-panel space-y-4">
          <h2 className="flex items-center gap-2.5 text-base font-bold"><StepBadge n={2} />登録する本を選ぶ</h2>
          <p className="text-xs text-muted">
            {source === "ai" ? "AIがWeb検索で探した候補です。" : "Google Books で見つかった候補です。"}
          </p>
          {candidates.length === 0 && <p className="text-sm text-muted">見つかりませんでした。</p>}
          {candidates.map((c, i) => (
            <form
              key={i}
              action={createBookAction}
              className="flex gap-4 rounded-2xl bg-white/50 p-4 transition hover:bg-white/75"
            >
              <BookCover title={c.title} coverUrl={c.cover?.url} />
              <div className="min-w-0 flex-1 space-y-1.5">
              <p className="font-semibold leading-snug">{c.title}</p>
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
                <button type="submit" className="btn-primary px-4 py-2">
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
        </section>
      )}

      <section className="glass rounded-2xl px-6 py-4">
        <button
          type="button"
          onClick={() => setManual((v) => !v)}
          className="text-sm text-muted underline decoration-slate-300 underline-offset-4 hover:text-foreground"
        >
          候補にない場合は手入力で登録する
        </button>
        {manual && (
          <form action={createBookAction} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input name="title" required placeholder="タイトル" className="field" />
            <input name="author" placeholder="著者" className="field" />
            <input name="publisher" placeholder="出版社" className="field" />
            <input name="isbn" placeholder="ISBN（任意）" className="field" />
            <div className="flex items-center gap-2">
              <StatusSelect />
              <button type="submit" className="btn-secondary">
                登録
              </button>
            </div>
          </form>
        )}
      </section>

      <p className="px-2 text-xs text-muted">
        登録すると編集画面に移ります。そこで「この本で学べること」をAIにまとめさせられます。
      </p>
    </div>
  );
}
