import { expect, it } from "vitest";
import parser, { parseLine } from "./ui-parser.js";

it("returns no entry for blank lines", () => {
  expect(parseLine("  ", "stdout", "time")).toEqual([]);
});

it("preserves stderr", () => {
  expect(parseLine("warning", "stderr", "time")).toEqual([{ kind: "stderr", ts: "time", text: "warning" }]);
});

it("parses assistant JSON and safely falls back for text or malformed JSON", () => {
  expect(parseLine('{"message":"hello"}', "stdout", "time")[0]).toMatchObject({ kind: "assistant", text: "hello" });
  expect(parseLine("ordinary output", "stdout", "time")[0]).toMatchObject({ kind: "stdout" });
  expect(parser.parseLine("{broken", "stdout", "time")[0]).toMatchObject({ kind: "stdout" });
});
