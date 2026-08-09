import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prepare: vi.fn(),
  bridge: vi.fn(),
  resolve: vi.fn(),
  process: vi.fn(),
  buildEnv: vi.fn(),
  logEnv: vi.fn(),
}));

vi.mock("@paperclipai/adapter-utils/execution-target", () => ({
  prepareAdapterExecutionTargetRuntime: mocks.prepare,
  startAdapterExecutionTargetPaperclipBridge: mocks.bridge,
  ensureAdapterExecutionTargetCommandResolvable: mocks.resolve,
  runAdapterExecutionTargetProcess: mocks.process,
  overrideAdapterExecutionTargetRemoteCwd: vi.fn((target, remoteCwd) => ({ ...target, remoteCwd })),
}));
vi.mock("@paperclipai/adapter-utils/server-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@paperclipai/adapter-utils/server-utils")>()),
  buildPaperclipEnv: mocks.buildEnv,
  buildInvocationEnvForLogs: mocks.logEnv,
}));

import { execute } from "./execute.js";

const target = { kind: "remote", transport: "ssh", remoteCwd: "/remote/original", spec: {} };
const processSuccess = { exitCode: 0, signal: null, timedOut: false, stdout: "done", stderr: "" };

function context(overrides: Record<string, unknown> = {}) {
  return {
    runId: "run-1",
    agent: { id: "agent-1", companyId: "company-1", name: "Prime", adapterType: "prime_remote", adapterConfig: {} },
    runtime: { sessionId: null, sessionParams: null, sessionDisplayId: null, taskKey: null },
    config: { command: "/opt/prime-agent", model: "cx/gpt-5.6-terra", timeoutSec: 17, graceSec: 3, promptTemplate: "Agent {{agent.name}} run {{run.id}}" },
    context: { paperclipWorkspace: { cwd: "/local/workspace" }, paperclipWake: null },
    executionTarget: target,
    onLog: vi.fn(async () => {}),
    onMeta: vi.fn(async () => {}),
    onSpawn: vi.fn(async () => {}),
    authToken: "host-agent-token",
    ...overrides,
  } as any;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.prepare.mockResolvedValue({
    workspaceRemoteDir: "/remote/run/workspace",
    runtimeRootDir: "/remote/runtime",
    assetDirs: {},
    restoreWorkspace: vi.fn(async () => {}),
  });
  mocks.bridge.mockResolvedValue({
    env: { PAPERCLIP_API_KEY: "bridge-token", PAPERCLIP_API_URL: "http://bridge" },
    stop: vi.fn(async () => {}),
  });
  mocks.resolve.mockResolvedValue(undefined);
  mocks.process.mockResolvedValue(processSuccess);
  mocks.buildEnv.mockReturnValue({ PAPERCLIP_API_KEY: "host-token", SAFE: "yes" });
  mocks.logEnv.mockImplementation((env) => ({
    ...env,
    PAPERCLIP_API_KEY: "***REDACTED***",
  }));
});

