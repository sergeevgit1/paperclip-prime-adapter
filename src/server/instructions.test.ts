import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { loadManagedInstructions } from "./instructions.js";

describe("loadManagedInstructions", () => {
  it("loads the managed file and explains the relative-reference base", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "prime-instructions-"));
    const file = path.join(dir, "AGENTS.md");
    await writeFile(file, "Follow the managed rules.", "utf8");

    await expect(loadManagedInstructions(file, vi.fn())).resolves.toContain(
      "Follow the managed rules.",
    );
    await expect(loadManagedInstructions(file, vi.fn())).resolves.toContain(dir);
  });

  it("logs a path-free warning and continues when the file cannot be read", async () => {
    const onLog = vi.fn(async () => {});
    const missingPath = "/private/missing/AGENTS.md";

    await expect(loadManagedInstructions(missingPath, onLog)).resolves.toBe("");
    expect(onLog).toHaveBeenCalledWith(
      "stderr",
      "[paperclip] Warning: could not read managed Prime instructions; continuing without them.\n",
    );
    expect(JSON.stringify(onLog.mock.calls)).not.toContain(missingPath);
  });
});