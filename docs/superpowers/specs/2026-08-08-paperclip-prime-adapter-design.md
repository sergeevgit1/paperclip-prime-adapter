# Paperclip Prime Remote Adapter Design

**Date:** 2026-08-08  
**Status:** Approved  
**Adapter type:** `prime_remote`

## Goal

Provide an installable external Paperclip runtime adapter that executes Prime Agent on a configured SSH environment, gives it safe run-scoped access to the Paperclip API, streams logs, returns workspace changes, supports cancellation, and records a standard Paperclip execution result.

## Non-goals

- Keep the adapter package independent from Paperclip core; carry the generic external-adapter remote-capability extension as a separate Paperclip change.
- Do not modify or route through `prime_agent_mcp.py`.
- Do not create a second task registry.
- Do not expose the host-side Paperclip agent token to the remote machine.
- Do not support in-place production workspace execution in the first release.
- Do not add persistent Prime sessions in the first release; each Paperclip wake is one Prime print-mode execution.

## Architecture

The adapter is an external package loaded with Paperclip's external adapter plugin mechanism. It accepts the `executionTarget` resolved by Paperclip core and uses the current `@paperclipai/adapter-utils` execution-target APIs. The current `ServerAdapterModule` contract has no separate `canRunRemote` flag.

Data flow:

1. Paperclip resolves an SSH `executionTarget` for the agent run.
2. The adapter resolves the local project workspace and asks `prepareAdapterExecutionTargetRuntime` to stage a managed run copy on the remote machine.
3. The adapter starts `startAdapterExecutionTargetPaperclipBridge` for the staged runtime.
4. The bridge replaces the host token with a random per-run token and forwards authorized API requests on the Paperclip host.
5. The adapter executes `/home/macbot11i7/.local/bin/prime-agent --print --cwd <managed-workspace> --model <model> -- <prompt>` with `runAdapterExecutionTargetProcess`.
6. Output streams through Paperclip's `onLog`; process metadata is registered through `onSpawn`.
7. The adapter maps exit state and output to `AdapterExecutionResult`.
8. In `finally`, the bridge stops and Paperclip restores remote workspace changes into the local workspace.

## Package contract

The external package exports a default adapter plugin with:

- type: `prime_remote`;
- label: `Prime Agent (Remote)`;
- media: code/terminal icon and neutral brand color;
- `supportsLocalAgentJwt: true`;
- runtime capability `supportsRemoteManagedEnvironments: true` (consumed by the companion Paperclip core extension);
- server module with `execute`, `testEnvironment`, `listModels`, and a session codec that always returns `null` for V1;
- config schema for `command`, `model`, `cwd`, `promptTemplate`, `timeoutSec`, and `graceSec`.

The SSH host, username, port, private key, known-hosts record and base remote workspace path belong to the Paperclip environment, not adapter config.

## Prompt construction

The adapter uses Paperclip's existing template and wake helpers:

- `DEFAULT_PAPERCLIP_AGENT_PROMPT_TEMPLATE`;
- `renderTemplate`;
- `renderPaperclipWakePrompt`;
- `joinPromptSections`;
- `stringifyPaperclipWakePayload` where needed.

The final Prime prompt contains managed agent instructions, current wake/issue context, any session handoff markdown, and explicit rules to use `PAPERCLIP_API_URL` plus `PAPERCLIP_API_KEY` from the environment. It never interpolates an API token.

## Environment and credentials

The adapter builds standard `PAPERCLIP_*` metadata and sets `PAPERCLIP_RUN_ID`. The real `authToken` is passed only to `startAdapterExecutionTargetPaperclipBridge` as `hostApiToken`.

The remote Prime process receives only bridge values:

- `PAPERCLIP_API_URL` — remote callback bridge URL;
- `PAPERCLIP_API_KEY` — random per-run bridge token;
- `PAPERCLIP_API_BRIDGE_MODE=queue_v1`;
- `PAPERCLIP_BRIDGE_QUEUE_DIR` — run-scoped queue path.

The host token is injected only by the host-side bridge worker when forwarding a request to Paperclip.

