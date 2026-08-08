import type { ServerAdapterModule } from "@paperclipai/adapter-utils";
import { DEFAULT_PAPERCLIP_AGENT_PROMPT_TEMPLATE } from "@paperclipai/adapter-utils/server-utils";
import { models, type, agentConfigurationDoc } from "../index.js";
export function createServerAdapter(): ServerAdapterModule {
 return { type, models, supportsLocalAgentJwt:true, supportsInstructionsBundle:true, requiresMaterializedRuntimeSkills:false, agentConfigurationDoc,
 execute: async () => { throw new Error("Prime execution is not implemented"); }, testEnvironment: async () => { throw new Error("Prime diagnostics are not implemented"); }, sessionCodec:{deserialize:()=>null,serialize:()=>null},
 getRuntimeCommandSpec:(config)=>({command: typeof config.command === "string" ? config.command : "/home/macbot11i7/.local/bin/prime-agent"}),
 getConfigSchema:()=>({fields:[
 {key:"command",label:"Prime command",type:"text",default:"/home/macbot11i7/.local/bin/prime-agent",required:true},
 {key:"model",label:"Model",type:"combobox",default:"cx/gpt-5.6-terra",options:models},
 {key:"cwd",label:"Working directory",type:"text",default:""},
 {key:"promptTemplate",label:"Prompt template",type:"textarea",default:DEFAULT_PAPERCLIP_AGENT_PROMPT_TEMPLATE},
 {key:"timeoutSec",label:"Timeout (seconds)",type:"number",default:3600}, {key:"graceSec",label:"Grace period (seconds)",type:"number",default:20}
 ]})};
}
