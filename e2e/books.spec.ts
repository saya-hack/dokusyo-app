import { expect, test } from "@playwright/test";
import { field, loginAsAdmin } from "./helpers";

// 管理者が本を手入力で登録し、編集・公開・削除するまでの流れ。
// AI と Google Books はキーを空にしてあるので、外部には問い合わせない

test("本を登録して編集し、公開画面で見え、削除できる", async ({ page, browser }) => {
  const title = `E2Eテストの本 ${Date.now()}`;

  await loginAsAdmin(page);
  await page.getByRole("link", { name: "＋ 本を追加" }).click();
  await expect(page).toHaveURL("/admin/books/new");

  // 手入力で登録する（ISBN を入れないので、定価の問い合わせもしない）
  await page.getByRole("button", { name: "候補にない場合は手入力で登録する" }).click();
  const manual = page
    .locator("form")
    .filter({ visible: true, has: page.getByRole("button", { name: "登録", exact: true }) });
  await manual.getByPlaceholder("タイトル", { exact: true }).fill(title);
  await manual.getByPlaceholder("著者", { exact: true }).fill("テスト 著者");
  await manual.getByRole("button", { name: "登録", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/books\/\d+\/edit$/);
  const id = page.url().match(/\/admin\/books\/(\d+)\/edit$/)![1];

  // AI はキーが無いので動かず、その旨が出る
  await page.getByRole("button", { name: "✦ AIで書評からまとめる" }).click();
  await expect(page.getByText("APIキー（ANTHROPIC_API_KEY）が設定されていません。")).toBeVisible();

  // 内容を書いて保存すると、詳細ページに移る
  await page.getByRole("combobox", { name: "状態" }).selectOption("done");
  await field(page, "「- 」で始めた行は箇条書きで表示されます").fill("- 学べることの1つめ\n- 学べることの2つめ");
  await field(page, "読んで考えたこと、印象に残ったこと").fill("E2Eテストで書いた感想");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page).toHaveURL(`/books/${id}`);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("E2Eテストで書いた感想")).toBeVisible();
  await expect(page.getByRole("link", { name: "編集する" })).toBeVisible();

  // ログインしていない閲覧者にも見えるが、編集はできない
  const viewer = await browser.newPage();
  await viewer.goto("/");
  await viewer.getByRole("link", { name: new RegExp(title) }).click();
  await expect(viewer).toHaveURL(`/books/${id}`);
  await expect(viewer.getByRole("listitem").filter({ hasText: "学べることの1つめ" })).toBeVisible();
  await expect(viewer.getByRole("link", { name: "編集する" })).toHaveCount(0);
  await viewer.goto(`/admin/books/${id}/edit`);
  await expect(viewer).toHaveURL("/admin/login");
  await viewer.close();

  // 削除すると一覧から消える
  await page.getByRole("link", { name: "編集する" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "削除" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);
  await page.goto(`/books/${id}`);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
});

test("「自分について」は保存でき、公開画面には出ない", async ({ page }) => {
  const content = `E2Eテストのプロフィール ${Date.now()}`;
  await loginAsAdmin(page);
  await page.getByRole("link", { name: "自分について" }).click();
  await page.getByRole("textbox").filter({ visible: true }).fill(content);
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("保存しました")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("textbox").filter({ visible: true })).toHaveValue(content);

  for (const path of ["/", "/recommendations"]) {
    await page.goto(path);
    await expect(page.getByText(content)).toHaveCount(0);
  }
});
