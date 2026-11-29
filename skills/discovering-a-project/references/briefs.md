# Brief templates for discovery

Write each brief with the `writing-lane-briefs` skill; it adds the review sentence, the absolute paths and the finish line the coordinator watches for. These templates give the content.

## Research lane

```
# BRIEF: lessons research, cluster <n>: <cluster name>

## Why
Read <run>/context.md first (1 page). We want how comparable companies built things, what broke,
how they worked around it and fixed it: the lessons, not the stack.
This cluster serves these decisions in DECISIONS.md: <ids>.

## Sources
- Primary only: the company's own engineering blog, a conference talk transcript, a paper, official
  API docs, a post-mortem, a regulator page, an engineer's own post about their own company.
- Open every source before you cite it. If a fetch fails, try a mirror (scribe.rip or freedium for
  Medium, a transcript page for a talk, web.archive.org) or drop the card.
- Without a browser, search with curl:
  - papers: api.semanticscholar.org/graph/v1/paper/search and export.arxiv.org/api/query
  - blogs and post-mortems: hn.algolia.com/api/v1/search
  - code: gh search code / gh search repos
- Skim the lane files that already exist in <run>/research/ and skip lessons they cover.

## Output
<run>/research/lane-<n>.md, 12 to 25 cards. Each card:

### <Company>: <short problem name> (<year>)
- Problem: what hurt, in concrete terms (numbers if the source gives them)
- First attempt / what failed:
- Fix: the mechanism, specific enough to build (tables, states, keys, jobs, process)
- Cost / trade-off they admit:
- Our area: <one of the areas in context.md>
- Changes the draft? yes or no, and what
- Source: <primary URL you opened> — "<quote of at most 15 words>"

End with your top 5 cards and why, then a "Not public" section: what you looked for and could
not find in a public source.
```

## Merge

```
# BRIEF: merge the lesson cards into one catalogue (strong model, judgment)

Inputs: research/lane-1..N.md, ARCH-DRAFT.md if it exists, RESEARCH-comparables.md, context.md.

1. Open at least 15 cited sources, including every card in each lane's top 5. Mark each card
   verified, unverified or failed. Drop failed cards and say why.
2. Merge duplicates: one lesson from several companies is one card listing every source.
3. Group by risk (the areas in context.md).
4. Per group: the lessons, what changes in the draft ("§5 add X", "new decision: ..."), and
   conflicts with the draft or earlier reviews, stated plainly.
5. Top 10 across everything, ranked by money or legal risk, each with the decision it forces.
6. New open decisions, each with an owner.
Write research/CATALOGUE.md.
```

## Attack

Use one brief for the catalogue, the draft, v1 and the diagrams. Change only the target and the sources that show how the product works.

```
# BRIEF: attack <target> (read-only)

Assume every line of <target> is wrong until a source proves it right.

Read: <target>; context.md; the sources it cites; the books in <run>/books/text/; our incident
registries; the design file and tracker if you can reach them.

1. Spot-check at least 8 of the target's citations. Mark each pass or fail.
2. For each section:
   - Wrong: contradicted by a source (cite file and page or line), or unsafe for money or data.
   - Missing: what a real product of this kind in this market needs that nothing here covers.
   - Misleading: overclaims, a cache drawn as truth, an arrow the wrong way, "decided" where the
     source says "unknown".
   - Cut: what is here that the product does not need yet.
3. Number every finding (W1, M1, ...) with its citation and the fix.
4. End with the 5 findings that would cost the most if shipped, and one verdict:
   ship as designed, fix then ship, or rethink.
Write REVIEW-<target>.md. Leave the target untouched.
```

Pick an attacker from a different model family to the author's where you can. A model reviewing its own family's draft shares its blind spots.

## Architecture version

```
# BRIEF: write ARCH-v<k> (strong model, judgment)

Every decision cites its source: a catalogue card id, an attack-finding id, or an addendum line.

Inputs: the previous ARCH file (none for v0), every REVIEW-*.md, research/CATALOGUE.md and its
review, RESEARCH-comparables.md, any ARCH-ADDENDUM-*.md, interview facts, context.md.

## Decided (do not reopen)
<the lead's decisions, one line each>

## Client-owned
<business, licensing and legal items: one line each, no design work>

Write, in order: a one-screen "what changed and why" (from v1 on); modules and the tables each
owns, with one writer per fact; the data or ledger model; state machines with each transition's
guard, idempotency key and lock; the main flows end to end with failure paths; each outside
service with its timeout and fallback; hosting, data residency and recovery targets;
observability; a rules section, each rule citing a book chapter or source; the numbered decision
list (D1...); open decisions with owners.
```
