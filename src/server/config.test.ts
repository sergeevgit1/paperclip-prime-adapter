import { describe, expect, it } from "vitest";
import { readPrimeRemoteConfig, requireRemoteSshTarget } from "./config.js";

describe("config", () => {
  it("normalizes defaults and trims configured values", () => {
    expect(readPrimeRemoteConfig({ command: " /prime ", model: " model ", instructionsFilePath: " /managed/AGENTS.md " })).toMatchObject({
      command: "/prime", model: "model", cwd: "", instructionsFilePath: "/managed/AGENTS.md", timeoutSec: 3600, graceSec: 20,
    });
  });

  it("validates each documented invalid configuration", () => {
    for (const config of [
      { command: "prime" }, { model: " " }, { instructionsFilePath: "relative.md" }, { timeoutSec: 0 }, { graceSec: -1 },
    ]) {
      expect(() => readPrimeRemoteConfig(config)).toThrow();
    }
  });

  it("requires an SSH execution target", () => {
    expect(() => requireRemoteSshTarget({ kind: "local" })).toThrow(
      "prime_remote requires a Paperclip SSH environment",
    );
  });
});
