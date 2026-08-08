import type { ServerAdapterModule } from "@paperclipai/adapter-utils";
import { DEFAULT_PAPERCLIP_AGENT_PROMPT_TEMPLATE } from "@paperclipai/adapter-utils/server-utils";
import { agentConfigurationDoc, models, type } from "../index.js";
import { execute } from "./execute.js";
import { testEnvironment } from "./test.js";

export type PrimeRemoteServerAdapterModule = ServerAdapterModule & {
  supportsRemoteManagedEnvironments: true;
  requiresRemoteManagedEnvironment: true;
  requiredManagedEnvironmentDriver: "ssh";
};

export function createServerAdapter(): PrimeRemoteServerAdapterModule {
  return {
    type,
    models,
    supportsLocalAgentJwt: true,
    supportsInstructionsBundle: true,
    requiresMaterializedRuntimeSkills: false,
    supportsRemoteManagedEnvironments: true,
    requiresRemoteManagedEnvironment: true,
    requiredManagedEnvironmentDriver: "ssh",
    agentConfigurationDoc,
    execute,
    testEnvironment,
    sessionCodec: {
      deserialize: () => null,
      serialize: () => null,
    },
    getRuntimeCommandSpec: (config) => ({
      command:
        typeof config.command === "string"
          ? config.command
          : "/home/macbot11i7/.local/bin/prime-agent",
    }),
    getConfigSchema: () => ({
      fields: [
        {
          key: "command",
          label: "Prime command",
          type: "text",
          default: "/home/macbot11i7/.local/bin/prime-agent",
          required: true,
        },
        {
          key: "model",
          label: "Model",
          type: "combobox",
          default: "cx/gpt-5.6-terra",
          options: models.map((model) => ({
            label: model.label,
            value: model.id,
          })),
        },
        { key: "cwd", label: "Working directory", type: "text", default: "" },
        {
          key: "runtimePath",
          label: "Runtime PATH",
          type: "text",
          default:
            "/home/macbot11i7/.local/opt/node-v22.23.2-linux-x64/bin:/home/macbot11i7/.local/bin:/usr/local/bin:/usr/bin:/bin",
          required: true,
        },
        {
          key: "promptTemplate",
          label: "Prompt template",
          type: "textarea",
          default: DEFAULT_PAPERCLIP_AGENT_PROMPT_TEMPLATE,
        },
        {
          key: "timeoutSec",
          label: "Timeout (seconds)",
          type: "number",
          default: 3600,
        },
        {
          key: "graceSec",
          label: "Grace period (seconds)",
          type: "number",
          default: 20,
        },
      ],
    }),
  };
}
