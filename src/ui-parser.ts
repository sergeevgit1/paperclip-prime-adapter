export function parseStdoutLine(line: string, ts: string) {
  if (!line.trim()) return [];

  try {
    const value: unknown = JSON.parse(line);
    if (
      typeof value === "object" &&
      value !== null &&
      typeof (value as { message?: unknown }).message === "string"
    ) {
      return [
        {
          kind: "assistant" as const,
          ts,
          text: (value as { message: string }).message,
        },
      ];
    }
  } catch {
    // Prime may write ordinary text among JSON messages.
  }

  return [{ kind: "stdout" as const, ts, text: line }];
}
