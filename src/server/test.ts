import type {
  AdapterEnvironmentCheck,
  AdapterEnvironmentTestContext,
  AdapterEnvironmentTestResult,
} from "@paperclipai/adapter-utils";
import {
  ensureAdapterExecutionTargetCommandResolvable,
  runAdapterExecutionTargetProcess,
} from "@paperclipai/adapter-utils/execution-target";
import { buildPaperclipEnv } from "@paperclipai/adapter-utils/server-utils";
import { readPrimeRemoteConfig, requireRemoteSshTarget } from "./config.js";

function result(
  checks: AdapterEnvironmentCheck[],
): AdapterEnvironmentTestResult {
  const status = checks.some((check) => check.level === "error")
    ? "fail"
    : checks.some((check) => check.level === "warn")
      ? "warn"
      : "pass";
  return { adapterType: "prime_remote", status, checks, testedAt: new Date().toISOString() };
}

export async function testEnvironment(
  ctx: AdapterEnvironmentTestContext,
): Promise<AdapterEnvironmentTestResult> {
  const checks: AdapterEnvironmentCheck[] = [];
  let target;
  try {
    target = requireRemoteSshTarget(ctx.executionTarget);
    checks.push({ code: "prime_remote_target", level: "info", message: "SSH target configured" });
  } catch (error) {
    checks.push({ code: "prime_remote_target", level: "error", message: (error as Error).message });
    return result(checks);
  }

  let config;
  try {
    config = readPrimeRemoteConfig(ctx.config);
    checks.push({ code: "prime_model", level: "info", message: "Prime model configured" });
  } catch (error) {
    checks.push({ code: "prime_model", level: "error", message: (error as Error).message });
    return result(checks);
  }

  const cwd = target.remoteCwd;
  const env = {
    ...buildPaperclipEnv({ id: "environment-test", companyId: ctx.companyId }),
    PATH: config.runtimePath,
  };
  checks.push({ code: "prime_workspace", level: "info", message: "Managed workspace staging is used for Prime runs" });
  try {
    await ensureAdapterExecutionTargetCommandResolvable(config.command, target, cwd, env, { timeoutSec: 30 });
    checks.push({ code: "prime_command", level: "info", message: "Prime command is resolvable" });
  } catch (error) {
    checks.push({ code: "prime_command", level: "error", message: (error as Error).message });
    return result(checks);
  }

  try {
    const version = await runAdapterExecutionTargetProcess(
      "environment-test",
      target,
      config.command,
      ["--version"],
      { cwd, env, timeoutSec: 30, graceSec: 5, onLog: async () => {} },
    );
    checks.push({
      code: "prime_version",
      level: version.exitCode === 0 ? "info" : "error",
      message: version.exitCode === 0 ? "Prime version check passed" : "Prime version check failed",
    });
  } catch (error) {
    checks.push({ code: "prime_version", level: "error", message: (error as Error).message });
  }

  return result(checks);
}
