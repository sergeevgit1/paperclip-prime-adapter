# External Adapter Remote Environment Capability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Follow TDD and commit each task.

**Goal:** Extend Paperclip's adapter contract so installed external adapters can declaratively opt into managed SSH and sandbox environments.

**Architecture:** Add one optional server-adapter capability, resolve it through the active runtime registry with legacy fallback, and feed that resolution into agent guards plus the environment and adapter capability APIs. Shared code remains registry-independent by accepting dynamic remote-capable type names as input.

**Tech Stack:** TypeScript, Vitest, Express route tests, Paperclip adapter registry.

---

### Task 1: Shared capability input and adapter type

**Files:**
- Modify: `packages/adapter-utils/src/types.ts`
- Modify: `packages/shared/src/environment-support.ts`
- Test: `packages/shared/src/environment-support.test.ts`

- [ ] Add a failing test showing `getEnvironmentCapabilities(["external_remote"], { remoteManagedAdapterTypes: ["external_remote"] })` reports SSH and sandbox supported, while `supportedEnvironmentDriversForAdapter("external_remote")` remains local-only without an override.
- [ ] Add `supportsRemoteManagedEnvironments?: boolean` to `ServerAdapterModule` with documentation describing true/false/undefined semantics.
- [ ] Extend shared helpers with optional remote-capable type input without changing existing default behavior. `getEnvironmentCapabilities` must accept arbitrary `AgentAdapterType` strings and preserve current sandbox provider logic.
- [ ] Run `corepack pnpm --filter @paperclipai/shared test -- environment-support.test.ts` and expect all cases to pass.
- [ ] Commit: `feat(adapters): declare remote environment capability`.

### Task 2: Runtime-registry resolver and agent guards

**Files:**
- Create: `server/src/adapters/environment-support.ts`
- Modify: `server/src/adapters/index.ts`
- Modify: `server/src/routes/agents.ts`
- Test: `server/src/__tests__/adapter-registry.test.ts`
- Test: `server/src/__tests__/agent-adapter-validation-routes.test.ts`

- [ ] Write failing registry tests for external `true`, external undefined, explicit false override, and active built-in fallback after pausing an override.
- [ ] Implement `adapterSupportsRegisteredRemoteManagedEnvironments`, `supportedEnvironmentDriversForRegisteredAdapter`, and registered adapter support listing. Explicit module value wins; undefined uses shared fallback.
- [ ] Replace the agent route's static driver lookup with the registered-adapter helper.
- [ ] Extend the agent validation fixture with a mock SSH environment and prove a flagged external adapter accepts `defaultEnvironmentId`, while an unflagged external adapter receives HTTP 422.
- [ ] Run focused registry and agent route tests.
- [ ] Commit: `feat(adapters): honor remote capability in agent guards`.

### Task 3: Capability APIs

**Files:**
- Modify: `server/src/routes/adapters.ts`
- Modify: `server/src/routes/environments.ts`
- Test: `server/src/__tests__/adapter-routes.test.ts`
- Test: `server/src/__tests__/environment-instance-routes.test.ts`

- [ ] Add a failing adapter inventory assertion that every adapter exposes boolean `supportsRemoteManagedEnvironments`, and a registered external flagged adapter reports true.
- [ ] Add the boolean to `AdapterCapabilities` and `buildAdapterCapabilities`, using the registered resolver so built-in fallback remains visible.
- [ ] Add a failing environment capabilities route test with a flagged external adapter; expect a dynamic adapter row with SSH and sandbox supported.
- [ ] Change the environments route to pass enabled registered adapter types plus resolved remote-capable type names to `getEnvironmentCapabilities`. Disabled adapters remain excluded.
- [ ] Run focused adapter/environment route tests.
- [ ] Commit: `feat(adapters): expose remote capability through APIs`.

### Task 4: Verification and documentation

**Files:**
- Modify: `docs/adapters/external-adapters.md`

- [ ] Document `supportsRemoteManagedEnvironments`, trust implications, and that external adapters remain local-only by default.
- [ ] Run:

```text
corepack pnpm --filter @paperclipai/shared test -- environment-support.test.ts
corepack pnpm --filter @paperclipai/server test -- adapter-registry.test.ts agent-adapter-validation-routes.test.ts adapter-routes.test.ts environment-instance-routes.test.ts
corepack pnpm --filter @paperclipai/adapter-utils typecheck
corepack pnpm --filter @paperclipai/shared typecheck
corepack pnpm --filter @paperclipai/server typecheck
git diff --check
```

- [ ] Confirm no database migration, generated secret, adapter allowlist entry, or production configuration change exists.
- [ ] Commit: `docs(adapters): document remote-capable plugins`.
