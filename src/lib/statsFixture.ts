// The fixture of the stats page (#1417): `/stats?fixture=1` renders these aggregates without the
// route, so an agent that cannot sign in can check the layout. Development only: `statsFixtureAllowed`
// is false in production, and the page then ignores `fixture=1`.

import { summarizeStats } from './stats';
import type { ItemRecord, RunRecord, StatsSummary } from './stats';

export function statsFixtureAllowed(): boolean {
  return process.env.NODE_ENV !== 'production';
}

const REPO = 'iftheshoefritz/webula';

// Every run starts one job, or the four of CI, so it gives a duration (#1989).
function run(workflow: string, created: string, minutes: number, conclusion = 'success', claude?: RunRecord['claude']): RunRecord {
  const end = new Date(Date.parse(created) + minutes * 60000).toISOString();
  return {
    repository: REPO,
    workflow,
    conclusion,
    created_at: created,
    started_at: created,
    completed_at: end,
    jobs:
      workflow === 'CI'
        ? ['test', 'typecheck', 'lint', 'build'].map((name, i) => ({
            name,
            conclusion,
            started_at: created,
            completed_at: new Date(Date.parse(created) + (minutes - i * 0.5) * 60000).toISOString(),
          }))
        : [{ name: workflow, conclusion, started_at: created, completed_at: end }],
    claude,
  };
}

// The token counts of a run (#2116): an Opus model with most of the tokens in cache reads, and a
// Haiku model with few.
function models(scale: number): NonNullable<RunRecord['claude']>['models'] {
  return {
    'claude-haiku-4-5-20251001': { input_tokens: 2500, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 300 },
    'claude-opus-5-5': {
      input_tokens: 40,
      cache_creation_input_tokens: Math.round(90000 * scale),
      cache_read_input_tokens: Math.round(1500000 * scale),
      output_tokens: Math.round(13000 * scale),
    },
  };
}

// The tool calls of a run (#3162): mostly Bash, a stopped run (`error_max_turns`) with more calls,
// more reads and a later first edit, and one stopped run that never edits.
function toolCalls(i: number, stopped: boolean): NonNullable<RunRecord['claude']>['tool_calls'] {
  const bash = stopped ? 76 + i : 40 + i * 2;
  return {
    total: bash + 6,
    by_tool: { Bash: bash, Edit: 3, Read: 2, Write: 1 },
    per_message: { '1': bash + 2, '2': 2 },
    bash_kinds: stopped
      ? { browser: 4, check: 6, edit: 8, gh: 3, git: 4, other: 3, read: bash - 28 }
      : { browser: 3, check: 8, edit: 5, gh: 4, git: 6, other: 2, read: bash - 28 },
    folders: stopped
      ? { 'AGENTS.md': 2, 'docs/rulebook': 9, other: 3, public: 4, 'src/app/decks': 30, 'src/lib': 14, 'src/lib/cards': 22 }
      : { 'AGENTS.md': 2, docs: 3, other: 2, 'src/app/decks': 14, 'src/components': 6, 'src/lib': 8, 'src/tests/lib': 7 },
    first_edit: stopped ? (i === 5 ? null : 30 + i) : 14 + i,
  };
}

