import type { AdapterExecutionContext } from "@paperclipai/adapter-utils";
import {
  asString,
  isPaperclipRecoveryWakePayload,
  joinPromptSections,
  renderPaperclipWakePrompt,
  renderTemplate,
} from "@paperclipai/adapter-utils/server-utils";
import type { PrimeRemoteConfig } from "./config.js";

export function buildPrimePrompt(
  ctx: AdapterExecutionContext,
  config: PrimeRemoteConfig,
  managedInstructions = "",
): { prompt: string; metrics: Record<string, number> } {
  const wakePrompt = renderPaperclipWakePrompt(ctx.context.paperclipWake, {
    resumedSession: false,
  });
  const templateData = {
    agent: ctx.agent,
    company: { id: ctx.agent.companyId },
    run: { id: ctx.runId },
    ...ctx.context,
  };
  const heartbeatPrompt = isPaperclipRecoveryWakePayload(
    ctx.context.paperclipWake,
  )
    ? ""
    : renderTemplate(config.promptTemplate, templateData);
  const wakeIssue = (ctx.context.paperclipWake as { issue?: { description?: unknown } } | null)
    ?.issue;
  const issueDescription = asString(wakeIssue?.description, "").trim();
  const taskMarkdown = asString(ctx.context.paperclipTaskMarkdown, "").trim();
  const agentMessage = asString(ctx.context.paperclipAgentMessage, "").trim();
  const prompt = joinPromptSections([
    managedInstructions,
    wakePrompt,
    taskMarkdown || issueDescription,
    agentMessage,
    asString(ctx.context.paperclipSessionHandoffMarkdown, "").trim(),
    heartbeatPrompt,
    "Use PAPERCLIP_API_URL and PAPERCLIP_API_KEY from the process environment for Paperclip API operations. Never print either value.",
  ]);

  return { prompt, metrics: { promptChars: prompt.length } };
}
