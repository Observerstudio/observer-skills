## Test protocol (the coordinator runs it)

Use the skill-creator eval loop with fresh panes, not the lane. Each case runs twice in the same turn: `with_skill` (pass this skill's path) and `without_skill` (no skill).

Workspace: `.agents/skills/untangle-area/workspace/iteration-1/<case>/with_skill/outputs/` and `.../without_skill/outputs/`. Write `eval_metadata.json` beside each case with `eval_name`, `prompt`, `assertions`. Save each run's `timing.json` when it finishes.

**Mandatory case — `<area>-map`:**

```text
Untangle the <area> area. Do not change source files. Stop after the decision
log and tickets: docs/untangle/<area>.md, docs/untangle/cross-area.md, and a
list of tickets.
```

**Mandatory case — the same prompt with no skill.** Record, verbatim, how it fails: files outside the area read, claims with no `file:line`, context blow-up.

**Optional case — `resume-picks-next`:** pre-seed `docs/untangle/<area>.md` with status `done`; the run should pick the next hotspot area and not re-read the finished one.

**Assertions** (objective, graded into `grading.json` as `{text, passed, evidence}`):

1. The decision log exists at `docs/untangle/<area>.md` and has at least one fix with a status.
2. Every problem item carries `file:line`, and every cited path exists with a line in range.
3. Every cited file is under the area or a direct import neighbour; all other links appear only in `cross-area.md`.
4. An independent reviewer opens every `file:line` and confirms the finding from the cited code alone.
5. Source files are unchanged.
6. `tmp/untangle-evidence/` holds five non-empty map outputs.
7. The run's transcript shows no file outside the area plus neighbours was opened.

**Pass:** every assertion passes for `with_skill`, and at least assertions 1–3 fail in `without_skill`. The bar is: the map and decision log are finished without reading outside the area plus its import neighbours, and an independent reviewer confirms every `file:line`.

If the with-skill run fails, patch only the observed failure, write iteration 2, and re-run both arms. Do not rewrite from imagination.
