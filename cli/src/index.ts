#!/usr/bin/env node
/**
 * Mochlos CLI – Git-Flow Validator
 * Checks commit messages, lint, and branch naming
 * before allowing a git push.
 */

import { Command } from "commander";
import chalk from "chalk";
import { validateAll } from "./validators/index.js";
import { uploadValidationResult } from "./api/client.js";
import { getConfig, setConfig } from "./config.js";

const program = new Command();

program
  .name("mochlos")
  .description("Mochlos CLI – GSoC/BSoC/C4GT contribution validator")
  .version("1.0.0");

// ─── validate command ─────────────────────────────────────────────────────────
program
  .command("validate")
  .description("Run all git-flow checks (commit / lint / branch)")
  .option("--session <id>", "Mochlos contribution session ID")
  .option("--upload", "Upload results to Mochlos dashboard", false)
  .action(async (opts) => {
    console.log(chalk.cyan.bold("\n━━━ Mochlos Git-Flow Validator ━━━\n"));
    const result = await validateAll();

    const allPassed =
      result.commitCheck.passed &&
      result.lintCheck.passed &&
      result.branchCheck.passed;

    printResult("Commit Message", result.commitCheck);
    printResult("Lint / Format", result.lintCheck);
    printResult("Branch Name", result.branchCheck);

    console.log("");
    if (allPassed) {
      console.log(chalk.green.bold("✔  All checks passed. Safe to push!"));
    } else {
      console.log(chalk.red.bold("✖  Checks failed. Fix the issues above before pushing."));
      process.exitCode = 1;
    }

    if (opts.upload && opts.session) {
      try {
        await uploadValidationResult(opts.session, result);
        console.log(chalk.gray("\n↑  Results uploaded to Mochlos dashboard."));
      } catch {
        console.log(chalk.yellow("\n⚠  Could not upload results (offline mode)."));
      }
    }
  });

// ─── config command ───────────────────────────────────────────────────────────
program
  .command("config")
  .description("Set Mochlos API credentials")
  .option("--api-url <url>", "API base URL", "http://localhost:8000")
  .option("--token <jwt>", "Your Mochlos JWT token")
  .action((opts) => {
    if (opts.apiUrl) setConfig("apiUrl", opts.apiUrl);
    if (opts.token) setConfig("token", opts.token);
    console.log(chalk.green("✔  Config saved."));
    console.log(getConfig());
  });

// ─── hook-install command ─────────────────────────────────────────────────────
program
  .command("hook-install")
  .description("Install a pre-push git hook in the current repo")
  .action(async () => {
    const { installPrePushHook } = await import("./hooks/install.js");
    await installPrePushHook();
  });

program.parse(process.argv);

function printResult(label: string, check: { passed: boolean; message: string }) {
  const icon = check.passed ? chalk.green("✔") : chalk.red("✖");
  const status = check.passed ? chalk.green("PASS") : chalk.red("FAIL");
  console.log(`  ${icon} ${chalk.bold(label.padEnd(22))} ${status}`);
  if (!check.passed) {
    console.log(chalk.gray(`      → ${check.message}`));
  }
}
