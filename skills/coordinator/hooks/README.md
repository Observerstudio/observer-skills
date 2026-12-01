# Coordinator hooks

Two guards read `routing.json` (one row per kind of work) and refuse the step when its record is missing.

| Hook | Event | Refuses |
|---|---|---|
| `brief-guard.mjs` | PreToolUse on `Bash` | `hc send` / `herdr agent prompt` that names a `BRIEF-*.md`, `REWORK-*.md` or `DIAG-*.md` file without a valid `Route:`, the route's lane skills on its `Skills to load:` line, `Another agent will review your work`, or a final `LANE-DONE-<id>` / `LANE-BLOCKED-<id>` line |
| `gate-guard.mjs` | PreToolUse on `Bash` | `gh pr merge` without `--match-head-commit <sha>`, or whose PR has no one comment with `Route: gate`, every gate evidence string from `routing.json`, and the merged head SHA (7+ chars) |

Both match only a command whose program is the first word of a pipeline segment, so `grep "gh pr merge" x.sh` and `echo hc send` pass. Exit code 2 blocks the call and prints exactly what is missing on stderr. `OBSERVER_SKILL_GUARD=off` allows one call in an emergency and logs that it did.

## Add to `~/.claude/settings.json`

Use the installed skill directory (`~/.agents/skills/coordinator` here). Merge these two entries into the existing `hooks.PreToolUse` array; do not replace the array.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          { "type": "command", "command": "node \"$HOME/.agents/skills/coordinator/hooks/brief-guard.mjs\"", "timeout": 10 }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          { "type": "command", "command": "node \"$HOME/.agents/skills/coordinator/hooks/gate-guard.mjs\"", "timeout": 30 }
        ]
      }
    ]
  }
}
```

`gate-guard` calls `gh pr view`, so it needs the same `gh` auth the coordinator uses. A PR from another repo needs `--repo owner/name` on the merge command, exactly as `gh` itself does.

## Change the route table

Edit `../routing.json`, then run `node ../scripts/render-routing.mjs` to rewrite the tables in `../SKILL.md`. The tests fail when the two files disagree.

## Tests

```bash
npm test
```
