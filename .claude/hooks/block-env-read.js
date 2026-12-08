// PreToolUse フック（Bash / PowerShell）
// .env.local・.env.vercel など秘密情報のファイルに触れるコマンドを止める。
// ファイルがあるかどうかを見るだけのコマンド（ls、Test-Path、git check-ignore など）は通す。
// 終了コード 2 で止めると、標準エラーの内容が Claude に返る。

let raw = "";
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let command = "";
  try {
    command = JSON.parse(raw).tool_input?.command ?? "";
  } catch {
    process.exit(0);
  }

  // .env、.env.local、.env.vercel など（.env.example は対象外）
  const envFile = /(^|[\s"'\/\\=])\.env(\.(?!example\b)[\w-]+)?(?![\w.-])/;
  if (!envFile.test(command)) process.exit(0);

  // 存在の確認だけなら通す。コマンドをつないでいる場合は通さない。
  const existenceOnly =
    /^\s*(ls|dir|Test-Path|git\s+check-ignore|git\s+status)\b[^;&|`$<>]*$/i;
  if (existenceOnly.test(command)) process.exit(0);

  process.stderr.write(
    "秘密情報のファイル（.env.local、.env.vercel など）に触れるコマンドは止めています。" +
      "中身を読む・表示する・書き換える必要がある場合は、利用者に依頼してください。\n",
  );
  process.exit(2);
});
