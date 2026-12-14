import { expect, type Page } from "@playwright/test";

// テスト専用の管理者パスワード。playwright.config.ts でテスト用サーバーに渡す。
// 本番は16文字以上でないと動かないため、それより長くする
export const E2E_ADMIN_PASSWORD = "e2e-only-admin-password";

// Cache Components では前のページが非表示のまま DOM に残るので、
// getByRole 以外で探すときは、見えているものに絞る

export function field(page: Page, placeholder: string) {
  return page.getByPlaceholder(placeholder, { exact: true }).filter({ visible: true });
}

export async function login(page: Page, password = E2E_ADMIN_PASSWORD) {
  await page.goto("/admin/login");
  await field(page, "パスワード").fill(password);
  await page.getByRole("button", { name: "ログイン" }).click();
}

export async function loginAsAdmin(page: Page) {
  await login(page);
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "ログアウト" })).toBeVisible();
}
