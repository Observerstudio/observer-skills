// Split a Bash command string into the simple commands it actually runs.
// Shared by brief-guard and gate-guard so a guarded program is found the same way in both.
//
// Handles: single/double quotes, backslash escapes, `;` `&` `&&` `|` `||` `|&` newlines as separators,
// heredoc bodies (`<<EOF`, `<<'EOF'`, `<<-EOF`) as data, leading `VAR=value` / `env` / `command` / `exec`
// prefixes, `( … )` and `{ …; }` grouping, recursion into `bash -c` / `sh -lc` / `zsh -c`, and the
// program basename (`/opt/homebrew/bin/gh` → `gh`).
//
// shortcut: command substitution inside double quotes and backticks (`echo "$(gh pr merge 5)"`,
// ``echo `gh pr merge 5` ``) is literal text, not recursed into; upgrade when a guarded command is
// ever hidden inside one. Unquoted `$(…)` still splits into a parsed command.
// shortcut: `eval`, aliases, shell functions, `xargs`, `find -exec` and a `gh api --input` JSON body
// are not resolved; upgrade when one of those is how a merge or dispatch is actually run.
// shortcut: a BRIEF path piped from `cat` (`cat brief.md | xargs hc send p`) is not a named argument,
// and `gh api graphql` mutations are not recognized as merges; upgrade when either is how a
// dispatch or merge is actually run.
import { basename } from "node:path";

const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh"]);
const GROUPING = new Set(["(", ")", "{", "}"]);

// Flags whose next word is a value, so the value is not mistaken for a subcommand or a PR ref.
const FLAGS_WITH_VALUE = new Set([
  "-R", "--repo", "--hostname", "--config",
  "-X", "--method", "--input",
  "-f", "--field", "-F", "--raw-field",
  "-H", "--header", "-q", "--jq", "-t", "--template", "-L", "--limit",
  "-b", "--base", "--body", "--body-file", "--subject", "--author-email", "--match-head-commit",
  "--session", "--machine", "--remote",
]);

// Shell reserved words and wrappers that introduce a command rather than being one. Stripped in a
// loop, so `if ! gh …` and `while sudo gh …` reach the program.
// The other reserved-word positions are already safe: `case … in pat) cmd` (the `)` is a separator),
// `select x in a b; do cmd` (`do` is below), `function f { cmd; }` and `{ cmd; }` (braces are
// separators), `[[ … ]] && cmd` (`&&` is a separator). `fi`, `done`, `esac` and `in` never introduce a
// command.
const KEYWORD_PREFIXES = new Set(["if", "while", "until", "coproc", "do", "then", "else", "elif", "!", "time", "sudo", "nohup"]);

