"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// メニューの各項目が「選択中」になるパス。本の一覧は、トップと本の詳細の両方で選択中にする
const MATCHERS = {
  books: (p: string) => p === "/" || p.startsWith("/books/"),
  recommendations: (p: string) => p.startsWith("/recommendations"),
  profile: (p: string) => p.startsWith("/admin/profile"),
  login: (p: string) => p.startsWith("/admin/login"),
};

const navItemClass = "rounded-full px-3.5 py-1.5 text-slate-600 transition hover:bg-white/70 hover:text-slate-900";
// 今いるページの項目は、背景と同じ水色〜薄紫の面と濃い文字で示す（メニュー自体が白いため、白では見分けにくい）
const activeClass =
  "rounded-full bg-gradient-to-r from-sky-100 to-violet-100 px-3.5 py-1.5 font-semibold text-slate-900 ring-1 ring-sky-200/70 ring-inset transition";

export function NavLink({
  href,
  section,
  children,
}: {
  href: string;
  section: keyof typeof MATCHERS;
  children: React.ReactNode;
}) {
  const current = MATCHERS[section](usePathname());
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className={current ? activeClass : navItemClass}>
      {children}
    </Link>
  );
}
