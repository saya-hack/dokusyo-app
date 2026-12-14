import { expect, test } from "@playwright/test";

// ログインしていない閲覧者から見た画面

test("トップページが開き、管理者向けの操作は出ない", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "本から学べることの記録" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ログイン" })).toBeVisible();
  await expect(page.getByRole("link", { name: "＋ 本を追加" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "ログアウト" })).toHaveCount(0);
});

test("管理者の画面は、ログインしていなければログイン画面に移る", async ({ page }) => {
  for (const path of ["/admin/books/new", "/admin/profile"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/admin/login");
  }
});

test("リコメンドの画面に、AIを動かすボタンは出ない", async ({ page }) => {
  await page.goto("/recommendations");
  await expect(page.getByRole("button", { name: /AIにリコメンド/ })).toHaveCount(0);
});

test("存在しない本は見つからない扱いになる", async ({ page }) => {
  // 表示を流しながら返すため、HTTP の状態は 200 のまま。画面の内容で確かめる
  await page.goto("/books/999999");
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
});

test("検索エンジンに載せない印を付け、AIのクローラーは robots.txt で断る", async ({ page, request }) => {
  const res = await page.goto("/");
  expect(res?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");

  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  const body = await robots.text();
  expect(body).toMatch(/User-Agent: GPTBot\n(User-Agent: .+\n)*Disallow: \//);
  expect(body).toContain("User-Agent: ClaudeBot");
  expect(body).toMatch(/User-Agent: \*\nAllow: \//);
});
