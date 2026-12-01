import { test } from "node:test";
import assert from "node:assert/strict";
import { shellCommands, programOf, commandPath } from "../hooks/shell-commands.mjs";

const programs = (cmd) => shellCommands(cmd).map((words) => words[0]);

test("quoted separators stay inside one argument", () => {
  assert.deepEqual(shellCommands('echo "done; gh pr merge 5"'), [["echo", "done; gh pr merge 5"]]);
  assert.deepEqual(shellCommands("echo 'a && b | c'"), [["echo", "a && b | c"]]);
});

test("backslash-escaped separators stay in the word", () => {
  assert.deepEqual(shellCommands("echo a\\;b"), [["echo", "a;b"]]);
});

test("a heredoc body is data, not commands", () => {
  assert.deepEqual(shellCommands("cat <<EOF\ngh pr merge 5\nhc send p x.md\nEOF"), [["cat"]]);
  assert.deepEqual(shellCommands("cat <<'EOF'\ngh pr merge 5\nEOF"), [["cat"]]);
  assert.deepEqual(shellCommands("cat <<-EOF\n\tgh pr merge 5\n\tEOF"), [["cat"]]);
});

test("leading VAR=value assignments are stripped", () => {
  assert.deepEqual(shellCommands("FOO=1 BAR=2 gh pr merge 5"), [["gh", "pr", "merge", "5"]]);
});

test("env, command and exec prefixes are stripped", () => {
  assert.deepEqual(shellCommands("env FOO=1 gh pr merge 5"), [["gh", "pr", "merge", "5"]]);
  assert.deepEqual(shellCommands("env -u FOO gh pr merge 5"), [["gh", "pr", "merge", "5"]]);
  assert.deepEqual(shellCommands("command gh pr merge 5"), [["gh", "pr", "merge", "5"]]);
  assert.deepEqual(shellCommands("exec gh pr merge 5"), [["gh", "pr", "merge", "5"]]);
});

test("grouping parentheses and braces are stripped", () => {
  assert.deepEqual(shellCommands("(gh pr merge 5)"), [["gh", "pr", "merge", "5"]]);
  assert.deepEqual(shellCommands("{ gh pr merge 5; }"), [["gh", "pr", "merge", "5"]]);
});

test("the program is the basename", () => {
  assert.deepEqual(shellCommands("/opt/homebrew/bin/gh pr merge 5"), [["gh", "pr", "merge", "5"]]);
});

test("bash -c and sh -lc arguments are parsed too", () => {
  assert.deepEqual(shellCommands('bash -c "gh pr merge 5"'), [["bash", "-c", "gh pr merge 5"], ["gh", "pr", "merge", "5"]]);
  assert.deepEqual(shellCommands("sh -lc 'hc send p x.md'"), [["sh", "-lc", "hc send p x.md"], ["hc", "send", "p", "x.md"]]);
});

test("chained and piped commands are separate simple commands", () => {
  assert.deepEqual(programs("ls && gh pr merge 5 | cat"), ["ls", "gh", "cat"]);
  assert.deepEqual(programs("a; b || c & d"), ["a", "b", "c", "d"]);
});

test("redirections, here-strings and process substitution do not split words", () => {
  assert.deepEqual(shellCommands("gh pr merge 5 2>&1"), [["gh", "pr", "merge", "5"]]);
  assert.deepEqual(shellCommands("gh pr merge 5 > out.log"), [["gh", "pr", "merge", "5"]]);
  assert.deepEqual(programs("echo $(gh pr merge 5)"), ["echo", "gh"]);
});

test("commandPath skips flags with values and returns the non-flag path", () => {
  assert.deepEqual(commandPath(shellCommands("gh -R o/r pr merge 5")[0]), ["pr", "merge", "5"]);
  assert.deepEqual(commandPath(shellCommands("gh api -X PUT repos/o/r/pulls/5/merge")[0]), [
    "api",
    "repos/o/r/pulls/5/merge",
  ]);
});

test("programOf returns the basename of the first word", () => {
  assert.equal(programOf(["/usr/local/bin/hc", "send"]), "hc");
  assert.equal(programOf([]), "");
});
