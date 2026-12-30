// Writes a worksheet for each week of the history that `changelog/` does not cover yet (#3163).
//
//   node scripts/changelog_backfill.mjs [--since 2023-03-27] [--until 2026-12-31] [--out changelog-worksheets] [--repo iftheshoefritz/webula]
//
// It lists the merged pull requests with `gh api` (REST, `per_page=100&page=N`), and the commits
// before the first pull request (2026-03-01) with `git log`. It writes `<out>/<YYYY>-W<ww>.json`
// for each week with no file in `changelog/`, and never touches a week that has one, nor any file
// of `changelog/`: a run of Claude reads each worksheet and writes the week's file. The output is
// sorted, so a second run writes the same bytes. `<out>` is ignored by git.
//
// The checkout of an Actions run is shallow: run `git fetch --unshallow` first, or the script
// stops, since it would find no commit before 2026-03. `docs/changelog.md` describes the rest.

import { execFileSync } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { changelogFileDate, commitItem, mondayOf, prItem, worksheets } from './changelog/backfill.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FIRST_PR_DATE = '2026-03-01';

function parseArgs(argv) {
  const args = {
    since: '2023-03-27',
    until: new Date().toISOString().slice(0, 10),
    out: path.join(ROOT, 'changelog-worksheets'),
    repo: process.env.GITHUB_REPOSITORY || 'iftheshoefritz/webula',
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (['--since', '--until', '--out', '--repo'].includes(flag)) args[flag.slice(2)] = argv[++i];
    else throw new Error(`unknown argument ${flag}`);
  }
  const date = /^\d{4}-\d{2}-\d{2}$/;
  if (!date.test(args.since) || !date.test(args.until) || args.until < args.since)
    throw new Error('usage: changelog_backfill.mjs [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--out DIR] [--repo owner/name]');
  args.out = path.resolve(args.out);
  return args;
}

const within = (args, date) => date >= args.since && date <= args.until;

function mergedPrs(args) {
  const items = [];
  for (let page = 1; ; page++) {
    const out = execFileSync('gh', ['api', `repos/${args.repo}/pulls?state=closed&sort=created&direction=desc&per_page=100&page=${page}`], {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
    });
    const prs = JSON.parse(out);
    for (const pr of prs) {
      const item = prItem(pr);
      if (item && within(args, item.date)) items.push(item);
    }
    process.stderr.write(`page ${page}: ${prs.length} pull requests\n`);
    // Sorted by creation, newest first: a page created wholly before `--since` ends the list,
    // since a pull request merges after it is created.
    if (prs.length < 100 || prs.every((pr) => pr.created_at.slice(0, 10) < args.since)) break;
  }
  return items;
}

function earlyCommits(args) {
  if (args.since >= FIRST_PR_DATE) return [];
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true')
    throw new Error('the checkout is shallow: run `git fetch --unshallow` first, or pass --since 2026-03-01 or later');
  return git('log', '--no-merges', '--format=%H%x09%aI%x09%s', `--before=${FIRST_PR_DATE}T00:00:00Z`, 'HEAD')
    .split('\n')
    .filter(Boolean)
    .map(commitItem)
    .filter((item) => within(args, item.date));
}

async function coveredMondays() {
  const dir = path.join(ROOT, 'changelog');
  const mondays = [];
  for (const name of (await readdir(dir)).filter((n) => n.endsWith('.md'))) {
    const date = changelogFileDate(await readFile(path.join(dir, name), 'utf8'));
    if (!date) throw new Error(`changelog/${name} has no first line "# YYYY-MM-DD"`);
    mondays.push(mondayOf(date));
  }
  return mondays;
}

const args = parseArgs(process.argv.slice(2));
const sheets = worksheets([...earlyCommits(args), ...mergedPrs(args)], await coveredMondays());
await mkdir(args.out, { recursive: true });
for (const sheet of sheets) {
  const file = path.join(args.out, `${sheet.week}.json`);
  await writeFile(file, JSON.stringify(sheet, null, 2) + '\n');
  process.stderr.write(`${path.relative(ROOT, file)}: ${sheet.items.length} items\n`);
}
process.stderr.write(`${sheets.length} worksheets\n`);
