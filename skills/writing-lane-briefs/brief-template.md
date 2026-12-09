# <Short imperative title> (#<issue>)

Issue: <link> · Base: `origin/<base>` = `<sha>` (stamped <YYYY-MM-DD>) · Precedes/depends: <PRs or "none">

Route: <row from skills/coordinator/routing.json: idea, plan, build, rework, diag, screen, gate, bug, tickets, promotion, research, human-steps>

**Another agent will review your work.** Every claim in your report needs its evidence (command output, file:line, test run). Write "not checked" for anything you did not check.

## What changes for the team
<3–6 sentences a non-engineer reads: what the operator sees differently, what stays the same,
what could go wrong. Becomes the PR body's first section, under this same heading.>

## Worktree + branch
- Worktree: `/abs/path/.worktrees/<name>` on `<branch>` off `origin/<base>` = `<sha>`. node_modules + generated client present; run `npx prisma generate` once.
- No branch switching, no `git add/commit/push` (coordinator commits); never amend or force-push, even when a brief allows a push. No subagents (one lane, one context, one worktree; the coordinator owns parallelism and cost). Never run: `scripts/ci-local*`, the full unit suite, `next build`, any integration file. The one sanctioned exception is the repo's lane check named in Delivery (`<lane check command>`): run that command whole; it never licenses running a listed command by hand. Write the integration cases; the coordinator runs them and pastes RED/GREEN.

## Skills to load (read each `~/.agents/skills/<name>/SKILL.md` before starting)
Routing row: <exact situation from the coordinator's routing table>
Read each `~/.agents/skills/<name>/SKILL.md` before starting: `tdd`, `verification-before-completion`, `ponytail-review`, `pr` — plus the task-shape ones from the skill's toolkit table. An implementation or rework brief also names `implement` (red→green loop + closing code-review), with the override: no full suite, no commit — the coordinator runs those at the gate.

## Decision being implemented
<Who decided, when, in one paragraph. Link the issue comment. This is a REFACTOR / FEATURE / FIX with exactly N behaviour changes: list them.>

## Architecture
<Owner module of the fact · the seam (what the new code plugs into) · reused vs new · the one derivation · how the next case fits. Graph when >2 modules talk:>
```mermaid
flowchart LR
  A[caller] --> B[seam] --> C[owner of the fact]
```

## Pattern to copy — reading order
1. `<path>:<from>-<to>` — <what to take from it>
2. …

## Current state (excerpts)
<Short excerpts with `file:line` so the lane can confirm it is looking at the right code. Drift check: if these do not match the tree, STOP.>

## Facts (checked live) — required when the code calls an outside system (GitHub, Vercel, a database host, a tracker)
- <fact the code depends on> — checked with `<command>` on <YYYY-MM-DD>: <what it returned>
- <e.g. which deploy target a flag really hits; which events still trigger CI; what an API returns while a job waits>
Check only with read-only or dry-run commands. A fact you could not check that way is a question for the operator; never run a live write to establish it.

## Scope
### A. <slice>
- <change> (`<file>:<line>`) …
**Interfaces** — Consumes: <exact names/signatures from earlier work>. Produces: <exact names later work relies on>.

### What does NOT change
- <invariant / tempting neighbour / out-of-scope file, each with why>

## How this breaks (each becomes a RED-first test)
- <hostile input 1: the empty / missing / stale case> → expected: <behaviour>
- <hostile input 2: the neighbour that looks the same but is not> → expected: <behaviour>
- <hostile input 3, optional> → expected: <behaviour>
A money or count value the change must NOT move is pinned to what today's reader or screen returns, never computed by hand. A value the change exists to move comes from the recorded decision. If today's value looks wrong by the business rules, STOP and report with file:line.

## Screen checklist (screen briefs only; delete otherwise)
- [ ] No bare table: search, filters, date range, sort, pagination, totals, state in the URL — or the brief says which are out and why.
- [ ] Checked at 1366, 1600 and 1920 px: no wrap, no stretched column, no broken alignment.
- [ ] Loading looks different from empty; empty looks different from zero.
- [ ] Matches the sibling page's components and order; no `useEffect`.

## Tests (TDD — RED first, paste RED then GREEN)
Acceptance: `<abs path>/LANE-ACCEPT-<issue>.feature` — one it() per Scenario, titles VERBATIM.

### Unit (run these files only)
- `<test file>`: <case> — RED today because <reason>.

### Integration — `<file>` (WRITTEN, not run)
- <case> — fixture: follow `<seeding file>:<from>-<to>`; rows needed: <list>; dates from `<helper>` return value only (it reserves ONE day); stored sign of <effect> is <sign> in the DB; teardown in FK order, guarded against failed setup.

## Steps
1. <one action> → run `<cmd>` → expect `<output>`
2. …

## Done criteria (all must hold)
- [ ] `<cmd>` → <expected>
- [ ] `git status --short` shows only in-scope files
- [ ] scenario → test file:line table in the report

## Simplicity
Ponytail on. Run `/ponytail-review` on your own diff before reporting; fix what it names or say why not.

## Delivery
- Before the final line, run `<lane check command>` and paste its output. A repo with no lane check: replace that with `<lint command> <touched files>` and `<typecheck command>`, and drop the typecheck only when the repo marks it slow (the coordinator then runs it at the gate).
- Print `LANE-NEEDS-INTEGRATION-SLOT` when the integration cases are written (a progress marker, not the end); then exactly one final line:
  `LANE-DONE-<issue> — <branch> <base-sha> (uncommitted) <summary>` or `LANE-BLOCKED-<issue> — <what + options>`.
- Write your report to `<run-dir>/handover-<issue>.md` (absolute path) and end that file with the same final line, at the start of a line. The coordinator watches the file, not your screen.
- Write the PR body with the `pr` skill to `<abs path>/.worktrees/PR-BODY-<issue>.md`: plain part first, then code, Gate with pasted RED/GREEN, Does NOT change, Ponytail review; `Part of #<issue>`, never `Closes`. The coordinator opens the PR with `--body-file`.
- Report carries: RED + GREEN output, the scenario → test table, the ponytail-review findings, and the path of `PR-BODY-<issue>.md`.

## STOP conditions (LANE-BLOCKED-<issue>)
- <assumption that may be false> — report with options, do not pick.
- Current-state excerpts do not match the tree.
- A step's check fails twice after one honest fix.
- The fix needs an out-of-scope file.
