# Prime Remote operations

Install this adapter as a local external plugin from `/home/macbot11i7/prime-workspaces/paperclip-prime-adapter` after `corepack pnpm verify` succeeds. Configure a dedicated Paperclip SSH environment: host, port, dedicated SSH user, dedicated key binding, and known-hosts record. Enable strict known-host checking. Do not share the SSH key with other services.

Remote SSH execution is **not a sandbox**. V1 runs only in Paperclip-managed workspace copies; do not configure in-place production workspaces. Run the adapter environment test before assigning agents.

For smoke testing, create a paused test agent with heartbeat disabled in an isolated workspace, then manually create a smoke issue. Verify the run's terminal status, adapter/model, environment-test result, issue readback/comment, and clean local/remote workspace. Keep the agent paused and heartbeat disabled.

Rollback: pause the agent and cancel active runs; reassign or archive it; uninstall/disable the plugin; remove the dedicated SSH environment/key binding; then remove the package path only after confirming no agent references `prime_remote`.
