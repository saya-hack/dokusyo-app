// コミット前のレビュー確認
//
// 使い方は2つ。
// 1. PreToolUse フック（Bash / PowerShell）として：
//    Claude が git commit をしようとしたとき、安全上大事なファイルに未レビューの変更があれば止める。
// 2. `node .claude/hooks/review-gate.js --mark` として：
//    security-reviewer のレビューで問題が無かったとき、今の変更を「レビュー済み」として記録する。
//
// 「レビュー済み」は、対象ファイルの変更内容のハッシュを .git/claude-review-ok に書いて表す。
// 記録したあとで対象ファイルを変えると、ハッシュが変わるので、もう一度レビューが必要になる。
// 記録は .git の中に置くので、コミットには入らない。

const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

// レビューが必要なファイル（security-reviewer の説明と合わせる）
const PATHSPECS = [
  "src/lib",
  ":(glob)src/app/**/actions.ts",
  "src/app/admin",
  "src/app/recommendations",
  "next.config.ts",
  "vercel.json",
];

function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

// 対象ファイルの、最後のコミットからの変更（未追跡のファイルも含む）をハッシュにする。
// 変更が無ければ null。
function changesHash(root) {
  let diff = "";
  try {
    diff = git(["diff", "HEAD", "--", ...PATHSPECS], root);
  } catch {
    return null;
  }
  const untracked = git(["ls-files", "--others", "--exclude-standard", "--", ...PATHSPECS], root)
    .split("\n")
    .filter(Boolean);
  if (!diff && untracked.length === 0) return null;

  const hash = createHash("sha256").update(diff);
  for (const file of untracked) {
    hash.update("\0" + file + "\0");
    hash.update(fs.readFileSync(path.join(root, file)));
  }
  return hash.digest("hex");
}

function paths(cwd) {
  const root = git(["rev-parse", "--show-toplevel"], cwd).trim();
  const gitDir = path.resolve(root, git(["rev-parse", "--git-dir"], root).trim());
  return { root, marker: path.join(gitDir, "claude-review-ok") };
}

// --mark：今の変更をレビュー済みとして記録する
if (process.argv.includes("--mark")) {
  const { root, marker } = paths(process.cwd());
  const hash = changesHash(root);
  if (!hash) {
    console.log("レビューが必要なファイルに変更はありません。");
  } else {
    fs.writeFileSync(marker, hash + "\n");
    console.log("今の変更をレビュー済みとして記録しました。");
  }
  process.exit(0);
}

// フックとして動くとき
let raw = "";
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    process.exit(0);
  }
  const command = input.tool_input?.command ?? "";
  if (!/\bgit\b[^;&|\n]*\bcommit\b/.test(command)) process.exit(0);

  let root, marker, hash;
  try {
    ({ root, marker } = paths(input.cwd || process.cwd()));
    hash = changesHash(root);
  } catch {
    process.exit(0); // git が使えない場所では止めない
  }
  if (!hash) process.exit(0);

  const reviewed = fs.existsSync(marker) && fs.readFileSync(marker, "utf8").trim() === hash;
  if (reviewed) process.exit(0);

  process.stderr.write(
    "安全上大事なファイル（src/lib/、actions.ts、src/app/admin/、src/app/recommendations/、" +
      "next.config.ts、vercel.json）に、まだレビューしていない変更があるため、コミットを止めました。\n" +
      "1. security-reviewer サブエージェントで今の変更をレビューする。\n" +
      "2. 問題があれば直して、もう一度レビューする。\n" +
      "3. 問題が無ければ `node .claude/hooks/review-gate.js --mark` を実行してから、もう一度コミットする。\n",
  );
  process.exit(2);
});
