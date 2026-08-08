# Paperclip Prime Remote Adapter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and install an external `prime_remote` Paperclip adapter that runs Prime Agent through Paperclip's native managed SSH execution target and callback bridge.

**Architecture:** A standalone TypeScript package exports Paperclip's `createServerAdapter()` convention. The server module validates a remote SSH target, stages a managed workspace using `adapter-utils`, starts the run-scoped callback bridge, executes Prime print mode through the execution-target process helper, restores workspace changes in `finally`, and maps the process result into `AdapterExecutionResult`.

**Tech Stack:** TypeScript 5.7, Node.js 22, Vitest, published `@paperclipai/adapter-utils` external-plugin contract, Paperclip external adapter plugin API.

---

## File map

- `package.json` — external plugin exports, production-source adapter-utils link, build/test scripts.
- `tsconfig.json` — strict Node 22 ESM compilation.
- `vitest.config.ts` — deterministic unit-test setup.
- `src/index.ts` — dependency-free adapter metadata, model list, configuration documentation, factory re-export.
- `src/server/index.ts` — `createServerAdapter()` and declarative config schema.
- `src/server/config.ts` — typed configuration normalization and validation.
- `src/server/prompt.ts` — Paperclip wake/context prompt construction with no secrets.
- `src/server/execute.ts` — managed remote workspace, callback bridge, Prime process, cleanup, result mapping.
- `src/server/test.ts` — non-billable remote environment checks.
- `src/ui-parser.ts` — browser-safe line parser for Prime stdout/stderr.
- `src/**/*.test.ts` — focused behavior tests beside implementation.
- `scripts/verify-package.mjs` — built-package export/load smoke test.
- `docs/operations.md` — installation, SSH environment, smoke test and rollback procedure.

### Task 1: Package and adapter contract

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `src/index.ts`
- Create: `src/server/index.ts`
- Test: `src/server/index.test.ts`

- [ ] **Step 1: Write the failing adapter-contract test**

Create `src/server/index.test.ts` that imports `createServerAdapter`, invokes it, and asserts:

```ts
import { describe, expect, it } from "vitest";
import { createServerAdapter } from "./index.js";

it("exports the prime_remote server contract", async () => {
  const adapter = createServerAdapter();
  expect(adapter.type).toBe("prime_remote");
  expect(adapter.supportsLocalAgentJwt).toBe(true);
  expect(adapter.supportsRemoteManagedEnvironments).toBe(true);
  expect(adapter.supportsInstructionsBundle).toBe(true);
  expect(adapter.requiresMaterializedRuntimeSkills).toBe(false);
  expect(adapter.models?.some((model) => model.id === "cx/gpt-5.6-terra")).toBe(true);
  expect(typeof adapter.execute).toBe("function");
  expect(typeof adapter.testEnvironment).toBe("function");
  expect((await adapter.getConfigSchema?.())?.fields.map((field) => field.key)).toEqual([
    "command",
    "model",
    "cwd",
    "promptTemplate",
    "timeoutSec",
    "graceSec",
  ]);
});
```

- [ ] **Step 2: Create package configuration and verify the test fails**

Use:

```json
{
  "name": "@unicrawl/paperclip-adapter-prime-remote",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "license": "UNLICENSED",
  "paperclip": { "adapterUiParser": "1.0.0" },
  "exports": {
    ".": "./dist/index.js",
    "./server": "./dist/server/index.js",
    "./ui-parser": "./dist/ui-parser.js"
  },
  "files": ["dist", "docs/operations.md"],
  "scripts": {
    "build": "tsc",
    "clean": "rm -rf dist coverage",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "verify": "pnpm test && pnpm typecheck && pnpm build && node scripts/verify-package.mjs"
  },
  "dependencies": {
    "@paperclipai/adapter-utils": "^2026.325.0"
  },
  "devDependencies": {
    "@types/node": "^22.20.1",
    "typescript": "^5.7.3",
    "vitest": "^3.2.4"
  }
}
```

Run: `corepack pnpm install && corepack pnpm test -- src/server/index.test.ts`  
Expected: FAIL because adapter modules do not exist.

- [ ] **Step 3: Implement metadata and factory**

`src/index.ts` must export:

```ts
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
```

