# Paperclip Prime Adapter

External Paperclip runtime adapter for running Prime Agent through Paperclip's native managed SSH execution target.

The adapter is intentionally independent from `prime_agent_mcp.py`: Paperclip owns run lifecycle, workspace synchronization, callback bridge, cancellation and result recording.

`prime_remote` is not bound to a particular Paperclip agent ID. Any agent in the same company can use it by selecting the adapter and a compatible managed SSH environment. Task text is taken from Paperclip's authoritative task markdown, with direct agent messages supported for non-issue runs.

See `docs/superpowers/specs/2026-08-08-paperclip-prime-adapter-design.md`.

See [operations](docs/operations.md) for installation and safe SSH operation.
