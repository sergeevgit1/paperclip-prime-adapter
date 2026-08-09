type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as JsonRecord
    : null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function stringify(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function parseMessageUpdate(value: JsonRecord, ts: string) {
  const event = asRecord(value.assistantMessageEvent);
  if (!event) return [];

  const text = asString(event.delta);
  if (!text) return [];
  if (event.type === "thinking_delta") {
    return [{ kind: "thinking" as const, ts, text, delta: true }];
  }
  if (event.type === "text_delta") {
    return [{ kind: "assistant" as const, ts, text, delta: true }];
  }
  return [];
}

function parseToolResult(value: JsonRecord, ts: string) {
  const result = asRecord(value.result);
  const partialResult = asRecord(value.partialResult);
  const content = stringify(result?.content ?? partialResult?.content ?? value.result ?? value.partialResult);
  return [{
    kind: "tool_result" as const,
    ts,
    toolUseId: asString(value.toolCallId, asString(value.toolName, "prime_tool")),
    content: content || `${asString(value.toolName, "tool")} completed`,
    isError: value.isError === true,
  }];
}

export function parseStdoutLine(line: string, ts: string) {
  if (!line.trim()) return [];

  try {
    const value = asRecord(JSON.parse(line));
    if (value) {
      if (typeof value.message === "string") {
        return [{ kind: "assistant" as const, ts, text: value.message }];
      }
      if (value.type === "message_update") return parseMessageUpdate(value, ts);
      if (value.type === "tool_execution_start") {
        return [{
          kind: "tool_call" as const,
          ts,
          name: asString(value.toolName, "prime_tool"),
          toolUseId: asString(value.toolCallId, asString(value.toolName, "prime_tool")),
          input: asRecord(value.args) ?? {},
        }];
      }
      if (value.type === "tool_execution_update") return parseToolResult(value, ts);
      if (value.type === "tool_execution_end") return parseToolResult(value, ts);
      if (value.type === "error") {
        return [{ kind: "stderr" as const, ts, text: asString(value.message, stringify(value.error) || line) }];
      }
    }
  } catch {
    // Prime may write ordinary text among JSON messages.
  }

  return [{ kind: "stdout" as const, ts, text: line }];
}