`src/server/index.ts` must return a `ServerAdapterModule` intersection that declares `supportsRemoteManagedEnvironments: true`, plus the standard capability flags, models, `execute`, `testEnvironment`, `getRuntimeCommandSpec`, and the six config fields asserted by the test. Keep the intersection local until the companion Paperclip core extension is published in `@paperclipai/adapter-utils`. Defaults:

- command: `/home/macbot11i7/.local/bin/prime-agent`;
- model: `cx/gpt-5.6-terra`;
- cwd: empty, allowing workspace context to win;
- promptTemplate: `DEFAULT_PAPERCLIP_AGENT_PROMPT_TEMPLATE`;
- timeoutSec: `3600`;
- graceSec: `20`.

- [ ] **Step 4: Run contract test**

Run: `corepack pnpm test -- src/server/index.test.ts`  
Expected: PASS, one test.

- [ ] **Step 5: Commit**

Run:

```sh
git add package.json pnpm-lock.yaml tsconfig.json vitest.config.ts src/index.ts src/server/index.ts src/server/index.test.ts
git commit -m "feat: define Prime remote adapter contract"
```

### Task 2: Configuration and secret-free prompt

**Files:**
- Create: `src/server/config.ts`
- Create: `src/server/prompt.ts`
- Test: `src/server/config.test.ts`
- Test: `src/server/prompt.test.ts`

- [ ] **Step 1: Write failing normalization tests**

Cover defaults, trimming, absolute-command validation, non-empty model, positive timeout, non-negative grace, and rejection of local execution target. The exported contract is:

```ts
export interface PrimeRemoteConfig {
  command: string;
  model: string;
  cwd: string;
  promptTemplate: string;
  timeoutSec: number;
  graceSec: number;
}

export function readPrimeRemoteConfig(config: Record<string, unknown>): PrimeRemoteConfig;
export function requireRemoteSshTarget(target: AdapterExecutionTarget | null | undefined): AdapterSshExecutionTarget;
```

Run: `corepack pnpm test -- src/server/config.test.ts`  
Expected: FAIL because the module is absent.

- [ ] **Step 2: Implement minimal configuration helpers**

Use `asString` and `asNumber` from `@paperclipai/adapter-utils/server-utils`. Throw these stable messages:

- `prime_remote requires a Paperclip SSH environment`;
- `Prime command must be an absolute POSIX path`;
- `Prime model must be configured`;
- `timeoutSec must be greater than zero`;
- `graceSec must be zero or greater`.

Run: `corepack pnpm test -- src/server/config.test.ts`  
Expected: PASS.

- [ ] **Step 3: Write failing prompt tests**

Export:

```ts
export function buildPrimePrompt(ctx: AdapterExecutionContext, config: PrimeRemoteConfig): {
  prompt: string;
  metrics: Record<string, number>;
};
```

Tests must prove:

- issue title/body from `context.paperclipWake` appears;
- managed instructions template is rendered with agent/company/run data;
- `paperclipSessionHandoffMarkdown` appears;
- no supplied `ctx.authToken` appears;
- the prompt instructs Prime to use environment variables, not a literal token;
- recovery wake avoids duplicating the generic heartbeat section.

Run: `corepack pnpm test -- src/server/prompt.test.ts`  
Expected: FAIL because the module is absent.

- [ ] **Step 4: Implement prompt construction**

Use only Paperclip helpers:

```ts
const wakePrompt = renderPaperclipWakePrompt(ctx.context.paperclipWake, { resumedSession: false });
const heartbeatPrompt = isPaperclipRecoveryWakePayload(ctx.context.paperclipWake)
  ? ""
  : renderTemplate(config.promptTemplate, templateData);
const prompt = joinPromptSections([
  wakePrompt,
  asString(ctx.context.paperclipSessionHandoffMarkdown, "").trim(),
  heartbeatPrompt,
  "Use PAPERCLIP_API_URL and PAPERCLIP_API_KEY from the process environment for Paperclip API operations. Never print either value.",
]);
```

Do not read or interpolate `ctx.authToken`.

