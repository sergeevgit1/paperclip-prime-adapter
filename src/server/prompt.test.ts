import { describe, expect, it } from "vitest";
import { buildPrimePrompt } from "./prompt.js";

const config = {
  command: "/prime", model: "model", cwd: "", instructionsFilePath: "", promptTemplate: "Agent {{agent.name}} company {{company.id}} run {{run.id}}", timeoutSec: 1, graceSec: 0,
};
function context(wake: unknown) {
  return {
    agent: { id: "agent-1", companyId: "company-1", name: "Prime", adapterType: "prime_remote", adapterConfig: {} },
    runId: "run-1", authToken: "host-agent-token",
    context: { paperclipWake: wake, paperclipSessionHandoffMarkdown: "handoff context" },
  } as any;
}

describe("buildPrimePrompt", () => {
  it("includes wake issue, rendered managed instructions, and handoff without authToken", () => {
    const { prompt, metrics } = buildPrimePrompt(
      context({ issue: { title: "Issue title", description: "Issue body" } }),
      config,
      "Managed instruction body",
    );
    expect(prompt).toContain("Issue title");
    expect(prompt).toContain("Issue body");
    expect(prompt).toContain("Agent Prime company company-1 run run-1");
    expect(prompt).toContain("handoff context");
    expect(prompt).toContain("Managed instruction body");
    expect(prompt).toContain("PAPERCLIP_API_URL and PAPERCLIP_API_KEY");
    expect(prompt).not.toContain("host-agent-token");
    expect(metrics.promptChars).toBe(prompt.length);
  });

  it("omits generic heartbeat instructions for a recovery wake", () => {
    const recovery = { reason: "recovery", recovery: { cause: "timeout" }, issue: { title: "Recover", description: "again" } };
    const { prompt } = buildPrimePrompt(context(recovery), config);
    expect(prompt).toContain("Recover");
    expect(prompt).not.toContain("Agent Prime company company-1 run run-1");
  });
});
