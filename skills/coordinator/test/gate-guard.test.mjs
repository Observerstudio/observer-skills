import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const hook = join(here, "..", "hooks", "gate-guard.mjs");
const HEAD = "5389fd9fe8f0f478e4b386e3172341a03f0c972b";

const fakeBin = mkdtempSync(join(tmpdir(), "gate-guard-bin-"));
const fakeGh = join(fakeBin, "gh");
writeFileSync(fakeGh, '#!/bin/sh\ncat "$FAKE_PR_JSON"\n');
chmodSync(fakeGh, 0o755);

function run(command, { pr, env = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "gate-guard-pr-"));
  const json = join(dir, "pr.json");
  writeFileSync(json, JSON.stringify(pr ?? {}));
  return spawnSync(process.execPath, [hook], {
    input: JSON.stringify({ tool_input: { command }, cwd: process.cwd() }),
    encoding: "utf8",
    env: { ...process.env, FAKE_PR_JSON: json, PATH: `${fakeBin}:${process.env.PATH}`, ...env },
  });
}

const gateBody = (head = "5389fd9", extra = {}) =>
  [
    "Route: gate",
    `## ✅ Gate: MERGE · \`${head}\``,
    "",
    extra.codeReview ?? "### code-review",
    "Standards ✅ · Spec ✅",
    "",
    extra.ponytailReview ?? "### ponytail-review",
    "No over-engineering found.",
    "",
    extra.mergeRisk ?? "Merge risk: low — one file, covered by tests.",
    extra.blastRadius ?? "Blast radius: no caller outside the diff; `rg` proved it.",
  ].join("\n");

const pr = (body) => ({ headRefOid: HEAD, url: "https://github.com/Owner/repo/pull/57", comments: [{ body }] });

test("a grep that mentions gh pr merge is not a merge", () => {
  const r = run('grep -n "gh pr merge" scripts/x.sh');
  assert.equal(r.status, 0, r.stderr);
});

test("an echo that mentions gh pr merge is not a merge", () => {
  const r = run("echo gh pr merge 57");
  assert.equal(r.status, 0, r.stderr);
});

test("a merge without --match-head-commit is refused", () => {
  const r = run("gh pr merge 57 --merge");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /match-head-commit/);
});

test("a merge pinned to the gated head with a full gate comment passes", () => {
  const r = run(`gh pr merge 57 --match-head-commit ${HEAD.slice(0, 7)} --merge`, { pr: pr(gateBody()) });
  assert.equal(r.status, 0, r.stderr);
});

test("--match-head-commit=<sha> is accepted", () => {
  const r = run(`gh pr merge 57 --match-head-commit=${HEAD.slice(0, 7)} --merge`, { pr: pr(gateBody()) });
  assert.equal(r.status, 0, r.stderr);
});

test("a gate comment for an older head is refused", () => {
  const r = run(`gh pr merge 57 --match-head-commit ${HEAD.slice(0, 7)} --merge`, { pr: pr(gateBody("abcdef1")) });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /5389fd9/);
});

test("a comment with no Route: gate is refused", () => {
  const r = run(`gh pr merge 57 --match-head-commit ${HEAD.slice(0, 7)} --merge`, {
    pr: pr(gateBody().replace("Route: gate\n", "")),
  });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Route: gate/);
});

test("a gate comment missing a required evidence section is refused by name", () => {
  const r = run(`gh pr merge 57 --match-head-commit ${HEAD.slice(0, 7)} --merge`, {
    pr: pr(gateBody("5389fd9", { codeReview: "### standards" })),
  });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /## code-review/);
});

test("a pin that is not the PR head is refused", () => {
  const r = run(`gh pr merge 57 --match-head-commit deadbee --merge`, { pr: pr(gateBody()) });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /not PR head/);
});

test("a promotion still needs the gate comment", () => {
  const r = run(`gh pr merge 57 --base staging --match-head-commit ${HEAD.slice(0, 7)} --merge`, {
    pr: pr(gateBody().replace("Route: gate\n", "")),
  });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Route: gate/);
});

test("a promotion with the gate comment passes", () => {
  const r = run(`gh pr merge 57 --base staging --match-head-commit ${HEAD.slice(0, 7)} --merge`, { pr: pr(gateBody()) });
  assert.equal(r.status, 0, r.stderr);
});

test("OBSERVER_SKILL_GUARD=off allows it and says so", () => {
  const r = run("gh pr merge 57 --merge", { pr: pr(gateBody()), env: { OBSERVER_SKILL_GUARD: "off" } });
  assert.equal(r.status, 0);
  assert.match(r.stderr, /off/);
});
