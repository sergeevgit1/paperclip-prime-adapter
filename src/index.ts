export const type = "prime_remote";
export const label = "Prime Agent (Remote)";
export const models = [
  { id: "cx/gpt-5.6-terra", label: "GPT-5.6 Terra" },
  { id: "cx/gpt-5.6-sol", label: "GPT-5.6 Sol" },
  { id: "cx/gpt-5.4", label: "GPT-5.4" },
  { id: "cx/gpt-5.3-codex", label: "GPT-5.3 Codex" },
];

export const agentConfigurationDoc = `# prime_remote agent configuration
Requires a Paperclip SSH environment and Prime Agent installed on the remote host.
Paperclip owns workspace synchronization, API callback bridging, cancellation, and run state.
The remote SSH user is not sandboxed; use a dedicated account and managed workspace.
`;

export { createServerAdapter } from "./server/index.js";
