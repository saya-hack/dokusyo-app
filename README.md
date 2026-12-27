# 読書記録

本のタイトルから、その本で何を学べるかを Web 上の書評をもとに AI がまとめ、読んだあとの感想から自分への活かし方を提案するアプリです。自分の状況に合わせて、次に読む本も理由付きで提案します。

公開版：https://dokusyo-app.vercel.app

## 主な機能

- **本の登録**：タイトルから Google Books で本を探し、表紙付きの候補から選ぶ
- **この本で学べること**：AI が Web 検索で書評を集め、出典付きでまとめる
- **自分への応用**：読了後の感想をもとに、長く使える考え方や習慣を3項目提案する
- **リコメンド**：登録した本と自分についての情報をもとに、次に読む本を理由付きで提案する
- **定価の表示**：紙の本の定価を openBD から取得し、税込で表示する

本の追加・編集と AI の機能は管理者だけが使えます。閲覧者は本の一覧・詳細・リコメンドを見られます。詳しい仕様は [docs/仕様書.md](docs/仕様書.md) にあります。

## 技術構成

- Next.js 16（App Router、TypeScript）、Tailwind CSS
- Claude API（Web 検索で書評を集める）
- Google Books API（本の候補と表紙）、openBD（定価）
- Neon（PostgreSQL）／ ローカルでは PGlite
- Vercel

## 動かし方

Node.js 20.9 以上が必要です。

```bash
npm ci
npm run dev -- -p 3100
```

http://localhost:3100 を開きます。

### 環境変数

`.env.local` に次の値を設定します（このファイルは git の対象外です）。

| 変数 | 内容 |
|---|---|
| `ADMIN_PASSWORD` | 管理者ログインのパスワード（本番では16文字以上） |
| `SESSION_SECRET` | ログイン情報の署名用（32文字以上） |
| `ANTHROPIC_API_KEY` | Claude API のキー |
| `ANTHROPIC_MODEL` | 使うモデル（省略可） |
| `AI_DAILY_LIMIT` | 1日に AI を呼べる回数の上限（省略時は20） |
| `GOOGLE_BOOKS_API_KEY` | Google Books API のキー |
| `DATABASE_URL` | Neon の接続先（手元では省略する。省略すると `./.data/pglite` のローカル DB を使う） |

## 確認

```bash
npx tsc --noEmit
npm run lint
npm run build
```

E2E テスト（Playwright）は次のように動かします。初回だけブラウザを入れます。

```bash
npx playwright install chromium
npm run test:e2e
```

テスト用のサーバーはポート 3200 で起動し、使い捨てのデータベース（`./.data/e2e`）を使います。`.env.local` に `DATABASE_URL` があっても使わず、AI と Google Books も呼びません。

PR と main への push のたびに、GitHub Actions で同じ確認（型チェック・lint・build・E2E）が動きます。

## 公開と戻し方

main にマージすると、Vercel が本番用のビルドを作って公開します。Vercel の Deployment Checks で、GitHub Actions の「型チェック・lint・build・E2E」の合格を公開の条件に設定しています。

公開した版に問題があったときは、Vercel の [Instant Rollback](https://vercel.com/docs/instant-rollback) で前の版に戻します。

1. Vercel のプロジェクト画面で、Production Deployment の「Instant Rollback」を押す。
2. 戻す先の版を確かめて「Continue」、内容を確かめて「Confirm Rollback」を押す。
3. ブランチで不具合を直し、PR を出して main にマージする。
4. プロジェクト画面の「Manage」から直した版を選び、「Confirm」で公開する。

気をつけること：

- 戻した後は、main にマージしても本番が自動で切り替わりません。手順4を行うと、自動の公開も元に戻ります。
- 無料プランで戻せるのは、1つ前の版だけです。
- データベースの中身と表の変更は戻りません。
- 環境変数は、戻した版が作られたときの値が使われます。設定画面で変えた値は反映されません。