const runs: RunRecord[] = [];
const days = ['2026-10-12', '2026-10-15', '2026-10-20', '2026-10-23', '2026-10-27', '2026-10-30'];
days.forEach((day, i) => {
  runs.push(run('CI', `${day}T10:00:00Z`, 3 + i * 0.2));
  runs.push(run('CI', `${day}T14:00:00Z`, 4 + i * 0.1, i === 2 ? 'failure' : 'success'));
  // Two runs a day of each Claude workflow, so each has the WEEKLY_MIN_RUNS of the weekly chart.
  for (const hour of [0, 6]) {
    const t = (h: number) => `${day}T${String(h + hour).padStart(2, '0')}:00:00Z`;
    runs.push(
      run('Claude Issue Implementation', t(11), 12 + i * 3 + hour / 3, i === 4 && !hour ? 'failure' : 'success', {
        num_turns: 30 + i * 4,
        // A third of the runs hit the turn limit (#3162).
        subtype: i % 3 === 2 || (i === 5 && !hour) ? 'error_max_turns' : 'success',
        total_cost_usd_estimate: 2 + i * 0.3,
        models: models(2 + i * 0.3 + hour / 12),
        tool_calls: toolCalls(i, i % 3 === 2 || (i === 5 && !hour)),
      }),
    );
    runs.push(
      run('Claude Implementation Plan', t(9), 3 + i, 'success', {
        num_turns: 12 + i,
        total_cost_usd_estimate: 0.8,
        models: models(0.6 + i * 0.05),
      }),
    );
    runs.push(
      run('Claude Visual Check', t(12), 8 + i, i === 1 && !hour ? 'cancelled' : 'success', {
        num_turns: 40 + i,
        subtype: 'success',
        total_cost_usd_estimate: 1.5,
        models: models(1.2 + (i % 3) * 0.2),
        tool_calls: toolCalls(i, false),
      }),
    );
    // Claude Issue Outcome before #2116: a short result record, so null token counts. These runs are
    // in the token chart's left-out count and give it no series.
    runs.push(
      run('Claude Issue Outcome', t(13), 1, 'success', {
        num_turns: 4,
        total_cost_usd_estimate: 0.2,
        models: {
          'claude-opus-5-5': { input_tokens: null, cache_creation_input_tokens: null, cache_read_input_tokens: null, output_tokens: null },
        },
      }),
    );
  }
});
// Runs filed before #2116, with no cache keys: left out of the token chart.
for (const day of ['2026-10-12', '2026-10-13']) {
  runs.push(
    run('Claude Implementation Plan', `${day}T20:00:00Z`, 4, 'success', {
      num_turns: 10,
      total_cost_usd_estimate: 0.7,
      models: { 'claude-opus-5-5': { input_tokens: 42, output_tokens: 13000 } },
    }),
  );
}
// Two weeks later, with no run in 2026-W45: the token chart joins its line across those days, and the duration chart
// has a point for the week of these runs.
for (const hour of [10, 15]) {
  runs.push(
    run('Claude Issue Implementation', `2026-11-11T${hour}:00:00Z`, 20, 'success', {
      num_turns: 50,
      total_cost_usd_estimate: 3,
      models: models(2.5),
    }),
  );
}
// Runs across the year end (#3286), in 2026-W53 and 2027-W01, so the ISO-week axes carry the year
// on the first tick of 2027.
for (const day of ['2026-12-29', '2027-01-05']) {
  for (const workflow of ['Claude Issue Implementation', 'Claude Visual Check']) {
    runs.push(
      run(workflow, `${day}T10:00:00Z`, 15, 'success', {
        num_turns: 45,
        total_cost_usd_estimate: 2,
        models: models(2),
      }),
    );
  }
}
// A run whose log had expired before #2385 (#3102): tokens and no turns, so it is on the per-run token
// chart and in the left-out count of the per-turn chart.
runs.push(
  run('Claude Visual Check', '2026-10-27T18:00:00Z', 9, 'success', {
    num_turns: null,
    total_cost_usd_estimate: 1.5,
    models: models(1.3),
  }),
);
// A ghost run (#1989): no job started, and GitHub ended it after 30 days. It counts in the table's
// Runs and Not success of Claude Visual Check, and gives no duration to the table or the weekly chart.
runs.push({ ...run('Claude Visual Check', '2026-10-20T16:00:00Z', 30 * 24 * 60, 'failure'), jobs: [] });
// A rare workflow, below WEEKLY_MIN_RUNS: it is in the table and has no series in the weekly chart.
runs.push(run('Copilot code review', '2026-10-23T08:00:00Z', 2));

// A completed issue that closed at `closed` after `hours` from its first label.
function issue(number: number, closed: string, hours: number): ItemRecord {
  const labelled = new Date(Date.parse(closed) - hours * 3600000).toISOString();
  return {
    repository: REPO,
    kind: 'issue',
    number,
    opened_at: labelled,
    first_label_at: labelled,
    first_linked_pr_at: labelled,
    closed_at: closed,
    state_reason: 'completed',
  };
}

// The issues of the cycle-time chart (#2064), beside the 25 that close on 10–11 October. The newest
// close, 6 January 2027, ends every period, so the periods count 2 (7d), 3 (30d), 33 (90d) and 37 (all)
// issues. Every bucket holds an issue, and two are over the cap of 30 days (45 and 253 days). The
// weekly completion chart (#2065) has gaps between these weeks, and 2026-W43 holds only the outlier
// of 45 days, so "Show outliers" adds that week's point. The three newest close in 2026-W53 and
// 2027-W01, so that chart crosses the year end (#3286).
const cycleTimeIssues: ItemRecord[] = [
  issue(1410, '2027-01-06T12:00:00Z', 30),
  issue(1412, '2027-01-05T12:00:00Z', 12),
  issue(1411, '2026-12-28T12:00:00Z', 3 * 24),
  issue(1401, '2026-10-31T12:00:00Z', 0.5),
  issue(1402, '2026-10-29T12:00:00Z', 4 * 24),
  issue(1403, '2026-10-27T12:00:00Z', 10 * 24),
  issue(1404, '2026-10-26T12:00:00Z', 20),
  issue(1405, '2026-10-20T12:00:00Z', 45 * 24),
  issue(1406, '2026-09-15T12:00:00Z', 20 * 24),
  issue(1407, '2026-08-20T12:00:00Z', 253 * 24),
  issue(1408, '2026-06-10T12:00:00Z', 5 * 24),
  issue(1409, '2026-05-01T12:00:00Z', 0.3),
];

export const STATS_FIXTURE: StatsSummary = summarizeStats({
  runs,
  issues: days.map((date, i) => ({
    repository: REPO,
    date,
    counts: {
      completed: 600 + i * 8,
      'needs-human-input': 10 - i,
      'open-no-status': 58 + i,
      'ready-for-dev': 4 + (i % 2),
      not_planned: 25,
    },
    open_prs: { draft: 3, ready: 2 },
  })),
  items: [
    ...Array.from({ length: 25 }, (_, i) => ({
      repository: REPO,
      kind: 'issue' as const,
      number: 1300 + i,
      opened_at: '2026-10-10T08:00:00Z',
      first_label_at: '2026-10-10T09:00:00Z',
      first_linked_pr_at: '2026-10-10T10:00:00Z',
      closed_at: new Date(Date.parse('2026-10-10T09:00:00Z') + (i + 1) * 3600000 * 1.7).toISOString(),
      state_reason: 'completed',
    })),
    ...cycleTimeIssues,
  ],
});
