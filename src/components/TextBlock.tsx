import type { Source } from "@/lib/books";

/** 「- 」で始まる行を箇条書きにし、それ以外を段落として表示する */
export function TextBlock({ text, empty }: { text: string; empty?: string }) {
  if (!text.trim()) {
    return <p className="text-sm text-muted">{empty ?? "まだありません"}</p>;
  }
  const blocks: { type: "p" | "ul"; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const isItem = line.startsWith("- ");
    const type = isItem ? "ul" : "p";
    const last = blocks[blocks.length - 1];
    if (type === "ul" && last?.type === "ul") last.lines.push(line.slice(2));
    else blocks.push({ type, lines: [isItem ? line.slice(2) : line] });
  }
  return (
    <div className="space-y-4 text-[15px] leading-8 text-slate-700">
      {blocks.map((block, i) =>
        block.type === "ul" ? (
          <ul key={i} className="space-y-2.5">
            {block.lines.map((line, j) => (
              <li key={j} className="flex gap-3 rounded-xl bg-white/45 px-4 py-2.5 leading-7">
                <span
                  aria-hidden
                  className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-gradient-to-br from-sky-400 to-violet-400"
                />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>{block.lines[0]}</p>
        ),
      )}
    </div>
  );
}

export function SourceList({ sources }: { sources: Source[] }) {
  if (sources.length === 0) return null;
  return (
    <details className="group mt-5 rounded-2xl bg-white/40 px-4 py-3">
      <summary className="cursor-pointer list-none text-xs font-semibold text-muted select-none">
        出典 {sources.length}件
        <span className="ml-1 inline-block transition group-open:rotate-90">›</span>
      </summary>
      <ul className="mt-2 space-y-1.5 text-xs">
        {sources.map((s) => (
          <li key={s.url}>
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="break-all text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-slate-900"
            >
              {s.title}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
