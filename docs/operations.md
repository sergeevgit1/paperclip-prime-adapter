# Prime Remote operations

## Prerequisites

- Paperclip core includes the generic `supportsRemoteManagedEnvironments` extension.
- Prime Agent is installed on the SSH host.
- The SSH user has a dedicated writable base directory for Paperclip-managed run copies.
- Remote SSH execution is **not a sandbox**. The Prime process has the permissions of the SSH user.

## Build and verify

From `/home/macbot12i7/project/paperclip-prime-adapter`:

```text
corepack pnpm install --frozen-lockfile
corepack pnpm verify
```

The verification must report passing tests, successful TypeScript compilation, and:

```text
prime_remote package verification passed
```

## Install the external adapter

Use an authenticated instance-admin Board session:

1. Open **Settings → Adapters**.
2. Install from local path `/home/macbot12i7/project/paperclip-prime-adapter`.
3. Confirm adapter type `prime_remote`, source `external`, and remote-managed environment capability enabled.

Do not edit the Paperclip database to install or assign the adapter.

## Create the SSH environment

Create a dedicated SSH environment with:

- host and port for the Prime machine;
- dedicated SSH username;
- remote workspace base such as `/home/macbot11i7/paperclip-workspaces`;
- a dedicated private key;
- a pinned `known_hosts` record;
- strict host-key checking enabled.

Paperclip moves an entered private key into its secret store and persists only `privateKeySecretRef`. Do not place the key in agent config, issues, Git, logs, or this document.

Run the saved environment probe and require a successful SSH connection before assigning it.

## Assign to agents

The adapter has no built-in agent or environment ID. For every compatible agent:

- set adapter type to `prime_remote`;
- select the shared Prime SSH environment as `defaultEnvironmentId`;
- keep agent-specific model, prompt and timeout values in that agent's adapter config.

Several agents in the same company may select the same SSH environment. Paperclip still creates a run-scoped remote workspace, callback bridge, lease and cleanup lifecycle for each run. Do not copy SSH credentials into agent config.

## Configure the test agent

Create a dedicated agent named `Prime Проверка` in the test company. Keep it paused and heartbeat disabled while configuring:

- adapter: `prime_remote`;
- model: `cx/gpt-5.6-terra`;
- environment: the dedicated Prime SSH environment;
- local authoritative workspace: an isolated Git repository;
- remote behavior: managed workspace copy only;
- command: `/home/macbot11i7/.local/bin/prime-agent`.

Run the adapter environment test. It must detect the SSH target, resolve the command, and complete `prime-agent --version` without a paid prompt.

## Smoke test

Create one manually approved smoke issue that asks Prime to:

1. create `.paperclip-prime-smoke` containing the current run ID;
2. read it back;
3. add a safe issue comment through the run-scoped callback bridge;
4. remove the marker;
5. stop without commit, push, deployment, service restart, or external side effect.

Verify:

- terminal Paperclip run status and exit code;
- adapter type and model;
- issue comment and final state;
- clean local Git workspace;
- marker absent locally and remotely;
- no active Prime process for the smoke workspace;
- test agent paused and heartbeat disabled after the run.

## Rollback

1. Pause the Prime agent and cancel active runs.
2. Reassign or archive agents that reference `prime_remote`.
3. Disable or uninstall the external adapter through Board.
4. Remove the dedicated SSH environment and revoke its key.
5. Remove the package path only after readback confirms no remaining agent reference.
6. If the generic core extension must be rolled back, restore the previous Paperclip image tag; no database migration rollback is required.
