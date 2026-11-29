---
name: discovering-a-project
description: >
  Discovery for a new product before any code: from a client brief and a design
  file to an attacked architecture and an approved, phased build plan. Use when a
  new client project starts, when asked to research or architect a product before
  building it, or when scoping a greenfield app. Not for a feature in a project
  that already has an architecture.
---

# discovering-a-project

Discovery decides what to build first, and why, before anyone writes code. Every step writes one **file**, and someone other than its author **attacks** that file before the next step builds on it. A step is finished when its file exists and its attack has been answered.

Keep everything in one **run folder**, for example `~/.claude/coordinator-runs/<project>/`. The file table at the end is the reading order for anyone who joins later.

The lead (the human who owns the project) makes the decisions. You collect facts, recommend one option per decision, and write down which option the lead picked.

## Roles

- **Coordinator** (you): writes the briefs, merges the results, talks to the lead. Run the lanes with the `coordinator` skill and write every brief with the `writing-lane-briefs` skill. The templates in [references/briefs.md](references/briefs.md) give the content of each brief.
- **Lanes**: cheaper models doing the research, drawing and setup, each in a visible pane.
- **Attacker**: a strong model, read-only. It assumes every line is wrong until a source proves it right.

## Order

Steps 1 to 3 run in order. After step 2, steps 4 to 7 run as parallel lanes, and the v0 draft (step 8) may start beside them. The research cards then say what changes in it. Steps 11 and 12 start as soon as the stack is chosen; they don't wait for v1. Step 10 draws once after step 8 and again after step 9. Step 13 waits for v1.

## Steps

### 1. Context sheet

Write `context.md`, one page:
- what the business is and how it makes money;
- its users and its products;
- where it runs and who regulates it;
- what the client already owns (design files, partners, data);
- the incidents from our earlier projects that this product must not repeat, one line each;
- our current recommendation for stack and architecture, marked as a draft to challenge.

Name the business by how it makes money, not by its screens. For example, "a freight broker that earns on payment terms", not "a load-board app". This name decides which comparables are worth studying in steps 4 and 5.

Done when a fresh agent given only this page states who pays whom and for what, and the lead agrees.

### 2. Decision list and risks

Write `DECISIONS.md` before any research. List every decision discovery must settle:
- stack;
- data or ledger model;
- hosting and data residency;
- compliance path;
- build or buy for each outside service;
- what the client owns versus what we own.

Give each decision three columns: the evidence that would settle it, its owner (the lead, the client or us), and its source (filled in step 3).

Turn each incident line in `context.md` into a risk with an owner and the step that answers it. Add a pre-mortem ("18 months later this failed; why?") only for risks no earlier project has shown us.

Done when every decision names its evidence and its owner, and every research lane you plan names the decision it serves.

Choose the stack with the `choosing-a-stack` skill as soon as its evidence is in. A stack question that comes up after the architecture is written reopens the architecture.

### 3. Raw material

Collect the primary sources before any summary of them:
- the regulator's own texts;
- partner API docs, and their sandboxes where you can get access;
- the client's real data, such as a sales history or an export;
- competitors' terms, pricing pages and app-store reviews;
- our own incident registries;
- the design file itself.

Fill the source column of `DECISIONS.md` with a path or URL for each. Read numbers and rules from the source, never from memory. For example, count the boxes the design draws for a sign-in code before you write "6-digit code".

Done when every decision has a primary source or says "no source; ask the client".

### 4. Research lanes and lesson cards

Split research into clusters by risk, one lane per cluster. Typical clusters:
- the closest business models;
- the core flow's failure modes;
- the ledger or data model;
- fraud and abuse;
- regulation;
- academic papers;
- engineering blogs and post-mortems.

