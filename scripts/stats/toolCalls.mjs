// What the tool calls of a Claude run did (#3162), from the assistant messages of its log: the
// calls by tool, by kind of `Bash` command and by folder, the calls per message, and the first edit.
// No network: `resultRecord.mjs` finds the messages, and the collector files the result.

/**
 * The kind of a `Bash` command. The rules are tried in this order and the first that matches wins,
 * so a compound command (`&&`, `;`, `|`) that both reads and writes counts as an edit, and one that
 * runs a check and then greps its output counts as a check:
 *
 * 1. `edit`: `sed -i`, `perl -i`, `cat >` or `cat <<EOF >`, `tee`, a `python3` or `node` script
 *    (heredoc or `-c`/`-e`) that writes a file.
 * 2. `check`: `jest`, `yarn test|typecheck|lint|build|format…`, `tsc`, `eslint`, `prettier`.
 * 3. `git`, 4. `gh`.
 * 5. `browser`: `agent-browser`, `practice_drag.sh`.
 * 6. `read`: `grep`, `rg`, `sed`, `cat`, `head`, `tail`, `ls`, `find`, `wc`, `jq`, `awk`, `nl`, `tree`.
 * 7. `other`: everything else, such as `yarn dev` or `sleep`.
 *
 * The body of a heredoc is text, not commands, so only the `python3` and `node` rule reads it: a PR
 * body that mentions `sed -i` is not an edit.
 */
export const BASH_KINDS = ['edit', 'check', 'git', 'gh', 'browser', 'read', 'other'];

// A command word: at the start, or after a space, `;`, `&`, `|`, `(` or a backtick; with `path`, after
// a `/` too, as `node_modules/typescript/bin/tsc`.
const word = (pattern, path = false) => new RegExp(`(?:^|[\\s;&|(\`${path ? '/' : ''}])(?:${pattern})(?=[\\s;&|)]|$)`, 'm');

