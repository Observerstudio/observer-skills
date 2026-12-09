# coordinator — a Claude Code skill

Claude acts as a **track coordinator**: it diagnoses, writes lane briefs, gates every PR with a
cold `pr-review`, and merges, while implementation happens in lanes (OpenCode or Claude Code panes
it drives through herdr). One session per track; feature code goes to lanes, and the coordinator makes only small or urgent fixes itself.

## Install

Install from this repo (`observer-skills`) as part of the plugin or with the skills CLI:

```bash
claude plugin marketplace add Observerstudio/observer-skills
claude plugin install observer-skills@observer

# or, with skills.sh
npx skills add Observerstudio/observer-skills --skill coordinator -g -y
```

The sibling skills this one invokes — `writing-lane-briefs`, `pr-review`, `writing-pr-bodies` — are
separate folders in this repo and install separately.

## What is in here

| File | Purpose |
|---|---|
| `SKILL.md` | The skill: role, the gate, sentinel contract, one integration slot, pane discipline, OCH-as-ledger conventions, standing rules |
| `routing.json` | **The one source** of which skills each kind of work needs, and what evidence each leaves |
| `scripts/render-routing.mjs` | Writes the routing tables in `SKILL.md` from `routing.json`; `--check` fails when they disagree |
| `scripts/watch-lanes.sh` | Watches `handover-*.md` for a lane's final line; prints `CHANGED:`, `STOPPED:` or `TIMEOUT` |
| `hooks/brief-guard.mjs` | Refuses a lane dispatch whose brief is missing its route, skills, review line or finish line |
| `hooks/gate-guard.mjs` | Refuses a merge with no pinned head or no gate comment for that head |
| `hooks/README.md` | The exact `settings.json` entries that turn the guards on |
| `docs/onboarding.md` | Start here as a new coordinator |
| `docs/coordinator-playbook.md` | Full operating model with worked examples |
| `docs/track-state-template.md` | The state object that rides every edge, including approvals and holds |
| `docs/herdr-runbook.md` | Pane mechanics: split, boot, send/read, watch |

The skill triggers on coordinating multi-agent work, dispatching or briefing lanes, gating PRs, and
"act as coordinator". Product repos pin their own specifics in their agent docs (`CLAUDE.md`), which
the skill reads first.

Used with [OCH — Observer Coordination Hub](https://github.com/Observerstudio/observer-coordination-hub),
where claims, messages and knowledge live on a hub and the `och` plugin feeds them to every session.

## Routing

`routing.json` has one row per kind of work (`idea`, `plan`, `build`, `rework`, `diag`, `screen`,
`gate`, `bug`, `tickets`, `promotion`, `research`, `human-steps`). Each row lists its skills, whether
a lane brief must name them (`lane: true`), and the evidence each leaves (`brief`, `gateComment` or
`handoff`). Adding a skill to the workflow is one line there, then:

```bash
node scripts/render-routing.mjs
```

The tests (`npm test` at the repo root) fail when `SKILL.md` is stale or a named skill cannot be
found on the machine.

## Hooks

`hooks/brief-guard.mjs` and `hooks/gate-guard.mjs` are PreToolUse guards. They match only a command
whose program is the first word of a pipeline segment, so a `grep "gh pr merge"` never fires them.
See [`hooks/README.md`](hooks/README.md) for the `settings.json` entries and the emergency
`OBSERVER_SKILL_GUARD=off` escape hatch.
