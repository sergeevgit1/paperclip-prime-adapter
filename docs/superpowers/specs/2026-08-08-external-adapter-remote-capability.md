# External Adapter Remote Environment Capability Design

**Date:** 2026-08-08  
**Status:** Approved  
**Target:** Paperclip core at `1ee1275f11a27ae2babf4b6c03457a20c3ba5bde`

## Problem

Paperclip loads external adapter types dynamically, but remote environment support is controlled by a static set in `packages/shared/src/environment-support.ts`. An external adapter can execute an SSH target correctly yet the agent create/update route rejects the SSH environment before the adapter runs.

## Goal

Allow a trusted external adapter module to declare remote managed environment support without adding its type to Paperclip's built-in adapter constants.

## Contract

Add an optional `ServerAdapterModule` field:

```ts
supportsRemoteManagedEnvironments?: boolean;
```

Semantics:

- `true`: agent defaults may select `local`, `ssh`, or `sandbox`; environment capabilities expose those drivers.
- `false`: only `local`, even if an external override uses a built-in remote-capable type.
- `undefined`: preserve the existing static built-in fallback.

The active adapter module is authoritative. This preserves override pause semantics: when an override is paused, capabilities come from the active built-in fallback.

## Server resolution

Create server-side helpers that combine the runtime registry and legacy shared fallback:

```ts
adapterSupportsRegisteredRemoteManagedEnvironments(adapterType: string): boolean
supportedEnvironmentDriversForRegisteredAdapter(adapterType: string): EnvironmentDriver[]
listRegisteredAdapterEnvironmentSupport(): Array<{ adapterType: string; remoteManaged: boolean }>
```

Rules:

1. Read `findActiveServerAdapter(adapterType)`.
2. If the module explicitly declares the flag, use it.
3. Otherwise call the existing shared built-in helper.
4. Disabled adapters must not appear in environment capability inventory.

## API integration

- Agent create/update route uses the registered-adapter driver helper.
- Adapter inventory includes `capabilities.supportsRemoteManagedEnvironments`.
- Environment capabilities endpoint lists enabled registered adapters, not only `AGENT_ADAPTER_TYPES`.
- Shared `getEnvironmentCapabilities` accepts an optional list/set of remote-capable adapter type strings so it can render dynamic adapters without importing the server registry.

## Compatibility

- Existing built-ins need no property change and retain current behavior through fallback.
- Existing external adapters default to local-only.
- External overrides can explicitly narrow a built-in type with `false`.
- No database migration or stored-agent change is required.
- The property is optional, so old external packages remain loadable.

## Security

External adapter installation is instance-admin-only and executes code in the server process. Allowing installed code to declare SSH/sandbox support does not grant a new trust level beyond existing plugin installation. Environment selection still requires a valid active environment and all current company/driver/provider guards.

## Verification

- shared helper tests for dynamic remote-capable type and unchanged legacy fallback;
- registry tests for true, false, undefined and paused override behavior;
- agent route test that a dynamically registered external adapter with the flag accepts an SSH default and one without the flag rejects it;
- adapter inventory test exposes the capability;
- environment capabilities route includes the external adapter with SSH support;
- focused tests, server/shared typecheck, full build subset, `git diff --check`.
