---
name: upgrade-game-model
description: "Run OpenIAP's full upgrade pass after a new AI model ships: check framework, library and store SDK upgrades and the spec changes they call for, re-read every package, SDK, IAPKit, the CLI and the docs, prove and fix defects, improve what falls short, repeat until two rounds are clean, and finish as one PR. Use when asked for upgrade-game-model, when a new model is out, or to go over the whole repository again."
---

# Upgrade Game Model

A stronger model finds defects the previous one missed. Run this once per new
model over the whole repository, not a diff. The name is shared with the
maintainer's other projects; there is no game or model code here to look for.

Finished means proven fixes in one reviewed PR, not a list of ideas.

## Authority

Invocation authorizes edits, commits, one topic branch, one PR, and the
review-to-release steps of `$loop-review` for that PR, with every gate it has.
Keep working through ordinary choices and record them in the PR. These still
need the maintainer:

- a public API or specification change: exported names, types, signatures,
  defaults, deprecations and removals, and a higher minimum version for
  consumers. Propose it with the evidence and carry on with the rest;
- starting `bun run e2e:ios -- --enter-sandbox-password`, and typing any
  password or PIN;
- anything the Production Data Guardrail in `AGENTS.md` forbids;
- other people's PRs, new issues, and devices another session is using.

## 1. Take Stock

1. Start from current `main` as section 1 of `$loop-review` describes, in a
   separate worktree.
2. Read `AGENTS.md`, `knowledge/internal/`, and the convention file of every
   package and library.
3. Read the previous pass: merged PRs whose body names this skill, with what
   they left open. Then open issues, open PRs, Dependabot and code-scanning
   alerts, and failed runs on `main`. A macOS job cancelled with no steps never
   got a runner; it is not a defect.
4. Run `.claude/commands/verify-all.md` and keep the results. Fix what already
   fails first. A check that cannot run here is unverified, not passed.

## 2. Check Versions And The Specification

Follow [references/upgrade-check.md](references/upgrade-check.md): what has a
newer version in every platform, framework and package, what that breaks, and
what has to change in the Client and Commerce Protocols. Take the upgrades that
cost consumers nothing, and write a proposal for the rest and for every contract
change. Do this before the audit, so the auditors read the upgraded code.

## 3. Audit Every Area

Give one independent read-only auditor each area in
[references/audit-brief.md](references/audit-brief.md), with the brief and the
commit but not your suspicions. Where the host has no subagents, take the areas
one after another.

Check every finding against the code yourself. Keep it only with a concrete
input and a wrong result. Drop what another guard already prevents, what the
docs state as a decision, and matters of taste.

Then compare the SDKs with each other, method by method. A bug in one library
is usually a class: look for it in every other SDK, both natives and each store
flavor, and fix all of them together.

## 4. Fix

- Write the test first and see it fail on the old code. For code no unit test
  reaches, record what you ran instead.
- Fix the cause with the smallest change that keeps the public API. The library
  takes the fix; the examples stay plain usage.
- Change generated files only through their generator.
- IAPKit must keep working for released SDKs. Compare `/v1`, `/v2` and
  `/commerce` with the deployed revision and run `bun run audit:kit-contract`.
- Update the guides and the release card in the same PR.
- Never fix the same place back and forth. If two findings conflict, or a fix
  fails twice, stop on that item and report it.

Improve as well as repair: clearer errors, shorter guides, missing tests,
simpler code, dead files removed after a search proves nothing uses them. Skip a
change that no user or maintainer would notice.

## 5. Repeat Until Clean

After each batch, merge the fixes into one tree, rerun the checks for the
touched paths, and audit again with fresh auditors, since one that saw the first
version defends it. Change the angle each round:

1. each area from the files;
2. the complete diff, only for what it removed, narrowed or broke;
3. flows across packages: purchase to verification to finish, renewal,
   billing grace, refund, restore, plan change, app restart mid-purchase,
   reconnect;
4. the PR's own claims, each proven again at the head commit;
5. an old published SDK against the new IAPKit, and a consumer outside the
   workspace installing the packed library.

Stop after two consecutive full rounds with nothing to fix. A maintainer who
asks for a number of rounds gets at least that many. Do not invent findings to
fill them.

## 6. Prove It On Devices

Run the rows the diff implicates, built from the exact branch head, through
`.claude/commands/e2e-tests.md`: `bun run e2e:android` and `bun run e2e:ios`
drive purchases on real devices. Rebuild first, because an installed app may be
older than the code. A row without its device, account or store is `BLOCKED`,
never passed. For the iPhone purchases, prepare everything and give the
maintainer the one command to start.

## 7. Finish

1. Open or reuse one PR and name this skill in its body, so the next pass finds
   it. List the fixes by effect on an app, the upgrade table and proposals, the
   device results, and what stays unverified.
2. Follow `$loop-review` from its PR review to the verified release.
3. Correct this skill in the same PR where the run showed a wrong or missing
   step.
4. Report in the language of the request: what was fixed, what was checked with
   numbers, what was not checked, and the upgrades and spec proposals that wait
   for a decision.
