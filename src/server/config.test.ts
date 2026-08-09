import { describe, expect, it } from "vitest";
import { readPrimeRemoteConfig, requireRemoteSshTarget } from "./config.js";

describe("config", () => {
  it("normalizes defaults and trims configured values", () => {
    expect(readPrimeRemoteConfig({ command: " /prime ", model: " model ", instructionsFilePath: " /managed/AGENTS.md " })).toMatchObject({
      command: "/prime", model: "model", cwd: "", instructionsFilePath: "/managed/AGENTS.md", timeoutSec: 3600, graceSec: 20,
      runtimePath: "/home/macbot11i7/.local/opt/node-v22.23.2-linux-x64/bin:/home/macbot11i7/.local/bin:/usr/local/bin:/usr/bin:/bin",
    });
  });

  it("enables a persistent workspace only when explicitly configured", () => {
    expect(readPrimeRemoteConfig({ persistentWorkspace: true }).persistentWorkspace).toBe(true);
    expect(readPrimeRemoteConfig({ persistentWorkspace: "true" }).persistentWorkspace).toBe(false);
    expect(readPrimeRemoteConfig({}).persistentWorkspace).toBe(false);
  });

  it("validates each documented invalid configuration", () => {
    for (const config of [
      { command: "prime" }, { model: " " }, { instructionsFilePath: "relative.md" }, { runtimePath: "bin:/usr/bin" }, { timeoutSec: 0 }, { graceSec: -1 },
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
