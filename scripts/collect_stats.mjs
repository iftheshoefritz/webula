// Collects the stats of a repository's agent runs, CI runs and issues into `stats/` (#1431).
//
//   GH_TOKEN=… node scripts/collect_stats.mjs --since 2026-10-28 [--until 2026-10-31] [--repo iftheshoefritz/webula]
//
// It writes three kinds of JSON Lines file, one per month, and merges each with the lines the file
// holds already, so a second run over the same window changes nothing:
//
//   stats/runs/<YYYY-MM>.jsonl    every completed workflow run created in the window, not skipped
//   stats/issues/<YYYY-MM>.jsonl  one snapshot of the issue counts for today's UTC date
//   stats/items/<YYYY-MM>.jsonl   every issue and PR closed in the window
//
// `--since` and `--until` are UTC dates, both inclusive; `--until` defaults to today. The token
// comes from GH_TOKEN, GITHUB_TOKEN, or `gh auth token`. The repository comes from `--repo`,
// GITHUB_REPOSITORY, or the default. A run already in its month file is skipped, and so is an item:
// a run that is complete does not change, and the skip saves the rate limit of a backfill.
//
// The parsing, the counting and the merge live in `scripts/stats/*.mjs`, which use no network, so
// Jest drives them from fixtures.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DAY_MS, days, monthWindows, rateLimitWait } from './stats/backfill.mjs';
import { countIssues } from './stats/issueStatus.mjs';
import { closedWithin, itemRecord } from './stats/items.mjs';
import { KINDS, groupByMonth, mergeLines, monthOf, parseLines } from './stats/records.mjs';
import {
  claudeFromLog,
  needsCacheTokens,
  needsSessionTotals,
  needsToolCalls,
  targetFromLog,
  withoutSessionTotals,
} from './stats/resultRecord.mjs';
import { needsPrLookup, prForRun } from './stats/runPr.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const STATS = path.join(ROOT, 'stats');
const API = process.env.GITHUB_API_URL || 'https://api.github.com';

function parseArgs(argv) {
  const args = { repo: process.env.GITHUB_REPOSITORY || 'iftheshoefritz/webula' };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--since' || flag === '--until' || flag === '--repo') args[flag.slice(2)] = argv[++i];
    else throw new Error(`unknown argument ${flag}`);
  }
  const date = /^\d{4}-\d{2}-\d{2}$/;
  if (!args.since || !date.test(args.since))
    throw new Error('usage: collect_stats.mjs --since YYYY-MM-DD [--until YYYY-MM-DD] [--repo owner/name]');
  args.until ??= new Date().toISOString().slice(0, 10);
  if (!date.test(args.until) || args.until < args.since) throw new Error(`bad --until ${args.until}`);
  return args;
}

function token() {
  const fromEnv = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (fromEnv) return fromEnv;
  return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
}