Each lane writes `research/lane-<n>.md` as **lesson cards**: what hurt, what they tried first, the fix, the trade-off they admit, whether it changes our draft, and a primary source with a short quote. Lanes without a browser use the search APIs listed in the template. Use the [research lane](references/briefs.md#research-lane) template.

One strong model merges the cards into `research/CATALOGUE.md` with the [merge](references/briefs.md#merge) template. The attacker reviews the catalogue and returns keep, fix or drop for each card.

Done when each lane has at least 12 cards or gives a reason in its "Not public" section, every card is marked verified, unverified or dropped, and each item in the catalogue's top 10 names the decision it forces. A lane with fewer than 12 cards and no reason in "Not public" reruns on a stronger model.

### 5. Competitors

Write `RESEARCH-comparables.md`: what the 3 to 5 closest products run and what we should learn from each. Rate every row by how much to trust its source. The company's own engineering page beats a talk, which beats a job post. Label job-post facts "may be stale".

Done when every row has a source and a trust level, and the "learn" column names a change to our draft or says "none".

### 6. Books

Pick the books that cover this product's hard parts. For example, a software-architecture book for structure, a data-systems book for consistency, an accounting text for money, and a security text for threats. Extract the chapters into text so lanes can cite page and line.

Write `books/<topic>-report.md` for each subject the architecture leans on. Each report applies the book to `context.md`, chapter by chapter.

Done when every rule in the draft's rules section cites a book chapter and page, or a primary source.

### 7. Interviews

Write `INTERVIEWS.md`, a script for about 5 interviews of 30 to 45 minutes. Interview two of the client's customers, one integrator of the main partner, one licensed operator in the same market, and one accountant.
- Ask about **the last time** something happened, not what they would do.
- Ask only what books and the web cannot answer.
- Tie each question group to the decision in `DECISIONS.md` it affects.
- End with: after each interview, write 5 facts and the decision each one affects.

Done when every question group names its decision and the lead has sent the script to the client. The client runs the interviews, and their facts feed step 9.

### 8. Architecture draft, then attack

Write `ARCH-DRAFT.md` (v0) with the [architecture](references/briefs.md#architecture-version) template. Then the attacker reviews it with the [attack](references/briefs.md#attack) template.

If the lead has a reference board or a course design, compare it with the draft in `ARCH-ADDENDUM-<name>.md`, with columns for adopt, skip and why.

Done when every attack finding has an answer in the draft or the addendum: fixed, rejected with a reason, or moved to an open decision.

### 9. Architecture v1

Write `ARCH-v1.md` with the same template, from the draft, every review, the catalogue, the comparables, any addendum and the interview facts. Number every decision (D1, D2, …) and give each one its source: a card id, an attack-finding id or an addendum line.

The attacker reviews v1 the same way. Apply its findings as v1.1.

Done when every decision has a source and every v1 finding is closed.

### 10. Diagrams

Draw the system with the `diagram-design` skill if it is installed, one self-contained file per diagram and at most about 9 boxes each. Cover the system context, the modules and their tables, each state machine, the main flows, the ledger postings for one example, the trust boundaries, and deployment. Use line styles for decided, proposed and undecided. The lane writes its doubts to `diagram/QUESTIONS.md`.

Draw twice. A first set from v0 gives the attacker something concrete; its findings feed v1. The second set is drawn from v1. When several lanes draw, write `diagram/SPEC.md` first: the source file, the decision ids each diagram shows, and the rule that a diagram disagreeing with v1 is a bug.

Done when every box and arrow traces to v1, each attack on the diagrams is answered, and `QUESTIONS.md` is split into "answered by v1" and "ask the client".

### 11. Design export

Export the design file to plain files, because build lanes on other models can't reach the design tool.
1. Extract the live token collection into `design-tokens.json`. That collection is the source; skip legacy and orphan collections. Mark values that need the lead's confirmation "confirm".
2. Export every component set for web and mobile into `design-export/`, three files each: the reference code, a 2x screenshot, and a `spec.md` listing every variant, token and difference between languages.
3. List every screen of each flow, in the design file's order, in `design-export/flows.md` with its node id.

Done when every component set has its three files, the export's counts match the design file, and every token value comes from the design file.

### 12. Repo and rules, before any feature

Set up the repo in one PR with no business code:
- the chosen stack;
- health checks;
- CI;
- the shared rules folder, checked in CI;
- lint rules;
- the PR template;
- the review standards.

Rules the team cares about, such as no implicit state, no copies of a fact, dependencies pointing inward, and screenshots on UI PRs, go in as lint and CI checks, so a broken rule fails the build.

Done when CI is green on the empty skeleton and each rule has a check that a planted bad example turns red.

### 13. Tickets and the build plan

Turn v1 and the screens into an epic with tickets in the tracker, estimated and assigned. Use the `to-tickets` skill if you have it.

Then write `BUILD-PLAN.md` in phases. Each phase ends with a demo for the lead. Order them so information arrives before commitment:
1. The API contract for the first screens, a fake server built from the same schemas, and clickable screens on that fake server in the design's flow order.
2. The other apps' screens.
3. The simplest backend slice, such as sign-in.
4. The risky core, such as money or payments, only after the client answers the questions it depends on.

Done when the lead has approved the plan in writing and every phase-1 ticket can start without a client answer.

## Proof that discovery worked

Run at least one of these checks. The lead's approval and your own reading don't count. None of them has been tried yet in a real discovery run, so record what you learn.

- **Cold start.** A fresh agent given only the run folder answers 20 hard questions about the system, written by someone else. It passes at 18 or more correct.
- **Domain sign-off.** The accountant or another domain expert signs the account list and postings.
- **Replay.** The client's real data replayed through the model matches their totals to the smallest currency unit.

Record the result in `PROOF.md`. A failed check sends you back to the step that owns the gap.

## Files in the run folder

| Step | File |
|---|---|
| 1 | `context.md` |
| 2, 3 | `DECISIONS.md` (decisions, evidence, owners, sources, risks) |
| 4 | `research/lane-<n>.md`, `research/CATALOGUE.md`, `research/REVIEW-catalogue.md` |
| 5 | `RESEARCH-comparables.md` |
| 6 | `books/` |
| 7 | `INTERVIEWS.md` |
| 8 | `ARCH-DRAFT.md`, `REVIEW-ARCH-DRAFT.md`, `ARCH-ADDENDUM-<name>.md` |
| 9 | `ARCH-v1.md`, `REVIEW-ARCH-v1.md` |
| 10 | `diagram/SPEC.md`, `diagram/`, `diagram/QUESTIONS.md`, `REVIEW-diagrams.md` |
| 11 | `design-tokens.json`, `design-export/`, `design-export/flows.md` |
| 12 | the repo's first PR |
| 13 | the epic link, `BUILD-PLAN.md` |
| Proof | `PROOF.md` |
