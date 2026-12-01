# The gate comment

Every gate posts one comment in this shape, MERGE or CHANGES. Keep the labels as written; the monthly report greps them.

The heading is one of: `## ✅ Gate: MERGE · <sha>`, `## ✅ Gate: MERGE · CI pending · <sha>` (any gating check still pending), `## ❌ Gate: CHANGES · <sha>`.

The `Route: gate` line and the `## code-review`, `## ponytail-review`, `Merge risk` and `Blast radius` entries are required by `skills/coordinator/hooks/gate-guard.mjs`: a merge is refused unless one comment carries all of them for the merged head SHA.

````markdown
## ✅ Gate: MERGE · `<sha>`

Route: gate

| Review | Reworks | Reviewer | Second reader |
|---|---|---|---|
| <passed>/<total> pass (N/A <n>) | <k> | <name> | <none\|1> |

### Findings
<open defects, each with file:line and the failing scenario; "None.">

### Nits
<taste, never blocking; "None.">

## code-review
<Standards axis: each rule the diff touches, ✅ or ❌; Spec axis: the brief/spec and whether the diff matches it>

## ponytail-review
<the over-engineering findings: abstraction with one caller, guard for a caller that does not exist, stdlib already provides it; "None.">

Merge risk: <low | medium | high> — <rollback cost, error detection, unverified UI; the cheapest step that lowers it>

Blast radius: <what breaks outside the diff, proved by a run; "none, `rg` shows no other caller">

### Checks
- **Unit:** <what ran, the tail>
- **CI:** <the gating checks and their state; "pending — coordinator merges only when every gating check is green">
- **Standards touched:** <rule> ✅ · <rule> ❌→fixed in <sha>
- **Standards not touched:** <rules>
- **Reference used:** <none | book/paper + section, recorded in <ADR or brief>>
- **Deletes:** <what the PR removes, or "nothing, stated">

<details><summary>Attacks (<n>, <all held | k broke>)</summary>

- **<attack on a changed area>** → <outcome>

</details>
````

`Findings` and `Nits` stay apart: a finding blocks MERGE, a nit never does.

The `Standards touched` bullet makes the monthly "which standards caught what" report a grep. A
standard that never fires is either working or dead; the bullet tells you which.

## Metrics

`<total>` is the general checks plus the repo's extras. Record the score you actually gave, never a
rounded-up number. An N/A counts as passed for the score (`N/A <n>` says so); an accepted FAIL still
lowers the score, so accepted gaps stay visible after the merge.

Track over time: reworks per PR (target ≤1), FAILs caught before merge vs after (a post-merge FAIL
becomes a recorded lesson), and second-reader count (target: rare).