## Workspace lifecycle

V1 always uses managed copy mode:

- local workspace is authoritative;
- remote path is run-scoped under `.paperclip-runtime/runs/<runId>/workspace`;
- Git history and working-tree overlay are staged by Paperclip utilities;
- generated runtime assets stay under `.paperclip-runtime`;
- restoration merges changed files back while preserving unrelated local changes;
- cleanup executes even after Prime failure, timeout, or cancellation.

The adapter refuses a local execution target and reports that Prime Remote requires an SSH Paperclip environment. Direct in-place execution may be designed separately after production experience.

## Process lifecycle

`runAdapterExecutionTargetProcess` owns SSH command execution, stdout/stderr capture, timeout, grace period, process registration and cancellation. Paperclip's run ID is the sole lifecycle identifier.

V1 invokes Prime in print mode and does not persist a Prime session ID. The result includes:

- `exitCode`, `signal`, `timedOut`;
- `errorMessage` for non-zero, timeout, unavailable executable, or malformed configuration;
- `provider: "prime"`;
- configured model;
- `billingType: "unknown"`;
- final output in `summary` and structured `resultJson`;
- no stored session.

## Environment test

`testEnvironment` must check through the selected execution target:

1. target is remote SSH;
2. working directory can be staged;
3. configured Prime command is resolvable;
4. `prime-agent --version` exits successfully;
5. configured model is non-empty;
6. callback bridge prerequisites are available.

It must not run a paid model prompt.

## Model list

The first release returns a curated list proven on the Prime gateway and accepts a custom model value. Default is `cx/gpt-5.6-terra`. The list is advisory because Prime itself is the authority for model availability.

## Error handling

- Missing SSH target: configuration error before spawn.
- Missing command: environment test and execute both fail with an actionable message.
- Workspace staging failure: no Prime process starts; partial staging is cleaned up.
- Bridge startup failure: no Prime process starts; staged workspace is restored.
- Prime non-zero exit: run fails and keeps redacted output tail.
- Timeout: run returns `timedOut: true` with the configured timeout in the message.
- Cancellation: Paperclip terminates the registered SSH/process group and still runs bridge/workspace cleanup.
- Cleanup failures: surfaced in logs without replacing the primary execution error.

## Security invariants

- No host API token in prompts, adapter metadata, result JSON, or remote environment.
- Strict host-key checking is enabled for production SSH environment.
- Adapter config cannot inject arbitrary SSH arguments.
- Commands and arguments are passed as arrays and quoted by Paperclip utilities.
- Custom environment values are not exposed in V1.
- Remote execution runs with the permissions of the dedicated SSH user and is not a security sandbox.
- The production test uses an isolated disposable workspace and no deployment credentials.

## Testing strategy

### Unit tests

- manifest and config defaults;
- prompt contains issue context but no token;
- remote target requirement;
- Prime command/argument construction;
- success, non-zero exit, timeout and cancellation mapping;
- bridge environment replaces the host token;
- cleanup executes once on every branch;
- environment checks report clear failures;
- model list has stable identifiers and custom-model support.

### Integration tests

Use Vitest with mocked adapter-utils execution-target functions to prove orchestration order. Add one local fake Prime executable test for argument and output handling. No test invokes a paid model.

### Production smoke test

- install the external adapter from its built directory;
- create a dedicated paused test agent in an existing test company;
- bind a dedicated SSH environment for `macbot11i7`;
- assign an isolated Git workspace;
- run a task that creates a marker, reads it, updates its Paperclip issue, and removes the marker;
- verify terminal run state, logs, issue comment/state, clean workspace and absence of marker;
- leave heartbeat disabled after verification.

## Rollback

1. Pause the Prime test agent and cancel active runs.
2. Reassign or archive the test agent.
3. Uninstall/disable the external adapter plugin.
4. Remove the dedicated SSH environment or its key binding.
5. Remove the package path from the production deployment only after readback confirms no agent references `prime_remote`.

No Paperclip database migration and no Prime MCP rollback are required.