Run: `corepack pnpm test -- src/server/prompt.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```sh
git add src/server/config.ts src/server/config.test.ts src/server/prompt.ts src/server/prompt.test.ts
git commit -m "feat: validate Prime config and render safe prompts"
```

### Task 3: Managed remote execution

**Files:**
- Create: `src/server/execute.ts`
- Test: `src/server/execute.test.ts`

- [ ] **Step 1: Write failing successful-run orchestration test**

Mock execution-target helpers and assert this strict order:

1. `prepareAdapterExecutionTargetRuntime`;
2. `startAdapterExecutionTargetPaperclipBridge`;
3. `ensureAdapterExecutionTargetCommandResolvable`;
4. `runAdapterExecutionTargetProcess`;
5. `bridge.stop`;
6. `restoreWorkspace`.

The process call must receive:

```ts
[
  "--print",
  "--cwd", "/remote/run/workspace",
  "--model", "cx/gpt-5.6-terra",
  "--", renderedPrompt,
]
```

Its environment must contain bridge values and must not contain `host-agent-token`.

Run: `corepack pnpm test -- src/server/execute.test.ts`  
Expected: FAIL because `execute` is absent.

- [ ] **Step 2: Implement the success path**

`execute(ctx)` must:

- call `requireRemoteSshTarget`;
- resolve local cwd from `context.paperclipWorkspace.cwd`, then config cwd, then `process.cwd()`;
- build standard environment with `buildPaperclipEnv(ctx.agent)` and `PAPERCLIP_RUN_ID`;
- call `prepareAdapterExecutionTargetRuntime` with `adapterKey: "prime"`, managed workspace copy, and progress callbacks;
- override the target cwd to the staged workspace;
- start the callback bridge using `ctx.authToken` only as `hostApiToken`;
- merge `bridge.env` into the remote environment;
- call `ctx.onMeta` with redacted/log-safe env produced by `buildInvocationEnvForLogs`;
- execute the configured command through `runAdapterExecutionTargetProcess`;
- return `provider: "prime"`, model, unknown billing, output summary, and `sessionId: null`.

Run: `corepack pnpm test -- src/server/execute.test.ts`  
Expected: success-path test passes.

- [ ] **Step 3: Add failing tests for non-zero, timeout and cleanup**

Assert:

- non-zero exit returns an error containing the first non-empty stderr line;
- timeout returns `timedOut: true` and mentions `timeoutSec`;
- bridge startup failure still restores the workspace;
- process failure stops the bridge and restores workspace exactly once;
- restore failure rejects the run instead of being logged and ignored;
- `onSpawn` is passed unchanged to the process helper.

Run: `corepack pnpm test -- src/server/execute.test.ts`  
Expected: new tests FAIL.

- [ ] **Step 4: Implement error/result mapping and finalization**

Use nested `try/finally` so bridge stop precedes workspace restore. Preserve the primary execution error unless restore fails; a restore failure must be surfaced because local workspace is the persistence boundary. Truncate `resultJson.stdout` and `resultJson.stderr` to 20,000 characters each.

Run: `corepack pnpm test -- src/server/execute.test.ts`  
Expected: all execution tests PASS.

- [ ] **Step 5: Commit**

Run:

```sh
git add src/server/execute.ts src/server/execute.test.ts
git commit -m "feat: execute Prime in managed SSH workspaces"
```

### Task 4: Diagnostics and transcript parser

**Files:**
- Create: `src/server/test.ts`
- Create: `src/ui-parser.ts`
- Test: `src/server/test.test.ts`
- Test: `src/ui-parser.test.ts`

- [ ] **Step 1: Write failing environment-test cases**

Test remote SSH pass, local target failure, missing command failure, non-zero `--version`, and blank model. The test must invoke only command resolution and `prime-agent --version`; it must never include `--print` or a model prompt.

Run: `corepack pnpm test -- src/server/test.test.ts`  
Expected: FAIL because `testEnvironment` is absent.

- [ ] **Step 2: Implement non-billable environment checks**

Use `ensureAdapterExecutionTargetCommandResolvable` and `runAdapterExecutionTargetProcess` against the provided execution target. Return stable check codes:

- `prime_remote_target`;
- `prime_command`;
- `prime_version`;
- `prime_model`;
- `prime_workspace`.

Status is `fail` when any check is `error`, `warn` when no error exists but a warning does, otherwise `pass`.

Run: `corepack pnpm test -- src/server/test.test.ts`  
Expected: PASS.

- [ ] **Step 3: Write and implement browser-safe parser tests**

`src/ui-parser.ts` must have no imports. Export `parseLine(line, stream, ts)` and a default parser object. Rules:

- stderr becomes `{ kind: "stderr" }`;
- blank lines return `[]`;
- JSON with string `message` becomes `{ kind: "assistant" }`;
- plain stdout becomes `{ kind: "stdout" }`;
- malformed JSON is treated as plain text, never thrown.

Run: `corepack pnpm test -- src/ui-parser.test.ts`  
Expected: PASS.

- [ ] **Step 4: Commit**

Run:

```sh
git add src/server/test.ts src/server/test.test.ts src/ui-parser.ts src/ui-parser.test.ts
git commit -m "feat: add Prime diagnostics and transcript parsing"
```

### Task 5: Package verification and operations

**Files:**
- Create: `scripts/verify-package.mjs`
- Create: `docs/operations.md`
- Modify: `README.md`

- [ ] **Step 1: Create built-package smoke verifier**

The script must import `../dist/index.js`, call `createServerAdapter()`, assert `type === "prime_remote"`, assert `execute` and `testEnvironment` are functions, and print exactly:

```text
prime_remote package verification passed
```

- [ ] **Step 2: Write operations guide**

Document:

- exact local adapter installation path;
- dedicated SSH environment fields;
- strict known-host checking;
- dedicated key requirement;
- managed workspace-only V1 behavior;
- environment test procedure;
- creating a paused test agent with heartbeat disabled;
- smoke issue behavior;
- readback checks;
- rollback order;
- warning that remote SSH execution is not a sandbox.

No key, token, cookie or connection string may appear in the document.

- [ ] **Step 3: Run full verification**

Run:

```sh
corepack pnpm verify
git diff --check
git status --short
```

Expected:

- all Vitest tests pass;
- TypeScript emits no errors;
- `dist/index.js`, `dist/server/index.js`, and `dist/ui-parser.js` exist;
- smoke verifier prints `prime_remote package verification passed`;
- `git diff --check` prints nothing;
- only intended source/docs files are uncommitted before the final commit.

- [ ] **Step 4: Commit**

Run:

```sh
git add README.md docs/operations.md scripts/verify-package.mjs
git commit -m "docs: add Prime adapter operations and verification"
```

### Task 6: Independent review and production smoke

**Files:**
- Modify only files required by review findings.

- [ ] **Step 1: Independent code review**

Review every diff against the approved spec. Explicitly verify:

- `ctx.authToken` is used only as bridge `hostApiToken`;
- remote env uses bridge token only;
- no direct SSH arguments in adapter config;
- remote target is mandatory;
- managed workspace restore is awaited and failure is not swallowed;
- no Git push exists;
- no session is persisted;
- all process outcomes map correctly.

- [ ] **Step 2: Re-run package verification against production source**

Run `corepack pnpm verify` with the published dependency, then perform a separate TypeScript compatibility check against `/home/macbot12i7/project/paperclip-worktrees/master-1ee1275f/packages/adapter-utils` without committing a host-specific dependency path.

Expected: all checks pass.

- [ ] **Step 3: Install as local external plugin**

Use the board-authenticated Paperclip adapter installation API with `localPath` set to the verified worktree. Never read or reconstruct a browser cookie from the database. If normal board authorization is unavailable, stop and ask the operator to install from Settings → Adapters.

- [ ] **Step 4: Provision safe test objects**

Through normal Paperclip API/UI:

- create a dedicated SSH environment with strict host key checking;
- create a paused test agent named `Prime Проверка` in an operator-selected company;
- assign adapter `prime_remote`, default model, dedicated environment and isolated Git workspace;
- keep heartbeat disabled until a manually created smoke issue exists.

- [ ] **Step 5: Execute smoke issue**

The issue must ask Prime to:

1. create `.paperclip-prime-smoke` with the current run ID;
2. read it back;
3. post a comment on the issue using bridge environment values;
4. remove the marker;
5. finish without commit, push, deployment or external side effects.

- [ ] **Step 6: Verify and leave safe state**

Read back:

- terminal run status and exit code;
- adapter type and model;
- environment-test result;
- smoke issue comment and state;
- local workspace `git status --short`;
- absence of `.paperclip-prime-smoke` locally and remotely;
- agent paused and heartbeat disabled;
- no active Prime process for the smoke workspace.

Record only identifiers and safe states; redact all credentials.
