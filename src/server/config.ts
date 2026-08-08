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
  promptTemplate: string;
  timeoutSec: number;
  graceSec: number;
}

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
  const promptTemplate = asString(
    config.promptTemplate,
    DEFAULT_PAPERCLIP_AGENT_PROMPT_TEMPLATE,
  ).trim();
  const timeoutSec = asNumber(config.timeoutSec, 3600);
  const graceSec = asNumber(config.graceSec, 20);

  if (!command.startsWith("/")) {
    throw new Error("Prime command must be an absolute POSIX path");
  }
  if (!model) {
    throw new Error("Prime model must be configured");
  }
  if (instructionsFilePath && !instructionsFilePath.startsWith("/")) {
    throw new Error("Managed instructions path must be an absolute POSIX path");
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
    promptTemplate,
    timeoutSec,
    graceSec,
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
