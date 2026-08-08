import { expect, it } from "vitest";
import { parseStdoutLine } from "./ui-parser.js";

it("returns no entry for blank lines", () => {
  expect(parseStdoutLine("  ", "time")).toEqual([]);
});

it("parses assistant JSON and safely falls back for text or malformed JSON", () => {
  expect(parseStdoutLine('{"message":"hello"}', "time")[0]).toMatchObject({ kind: "assistant", text: "hello" });
  expect(parseStdoutLine("ordinary output", "time")[0]).toMatchObject({ kind: "stdout" });
  expect(parseStdoutLine("{broken", "time")[0]).toMatchObject({ kind: "stdout" });
});
