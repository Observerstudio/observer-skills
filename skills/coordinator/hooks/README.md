# Coordinator hooks

Two guards read `routing.json` (one row per kind of work) and refuse the step when its record is missing.

| Hook | Event | Refuses |
|---|---|---|
| `brief-guard.mjs` | PreToolUse on `Bash` | `hc send` / `herdr agent prompt` that names a `BRIEF-*.md`, `REWORK-*.md` or `DIAG-*.md` file without a valid `Route:`, the route's lane skills on its `Skills to load:` line, `Another agent will review your work`, or a final `LANE-DONE-<id>` / `LANE-BLOCKED-<id>` line |
| `gate-guard.mjs` | PreToolUse on `Bash` | `gh pr merge` without `--match-head-commit <sha>`; a `gh api … pulls/<n>/merge` without `sha=<sha>`; or a merge whose PR has no one comment with `Route: gate`, every gate evidence string from `routing.json`, and the merged head SHA (7+ chars) |

Both turn the command string into the simple commands it actually runs via the shared [`shell-commands.mjs`](shell-commands.mjs): quotes, heredocs, `VAR=`/`env`/`command`/`exec` prefixes, `( … )` / `{ …; }` grouping, `bash -c "…"`, and program basenames are handled, so `grep "gh pr merge" x.sh`, `echo "done; gh pr merge 5"`, a heredoc containing a merge, and `FOO=1 gh pr merge 5` are all judged correctly. `gh -R o/r pr merge` finds the gate too.

Exit code 2 blocks the call and prints exactly what is missing on stderr. `OBSERVER_SKILL_GUARD=off` allows one call in an emergency and logs that it did; only the exact value `off` disables the guard.

## Fail-open vs fail-closed

- **Bad hook payload** (stdin is not JSON, or no tool input): **fail open**, exit 0. A hook crash must not stop every Bash call in the session.
- **Unreadable or corrupt `routing.json` on a guarded command**: **fail closed**, exit 2 with `routing.json unreadable: <error>; fix it or set OBSERVER_SKILL_GUARD=off`. Without the route table the guard is gone, and that must be loud. An unguarded command (`ls`, a `grep`) never reads `routing.json` and exits 0.
- **`gh` missing, unauthenticated, or no network on a merge**: **fail closed**, exit 2. The gate comment cannot be verified, so the merge is not allowed.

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
