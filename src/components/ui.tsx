import type { Status } from "@/lib/books";

const STATUS_STYLE: Record<Status, { label: string; dot: string }> = {
  wishlist: { label: "購入予定", dot: "bg-amber-400" },
  shelf: { label: "本棚", dot: "bg-sky-400" },
  done: { label: "読了", dot: "bg-emerald-400" },
};

export function StatusChip({ status }: { status: Status }) {
  const s = STATUS_STYLE[status];
  return (
    <span className="chip text-slate-600">
      <span className={`size-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

// タイトルから色を決め、表紙の代わりになるガラスのタイルを作る（画像は使わない）
const PALETTES = [
  ["#bfdbfe", "#e9d5ff"],
  ["#c7f9e4", "#bae6fd"],
  ["#fecdd3", "#fde68a"],
  ["#ddd6fe", "#fbcfe8"],
  ["#a7f3d0", "#fef08a"],
  ["#bae6fd", "#c7d2fe"],
  ["#fed7aa", "#fecdd3"],
];

function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h;
}

export function BookCover({
  title,
  coverUrl,
  size = "md",
}: {
  title: string;
  coverUrl?: string;
  size?: "md" | "lg";
}) {
  const [a, b] = PALETTES[hash(title) % PALETTES.length];
  const first = [...title.replace(/^[\s「『【［(（]+/, "")][0] ?? "本";
  const dims = size === "lg" ? "h-36 w-26 text-4xl rounded-2xl" : "h-24 w-16 text-2xl rounded-xl";

  if (coverUrl) {
    // 表紙画像（Google Books）。画像の上にガラスの照り返しだけ重ねる
    return (
      <div
        className={`relative shrink-0 overflow-hidden ${dims} bg-white/60`}
        style={{ boxShadow: "0 8px 20px -6px rgba(31,41,80,0.3), 0 0 0 1px rgba(255,255,255,0.8)" }}
      >
        {/* 外部の画像をそのまま表示する（保存や加工をしない）ため、next/image は使わない */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={coverUrl} alt={`${title} の表紙`} className="size-full object-cover" loading="lazy" />
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/35 via-transparent to-transparent" />
      </div>
    );
  }

  return (
    <div
      aria-hidden
      className={`relative shrink-0 overflow-hidden ${dims} flex items-center justify-center font-bold text-slate-700/80`}
      style={{
        background: `linear-gradient(145deg, ${a}, ${b})`,
        boxShadow:
          "inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -10px 20px rgba(255,255,255,0.25), 0 8px 20px -6px rgba(31,41,80,0.25)",
      }}
    >
      {/* 背表紙の線と、ガラスの照り返し */}
      <span className="absolute inset-y-0 left-1.5 w-px bg-white/70" />
      <span className="absolute -top-1/3 -left-1/4 h-2/3 w-[150%] rotate-[-18deg] bg-white/35 blur-md" />
      <span className="relative">{first}</span>
    </div>
  );
}

export function SectionHeading({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <h2 className="flex items-baseline gap-2 text-lg font-bold tracking-wide">
        {title}
        {count !== undefined && <span className="text-sm font-medium text-muted">{count}冊</span>}
      </h2>
      {children}
    </div>
  );
}

/** ガラスの面に見出しを付けた区画。詳細・編集・追加の各画面で同じ形にそろえる */
export function Panel({
  eyebrow,
  title,
  icon,
  children,
}: {
  eyebrow?: string;
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-panel">
      {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
      <h2 className="mb-4 flex items-center gap-2.5 text-lg font-bold tracking-wide">
        {icon}
        {title}
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}
