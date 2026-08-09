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

it("renders Prime JSON-mode assistant deltas and tool lifecycle", () => {
  const ts = "time";

  expect(parseStdoutLine(JSON.stringify({
    type: "message_update",
    assistantMessageEvent: { type: "text_delta", delta: "Inspecting the workspace" },
  }), ts)[0]).toMatchObject({ kind: "assistant", text: "Inspecting the workspace", delta: true });

  expect(parseStdoutLine(JSON.stringify({
    type: "tool_execution_start",
    toolCallId: "call-1",
    toolName: "shell",
    args: { command: "pwd" },
  }), ts)[0]).toMatchObject({
    kind: "tool_call",
    name: "shell",
    toolUseId: "call-1",
    input: { command: "pwd" },
  });

  expect(parseStdoutLine(JSON.stringify({
    type: "tool_execution_update",
    toolCallId: "call-1",
    toolName: "shell",
    partialResult: { content: "still running" },
  }), ts)[0]).toMatchObject({
    kind: "tool_result",
    toolUseId: "call-1",
    content: "still running",
    isError: false,
  });

  expect(parseStdoutLine(JSON.stringify({
    type: "tool_execution_end",
    toolCallId: "call-1",
    toolName: "shell",
    result: { content: "/workspace" },
    isError: false,
  }), ts)[0]).toMatchObject({
    kind: "tool_result",
    toolUseId: "call-1",
    content: "/workspace",
    isError: false,
  });
});

it("renders Prime JSON-mode thinking deltas without exposing unknown JSON", () => {
  expect(parseStdoutLine(JSON.stringify({
    type: "message_update",
    assistantMessageEvent: { type: "thinking_delta", delta: "Checking constraints" },
  }), "time")[0]).toMatchObject({ kind: "thinking", text: "Checking constraints", delta: true });
});
