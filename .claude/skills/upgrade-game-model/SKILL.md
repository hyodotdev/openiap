---
name: upgrade-game-model
description: "Run OpenIAP's full upgrade pass after a new Claude model ships: check framework, library and store SDK upgrades and the spec changes they call for, re-read every package, SDK, IAPKit, the CLI and the docs, prove and fix defects, improve what falls short, repeat until two rounds are clean, and finish as one PR. Use when asked for /upgrade-game-model, when a new model is out, or to go over the whole repository again."
---

# Upgrade Game Model (Claude Code)

The canonical workflow lives in `.codex/skills/upgrade-game-model/SKILL.md`.
Read that file first and follow it fully, without stopping between phases.

Claude Code specifics:

- Read vendor release notes with `WebSearch` and the `web-fetch` agent.
- Run each round's auditors as background agents in one message. Continue the
  same agent with `SendMessage` for a follow-up on its finding, and start fresh
  ones for the next round.
- Auditors share one machine: one Gradle build at a time.
- `/verify-all`, `/audit-code`, `/audit-iapkit` and `/audit-security` cover their
  parts; `/e2e-tests` runs the device rows; `/loop-review` ships.
- Before touching a device or port 3100, ask the other sessions on this machine
  whether they are using it.