describe("execute", () => {
  it("stages, bridges, resolves, executes, then stops and restores in order", async () => {
    const order: string[] = [];
    const restoreWorkspace = vi.fn(async () => { order.push("restore"); });
    const stop = vi.fn(async () => { order.push("stop"); });
    mocks.prepare.mockImplementation(async () => { order.push("stage"); return { workspaceRemoteDir: "/remote/run/workspace", runtimeRootDir: "/remote/runtime", restoreWorkspace }; });
    mocks.bridge.mockImplementation(async () => { order.push("bridge"); return { env: { PAPERCLIP_API_KEY: "bridge-token" }, stop }; });
    mocks.resolve.mockImplementation(async () => { order.push("resolve"); });
    mocks.process.mockImplementation(async () => { order.push("process"); return processSuccess; });
    const ctx = context();

    const result = await execute(ctx);

    expect(order).toEqual(["stage", "bridge", "resolve", "process", "stop", "restore"]);
    expect(mocks.process).toHaveBeenCalledWith(
      "run-1", expect.objectContaining({ remoteCwd: "/remote/run/workspace" }), "/opt/prime-agent",
      ["--mode", "json", "--no-session", "--cwd", "/remote/run/workspace", "--model", "cx/gpt-5.6-terra", "--", expect.stringContaining("run run-1")],
      expect.objectContaining({ onSpawn: ctx.onSpawn, env: expect.objectContaining({ PAPERCLIP_API_KEY: "bridge-token", PATH: expect.stringContaining("node-v22.23.2-linux-x64/bin") }) }),
    );
    expect(mocks.process.mock.calls[0][4].env).not.toHaveProperty("host-agent-token");
    expect(mocks.process.mock.calls[0][4].env).not.toHaveProperty("authToken");
    expect(result).toMatchObject({ provider: "prime", billingType: "unknown", sessionId: null });
  });

  it("uses authToken only as the bridge hostApiToken, never prompt, metadata, remote env, or result", async () => {
    const ctx = context();
    const result = await execute(ctx);

    expect(mocks.bridge).toHaveBeenCalledWith(expect.objectContaining({ hostApiToken: "host-agent-token" }));
    const serialized = JSON.stringify({ env: mocks.process.mock.calls[0][4].env, meta: ctx.onMeta.mock.calls, result });
    expect(serialized).not.toContain("host-agent-token");
    expect(JSON.stringify(ctx.onMeta.mock.calls)).not.toContain("bridge-token");
    expect(mocks.process.mock.calls[0][3].at(-1)).not.toContain("host-agent-token");
  });

  it("uses the stable remote target directory without creating a run-scoped workspace when persistentWorkspace is enabled", async () => {
    mocks.prepare.mockResolvedValue({
      workspaceRemoteDir: "/remote/agents/agent-1/project-1",
      runtimeRootDir: "/remote/agents/agent-1/project-1/.paperclip-runtime/prime",
      restoreWorkspace: vi.fn(async () => {}),
    });
    const ctx = context({
      config: {
        ...context().config,
        persistentWorkspace: true,
      },
      context: {
        ...context().context,
        paperclipWorkspace: {
          cwd: "/local/workspace",
          remoteCwd: "/remote/agents/agent-1/project-1",
        },
      },
    });

    await execute(ctx);

    expect(mocks.prepare).toHaveBeenCalledWith(expect.objectContaining({
      workspaceRemoteDir: "/remote/agents/agent-1/project-1",
      syncWorkspace: false,
    }));
    expect(mocks.process).toHaveBeenCalledWith(
      "run-1",
      expect.objectContaining({ remoteCwd: "/remote/agents/agent-1/project-1" }),
      "/opt/prime-agent",
      expect.arrayContaining(["--cwd", "/remote/agents/agent-1/project-1"]),
      expect.anything(),
    );
  });

  it("injects managed instructions into the Prime prompt", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "prime-execute-instructions-"));
    const instructionsFilePath = path.join(dir, "AGENTS.md");
    await writeFile(instructionsFilePath, "Operate from managed instructions.", "utf8");
    const ctx = context({
      config: {
        ...context().config,
        instructionsFilePath,
      },
    });

    await execute(ctx);

    expect(mocks.process.mock.calls[0][3].at(-1)).toContain(
      "Operate from managed instructions.",
    );
  });

  it("stages selected Paperclip skills and loads each one explicitly in Prime", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "prime-execute-skills-"));
    const selectedSource = path.join(root, "selected");
    const unselectedSource = path.join(root, "unselected");
    mocks.prepare.mockResolvedValue({
      workspaceRemoteDir: "/remote/run/workspace",
      runtimeRootDir: "/remote/runtime",
      assetDirs: {
        "paperclip-skill-0": "/remote/runtime/paperclip-skill-0",
      },
      restoreWorkspace: vi.fn(async () => {}),
    });
    const ctx = context({
      config: {
        ...context().config,
        paperclipSkillSync: { desiredSkills: ["company/selected"] },
        paperclipRuntimeSkills: [
          {
            key: "company/selected",
            runtimeName: "company-selected",
            source: selectedSource,
            sourceStatus: "available",
          },
          {
            key: "company/unselected",
            runtimeName: "company-unselected",
            source: unselectedSource,
            sourceStatus: "available",
          },
        ],
      },
    });

    await execute(ctx);

    expect(mocks.prepare).toHaveBeenCalledWith(expect.objectContaining({
      assets: [{ key: "paperclip-skill-0", localDir: selectedSource }],
    }));
    expect(mocks.process.mock.calls[0][3]).toEqual(expect.arrayContaining([
      "--skill",
      "/remote/runtime/paperclip-skill-0",
    ]));
    expect(mocks.process.mock.calls[0][3]).not.toContain(unselectedSource);
  });

  it("keeps the final 20,000 output characters", async () => {
    mocks.process.mockResolvedValue({
      ...processSuccess,
      stdout: `start-marker${"x".repeat(20_000)}tail-marker`,
    });

    const result = await execute(context());

    expect(result.resultJson?.stdout).not.toContain("start-marker");
    expect(result.resultJson?.stdout).toContain("tail-marker");
    expect(String(result.resultJson?.stdout)).toHaveLength(20_000);
  });

  it("maps non-zero exits to the first stderr line", async () => {
    mocks.process.mockResolvedValue({ ...processSuccess, exitCode: 2, stderr: "first error\nsecond error" });
    await expect(execute(context())).resolves.toMatchObject({ exitCode: 2, errorMessage: "first error" });
  });

  it("maps timeout exits with the configured timeout", async () => {
    mocks.process.mockResolvedValue({ ...processSuccess, exitCode: null, timedOut: true });
    await expect(execute(context())).resolves.toMatchObject({ timedOut: true, errorMessage: "Prime timed out after 17 seconds" });
  });

  it("fails a zero exit when Prime returns no stdout", async () => {
    mocks.process.mockResolvedValue({
      ...processSuccess,
      stdout: "  \n",
      stderr: "diagnostic only",
    });

    await expect(execute(context())).resolves.toMatchObject({
      exitCode: 1,
      errorCode: "prime_empty_output",
      errorMessage: "Prime returned no output",
      summary: "diagnostic only",
    });
  });

  it("preserves the original non-zero exit when stdout is empty", async () => {
    mocks.process.mockResolvedValue({
      ...processSuccess,
      exitCode: 23,
      stdout: "",
      stderr: "prime failed",
    });

    await expect(execute(context())).resolves.toMatchObject({
      exitCode: 23,
      errorCode: null,
      errorMessage: "prime failed",
    });
  });

  it("sends the authoritative task markdown to Prime for any agent identity", async () => {
    const ctx = context({
      agent: {
        id: "agent-arbitrary-99",
        companyId: "company-1",
        name: "Arbitrary Agent",
        adapterType: "prime_remote",
        adapterConfig: {},
      },
      context: {
        paperclipWorkspace: { cwd: "/local/workspace" },
        paperclipWake: { reason: "manual" },
        paperclipTaskMarkdown: "Execute task PRIME-ANY-AGENT-99",
      },
    });

    await execute(ctx);

    expect(mocks.process.mock.calls[0][3].at(-1)).toContain("PRIME-ANY-AGENT-99");
    expect(mocks.process.mock.calls[0][3].at(-1)).toContain("Arbitrary Agent");
    expect(mocks.prepare).toHaveBeenCalledWith(
      expect.objectContaining({ target, workspaceLocalDir: "/local/workspace" }),
    );
  });

  it("restores when bridge startup fails", async () => {
    const restoreWorkspace = vi.fn(async () => {});
    mocks.prepare.mockResolvedValue({ workspaceRemoteDir: "/remote/run/workspace", runtimeRootDir: "/remote/runtime", restoreWorkspace });
    mocks.bridge.mockRejectedValue(new Error("bridge failed"));

    await expect(execute(context())).rejects.toThrow("bridge failed");
    expect(restoreWorkspace).toHaveBeenCalledTimes(1);
  });

  it("stops bridge and restores exactly once when the process fails", async () => {
    const stop = vi.fn(async () => {});
    const restoreWorkspace = vi.fn(async () => {});
    mocks.prepare.mockResolvedValue({ workspaceRemoteDir: "/remote/run/workspace", runtimeRootDir: "/remote/runtime", restoreWorkspace });
    mocks.bridge.mockResolvedValue({ env: {}, stop });
    mocks.process.mockRejectedValue(new Error("process failed"));

    await expect(execute(context())).rejects.toThrow("process failed");
    expect(stop).toHaveBeenCalledTimes(1);
    expect(restoreWorkspace).toHaveBeenCalledTimes(1);
  });

  it("propagates a restore failure", async () => {
    const restoreWorkspace = vi.fn(async () => { throw new Error("restore failed"); });
    mocks.prepare.mockResolvedValue({ workspaceRemoteDir: "/remote/run/workspace", runtimeRootDir: "/remote/runtime", restoreWorkspace });

    await expect(execute(context())).rejects.toThrow("restore failed");
  });
});
