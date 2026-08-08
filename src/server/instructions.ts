import { readFile } from "node:fs/promises";
import path from "node:path";
import type { AdapterExecutionContext } from "@paperclipai/adapter-utils";

export async function loadManagedInstructions(
  instructionsFilePath: string,
  onLog: AdapterExecutionContext["onLog"],
): Promise<string> {
  if (!instructionsFilePath) return "";

  try {
    const contents = (await readFile(instructionsFilePath, "utf8")).trim();
    if (!contents) return "";
    return [
      contents,
      `The managed instructions above were loaded by Paperclip. Resolve relative file references from ${path.dirname(instructionsFilePath)}.`,
    ].join("\n\n");
  } catch {
    await onLog(
      "stderr",
      "[paperclip] Warning: could not read managed Prime instructions; continuing without them.\n",
    );
    return "";
  }
}