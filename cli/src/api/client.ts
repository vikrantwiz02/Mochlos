import axios from "axios";
import { getConfig } from "../config.js";
import type { ValidationResult } from "../validators/index.js";

export async function uploadValidationResult(
  sessionId: string,
  result: ValidationResult
): Promise<void> {
  const { apiUrl, token } = getConfig();
  if (!token) throw new Error("No Mochlos token configured. Run: mochlos config --token <jwt>");

  await axios.post(
    `${apiUrl}/api/contribution/sessions/${sessionId}/validate/`,
    {
      commit_message: result.commitMessage,
      branch_name: result.branchName,
      lint_passed: result.lintPassed,
      lint_output: result.lintOutput,
    },
    {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 10_000,
    }
  );
}
