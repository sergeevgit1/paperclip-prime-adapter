import type { ServerAdapterModule } from "@paperclipai/adapter-utils";
import { describe, expect, it } from "vitest";
import { createServerAdapter } from "./index.js";

describe("createServerAdapter", () => {
  it("exports the prime_remote server contract and managed-environment capability", async () => {
    const adapter = createServerAdapter();
    const standardContract: ServerAdapterModule = adapter;

    expect(standardContract.type).toBe("prime_remote");
    expect(adapter.supportsRemoteManagedEnvironments).toBe(true);
    expect(adapter.requiresRemoteManagedEnvironment).toBe(true);
    expect(adapter.requiredManagedEnvironmentDriver).toBe("ssh");
    expect(adapter.supportsLocalAgentJwt).toBe(true);
    expect(adapter.supportsInstructionsBundle).toBe(true);
    expect(adapter.requiresMaterializedRuntimeSkills).toBe(false);
    expect(adapter.models?.map((model) => model.id)).toEqual([
      "cx/gpt-5.6-terra",
      "cx/gpt-5.6-sol",
      "cx/gpt-5.6-luna",
      "cx/gpt-5.5",
    ]);
    expect(typeof adapter.execute).toBe("function");
    expect(typeof adapter.testEnvironment).toBe("function");
    expect((await adapter.getConfigSchema?.())?.fields.map((field) => field.key)).toEqual([
      "command", "model", "cwd", "runtimePath", "promptTemplate", "timeoutSec", "graceSec",
    ]);
  });
});
