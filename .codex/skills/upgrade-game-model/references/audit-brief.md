# Audit Brief

Give each auditor this text, its area, the checkout path and the commit.

You are one of several independent auditors, each owning one area. Find real
defects that earlier reviews missed. The obvious ones are gone: read whole files,
then trace flows across them, state transitions, retries, concurrent calls,
partial failures and data written by older versions.

Read only. No tracked edits, git writes, production calls or `.env*` content. A
temporary probe is fine outside the checkout; say what you ran and what you only
read. Read `AGENTS.md` and the convention file of your area first. Behavior
described there is a decision, not a defect.

Look for, in this order:

1. A purchase lost, delivered twice, finished before it was verified, or left
   unfinished; access granted or removed wrongly.
2. A call that never settles, crashes, or reports the wrong error; races between
   connect, disconnect, reload and purchase events.
3. Behavior that differs between SDKs or stores without a documented reason, and
   an API declared in types but not wired through.
4. Security: a secret in a log, error or client payload; access across projects;
   input trusted without a check.
5. A guide, error text or example that does not match the code, or that a new
   developer cannot follow.
6. Dead code, duplicated logic, and costly behavior no test covers.

Report at most ten findings, most severe first. For each: severity, `file:line`,
the exact sequence that triggers it, what goes wrong, why no other guard prevents
it, the smallest fix, and the test to add. Then list, one line each, what you
suspected and rejected. No style opinions and no speculative hardening. "No
defects found" is a valid result.

## Areas

| Area                 | Paths                                                                  |
| -------------------- | ---------------------------------------------------------------------- |
| Apple native         | `packages/apple`                                                       |
| Android native       | `packages/google`: shared, Play, Horizon and Amazon sources separately |
| React Native         | `libraries/react-native-iap`, VegaOS included                          |
| Expo                 | `libraries/expo-iap`, its config plugin, VegaOS and Onside included    |
| Crosstive            | `libraries/crosstive-iap`, its Rust spec and example                   |
| Flutter              | `libraries/flutter_inapp_purchase`                                     |
| Godot                | `libraries/godot-iap`                                                  |
| Kotlin Multiplatform | `libraries/kmp-iap`                                                    |
| .NET MAUI            | `libraries/maui-iap`                                                   |
| IAPKit server        | `packages/kit/server`, `packages/kit/convex`                           |
| IAPKit dashboard     | `packages/kit/src`                                                     |
| CLI, MCP and plugin  | `packages/cli`, `packages/mcp-server`, `plugins/openiap`               |
| Specifications       | `specs/client`, `specs/commerce-protocol`, `packages/conformance`      |
| Docs                 | `packages/docs`, `knowledge`, each README                              |
| CI and tooling       | `.github`, `scripts`, `.codex`, `.claude`, dependencies                |
