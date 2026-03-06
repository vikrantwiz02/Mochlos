/**
 * Git-Flow Validators
 * ────────────────────
 * Check 1: Commit message must match Conventional Commits spec.
 * Check 2: Lint must pass (npm run lint OR black/flake8).
 * Check 3: Branch name must match gsoc26/issue-{id}/username.
 */

import { execa } from "execa";
import chalk from "chalk";

export interface CheckResult {
  passed: boolean;
  message: string;
  detail?: string;
}

export interface ValidationResult {
  commitCheck: CheckResult;
  lintCheck: CheckResult;
  branchCheck: CheckResult;
  commitMessage: string;
  branchName: string;
  lintOutput: string;
  lintPassed: boolean;
}

// ── Conventional Commits regex ────────────────────────────────────────────────
const COMMIT_REGEX =
  /^(feat|fix|docs|chore|refactor|test|style|ci|perf|build|revert)(\([a-zA-Z0-9_-]+\))?!?: .{1,100}$/;

// ── Branch name regex ─────────────────────────────────────────────────────────
// Format: {program}{year}/issue-{id}/{username}
// Examples: gsoc26/issue-42/alice | c4gt25/issue-100/bob_dev
const BRANCH_REGEX = /^(gsoc|bsoc|esoc|c4gt)\d{2}\/issue-\d+\/[\w-]+$/;

// ─── Check 1: Commit Message ──────────────────────────────────────────────────
export async function checkCommitMessage(): Promise<CheckResult & { value: string }> {
  let commitMsg = "";
  try {
    const { stdout } = await execa("git", ["log", "-1", "--format=%s"]);
    commitMsg = stdout.trim();
  } catch {
    return { passed: false, message: "Could not read last commit message.", value: "" };
  }

  const passed = COMMIT_REGEX.test(commitMsg);
  return {
    passed,
    value: commitMsg,
    message: passed
      ? `"${commitMsg}"`
      : `"${commitMsg}"\n      Expected format: type(scope): description\n      Examples: feat(ui): add login button | fix(api): handle null response`,
  };
}

// ─── Check 2: Lint ────────────────────────────────────────────────────────────
export async function checkLint(): Promise<CheckResult & { output: string }> {
  // Detect project type
  let lintCmd: string[];
  let output = "";

  try {
    // Check for package.json with lint script
    await execa("test", ["-f", "package.json"]);
    lintCmd = ["npm", "run", "lint", "--", "--max-warnings=0"];
  } catch {
    // Fall back to Python linters
    try {
      await execa("which", ["black"]);
      lintCmd = ["black", "--check", "."];
    } catch {
      try {
        await execa("which", ["flake8"]);
        lintCmd = ["flake8", "."];
      } catch {
        return {
          passed: true,
          message: "No linter detected – skipping.",
          output: "",
        };
      }
    }
  }

  try {
    const result = await execa(lintCmd[0], lintCmd.slice(1), {
      all: true,
      reject: false,
    });
    output = result.all ?? "";
    const passed = result.exitCode === 0;
    return {
      passed,
      message: passed ? "Lint clean." : `Lint failed. Run: ${lintCmd.join(" ")}`,
      output,
    };
  } catch (err: any) {
    return { passed: false, message: String(err.message), output: "" };
  }
}

// ─── Check 3: Branch Name ─────────────────────────────────────────────────────
export async function checkBranchName(): Promise<CheckResult & { value: string }> {
  let branch = "";
  try {
    const { stdout } = await execa("git", ["rev-parse", "--abbrev-ref", "HEAD"]);
    branch = stdout.trim();
  } catch {
    return { passed: false, message: "Could not read branch name.", value: "" };
  }

  const passed = BRANCH_REGEX.test(branch);
  return {
    passed,
    value: branch,
    message: passed
      ? `"${branch}"`
      : `"${branch}"\n      Expected: {program}{year}/issue-{id}/{username}\n      Example:  gsoc26/issue-42/alice`,
  };
}

// ─── Aggregate Validator ──────────────────────────────────────────────────────
export async function validateAll(): Promise<ValidationResult> {
  console.log(chalk.gray("  Running checks…\n"));

  const [commit, lint, branch] = await Promise.all([
    checkCommitMessage(),
    checkLint(),
    checkBranchName(),
  ]);

  return {
    commitCheck: { passed: commit.passed, message: commit.message },
    lintCheck: { passed: lint.passed, message: lint.message },
    branchCheck: { passed: branch.passed, message: branch.message },
    commitMessage: commit.value,
    branchName: branch.value,
    lintOutput: lint.output,
    lintPassed: lint.passed,
  };
}