function tokenize(src) {
  const commands = [];
  let words = [];
  let current = "";
  let inWord = false;
  const heredocs = [];
  let i = 0;

  const pushWord = () => {
    if (!inWord) return;
    words.push(current);
    current = "";
    inWord = false;
  };
  const pushCommand = () => {
    pushWord();
    if (words.length) commands.push(words);
    words = [];
  };
  const skipRedirectionTarget = () => {
    while (src[i] === " " || src[i] === "\t") i++;
    if (src[i] === "'" || src[i] === '"') {
      const quote = src[i++];
      while (i < src.length && src[i] !== quote) {
        if (src[i] === "\\" && quote === '"') i++;
        i++;
      }
      i++;
      return;
    }
    while (i < src.length && !/[\s;|&(){}<>]/.test(src[i])) i++;
  };
  const consumeHeredocBodies = () => {
    for (const heredoc of heredocs.splice(0)) {
      while (i <= src.length) {
        const eol = src.indexOf("\n", i);
        const end = eol === -1 ? src.length : eol;
        let line = src.slice(i, end);
        i = end + 1;
        if (heredoc.stripTabs) line = line.replace(/^\t+/, "");
        if (line === heredoc.delim) break;
        if (eol === -1) {
          i = src.length;
          break;
        }
      }
    }
  };

  while (i < src.length) {
    const ch = src[i];

    if (ch === " " || ch === "\t" || ch === "\r") {
      pushWord();
      i++;
      continue;
    }
    if (ch === "\n") {
      pushCommand();
      i++;
      consumeHeredocBodies();
      continue;
    }
    if (ch === ";") {
      pushCommand();
      i++;
      continue;
    }
    if (ch === "&") {
      pushCommand();
      i += src[i + 1] === "&" ? 2 : 1;
      continue;
    }
    if (ch === "|") {
      pushCommand();
      i += src[i + 1] === "|" || src[i + 1] === "&" ? 2 : 1;
      continue;
    }
    if (GROUPING.has(ch)) {
      pushWord();
      pushCommand();
      i++;
      continue;
    }
    if (ch === ">") {
      // A file-descriptor prefix (`2>`, `2>&1`) belongs to the redirection, not the command words.
      if (inWord && /^\d+$/.test(current)) {
        current = "";
        inWord = false;
      } else pushWord();
      i++;
      if (src[i] === ">") i++;
      if (src[i] === "&") {
        i++;
        while (/[0-9]/.test(src[i] ?? "")) i++;
      } else skipRedirectionTarget();
      continue;
    }
    if (ch === "<") {
      const isHeredoc = src[i + 1] === "<" && src[i + 2] !== "<";
      const isHereString = src[i + 1] === "<" && src[i + 2] === "<";
      if (isHeredoc) {
        const stripTabs = src[i + 2] === "-";
        i += stripTabs ? 3 : 2;
        while (src[i] === " " || src[i] === "\t") i++;
        let delim = "";
        while (i < src.length) {
          const c = src[i];
          if (c === " " || c === "\t" || c === "\n" || c === ";" || c === "|" || c === "&" || GROUPING.has(c)) break;
          if (c === "'") {
            i++;
            while (i < src.length && src[i] !== "'") delim += src[i++];
            i++;
            continue;
          }
          if (c === '"') {
            i++;
            while (i < src.length && src[i] !== '"') {
              if (src[i] === "\\") {
                i++;
                if (i < src.length) delim += src[i++];
              } else delim += src[i++];
            }
            i++;
            continue;
          }
          if (c === "\\") {
            i++;
            if (i < src.length) delim += src[i++];
            continue;
          }
          delim += c;
          i++;
        }
        pushWord();
        heredocs.push({ delim, stripTabs });
        continue;
      }
      if (inWord && /^\d+$/.test(current)) {
        current = "";
        inWord = false;
      } else pushWord();
      i += isHereString ? 3 : 1;
      if (src[i] === "&") {
        i++;
        while (/[0-9]/.test(src[i] ?? "")) i++;
      } else if (!isHereString) skipRedirectionTarget();
      continue;
    }
    if (ch === "'") {
      inWord = true;
      i++;
      while (i < src.length && src[i] !== "'") current += src[i++];
      i++;
      continue;
    }
    if (ch === '"') {
      inWord = true;
      i++;
      while (i < src.length && src[i] !== '"') {
        if (src[i] === "\\" && i + 1 < src.length) {
          const next = src[i + 1];
          if (next === '"' || next === "\\" || next === "$" || next === "`") {
            current += next;
            i += 2;
            continue;
          }
          current += src[i++];
          continue;
        }
        current += src[i++];
      }
      i++;
      continue;
    }
    if (ch === "\\") {
      inWord = true;
      i++;
      if (i < src.length) current += src[i++];
      continue;
    }
    if (ch === "`") {
      inWord = true;
      i++;
      while (i < src.length && src[i] !== "`") current += src[i++];
      i++;
      continue;
    }

    inWord = true;
    current += ch;
    i++;
  }

  pushCommand();
  consumeHeredocBodies();
  return commands;
}

// Drop wrappers that do not change which program runs, and make the program a basename.
function normalize(words) {
  let i = 0;
  while (i < words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i])) i++;

  while (i < words.length) {
    const program = basename(words[i]);
    if (KEYWORD_PREFIXES.has(program)) {
      i++;
      while (i < words.length && words[i].startsWith("-")) {
        const takesValue =
          (program === "sudo" && ["-u", "-g", "-p", "-C", "-h"].includes(words[i])) ||
          (program === "time" && words[i] === "-o");
        i += takesValue ? 2 : 1;
      }
      continue;
    }
    if (program === "env") {
      i++;
      while (i < words.length) {
        const word = words[i];
        if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(word)) {
          i++;
          continue;
        }
        if (word === "-u" || word === "--unset") {
          i += 2;
          continue;
        }
        if (word.startsWith("-")) {
          i++;
          continue;
        }
        break;
      }
      continue;
    }
    if (program === "command") {
      if (words[i + 1] && !words[i + 1].startsWith("-")) {
        i++;
        continue;
      }
      break;
    }
    if (program === "exec") {
      i++;
      while (i < words.length && words[i].startsWith("-")) {
        i += words[i] === "-a" ? 2 : 1;
      }
      continue;
    }
    break;
  }

  const rest = words.slice(i);
  if (rest.length) rest[0] = basename(rest[0]);
  return rest;
}

export function programOf(words) {
  return basename(words[0] ?? "");
}

// The non-flag tokens after the program: `gh -R o/r pr merge 5` → ['pr', 'merge', '5'].
export function commandPath(words) {
  const path = [];
  const args = words.slice(1);
  for (let i = 0; i < args.length; i++) {
    const word = args[i];
    if (word.startsWith("-")) {
      if (FLAGS_WITH_VALUE.has(word) && !word.includes("=")) i++;
      continue;
    }
    path.push(word);
  }
  return path;
}

export function shellCommands(src) {
  const commands = [];
  for (const raw of tokenize(src)) {
    const words = normalize(raw);
    if (!words.length) continue;
    commands.push(words);

    // `bash -c "<script>"`, `sh -lc "<script>"`: the argument is a command string too.
    if (SHELLS.has(words[0])) {
      const cIndex = words.findIndex((word, index) => index > 0 && /^-[A-Za-z]*c[A-Za-z]*$/.test(word));
      const script = cIndex > 0 ? words[cIndex + 1] : undefined;
      if (script) commands.push(...shellCommands(script));
    }
  }
  return commands;
}
