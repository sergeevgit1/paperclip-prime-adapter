import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ resolve: vi.fn(), process: vi.fn() }));
vi.mock("@paperclipai/adapter-utils/execution-target", () => ({
  ensureAdapterExecutionTargetCommandResolvable: mocks.resolve,
  runAdapterExecutionTargetProcess: mocks.process,
}));

import { testEnvironment } from "./test.js";

const target = { kind: "remote", transport: "ssh", remoteCwd: "/remote/workspace", spec: {} };
function context(overrides: Record<string, unknown> = {}) {
  return { companyId: "company-1", adapterType: "prime_remote", config: {}, executionTarget: target, ...overrides } as any;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.resolve.mockResolvedValue(undefined);
  mocks.process.mockResolvedValue({ exitCode: 0, signal: null, timedOut: false, stdout: "Prime 1", stderr: "" });
});

describe("testEnvironment", () => {
  it("passes SSH targets and performs only resolution plus non-billable --version", async () => {
    await expect(testEnvironment(context())).resolves.toMatchObject({ status: "pass" });
    expect(mocks.resolve).toHaveBeenCalledTimes(1);
    expect(mocks.process).toHaveBeenCalledWith(
      "environment-test", target, "/home/macbot11i7/.local/bin/prime-agent", ["--version"], expect.any(Object),
    );
    expect(mocks.process.mock.calls[0][4].env.PATH).toContain("node-v22.23.2-linux-x64/bin");
    expect(JSON.stringify(mocks.process.mock.calls)).not.toContain("--print");
  });

  it("fails local targets without probing", async () => {
    const result = await testEnvironment(context({ executionTarget: { kind: "local" } }));
    expect(result.status).toBe("fail");
    expect(result.checks[0]).toMatchObject({ code: "prime_remote_target", level: "error" });
    expect(mocks.resolve).not.toHaveBeenCalled();
  });

  it("reports a missing command", async () => {
    mocks.resolve.mockRejectedValue(new Error("not found"));
    const result = await testEnvironment(context());
    expect(result).toMatchObject({ status: "fail" });
    expect(result.checks).toContainEqual(expect.objectContaining({ code: "prime_command", level: "error", message: "not found" }));
    expect(mocks.process).not.toHaveBeenCalled();
  });

  it("reports a non-zero version probe", async () => {
    mocks.process.mockResolvedValue({ exitCode: 1, signal: null, timedOut: false, stdout: "", stderr: "bad" });
    const result = await testEnvironment(context());
    expect(result.checks).toContainEqual(expect.objectContaining({ code: "prime_version", level: "error" }));
  });

  it("reports a blank model before any paid or remote command invocation", async () => {
    const result = await testEnvironment(context({ config: { model: " " } }));
    expect(result.checks).toContainEqual(expect.objectContaining({ code: "prime_model", level: "error" }));
    expect(mocks.resolve).not.toHaveBeenCalled();
    expect(mocks.process).not.toHaveBeenCalled();
  });
});
