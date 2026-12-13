import { defineConfig, devices } from "@playwright/test";
import { E2E_ADMIN_PASSWORD } from "./e2e/helpers";

// E2Eテストの設定。`npm run build` のあとに `npx playwright test` で動かす（`npm run test:e2e` で両方）。
//
// テスト用のサーバーは、本番のデータベースや外部のAPIに触れないようにして起動する。
// - データベース：E2E_DATABASE_DIR の PGlite を使う（起動のたびに消して作り直す）。
//   手元の .env.local に本番の DATABASE_URL があっても、src/lib/db.ts で無視する。
// - AI・Google Books：キーを空にして、呼べないようにする。
//   環境変数がすでにあれば Next.js は .env.local の値で上書きしないため、空の値で打ち消せる。
// - パスワードと署名用の鍵：テスト専用の値。本番の値とは別のもの。

const PORT = 3200; // 開発用サーバー（3100）とぶつからないようにする
const baseURL = `http://localhost:${PORT}`;
const E2E_DATABASE_DIR = "./.data/e2e";

export default defineConfig({
  testDir: "./e2e",
  // データベースを共有するので、1つずつ順に動かす
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `node -e "require('node:fs').rmSync('${E2E_DATABASE_DIR}', { recursive: true, force: true })" && npx next start -p ${PORT}`,
    url: baseURL,
    // 開発用サーバーなど、別の設定で動いているサーバーを使い回さない
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      E2E_DATABASE_DIR,
      DATABASE_URL: "",
      ANTHROPIC_API_KEY: "",
      GOOGLE_BOOKS_API_KEY: "",
      ADMIN_PASSWORD: E2E_ADMIN_PASSWORD,
      SESSION_SECRET: "e2e-only-session-secret-0123456789abcdef",
    },
  },
});
