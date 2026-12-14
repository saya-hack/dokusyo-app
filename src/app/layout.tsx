import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { logoutAction } from "./actions";
import { NavLink } from "@/components/NavLink";
import { isAdmin } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: "読書記録",
  description: "本から学べることと、その応用をまとめる読書記録",
  // 個人のポートフォリオ用なので、検索エンジンに載せない（robots.ts と next.config.ts も参照）
  robots: { index: false, follow: false },
};

const navLink =
  "rounded-full px-3.5 py-1.5 text-slate-600 transition hover:bg-white/70 hover:text-slate-900";

// 今のページの判定（URLの読み取り）は事前描画できないため、Suspense で囲む。判定が出るまでは通常の見た目で出す
function MenuItem({
  href,
  section,
  children,
}: {
  href: string;
  section: "books" | "recommendations";
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <Link href={href} className={navLink}>
          {children}
        </Link>
      }
    >
      <NavLink href={href} section={section}>
        {children}
      </NavLink>
    </Suspense>
  );
}

async function AdminNav() {
  if (!(await isAdmin())) {
    return (
      <NavLink href="/admin/login" section="login">
        ログイン
      </NavLink>
    );
  }
  return (
    <>
      <NavLink href="/admin/profile" section="profile">
        自分について
      </NavLink>
      <form action={logoutAction}>
        <button type="submit" className={navLink}>
          ログアウト
        </button>
      </form>
      <Link href="/admin/books/new" className="btn-primary ml-1 px-4 py-1.5">
        ＋ 本を追加
      </Link>
    </>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <header className="sticky top-0 z-20 px-4 pt-4">
          <nav className="glass mx-auto flex max-w-5xl flex-wrap items-center gap-1 rounded-full py-2 pr-2 pl-5 text-sm">
            <Link href="/" className="mr-auto flex items-center gap-2 py-1 font-bold tracking-wide">
              <span
                aria-hidden
                className="size-6 rounded-lg"
                style={{
                  background: "linear-gradient(145deg, #93c5fd, #c4b5fd 55%, #99f6e4)",
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.9), 0 4px 10px -2px rgba(99,102,241,0.35)",
                }}
              />
              読書記録
            </Link>
            <MenuItem href="/" section="books">
              本の一覧
            </MenuItem>
            <MenuItem href="/recommendations" section="recommendations">
              リコメンド
            </MenuItem>
            <Suspense fallback={null}>
              <AdminNav />
            </Suspense>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-10 pb-16">{children}</main>
        <footer className="px-4 pb-8">
          <div className="glass mx-auto max-w-5xl space-y-1 rounded-2xl px-5 py-4 text-center text-xs text-muted">
            <p>学べることとリコメンドは、AI（Claude）がWeb検索をもとにまとめ、本人が確認したものです</p>
            <p>
              表紙画像は
              <a
                href="https://books.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="mx-1 underline decoration-slate-300 underline-offset-2 hover:text-foreground"
              >
                Google Books
              </a>
              から、定価は
              <a
                href="https://openbd.jp/"
                target="_blank"
                rel="noopener noreferrer"
                className="mx-1 underline decoration-slate-300 underline-offset-2 hover:text-foreground"
              >
                openBD
              </a>
              から表示しています
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
