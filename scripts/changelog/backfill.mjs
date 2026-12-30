// The pure part of `scripts/changelog_backfill.mjs` (#3163): it uses no network and no git, so Jest
// drives it with fixtures. `docs/changelog.md` describes the backfill.

// The area prefixes of a pull request title that no player sees. The rewrite drops the rest of
// what is not for players by reading the titles of the worksheet.
export const SKIPPED_AREAS = [
  'agents.md',
  'browser checks',
  'ci',
  'docs',
  'format',
  'practice_drag.sh',
  'skills',
  'stats',
  'tests',
  'tooling',
  'visual check prompt',
  'workflow',
  'workflows',
];

/** The area prefix of a title `<Area>: <summary>`, or null. */
export function areaOf(title) {
  const m = /^([^:]{1,40}):\s/.exec(title);
  return m ? m[1].trim() : null;
}

export function isUserFacing(title) {
  const area = areaOf(title);
  return !(area && SKIPPED_AREAS.includes(area.toLowerCase()));
}

/** The Monday of the ISO week of a `YYYY-MM-DD` date. A copy of `mondayOf` in `src/lib/changelog.ts`. */
export function mondayOf(date) {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** The ISO week `YYYY-Www` of a date: the year of its Thursday, and the week that holds that Thursday. */
export function isoWeek(date) {
  const thursday = new Date(`${mondayOf(date)}T00:00:00Z`);
  thursday.setUTCDate(thursday.getUTCDate() + 3);
  const year = thursday.getUTCFullYear();
  const jan1 = Date.UTC(year, 0, 1);
  const week = Math.floor((thursday.getTime() - jan1) / (7 * 24 * 3600 * 1000)) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** The date of the first line `# YYYY-MM-DD` of a changelog file, or null. */
export function changelogFileDate(content) {
  const m = /^# (\d{4}-\d{2}-\d{2})\s*$/m.exec(content.split('\n')[0] ?? '');
  return m ? m[1] : null;
}

/** The issue numbers a pull request body closes (`Closes #n`, `Fixes #n`, `Resolves #n`), sorted. */
export function closedIssues(body) {
  const numbers = new Set();
  for (const m of (body ?? '').matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi)) numbers.add(Number(m[1]));
  return [...numbers].sort((a, b) => a - b);
}

/** A REST pull request object to the line of a worksheet, or null when it is not merged. */
export function prItem(pr) {
  if (!pr.merged_at) return null;
  return { kind: 'pr', number: pr.number, date: pr.merged_at.slice(0, 10), title: pr.title, closes: closedIssues(pr.body) };
}

/** A line `<sha>\t<ISO date>\t<subject>` of `git log` to the line of a worksheet. */
export function commitItem(line) {
  const [sha, date, ...subject] = line.split('\t');
  return { kind: 'commit', sha: sha.slice(0, 7), date: date.slice(0, 10), title: subject.join('\t') };
}

function compareItems(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const ka = a.kind === 'pr' ? String(a.number).padStart(8, '0') : a.sha;
  const kb = b.kind === 'pr' ? String(b.number).padStart(8, '0') : b.sha;
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

/**
 * The worksheets of the weeks no changelog file covers: `{ week, monday, items }`, the weeks in
 * order and the items sorted, so a second run writes the same bytes. `coveredMondays` holds the
 * Monday of every file of `changelog/`. The items not for players are left out.
 */
export function worksheets(items, coveredMondays) {
  const covered = new Set(coveredMondays);
  const byMonday = new Map();
  for (const item of items) {
    if (!isUserFacing(item.title)) continue;
    const monday = mondayOf(item.date);
    if (covered.has(monday)) continue;
    if (!byMonday.has(monday)) byMonday.set(monday, []);
    byMonday.get(monday).push(item);
  }
  return [...byMonday.keys()].sort().map((monday) => ({ week: isoWeek(monday), monday, items: byMonday.get(monday).sort(compareItems) }));
}
