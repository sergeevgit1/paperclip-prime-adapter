import type {
  AdapterExecutionTarget,
  AdapterSshExecutionTarget,
} from "@paperclipai/adapter-utils/execution-target";
import {
  asNumber,
  asString,
  DEFAULT_PAPERCLIP_AGENT_PROMPT_TEMPLATE,
} from "@paperclipai/adapter-utils/server-utils";

export interface PrimeRemoteConfig {
  command: string;
  model: string;
  cwd: string;
  instructionsFilePath: string;
  runtimePath: string;
  promptTemplate: string;
  timeoutSec: number;
  graceSec: number;
  /**
   * Reuse a stable remote directory supplied by Paperclip in
   * `context.paperclipWorkspace.remoteCwd`. The directory is not copied into a
   * run-scoped `.paperclip-runtime/runs/<runId>/workspace` tree and is never
   * deleted by the runtime cleanup hook.
   */
  persistentWorkspace: boolean;
}

export const DEFAULT_PRIME_RUNTIME_PATH =
  "/home/macbot11i7/.local/opt/node-v22.23.2-linux-x64/bin:/home/macbot11i7/.local/bin:/usr/local/bin:/usr/bin:/bin";

export function readPrimeRemoteConfig(
  config: Record<string, unknown>,
): PrimeRemoteConfig {
  const command = asString(
    config.command,
    "/home/macbot11i7/.local/bin/prime-agent",
  ).trim();
  const model = asString(config.model, "cx/gpt-5.6-terra").trim();
  const cwd = asString(config.cwd, "").trim();
  const instructionsFilePath = asString(config.instructionsFilePath, "").trim();
  const runtimePath = asString(config.runtimePath, DEFAULT_PRIME_RUNTIME_PATH).trim();
  const promptTemplate = asString(
    config.promptTemplate,
    DEFAULT_PAPERCLIP_AGENT_PROMPT_TEMPLATE,
  ).trim();
  const timeoutSec = asNumber(config.timeoutSec, 3600);
  const graceSec = asNumber(config.graceSec, 20);
  const persistentWorkspace = config.persistentWorkspace === true;

  if (!command.startsWith("/")) {
    throw new Error("Prime command must be an absolute POSIX path");
  }
  if (!model) {
    throw new Error("Prime model must be configured");
  }
  if (instructionsFilePath && !instructionsFilePath.startsWith("/")) {
    throw new Error("Managed instructions path must be an absolute POSIX path");
  }
  if (
    !runtimePath ||
    runtimePath.length > 4096 ||
    runtimePath.includes("\n") ||
    runtimePath.includes("\r") ||
    runtimePath.split(":").some((entry) => !entry.startsWith("/"))
  ) {
    throw new Error("runtimePath must be a colon-separated list of absolute POSIX directories");
  }
  if (timeoutSec <= 0) {
    throw new Error("timeoutSec must be greater than zero");
  }
  if (graceSec < 0) {
    throw new Error("graceSec must be zero or greater");
  }

  return {
    command,
    model,
    cwd,
    instructionsFilePath,
    runtimePath,
    promptTemplate,
    timeoutSec,
    graceSec,
    persistentWorkspace,
  };
}

export function requireRemoteSshTarget(
  target: AdapterExecutionTarget | null | undefined,
): AdapterSshExecutionTarget {
  if (target?.kind !== "remote" || target.transport !== "ssh") {
    throw new Error("prime_remote requires a Paperclip SSH environment");
  }
  return target;
}
