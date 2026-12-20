import { expect, test, type Page } from "@playwright/test";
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

// 入力した文章が消えないことを確かめる

const IMPRESSION = "読んで考えたこと、印象に残ったこと";

function manualForm(page: Page) {
  return page.locator("form").filter({ visible: true, has: page.getByPlaceholder("出版社", { exact: true }) });
}

/** 手入力で本を登録し、編集画面に移る */
async function createBook(page: Page, title: string) {
  await page.goto("/admin/books/new");
  await page.getByRole("button", { name: "候補にない場合は手入力で登録する" }).click();
  await manualForm(page).getByPlaceholder("タイトル", { exact: true }).fill(title);
  await manualForm(page).getByRole("button", { name: "登録", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/books\/\d+\/edit$/);
}

test("保存したあと編集画面に戻っても、保存した内容が出て、保存し直しても消えない", async ({ page }) => {
  await loginAsAdmin(page);
  await createBook(page, `E2E 保存のあとの編集 ${Date.now()}`);
  const editUrl = page.url();
  await page.getByRole("combobox", { name: "状態" }).selectOption("done");
  await field(page, IMPRESSION).fill("消えてはいけない感想");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page).toHaveURL(/\/books\/\d+$/);

  await page.getByRole("link", { name: "編集する" }).click();
  await expect(page).toHaveURL(editUrl);
  await expect(field(page, IMPRESSION)).toHaveValue("消えてはいけない感想");
  await expect(page.getByRole("combobox", { name: "状態" })).toHaveValue("done");

  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page).toHaveURL(/\/books\/\d+$/);
  await page.goto(editUrl);
  await expect(field(page, IMPRESSION)).toHaveValue("消えてはいけない感想");
});

test("編集画面で保存に失敗しても、入力した内容が残る", async ({ page, context }) => {
  await loginAsAdmin(page);
  await createBook(page, `E2E 保存の失敗 ${Date.now()}`);
  await page.getByRole("textbox", { name: "著者" }).fill("残る著者");
  await page.getByRole("combobox", { name: "状態" }).selectOption("done");
  await field(page, IMPRESSION).fill("残る感想");

  // 入力の間違い（タイトルが空白だけ）
  await page.getByRole("textbox", { name: "タイトル" }).fill("　");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("タイトルは必須です。")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "著者" })).toHaveValue("残る著者");
  await expect(page.getByRole("combobox", { name: "状態" })).toHaveValue("done");

  // ログイン切れ
  await page.getByRole("textbox", { name: "タイトル" }).fill("残るタイトル");
  await context.clearCookies();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("保存できませんでした。")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "タイトル" })).toHaveValue("残るタイトル");
  await expect(field(page, IMPRESSION)).toHaveValue("残る感想");

  // 別のタブでログインし直せば、そのまま保存できる
  const other = await context.newPage();
  await loginAsAdmin(other);
  await other.close();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page).toHaveURL(/\/books\/\d+$/);
  await expect(page.getByText("残る感想").filter({ visible: true })).toBeVisible();
});

test("本の追加で、手入力の欄を閉じても登録に失敗しても、入力した内容が残る", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto("/admin/books/new");
  const toggle = page.getByRole("button", { name: "候補にない場合は手入力で登録する" });
  await toggle.click();
  await manualForm(page).getByPlaceholder("タイトル", { exact: true }).fill("　");
  await manualForm(page).getByPlaceholder("著者", { exact: true }).fill("残る著者");
  await toggle.click();
  await expect(manualForm(page)).toHaveCount(0);
  await toggle.click();
  await manualForm(page).getByRole("button", { name: "登録", exact: true }).click();
  await expect(page.getByText("タイトルは必須です。")).toBeVisible();
  await expect(manualForm(page).getByPlaceholder("著者", { exact: true })).toHaveValue("残る著者");
});

/** JavaScript の読み込みを遅らせ、画面が動き出す前に操作できる状態を作る */
async function delayScripts(page: Page) {
  await page.route(/\.js(\?|$)/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
}

test("画面が動き出す前に入力したタイトルが消えない", async ({ page }) => {
  await loginAsAdmin(page);
  await delayScripts(page);
  await page.goto("/admin/books/new", { waitUntil: "commit" });
  await field(page, "タイトル").fill("先に入れたタイトル");
  const search = page.getByRole("button", { name: "探す", exact: true });
  await expect(search).toBeDisabled(); // まだ動き出していない
  await expect(search).toBeEnabled({ timeout: 15_000 });
  await field(page, "著者（任意）").fill("著者");
  await expect(field(page, "タイトル")).toHaveValue("先に入れたタイトル");
});

test("保存済みの感想に、編集画面を開いてすぐ書き足しても消えない", async ({ page }) => {
  await loginAsAdmin(page);
  await createBook(page, `E2E 開いてすぐの編集 ${Date.now()}`);
  const editUrl = page.url();
  await field(page, IMPRESSION).fill("保存済みの感想");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page).toHaveURL(/\/books\/\d+$/);

  await delayScripts(page);
  await page.goto(editUrl, { waitUntil: "commit" });
  await field(page, IMPRESSION).fill("保存済みの感想に書き足し");
  await page.waitForLoadState("networkidle"); // 画面が動き出すまで待つ
  await field(page, "「- 」で始めた行は箇条書きで表示されます").fill("別の欄");
  await expect(field(page, IMPRESSION)).toHaveValue("保存済みの感想に書き足し");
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
