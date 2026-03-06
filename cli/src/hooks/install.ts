import { writeFileSync, chmodSync, existsSync } from "fs";
import { join } from "path";
import { execa } from "execa";
import chalk from "chalk";

const HOOK_CONTENT = `#!/bin/sh
# Installed by Mochlos CLI
echo "Running Mochlos git-flow validation..."
npx mochlos validate
if [ $? -ne 0 ]; then
  echo "❌ Push blocked: fix the validation errors above."
  exit 1
fi
echo "✔  Mochlos validation passed."
exit 0
`;

export async function installPrePushHook(): Promise<void> {
  let gitRoot = "";
  try {
    const { stdout } = await execa("git", ["rev-parse", "--show-toplevel"]);
    gitRoot = stdout.trim();
  } catch {
    console.error(chalk.red("✖  Not inside a git repository."));
    process.exit(1);
  }

  const hookPath = join(gitRoot, ".git", "hooks", "pre-push");
  const alreadyExists = existsSync(hookPath);

  writeFileSync(hookPath, HOOK_CONTENT, "utf8");
  chmodSync(hookPath, 0o755);

  if (alreadyExists) {
    console.log(chalk.yellow(`⚠  Replaced existing pre-push hook at ${hookPath}`));
  } else {
    console.log(chalk.green(`✔  Pre-push hook installed at ${hookPath}`));
  }
  console.log(chalk.gray("   Mochlos will now validate every push automatically."));
}
