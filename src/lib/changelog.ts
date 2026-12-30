import { readdirSync, readFileSync } from 'fs';
import path from 'path';

// The changelog of Webula (#1853, #3163). Each entry is a small Markdown file in the top-level
// `changelog/` folder, so two open pull requests never conflict on it: a pull request writes
// `changelog/<issue>.md`, and the backfill wrote one `changelog/<YYYY>-W<ww>.md` per week.
// `docs/changelog.md` holds the format and the rule for each pull request. A file is:
//
//   # 2026-12-30
//
//   - Practice table: a line for players (#3163)
//   - Deck builder: a line from before the pull requests (a1b2c3d)
//
// The parser is strict: a file it cannot read throws with its name, and the test over the folder
// fails. `/about` calls `readChangelog` at build time, so nothing reads the folder at run time.

export const CHANGELOG_DIR = path.join(process.cwd(), 'changelog');
export const REPO_URL = 'https://github.com/iftheshoefritz/webula';

/** A pull request or issue number (GitHub redirects an issue URL of a PR number to the PR), or a commit. */
export type ChangelogRef = { kind: 'number'; number: number } | { kind: 'commit'; sha: string };

export type ChangelogEntry = {
  file: string;
  date: string;
  area: string;
  text: string;
  refs: ChangelogRef[];
};

/** The entries of one ISO week, headed by its Monday. */
export type ChangelogWeek = { monday: string; entries: ChangelogEntry[] };

const DATE_LINE = /^# (\d{4}-\d{2}-\d{2})$/;
const BULLET = /^- ([A-Z][^:]*): (\S.*?) \(((?:#\d+|[0-9a-f]{7,40})(?:, (?:#\d+|[0-9a-f]{7,40}))*)\)$/;

function isRealDate(date: string): boolean {
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

export function parseChangelogFile(file: string, content: string): ChangelogEntry[] {
  const fail = (why: string): never => {
    throw new Error(`changelog/${file}: ${why}. See docs/changelog.md for the format.`);
  };
  const lines = content.split('\n').map((line) => line.trimEnd());
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  const dateMatch = DATE_LINE.exec(lines[0] ?? '');
  if (!dateMatch || !isRealDate(dateMatch[1])) fail('the first line is not "# YYYY-MM-DD"');
  const date = dateMatch![1];
  if (lines[1] !== '') fail('line 2 is not blank');
  const bullets = lines.slice(2);
  if (bullets.length === 0) fail('it holds no entry');
  return bullets.map((line, i) => {
    const m = BULLET.exec(line);
    if (!m) return fail(`line ${i + 3} is not "- <Area>: <line for players> (#<n>)"`);
    const refs: ChangelogRef[] = m[3]
      .split(', ')
      .map((ref) => (ref.startsWith('#') ? { kind: 'number', number: Number(ref.slice(1)) } : { kind: 'commit', sha: ref }));
    return { file, date, area: m[1], text: m[2], refs };
  });
}

export function refUrl(ref: ChangelogRef): string {
  return ref.kind === 'number' ? `${REPO_URL}/issues/${ref.number}` : `${REPO_URL}/commit/${ref.sha}`;
}

export function refLabel(ref: ChangelogRef): string {
  return ref.kind === 'number' ? `#${ref.number}` : ref.sha.slice(0, 7);
}

/** The Monday of the ISO week of a `YYYY-MM-DD` date. `scripts/changelog/backfill.mjs` keeps a copy. */
export function mondayOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const sinceMonday = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - sinceMonday);
  return d.toISOString().slice(0, 10);
}

/**
 * Groups the entries by ISO week, newest week first. In a week the newest date comes first, then
 * the files in name order and the bullets in file order, so the page is the same on every build.
 */
export function groupByWeek(entries: ChangelogEntry[]): ChangelogWeek[] {
  const sorted = entries
    .map((entry, i) => ({ entry, i }))
    .sort((a, b) => {
      if (a.entry.date !== b.entry.date) return a.entry.date < b.entry.date ? 1 : -1;
      if (a.entry.file !== b.entry.file) return a.entry.file < b.entry.file ? -1 : 1;
      return a.i - b.i;
    })
    .map(({ entry }) => entry);
  const weeks: ChangelogWeek[] = [];
  for (const entry of sorted) {
    const monday = mondayOf(entry.date);
    const last = weeks[weeks.length - 1];
    if (last && last.monday === monday) last.entries.push(entry);
    else weeks.push({ monday, entries: [entry] });
  }
  return weeks;
}

/** Every entry of the folder, parsed. Throws on the first file it cannot read. */
export function readChangelogEntries(dir: string = CHANGELOG_DIR): ChangelogEntry[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .flatMap((name) => parseChangelogFile(name, readFileSync(path.join(dir, name), 'utf8')));
}

export function readChangelog(dir: string = CHANGELOG_DIR): ChangelogWeek[] {
  return groupByWeek(readChangelogEntries(dir));
}

/**
 * The names of a Championship deck its owner has not cleared (`authorizedUse: false` in
 * `championship-decks/index.json`) that an entry contains. No entry may name one.
 */
export function unauthorizedDeckNames(
  entry: ChangelogEntry,
  decks: { deckName: string; player: string; authorizedUse: boolean }[],
): string[] {
  const text = `${entry.area}: ${entry.text}`.toLowerCase();
  return decks
    .filter((deck) => !deck.authorizedUse)
    .flatMap((deck) => [deck.deckName, deck.player])
    .filter((name) => name.trim() !== '' && text.includes(name.toLowerCase()));
}
