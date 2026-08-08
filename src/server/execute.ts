import type {
  AdapterExecutionContext,
  AdapterExecutionResult,
} from "@paperclipai/adapter-utils";
import {
  ensureAdapterExecutionTargetCommandResolvable,
  overrideAdapterExecutionTargetRemoteCwd,
  prepareAdapterExecutionTargetRuntime,
  runAdapterExecutionTargetProcess,
  startAdapterExecutionTargetPaperclipBridge,
} from "@paperclipai/adapter-utils/execution-target";
import {
  buildInvocationEnvForLogs,
  buildPaperclipEnv,
} from "@paperclipai/adapter-utils/server-utils";
import { readPrimeRemoteConfig, requireRemoteSshTarget } from "./config.js";
import { loadManagedInstructions } from "./instructions.js";
import { buildPrimePrompt } from "./prompt.js";

const OUTPUT_CAP = 20_000;

function capOutput(value: string): string {
  return value.slice(-OUTPUT_CAP);
}

function firstNonEmptyLine(value: string): string {
  return value.split(/\r?\n/).find((line) => line.trim()) ?? "Prime exited unsuccessfully";
}

export async function execute(
  ctx: AdapterExecutionContext,
): Promise<AdapterExecutionResult> {
  const config = readPrimeRemoteConfig(ctx.config);
  const target = requireRemoteSshTarget(ctx.executionTarget);
  const workspace = ctx.context.paperclipWorkspace as { cwd?: unknown } | undefined;
  const localCwd =
    (typeof workspace?.cwd === "string" && workspace.cwd) ||
    config.cwd ||
    process.cwd();
  const prepared = await prepareAdapterExecutionTargetRuntime({
    runId: ctx.runId,
    target,
    adapterKey: "prime",
    workspaceLocalDir: localCwd,
    timeoutSec: config.timeoutSec,
    onRuntimeProgress: ctx.onRuntimeProgress,
  });
  let bridge: Awaited<ReturnType<typeof startAdapterExecutionTargetPaperclipBridge>> = null;

  try {
    const cwd = prepared.workspaceRemoteDir ?? target.remoteCwd;
    const stagedTarget = overrideAdapterExecutionTargetRemoteCwd(target, cwd);
    bridge = await startAdapterExecutionTargetPaperclipBridge({
      runId: ctx.runId,
      target: stagedTarget,
      runtimeRootDir: prepared.runtimeRootDir,
      adapterKey: "prime",
      timeoutSec: config.timeoutSec,
      hostApiToken: ctx.authToken,
      onLog: ctx.onLog,
    });
    if (!bridge) {
      throw new Error("Prime callback bridge did not start");
    }

    const env = {
      ...buildPaperclipEnv(ctx.agent),
      PAPERCLIP_RUN_ID: ctx.runId,
      ...bridge.env,
      PATH: config.runtimePath,
    };
    const managedInstructions = await loadManagedInstructions(
      config.instructionsFilePath,
      ctx.onLog,
    );
    const { prompt, metrics } = buildPrimePrompt(ctx, config, managedInstructions);
    const args = [
      "--print",
      "--no-session",
      "--cwd",
      cwd,
      "--model",
      config.model,
      "--",
      prompt,
    ];

    await ctx.onMeta?.({
      adapterType: "prime_remote",
      command: config.command,
      commandArgs: args,
      cwd,
      env: buildInvocationEnvForLogs(env),
      promptMetrics: metrics,
    });
    await ensureAdapterExecutionTargetCommandResolvable(
      config.command,
      stagedTarget,
      cwd,
      env,
      { timeoutSec: config.timeoutSec },
    );
    const processResult = await runAdapterExecutionTargetProcess(
      ctx.runId,
      stagedTarget,
      config.command,
      args,
      {
        cwd,
        env,
        timeoutSec: config.timeoutSec,
        graceSec: config.graceSec,
        onLog: ctx.onLog,
        onRuntimeProgress: ctx.onRuntimeProgress,
        onSpawn: ctx.onSpawn,
      },
    );
    const stdout = capOutput(processResult.stdout);
    const stderr = capOutput(processResult.stderr);
    const emptySuccessfulOutput =
      processResult.exitCode === 0 && !processResult.timedOut && stdout.trim().length === 0;
    const exitCode = emptySuccessfulOutput ? 1 : processResult.exitCode;

    return {
      exitCode,
      signal: processResult.signal,
      timedOut: processResult.timedOut,
      errorCode: emptySuccessfulOutput ? "prime_empty_output" : null,
      errorMessage: processResult.timedOut
        ? `Prime timed out after ${config.timeoutSec} seconds`
        : emptySuccessfulOutput
          ? "Prime returned no output"
          : processResult.exitCode === 0
          ? null
          : firstNonEmptyLine(stderr),
      provider: "prime",
      model: config.model,
      billingType: "unknown",
      sessionId: null,
      summary: stdout.trim().length > 0 ? stdout : stderr,
      resultJson: { stdout, stderr },
    };
  } finally {
    try {
      await bridge?.stop();
    } finally {
      await prepared.restoreWorkspace();
    }
  }
}
