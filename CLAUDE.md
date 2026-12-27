# 読書記録 作業ルール

@AGENTS.md

本のタイトルからWeb上の書評を集めて「この本で学べること」を出典付きでまとめ、感想から応用を提案し、プロフィールに合わせて理由付きでリコメンドするアプリ。仕様は `docs/仕様書.md` にある。

## 進め方
- やり取り・生成物は日本語。簡潔・丁寧に書く。
- 依頼の範囲を超える変更や、仕様・設計に関わる判断は、作業の前に確認する。
- 仕様を変えたときは `docs/仕様書.md` も合わせて直す。
- コミットは区切りのよいところで行う。push、リポジトリの公開範囲の変更、Vercel・Neon など外部サービスの操作は、その都度確認してから行う。
- 作業の前に `git pull` で最新の状態を取り込む（複数のPCで作業しているため）。作業用のブランチでは main の変更も取り込む。

## 秘密情報と公開
- このリポジトリは公開する前提で扱う。個人名・メールアドレス・PCのユーザー名などをコードやコミットに書かない。
- APIキーやパスワードは `.env.local` にだけ置く（gitの対象外）。チャットに貼ってもらわない。値を表示するコマンドも実行しない。
- `.env.local` で使う変数：
  - `ADMIN_PASSWORD`：管理者ログインのパスワード
  - `SESSION_SECRET`：ログイン情報の署名用
  - `ANTHROPIC_API_KEY`、`ANTHROPIC_MODEL`（試験中は Haiku）
  - `AI_DAILY_LIMIT`：1日のAI呼び出しの上限（既定20）
  - `GOOGLE_BOOKS_API_KEY`：本の候補探しと表紙画像の取得用
  - `DATABASE_URL`：Neon の接続先。無ければ `./.data/pglite` のローカルDBを使う。手元では設定しない（本番のDBにつながり、手元で画面を開いただけで `SCHEMA` の変更が本番に入るため）
- 本番（Vercel）用の値は別に作ってある。手元の値を本番に流用しない。

## 確認方法
- 開発用サーバー：`npm run dev -- -p 3100`
- 変更後は `npx tsc --noEmit`、`npm run lint`、`npm run test:e2e`（build を含む）を通し、画面でも動作を確かめる。
- E2E は Playwright（`e2e/`、`playwright.config.ts`）。ポート3200で `next start` し、`E2E_DATABASE_DIR` の使い捨て PGlite を使う（`DATABASE_URL` は無視）。AI・Google Books のキーは空にする。本番DBに触れる形でテストを動かさない。
- 画面の操作を変えたら、E2E も合わせて直す。Cache Components で前のページが非表示のまま DOM に残るため、ロケーターは `getByRole` か `.filter({ visible: true })` を使う。

## ブランチとCI
- 作業はブランチで行い、PR を出して main にマージする（main は保護し、CI の合格を必須にする）。
- CI は `.github/workflows/ci.yml`（型チェック・lint・build・E2E）。秘密情報は置かない。
- CI の actions はコミットのハッシュで固定する（`@<ハッシュ> # v5.1.0` の形）。上げるときはハッシュとコメントの版を合わせて直す。
- `.npmrc` で `ignore-scripts`・`min-release-age=7`・`allow-git=none` にしている。インストール時のスクリプトが要る依存や、出たばかりの修正版を急いで入れたいときは、外す前に確認する（後者は `min-release-age-exclude` で個別に外せる）。
- デプロイは Vercel の Git 連携に任せる。main へのマージで本番用のビルドが作られる。
- Vercel の Deployment Checks で、CI のジョブ「型チェック・lint・build・E2E」の合格を本番公開の条件に設定している。ジョブ名を変えたら、Vercel でも選び直す（忘れると公開が止まる）。
- 本番を前の版に戻す手順は README の「公開と戻し方」にある。戻しても DB は戻らない。
- プレビューのデプロイは `vercel.json` の `git.deploymentEnabled` で止めている（本番DBを使わせないため）。Vercel の環境変数は Production だけに付ける。

## 実装の要点
- Next.js 16（`cacheComponents` 有効）。DB・cookie を読む処理は `<Suspense>` の内側に置く。`Date.now()` などは `await connection()` の後で使う。
- テーブル定義は `src/lib/db.ts` の `SCHEMA` にある。列の追加は `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` で行う。
- ログインは失敗が続くと15分受け付けない（`login_attempts` テーブル）。全体の上限は、以前ログインに成功したブラウザ（`dokusho_trusted` Cookie）には当てない。同じ接続元の上限はどのブラウザにも当てる。本番の `ADMIN_PASSWORD` は16文字以上でないと動かない。
- AIを呼べるのは管理者だけ。Server Action は必ず `assertAdmin()` を通し、AI呼び出しは `runAi` で1日の上限を数える。閲覧者の操作でAIが動くことはない。
- AI処理は2段階：Web検索で調査メモを作り（research）、メモだけを根拠にJSONへまとめる（structure）。出典は実際の検索結果に出たURLだけを残し、出典を確かめられないリコメンドは捨てる。
- 公開画面に出るリコメンドの理由には、プロフィールの私的な内容を書かせない。
- 本の候補はまず Google Books で探す（`src/lib/google-books.ts`）。タイトルが合わない本を外し、紙と電子の重複は1件にまとめる。見つからないときだけ AI の Web 検索で探す。
- 表紙は Google Books API から取得し、画像は直接参照する。Google Books へのリンク表示が必要。
- 紙の本の定価は openBD から取る（`src/lib/openbd.ts`、キー不要）。`books.price` に税抜で保存し、表示は税込。登録時と、保存時に ISBN が変わったとき・定価が空のときに取り直す。
- 実行場所は `vercel.json` でシンガポール（`sin1`）に固定している。Neon と同じ場所にするため。

## 現在の状況（2026-12-28）
- 画面と処理は一通り完成。Haiku で4つのAI機能を確認済み。
- Neon（シンガポール）と Vercel（https://dokusyo-app.vercel.app）で公開済み。本番は Neon、手元はローカルDB（`./.data/pglite`）、E2E は使い捨てのDBを使う（2026-12-28 に手元と本番を分けた。複数のPCで作業するときは、どのPCでも `DATABASE_URL` を外しておく）。
- GitHub リポジトリは 2026-12-13 に公開した（公開前に、履歴の秘密情報・個人情報と安全上のルールを確認済み）。
- 2026-12-14 に E2E（Playwright）と CI（GitHub Actions）を入れた。main は ruleset「main を守る」で保護（PR 必須・CI 合格必須・例外なし）。Vercel のプレビューは止め、環境変数は Production だけにした。
- 2026-12-28 に Vercel の Deployment Checks を設定した。`dokusyo-app.vercel.app` でも CI の合格まで公開が止まるかは未確認。次に main へマージしたときに、ビルドの完了後も CI の間は前の版のままかを確かめる。
- 残り：本番モデルの決定、Deployment Checks の動作確認。
