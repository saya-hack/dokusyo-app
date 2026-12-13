import { expect, test } from "@playwright/test";
import { field, login, loginAsAdmin } from "./helpers";

test("正しいパスワードでログインし、ログアウトできる", async ({ page }) => {
  await loginAsAdmin(page);
  await expect(page.getByRole("link", { name: "＋ 本を追加" })).toBeVisible();

  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page.getByRole("link", { name: "ログイン" })).toBeVisible();
  await page.goto("/admin/profile");
  await expect(page).toHaveURL("/admin/login");
});

test.describe("ログインの失敗", () => {
  // 失敗の回数は接続元ごとに数えるので、ほかのテストと接続元を分ける
  test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.10" } });

  test("失敗が続くと、正しいパスワードでも受け付けなくなる", async ({ page }) => {
    test.slow(); // 失敗のたびに1秒待たせる作りのため

    await login(page, "wrong-password");
    await expect(page.getByText("パスワードが違います。")).toBeVisible();

    // 同じ接続元から5回失敗すると締め出される
    for (let i = 0; i < 4; i++) {
      await field(page, "パスワード").fill("wrong-password");
      // 送信の結果が返るまで待ってから次を送る
      const answered = page.waitForResponse((r) => r.request().method() === "POST");
      await page.getByRole("button", { name: "ログイン" }).click();
      await answered;
    }

    await login(page);
    await expect(page.getByText(/しばらくログインできません/)).toBeVisible();
    await expect(page).toHaveURL("/admin/login");
  });
});