const RULES = [
  [
    'edit',
    (cmd, full) =>
      /(?:^|[\s;&|(])sed\s+(?:-[a-zA-Z]+\s+)*-[a-zA-Z]*i/m.test(cmd) ||
      /(?:^|[\s;&|(])sed\s[^\n|;&]*--in-place/m.test(cmd) ||
      /(?:^|[\s;&|(])perl\s+(?:-[a-zA-Z]+\s+)*-[a-zA-Z]*i/m.test(cmd) ||
      /(?:^|[\s;&|(])cat\b[^\n|;&>]*(?<![0-9])>(?!&)/m.test(cmd) ||
      word('tee').test(cmd) ||
      (word('python3?|node').test(cmd) && /write_text|writeFileSync|writeFile\(|\.write\(|open\([^)\n]*['"][wa]\+?['"]/.test(full)),
  ],
  ['check', (cmd) => word('jest|tsc|eslint|prettier', true).test(cmd) || /\byarn\s+(?:test|typecheck|lint|build|format)/.test(cmd)],
  ['git', (cmd) => word('git').test(cmd)],
  ['gh', (cmd) => word('gh').test(cmd)],
  ['browser', (cmd) => /agent-browser|practice_drag\.sh/.test(cmd)],
  ['read', (cmd) => word('grep|rg|sed|cat|head|tail|ls|find|wc|jq|awk|nl|tree').test(cmd)],
];

/** The command with the body of each heredoc removed, its `<<EOF` line kept. */
export function withoutHeredocs(command) {
  const lines = String(command).split('\n');
  const out = [];
  let end = null;
  for (const line of lines) {
    if (end !== null) {
      if (line.trim() === end) end = null;
      continue;
    }
    out.push(line);
    const heredoc = line.match(/<<-?\s*['"]?([A-Za-z_][A-Za-z0-9_]*)['"]?/);
    if (heredoc) end = heredoc[1];
  }
  return out.join('\n');
}

/** The kind of a `Bash` command, one of `BASH_KINDS`. */
export function bashKind(command) {
  const full = String(command ?? '');
  const cmd = withoutHeredocs(full);
  for (const [kind, test] of RULES) if (test(cmd, full)) return kind;
  return 'other';
}

/** The tools that edit a file. */
const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit']);

/** Whether a call edits: an edit tool, or a `Bash` command of kind `edit`. */
export function isEditCall(call) {
  return EDIT_TOOLS.has(call.name) || (call.name === 'Bash' && bashKind(call.input?.command) === 'edit');
}

/** The checkout of a workflow run: `/home/runner/work/<repo>/<repo>/`. */
const CHECKOUT = /^\/home\/runner\/work\/[^/]+\/[^/]+(?:\/|$)/;

/**
 * The folders at the top of the repository. A word of a command that holds a `/`, such as
 * `origin/main`, `repos/<owner>` or `undo/redo`, is a path only when it starts with one of them.
 */
export const TOP_FOLDERS = new Set([
  '.claude',
  '.github',
  'championship-decks',
  'changelog',
  'data',
  'docs',
  'public',
  'scripts',
  'src',
  'stats',
]);

/**
 * The folder a path counts under, or null for a path outside the repository or in a folder that git
 * does not track, such as `node_modules`. A path under `src/`
 * keeps two levels below `src/` (`src/app/decks`, `src/lib/cards`), any other two levels
 * (`docs/rulebook`, `scripts/stats`). A file in a shallower folder counts under that folder
 * (`src/lib/effectSteps.ts` → `src/lib`), and a file at the top under its own name (`AGENTS.md`).
 * A glob stops the path at its first segment with `*`, `?`, `{` or `[`.
 */
export function folderOf(rawPath) {
  let p = String(rawPath ?? '').trim();
  if (p.startsWith('/')) {
    const checkout = p.match(CHECKOUT);
    if (!checkout) return null;
    p = p.slice(checkout[0].length);
  }
  p = p.replace(/^\.\//, '').replace(/:\d+.*$/, '');
  const trailingSlash = p.endsWith('/');
  let segments = p.split('/').filter((s) => s !== '' && s !== '.');
  if (segments.length === 0 || segments.includes('..')) return null;
  const glob = segments.findIndex((s) => /[*?{[]/.test(s));
  let dirs;
  if (glob >= 0) dirs = segments.slice(0, glob);
  else if (!trailingSlash && /^[^.].*\.[A-Za-z0-9]+$|^\..+\.[A-Za-z0-9]+$/.test(segments[segments.length - 1])) {
    if (segments.length === 1) return segments[0];
    dirs = segments.slice(0, -1);
  } else dirs = segments;
  if (dirs.length === 0 || !TOP_FOLDERS.has(dirs[0])) return null;
  return dirs.slice(0, dirs[0] === 'src' ? 3 : 2).join('/');
}

/** The keys of a tool's input that name a path. */
const PATH_KEYS = ['file_path', 'path', 'notebook_path'];

/**
 * The tokens of a command that name a path in the repository: an absolute path, a path with a `/`,
 * or a top-level file such as `AGENTS.md`, `package.json` or `jest.config.ts`. A bare name such as
 * `GameMenu.tsx` is a `find -name` or a pattern more often than a top-level file, so it does not
 * count. A quoted string with a space, such as a `sed` expression or a `grep` pattern, is text, so
 * its tokens do not count either.
 */
function pathTokens(command) {
  const tokens = withoutHeredocs(command)
    .replace(/"(?:[^"\\\n]|\\.)*\s(?:[^"\\\n]|\\.)*"|'[^'\n]*\s[^'\n]*'/g, ' ')
    .split(/[\s;&|()<>=`]+/)
    .map((t) => t.replace(/^['"]+|['"]+$/g, '').replace(/[,]+$/, ''));
  return tokens.filter(
    (t) =>
      t !== '' &&
      !t.startsWith('-') &&
      !t.includes('://') &&
      !t.includes('$') &&
      (/^\/home\/runner\/work\//.test(t) ||
        /^(?:\.\/)?[A-Za-z0-9_.@-]+\/[A-Za-z0-9_.@*?{}[\],/-]*$/.test(t) ||
        /^[A-Z][A-Z0-9_-]*\.md$|^[a-z-]+\.(?:json|lock)$|^[a-z]+\.config\.[cm]?[jt]s$/.test(t)),
  );
}

/** The distinct folders a call names, sorted. */
export function callFolders(call) {
  const input = call.input ?? {};
  const paths = PATH_KEYS.map((key) => input[key]).filter((v) => typeof v === 'string');
  if (call.name === 'Bash' && typeof input.command === 'string') paths.push(...pathTokens(input.command));
  const folders = new Set();
  for (const p of paths) {
    const folder = folderOf(p);
    if (folder) folders.add(folder);
  }
  return [...folders].sort();
}

/** The share of a run's calls a folder needs to keep its own key; the rest sum under `other`. */
export const FOLDER_MIN_SHARE = 0.01;

const sortedKeys = (counts) => Object.fromEntries(Object.keys(counts).sort().map((key) => [key, counts[key]]));
const add = (counts, key, n = 1) => {
  counts[key] = (counts[key] ?? 0) + n;
};

/**
 * The `tool_calls` of a run from its main-thread assistant messages, in log order, or undefined
 * when there is none. Each `tool_use` item of a message's `content` is one call. The log prints one
 * message as several records with one `message.id`, a content block each, so `per_message` groups
 * the calls by that id: it counts the messages by the calls they hold, a message with none left out. A call counts once
 * under each distinct folder it names. `first_edit` is the 1-based index of the first call that
 * edits (`isEditCall`), null for a run with none. Every map has its keys sorted, so a second run of
 * the collector writes the same bytes.
 */
export function toolCallsFromMessages(messages) {
  if (!messages || messages.length === 0) return undefined;
  const byTool = {};
  const callsOfMessage = new Map();
  const bashKinds = {};
  const folderCounts = {};
  let total = 0;
  let firstEdit = null;
  for (const message of messages) {
    const content = Array.isArray(message?.message?.content) ? message.message.content : [];
    const calls = content.filter((item) => item && item.type === 'tool_use' && typeof item.name === 'string');
    if (calls.length > 0) {
      const id = message.message.id ?? message;
      callsOfMessage.set(id, (callsOfMessage.get(id) ?? 0) + calls.length);
    }
    for (const call of calls) {
      total++;
      add(byTool, call.name);
      if (call.name === 'Bash') add(bashKinds, bashKind(call.input?.command));
      for (const folder of callFolders(call)) add(folderCounts, folder);
      if (firstEdit === null && isEditCall(call)) firstEdit = total;
    }
  }
  const perMessage = {};
  for (const n of callsOfMessage.values()) add(perMessage, String(n));
  const folders = {};
  for (const [folder, n] of Object.entries(folderCounts)) {
    if (n >= FOLDER_MIN_SHARE * total) add(folders, folder, n);
    else add(folders, 'other', n);
  }
  return {
    total,
    by_tool: sortedKeys(byTool),
    per_message: sortedKeys(perMessage),
    bash_kinds: sortedKeys(bashKinds),
    folders: sortedKeys(folders),
    first_edit: firstEdit,
  };
}