let TOKEN = '';
const requests = { rest: 0, graphql: 0 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MAX_SERVER_ERROR_TRIES = 4;

async function rest(pathAndQuery, { allow = [] } = {}) {
  for (let attempt = 1; ; attempt++) {
    requests.rest++;
    let res;
    try {
      res = await fetch(`${API}/${pathAndQuery}`, {
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });
    } catch (error) {
      // A dropped connection throws, as undici's "terminated" does. Try again as on a 5xx.
      if (attempt >= MAX_SERVER_ERROR_TRIES) throw error;
      console.log(`  GET ${pathAndQuery}: ${error.message}, try ${attempt + 1} of ${MAX_SERVER_ERROR_TRIES}`);
      await sleep(5000 * attempt);
      continue;
    }
    if (allow.includes(res.status)) return { status: res.status, res };
    const wait = rateLimitWait(res.status, res.headers);
    if (wait > 0) {
      console.log(`  rate limited: waiting ${Math.ceil(wait / 60_000)} min, until ${new Date(Date.now() + wait).toISOString()}`);
      await sleep(wait);
      continue;
    }
    if (res.status >= 500 && attempt < MAX_SERVER_ERROR_TRIES) {
      console.log(`  GET ${pathAndQuery}: ${res.status}, try ${attempt + 1} of ${MAX_SERVER_ERROR_TRIES}`);
      await sleep(5000 * attempt);
      continue;
    }
    if (!res.ok) throw new Error(`GET ${pathAndQuery}: ${res.status} ${await res.text()}`);
    return { status: res.status, res };
  }
}

async function restJson(pathAndQuery) {
  for (let tries = 1; ; tries++) {
    try {
      return await (await rest(pathAndQuery)).res.json();
    } catch (error) {
      // A connection dropped while the body downloads throws ("terminated"): try again.
      if (tries >= MAX_SERVER_ERROR_TRIES || error.message.startsWith('GET ')) throw error;
      console.log(`  GET ${pathAndQuery}: ${error.message}, try ${tries + 1} of ${MAX_SERVER_ERROR_TRIES}`);
      await sleep(5000 * tries);
    }
  }
}

async function graphql(query, variables) {
  requests.graphql++;
  const res = await fetch(`${API}/graphql`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(`GraphQL: ${res.status} ${JSON.stringify(body.errors ?? body)}`);
  return body.data;
}

/** Every node of a connection that `pick(data)` returns, page by page. */
async function graphqlAll(query, variables, pick) {
  const nodes = [];
  let after = null;
  for (;;) {
    const connection = pick(await graphql(query, { ...variables, after }));
    nodes.push(...connection.nodes);
    if (!connection.pageInfo.hasNextPage) return nodes;
    after = connection.pageInfo.endCursor;
  }
}

function monthsOf(since, until) {
  return [...new Set(days(since, until).map(monthOf))];
}

function filePath(kind, month) {
  return path.join(STATS, kind, `${month}.jsonl`);
}

async function readMonth(kind, month) {
  const file = filePath(kind, month);
  return existsSync(file) ? readFile(file, 'utf8') : '';
}

/** The records already filed for the months of the window, by key, without those the kind drops. */
async function existingRecords(kind, since, until) {
  const records = new Map();
  for (const month of monthsOf(since, until)) {
    for (const record of parseLines(await readMonth(kind, month))) {
      if (!KINDS[kind].drop?.(record)) records.set(KINDS[kind].key(record), record);
    }
  }
  return records;
}

async function writeRecords(kind, records) {
  await mkdir(path.join(STATS, kind), { recursive: true });
  const groups = groupByMonth(kind, records);
  for (const month of Object.keys(groups).sort()) {
    await writeFile(filePath(kind, month), mergeLines(kind, await readMonth(kind, month), groups[month]));
    console.log(`  wrote stats/${kind}/${month}.jsonl (${groups[month].length} new or updated)`);
  }
}

/** The text of the top-level `*.txt` files of a run attempt's log zip, or null when the log is gone. */
// The zip of a run's log, or null when GitHub has none. A connection dropped while the body
// downloads throws ("terminated"), so the request and the read are tried again together; after the
// last try only this log is given up, and the run is filed with no `claude` field.
async function runLogBytes(repo, runId, attempt) {
  const logPath = `repos/${repo}/actions/runs/${runId}/attempts/${attempt}/logs`;
  for (let tries = 1; ; tries++) {
    try {
      const { status, res } = await rest(logPath, { allow: [404, 410] });
      if (status === 404 || status === 410) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch (error) {
      if (tries >= MAX_SERVER_ERROR_TRIES) {
        console.log(`  GET ${logPath}: ${error.message}, no log after ${tries} tries`);
        return null;
      }
      console.log(`  GET ${logPath}: ${error.message}, try ${tries + 1} of ${MAX_SERVER_ERROR_TRIES}`);
      await sleep(5000 * tries);
    }
  }
}

async function runLog(repo, runId, attempt) {
  const bytes = await runLogBytes(repo, runId, attempt);
  if (bytes === null) return null;
  const dir = await mkdtemp(path.join(tmpdir(), 'collect-stats-'));
  try {
    const zip = path.join(dir, 'logs.zip');
    // A run that never started a job, such as a startup failure, has an empty zip.
    if (bytes.length <= 22) return null;
    await writeFile(zip, bytes);
    execFileSync('unzip', ['-q', '-o', zip, '-d', path.join(dir, 'logs')]);
    // The top-level files hold the complete log of one job each. The per-step files in the
    // subdirectories repeat the same lines.
    const entries = await readdir(path.join(dir, 'logs'), { withFileTypes: true });
    const files = entries
      .filter((e) => e.isFile() && e.name.endsWith('.txt'))
      .map((e) => e.name)
      .sort();
    const texts = [];
    for (const name of files) texts.push(await readFile(path.join(dir, 'logs', name), 'utf8'));
    return texts.join('\n');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * GitHub keeps a run's log for 90 days, the repository's setting and the most it allows, and
 * answers 404 or 410 after that. An older run is filed with no `claude` field and no log request.
 */
const LOG_RETENTION_DAYS = 90;

function logExpired(run) {
  return Date.now() - Date.parse(run.created_at) > LOG_RETENTION_DAYS * DAY_MS;
}

const MAX_LISTED_RUNS = 1000;

/**
 * Every run created from `from` to `to`, two times in ms, both inclusive. The list stops at 1,000
 * rows whatever `total_count` says, so a busier range is split in two.
 */
async function listRuns(repo, from, to) {
  const iso = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const range = `${iso(from)}..${iso(to)}`;
  const runs = [];
  for (let page = 1; ; page++) {
    const body = await restJson(`repos/${repo}/actions/runs?created=${encodeURIComponent(range)}&per_page=100&page=${page}`);
    if (page === 1 && body.total_count > MAX_LISTED_RUNS && to - from > 1000) {
      const mid = from + Math.floor((to - from) / 2000) * 1000;
      return [...(await listRuns(repo, from, mid)), ...(await listRuns(repo, mid + 1000, to))];
    }
    runs.push(...body.workflow_runs);
    if (body.workflow_runs.length < 100 || runs.length >= MAX_LISTED_RUNS) return runs;
  }
}

const pullsByBranch = new Map();

/** The PRs, open or closed, whose head is the branch, one REST list per branch and run. */
async function pullsOfBranch(repo, branch) {
  if (!pullsByBranch.has(branch)) {
    const owner = repo.split('/')[0];
    const pulls = await restJson(`repos/${repo}/pulls?head=${encodeURIComponent(`${owner}:${branch}`)}&state=all&per_page=100`);
    pullsByBranch.set(
      branch,
      pulls.map((pull) => ({ number: pull.number, created_at: pull.created_at, closed_at: pull.closed_at })),
    );
  }
  return pullsByBranch.get(branch);
}

async function collectRuns(repo, since, until) {
  console.log(`runs ${since}..${until}`);
  const known = await existingRecords('runs', since, until);
  for (const day of days(since, until)) {
    // Each day is written as soon as it is fetched, so a backfill that stops keeps the days it
    // finished, and a second run starts where the first stopped.
    const records = [];
    const start = Date.parse(`${day}T00:00:00Z`);
    const runs = await listRuns(repo, start, start + DAY_MS - 1000);
    let skipped = 0;
    let incomplete = 0;
    let filed = 0;
    let withClaude = 0;
    let numbered = 0;
    let recached = 0;
    let resummed = 0;
    let retooled = 0;
    let nulled = 0;
    for (const run of runs) {
      if (run.conclusion === 'skipped') {
        skipped++;
        continue;
      }
      if (run.status !== 'completed') {
        incomplete++;
        continue;
      }
      const filedRecord = known.get(`${repo}\t${run.id}\t${run.run_attempt}`);
      if (filedRecord) {
        filed++;
        let revisited = filedRecord;
        // A run filed before #2122 with no PR number gets it from its branch.
        if (needsPrLookup(filedRecord)) {
          const number = prForRun(await pullsOfBranch(repo, filedRecord.head_branch), filedRecord.created_at);
          if (number !== null) {
            revisited = { ...revisited, number };
            numbered++;
          }
        }
        // A run filed before #2116 with no cache tokens, before #2385 with the turns of its last
        // follow-up, or before #3162 with no tool calls, gets its `claude` field again from its log,
        // while GitHub keeps it.
        const recache = needsCacheTokens(filedRecord);
        const resum = needsSessionTotals(filedRecord);
        const retool = needsToolCalls(filedRecord);
        if ((recache || resum || retool) && !logExpired(filedRecord)) {
          const log = await runLog(repo, run.id, run.run_attempt);
          const claude = log === null ? undefined : claudeFromLog(log);
          if (claude) {
            revisited = { ...revisited, claude };
            if (recache) recached++;
            if (resum) resummed++;
            if (retool && claude.tool_calls) retooled++;
          }
        } else if (resum) {
          revisited = withoutSessionTotals(revisited);
          nulled++;
        }
        if (revisited !== filedRecord) records.push(revisited);
        continue;
      }
      const jobsBody = await restJson(`repos/${repo}/actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`);
      const jobs = jobsBody.jobs.map((job) => ({
        name: job.name,
        conclusion: job.conclusion,
        started_at: job.started_at,
        completed_at: job.completed_at,
      }));
      const log = logExpired(run) ? null : await runLog(repo, run.id, run.run_attempt);
      const claude = log === null ? undefined : claudeFromLog(log);
      if (claude) withClaude++;
      let number = run.pull_requests?.[0]?.number ?? null;
      if (number === null && log !== null && (run.event === 'issues' || run.event === 'issue_comment')) {
        number = targetFromLog(log);
      }
      if (number === null && needsPrLookup({ number, event: run.event, head_branch: run.head_branch })) {
        number = prForRun(await pullsOfBranch(repo, run.head_branch), run.created_at);
      }
      const completedAt =
        jobs
          .map((job) => job.completed_at)
          .filter(Boolean)
          .sort()
          .pop() ?? run.updated_at;
      const record = {
        repository: repo,
        workflow: run.name,
        run_id: run.id,
        run_attempt: run.run_attempt,
        event: run.event,
        head_branch: run.head_branch,
        head_sha: run.head_sha,
        number,
        conclusion: run.conclusion,
        created_at: run.created_at,
        started_at: run.run_started_at,
        completed_at: completedAt,
        jobs,
      };
      if (claude) record.claude = claude;
      records.push(record);
    }
    console.log(
      `  ${day}: ${runs.length} listed, ${skipped} skipped, ${incomplete} not complete, ` +
        `${filed} already filed (${numbered} given a PR number, ${recached} given cache tokens, ` +
        `${resummed} given session totals, ${retooled} given tool calls, ${nulled} given null turns), ` +
        `${runs.length - skipped - incomplete - filed} fetched (${withClaude} with a result record)`,
    );
    if (records.length > 0) await writeRecords('runs', records);
  }
}

const OPEN_ISSUES = `query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    issues(states: OPEN, first: 50, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        labels(first: 50) { nodes { name } }
        timelineItems(itemTypes: [LABELED_EVENT], last: 100) {
          nodes { ... on LabeledEvent { createdAt label { name } } }
        }
        closedByPullRequestsReferences(first: 10, includeClosedPrs: false) { nodes { state } }
      }
    }
  }
}`;

const CLOSED_ISSUES = `query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    issues(states: CLOSED, first: 100, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes { stateReason }
    }
  }
}`;

const OPEN_PRS = `query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: OPEN, first: 100, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes { isDraft }
    }
  }
}`;

async function collectSnapshot(repo) {
  const [owner, name] = repo.split('/');
  const date = new Date().toISOString().slice(0, 10);
  console.log(`issue counts for ${date}`);
  const open = await graphqlAll(OPEN_ISSUES, { owner, name }, (d) => d.repository.issues);
  const closed = await graphqlAll(CLOSED_ISSUES, { owner, name }, (d) => d.repository.issues);
  const prs = await graphqlAll(OPEN_PRS, { owner, name }, (d) => d.repository.pullRequests);
  const openIssues = open.map((issue) => ({
    labels: issue.labels.nodes.map((label) => label.name),
    labelEvents: issue.timelineItems.nodes
      .filter((event) => event.label)
      .map((event) => ({ label: event.label.name, createdAt: event.createdAt })),
    hasOpenPr: issue.closedByPullRequestsReferences.nodes.some((pr) => pr.state === 'OPEN'),
  }));
  const record = {
    repository: repo,
    date,
    counts: countIssues(openIssues, closed),
    open_prs: { draft: prs.filter((pr) => pr.isDraft).length, ready: prs.filter((pr) => !pr.isDraft).length },
  };
  console.log(`  ${open.length} open issues, ${closed.length} closed issues, ${prs.length} open PRs`);
  await writeRecords('issues', [record]);
}

const PR_FIELDS = `
  __typename number createdAt closedAt mergedAt updatedAt headRefName
  timelineItems(itemTypes: [LABELED_EVENT], first: 1) { nodes { ... on LabeledEvent { createdAt } } }`;

// The search returns nodes of both types, so it spreads a fragment on each. A connection of PRs
// takes only the PR fields: a fragment on Issue inside it is a GraphQL error.
const ITEM_FIELDS = `
  __typename
  ... on Issue {
    number createdAt closedAt stateReason
    timelineItems(itemTypes: [LABELED_EVENT], first: 1) { nodes { ... on LabeledEvent { createdAt } } }
    closedByPullRequestsReferences(first: 20, includeClosedPrs: true) { nodes { createdAt } }
  }
  ... on PullRequest {${PR_FIELDS}
  }`;

const CLOSED_ISSUES_SEARCH = `query($q: String!, $after: String) {
  search(query: $q, type: ISSUE, first: 50, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes { ${ITEM_FIELDS} }
  }
}`;

// The PRs come from the repository's list, not from the search: from 2026-11-20 the search `is:pr`
// returned issues and no PR (#2122).
const CLOSED_PRS = `query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: [CLOSED, MERGED], first: 50, after: $after, orderBy: { field: UPDATED_AT, direction: DESC }) {
      pageInfo { hasNextPage endCursor }
      nodes { ${PR_FIELDS} }
    }
  }
}`;

/**
 * Every PR that closed from `since` on. The list runs from the latest update back, and a PR's last
 * update is never before its close, so it stops at the first PR last updated before `since`.
 */
async function closedPrsSince(repo, since) {
  const [owner, name] = repo.split('/');
  const start = `${since}T00:00:00Z`;
  const nodes = [];
  let after = null;
  for (;;) {
    const connection = (await graphql(CLOSED_PRS, { owner, name, after })).repository.pullRequests;
    const fresh = connection.nodes.filter((node) => node.updatedAt >= start);
    nodes.push(...fresh);
    if (!connection.pageInfo.hasNextPage || fresh.length < connection.nodes.length) return nodes;
    after = connection.pageInfo.endCursor;
  }
}

/** The CI runs of a PR's branch up to the time it closed: every push starts one with the event `push`. */
async function ciRuns(repo, branch, closedAt) {
  const runs = [];
  for (let page = 1; ; page++) {
    const body = await restJson(
      `repos/${repo}/actions/workflows/ci.yml/runs?branch=${encodeURIComponent(branch)}&per_page=100&page=${page}`,
    );
    runs.push(...body.workflow_runs);
    if (body.workflow_runs.length < 100) break;
  }
  const before = runs.filter((run) => run.created_at <= closedAt);
  return { pushes: before.filter((run) => run.event === 'push').length, ci_runs: before.length };
}

/** Writes every item month file again through the merge, which drops the issues filed as PRs (#2122). */
async function cleanItemFiles() {
  const dir = path.join(STATS, 'items');
  if (!existsSync(dir)) return;
  for (const name of (await readdir(dir)).filter((n) => /^\d{4}-\d{2}\.jsonl$/.test(n)).sort()) {
    const file = path.join(dir, name);
    const text = await readFile(file, 'utf8');
    const cleaned = mergeLines('items', text, []);
    if (cleaned === text) continue;
    await writeFile(file, cleaned);
    const dropped = parseLines(text).length - parseLines(cleaned).length;
    console.log(`  stats/items/${name}: dropped ${dropped} issues filed as PRs`);
  }
}

async function collectItems(repo, since, until) {
  await cleanItemFiles();
  const prs = await closedPrsSince(repo, since);
  for (const [from, to] of monthWindows(since, until)) {
    await collectItemsOfWindow(
      repo,
      from,
      to,
      prs.filter((node) => closedWithin(node.closedAt, from, to)),
    );
  }
}

async function collectItemsOfWindow(repo, since, until, prs) {
  console.log(`items closed ${since}..${until}`);
  const known = await existingRecords('items', since, until);
  const issues = await graphqlAll(
    CLOSED_ISSUES_SEARCH,
    { q: `repo:${repo} is:issue is:closed closed:${since}..${until}` },
    (d) => d.search,
  );
  const records = [];
  for (const [kind, nodes] of [
    ['issue', issues],
    ['pr', prs],
  ]) {
    let filed = 0;
    let other = 0;
    for (const node of nodes) {
      const record = itemRecord(repo, node);
      // A search may return a node of the other kind (#2122): it is not filed under this one.
      if (record === null || record.kind !== kind) {
        other++;
        continue;
      }
      if (known.has(KINDS.items.key(record))) {
        filed++;
        continue;
      }
      if (kind === 'pr') Object.assign(record, await ciRuns(repo, node.headRefName, node.closedAt));
      records.push(record);
    }
    console.log(
      `  ${kind}: ${nodes.length} closed, ${other} of another kind skipped, ${filed} already filed, ` +
        `${nodes.length - other - filed} fetched`,
    );
  }
  if (records.length > 0) await writeRecords('items', records);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  TOKEN = token();
  await collectRuns(args.repo, args.since, args.until);
  await collectSnapshot(args.repo);
  await collectItems(args.repo, args.since, args.until);
  console.log(`requests: ${requests.rest} REST, ${requests.graphql} GraphQL`);
}

main().catch((error) => {
  console.error(`collect_stats.mjs: ${error.message}`);
  process.exit(1);
});
