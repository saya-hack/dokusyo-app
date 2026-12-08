import { dailyLimit, usageToday } from "@/lib/books";

export async function UsageNote() {
  const [used, limit] = [await usageToday(), dailyLimit()];
  const ratio = Math.min(used / limit, 1);
  return (
    <div className="flex items-center gap-2.5 text-xs text-muted">
      <span>今日のAI利用</span>
      <span className="relative h-1.5 w-20 overflow-hidden rounded-full bg-white/70 shadow-inner">
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-sky-400 to-violet-400"
          style={{ width: `${ratio * 100}%` }}
        />
      </span>
      <span className="tabular-nums">
        {used} / {limit}
      </span>
    </div>
  );
}
