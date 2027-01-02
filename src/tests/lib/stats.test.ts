import {
  CYCLE_TIME_CAP_SECONDS,
  cycleTimeBucket,
  cycleTimeHistogram,
  ciJobStats,
  formatDuration,
  isoWeek,
  isoWeekMonday,
  dateTickLabels,
  latestSnapshot,
  parseJsonLines,
  percentile,
  runTokens,
  slowestIssues,
  statusSeries,
  summarizeStats,
  DEFAULT_TOKEN_TREND_DAYS,
  TOKEN_TREND_PERIODS,
  weeklyCompletion,
  WEEKLY_MIN_RUNS,
  weeklySeries,
  dailyTokens,
  dailyTokensPerTurn,
  runTokensPerTurn,
  toolCallStats,
  TOOL_CALL_FOLDERS,
  workflowStats,
  formatTokens,
} from '../../lib/stats';
import type { IssueSnapshot, ItemRecord, RunRecord, ToolCalls } from '../../lib/stats';

const REPO = 'o/r';
const at = (minutes: number) => new Date(Date.parse('2026-10-26T00:00:00Z') + minutes * 60000).toISOString();

// A run with one job that spans it; `extra` can give other jobs, or none for a ghost run.
function run(workflow: string, start: number, minutes: number, conclusion = 'success', extra: Partial<RunRecord> = {}): RunRecord {
  return {
    repository: REPO,
    workflow,
    conclusion,
    created_at: at(start),
    started_at: at(start),
    completed_at: at(start + minutes),
    jobs: [{ name: 'job', conclusion, started_at: at(start), completed_at: at(start + minutes) }],
    ...extra,
  };
}

const THIRTY_DAYS = 30 * 24 * 60;
/** Runs of one workflow, enough for the weekly chart, every one `minutes` long, in the week of `at(0)`. */
const many = (workflow: string, minutes: number, n = WEEKLY_MIN_RUNS) =>
  Array.from({ length: n }, (_, i) => run(workflow, i * 10, minutes));

describe('stats aggregation (#1417)', () => {
  it('parses JSON Lines and skips blank and broken lines', () => {
    expect(parseJsonLines('{"a":1}\n\nnot json\n{"a":2}\n')).toEqual([{ a: 1 }, { a: 2 }]);
  });

  it('takes nearest-rank percentiles, and null for no value', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(values, 50)).toBe(5);
    expect(percentile(values, 90)).toBe(9);
    expect(percentile([7], 90)).toBe(7);
    expect(percentile([], 50)).toBeNull();
  });

  it('counts the runs, the durations and the failure share per workflow', () => {
    const runs = [
      run('A', 0, 1),
      run('A', 10, 2),
      run('A', 20, 3, 'failure'),
      run('A', 30, 10, 'cancelled'),
      run('B', 0, 5, 'success', { claude: { num_turns: 10, total_cost_usd_estimate: 1 } }),
      run('B', 0, 7, 'timed_out', { claude: { num_turns: 20, total_cost_usd_estimate: 3 } }),
    ];
    const [a, b] = workflowStats(runs);
    expect(a).toMatchObject({
      workflow: 'A',
      runs: 4,
      medianSeconds: 120,
      p90Seconds: 600,
      notSuccess: 2,
      failure: 1,
      cancelled: 1,
      other: 0,
      claudeRuns: 0,
      medianTurns: null,
      totalCostUsd: null,
    });
    expect(b).toMatchObject({
      workflow: 'B',
      runs: 2,
      notSuccess: 1,
      other: 1,
      claudeRuns: 2,
      medianTurns: 10,
      totalCostUsd: 4,
      medianCostUsd: 1,
    });
  });

  it('falls back to created_at when a run has no started_at', () => {
    const [w] = workflowStats([{ ...run('A', 0, 4), started_at: null }]);
    expect(w.medianSeconds).toBe(240);
  });

  it('gives the median and the 90th percentile of each CI job, skipping a job without both times', () => {
    const job = (name: string, minutes: number | null) => ({
      name,
      conclusion: 'success',
      started_at: at(0),
      completed_at: minutes === null ? null : at(minutes),
    });
    const runs = [
      run('CI', 0, 5, 'success', { jobs: [job('test', 2), job('build', 4)] }),
      run('CI', 0, 5, 'success', { jobs: [job('test', 3), job('build', null)] }),
      run('Other', 0, 5, 'success', { jobs: [job('test', 100)] }),
    ];
    const stats = ciJobStats(runs);
    expect(stats.map((s) => s.job)).toEqual(['test', 'typecheck', 'lint', 'build']);
    expect(stats[0]).toEqual({ job: 'test', runs: 2, medianSeconds: 120, p90Seconds: 180 });
    expect(stats[1]).toEqual({ job: 'typecheck', runs: 0, medianSeconds: null, p90Seconds: null });
    expect(stats[3]).toMatchObject({ runs: 1, medianSeconds: 240 });
  });

  it('finds the Monday of an ISO week, which can fall in the year before (#3286)', () => {
    expect(isoWeekMonday('2026-W53')).toBe('2026-12-28');
    expect(isoWeekMonday('2027-W01')).toBe('2027-01-04');
    expect(isoWeekMonday('2026-W01')).toBe('2025-12-29');
    expect(isoWeekMonday('2026-W44')).toBe('2026-10-26');
  });

  it('labels the ticks shown with a short date, and the year on the first and on each new year (#3286)', () => {
    expect(dateTickLabels(['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04'])).toEqual([
      '14 Dec 2026',
      '21 Dec',
      '28 Dec',
      '4 Jan 2027',
    ]);
    // A stride of 2 skips 2027-01-04: the year goes on the next tick shown.
    expect(dateTickLabels(['2026-12-21', '2027-01-04', '2027-01-11'].filter((_, i) => i !== 1))).toEqual(['21 Dec 2026', '11 Jan 2027']);
    expect(dateTickLabels([])).toEqual([]);
  });

  it('groups the runs by ISO week', () => {
    expect(isoWeek('2026-10-26T00:00:00Z')).toBe('2026-W44');
    expect(isoWeek('2026-10-25T23:59:00Z')).toBe('2026-W43');
    expect(isoWeek('2021-01-03T12:00:00Z')).toBe('2020-W53');
    const runs = [...many('A', 2), run('A', -60 * 24, 10), ...many('B', 1)];
    const weekly = weeklySeries(runs);
    expect(weekly.weeks).toEqual(['2026-W43', '2026-W44']);
    expect(weekly.series).toEqual([
      { workflow: 'A', medianSeconds: [600, 120] },
      { workflow: 'B', medianSeconds: [null, 60] },
    ]);
  });

  it('gives a ghost run no duration, but counts it as a run that did not succeed (#1989)', () => {
    const normal = [run('A', 0, 2), run('A', 10, 4), run('A', 20, 6)];
    const ghosts = [
      run('A', 30, THIRTY_DAYS, 'failure', { jobs: [] }),
      run('A', 40, THIRTY_DAYS, 'failure', { jobs: undefined }),
      run('A', 50, 1, 'failure', { jobs: [{ name: 'job', conclusion: null, started_at: null, completed_at: null }] }),
    ];
    const [before] = workflowStats(normal);
    const [after] = workflowStats([...normal, ...ghosts]);
    expect(after.medianSeconds).toBe(before.medianSeconds);
    expect(after.p90Seconds).toBe(before.p90Seconds);
    expect(after).toMatchObject({ runs: 6, notSuccess: 3, failure: 3 });

    const weekly = weeklySeries([...many('A', 2), run('A', 5, THIRTY_DAYS, 'failure', { jobs: [] })]);
    expect(weekly.series).toEqual([{ workflow: 'A', medianSeconds: [120] }]);
  });

  it('gives a workflow whose every run is a ghost no median (#1989)', () => {
    const ghosts = Array.from({ length: WEEKLY_MIN_RUNS }, (_, i) => run('A', i, THIRTY_DAYS, 'failure', { jobs: [] }));
    const [w] = workflowStats(ghosts);
    expect(w).toMatchObject({ runs: WEEKLY_MIN_RUNS, medianSeconds: null, p90Seconds: null });
    expect(weeklySeries(ghosts).series).toEqual([{ workflow: 'A', medianSeconds: [null] }]);
  });

  it('leaves a workflow with fewer than WEEKLY_MIN_RUNS runs out of the weekly chart, not the table (#1989)', () => {
    const runs = [...many('A', 2), ...many('B', 3, WEEKLY_MIN_RUNS - 1)];
    expect(weeklySeries(runs).series.map((s) => s.workflow)).toEqual(['A']);
    expect(workflowStats(runs).map((w) => w.workflow)).toEqual(['A', 'B']);
  });

  it('fills a status a snapshot lacks with 0, and takes the latest snapshot', () => {
    const snapshots: IssueSnapshot[] = [
      { repository: REPO, date: '2026-10-31', counts: { completed: 5 }, open_prs: { draft: 1, ready: 2 } },
      { repository: REPO, date: '2026-10-30', counts: { completed: 4, 'ready-for-dev': 2 } },
    ];
    expect(statusSeries(snapshots)).toEqual({
      dates: ['2026-10-30', '2026-10-31'],
      series: [
        { status: 'completed', counts: [4, 5] },
        { status: 'ready-for-dev', counts: [2, 0] },
      ],
    });
    expect(latestSnapshot(snapshots)).toEqual({ date: '2026-10-31', counts: { completed: 5 }, openPrs: { draft: 1, ready: 2 } });
    expect(latestSnapshot([])).toBeNull();
  });

  it('lists the completed issues slowest from the first label to the close, linked to GitHub', () => {
    const issue = (number: number, labelled: number | null, closed: number, state_reason = 'completed'): ItemRecord => ({
      repository: REPO,
      kind: 'issue',
      number,
      opened_at: at(0),
      closed_at: at(closed),
      state_reason,
      first_label_at: labelled === null ? null : at(labelled),
      first_linked_pr_at: null,
    });
    const items: ItemRecord[] = [
      issue(1, 0, 10),
      issue(2, 0, 100),
      issue(3, null, 1000),
      issue(4, 0, 2000, 'not_planned'),
      issue(5, 5, 50),
      { repository: REPO, kind: 'pr', number: 6, opened_at: at(0), closed_at: at(5000), state_reason: null, first_label_at: at(0) },
    ];
    const slow = slowestIssues(items);
    expect(slow.map((s) => s.number)).toEqual([2, 5, 1]);
    expect(slow[0]).toMatchObject({ url: 'https://github.com/o/r/issues/2', seconds: 6000 });
    expect(slowestIssues(items, 1)).toHaveLength(1);
  });

  it('buckets a cycle time, with the cap of 30 days as the last bucket (#2064)', () => {
    const label = (seconds: number) => cycleTimeHistogram([]).buckets[cycleTimeBucket(seconds)];
    const DAY = 86400;
    expect(label(3599)).toBe('<1h');
    expect(label(3600)).toBe('1–6h');
    expect(label(DAY - 1)).toBe('6–24h');
    expect(label(DAY)).toBe('1–3d');
    expect(label(CYCLE_TIME_CAP_SECONDS)).toBe('14–30d');
    expect(label(CYCLE_TIME_CAP_SECONDS + 1)).toBe('more than 30d');
    expect(label(253 * DAY)).toBe('more than 30d');
  });

  it('counts the completed issues per period back from the newest close (#2064)', () => {
    const day = 24 * 60;
    const issue = (number: number, closed: number, minutes: number, state_reason = 'completed'): ItemRecord => ({
      repository: REPO,
      kind: 'issue',
      number,
      opened_at: at(0),
      closed_at: at(closed),
      state_reason,
      first_label_at: at(closed - minutes),
      first_linked_pr_at: null,
    });
    const end = 200 * day;
    const items: ItemRecord[] = [
      issue(1, end, 30),
      issue(2, end - 3 * day, 2 * day),
      issue(3, end - 20 * day, 253 * day),
      issue(4, end - 60 * day, 5 * day),
      issue(5, end - 150 * day, 10),
      issue(6, end, 30, 'not_planned'),
      { ...issue(7, end, 30), first_label_at: null },
      { ...issue(8, end + day, 30), kind: 'pr' },
    ];
    const h = cycleTimeHistogram(items);
    expect(h.endAt).toBe(at(end));
    expect(h.buckets).toHaveLength(8);
    const byPeriod = Object.fromEntries(h.periods.map((p) => [p.period, p]));
    expect(byPeriod['7d'].total).toBe(2);
    expect(byPeriod['30d'].total).toBe(3);
    expect(byPeriod['30d'].counts[h.buckets.indexOf('more than 30d')]).toBe(1);
    expect(byPeriod['90d'].total).toBe(4);
    expect(byPeriod.all.total).toBe(5);
    expect(byPeriod.all.counts).toEqual([2, 0, 0, 1, 1, 0, 0, 1]);
  });

  it('summarizes every part and the latest run time', () => {
    const summary = summarizeStats({ runs: [run('A', 0, 1), run('A', 90, 1)], issues: [], items: [] });
    expect(summary.latestRunAt).toBe(at(90));
    expect(summary.workflows).toHaveLength(1);
    expect(summary.latestSnapshot).toBeNull();
    expect(summary.slowestIssues).toEqual([]);
    expect(summary.cycleTime.endAt).toBeNull();
    expect(summary.cycleTime.periods.map((p) => p.total)).toEqual([0, 0, 0, 0]);
  });

  describe('weeklyCompletion (#2065)', () => {
    const DAY = 86400;
    // A completed issue closed at `closed`, `seconds` after its first label.
    const issue = (number: number, closed: string, seconds: number, extra: Partial<ItemRecord> = {}): ItemRecord => {
      const label = new Date(Date.parse(closed) - seconds * 1000).toISOString();
      return {
        repository: REPO,
        kind: 'issue',
        number,
        opened_at: label,
        first_label_at: label,
        closed_at: closed,
        state_reason: 'completed',
        ...extra,
      };
    };

    it('lists every week from the first to the last, across a year end, with a gap for an empty week', () => {
      const result = weeklyCompletion([issue(1, '2026-12-23T12:00:00Z', 3600), issue(2, '2027-01-13T12:00:00Z', 7200)]);
      expect(result.weeks).toEqual(['2026-W52', '2026-W53', '2027-W01', '2027-W02']);
      expect(result.withoutOutliers).toEqual({ medianSeconds: [3600, null, null, 7200], counts: [1, 0, 0, 1] });
    });

    it('counts only completed issues with a first label', () => {
      const result = weeklyCompletion([
        issue(1, '2026-10-27T12:00:00Z', 3600),
        issue(2, '2026-10-27T12:00:00Z', 60, { kind: 'pr' }),
        issue(3, '2026-10-27T12:00:00Z', 60, { state_reason: 'not_planned' }),
        issue(4, '2026-10-27T12:00:00Z', 60, { first_label_at: null }),
        issue(5, '2026-10-27T12:00:00Z', -60),
      ]);
      expect(result.weeks).toEqual(['2026-W44']);
      expect(result.withOutliers).toEqual({ medianSeconds: [3600], counts: [1] });
    });

    it('leaves out an issue above the 30-day cap until outliers are shown; exactly 30 days counts', () => {
      expect(CYCLE_TIME_CAP_SECONDS).toBe(30 * DAY);
      const result = weeklyCompletion([
        issue(1, '2026-10-27T12:00:00Z', DAY),
        issue(2, '2026-10-28T12:00:00Z', 30 * DAY),
        issue(3, '2026-10-29T12:00:00Z', 31 * DAY),
        issue(4, '2026-11-03T12:00:00Z', 31 * DAY),
      ]);
      expect(result.weeks).toEqual(['2026-W44', '2026-W45']);
      expect(result.withoutOutliers).toEqual({ medianSeconds: [DAY, null], counts: [2, 0] });
      expect(result.withOutliers).toEqual({ medianSeconds: [30 * DAY, 31 * DAY], counts: [3, 1] });
    });

    it('is empty with no issue', () => {
      expect(weeklyCompletion([])).toEqual({
        weeks: [],
        withoutOutliers: { medianSeconds: [], counts: [] },
        withOutliers: { medianSeconds: [], counts: [] },
      });
    });
  });

  it('formats a duration', () => {
    expect(formatDuration(null)).toBe('–');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(formatDuration(90000 + 120)).toBe('1d 01:02');
  });
});

describe('the token use of the Claude workflows by day (#2116)', () => {
  const full = (scale: number) => ({
    'claude-haiku-4-5-20251001': { input_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 10 },
    'claude-opus-5-5': {
      input_tokens: 40 * scale,
      cache_creation_input_tokens: 1000 * scale,
      cache_read_input_tokens: 10000 * scale,
      output_tokens: 500 * scale,
    },
  });
  const tokenRun = (workflow: string, start: number, scale: number): RunRecord =>
    run(workflow, start, 5, 'success', { claude: { num_turns: 10, models: full(scale) } });
  const DAY = 24 * 60;

  it('sums the four counts over the models of a run', () => {
    expect(runTokens(tokenRun('A', 0, 1))).toBe(110 + 40 + 1000 + 10000 + 500);
  });

  it('gives no tokens to a run with no claude field, no model, a null count or no cache keys', () => {
    expect(runTokens(run('A', 0, 5))).toBeNull();
    expect(runTokens(run('A', 0, 5, 'success', { claude: { num_turns: 1, models: {} } }))).toBeNull();
    expect(
      runTokens(
        run('A', 0, 5, 'success', {
          claude: {
            models: {
              'claude-opus-5-5': {
                input_tokens: null,
                cache_creation_input_tokens: null,
                cache_read_input_tokens: null,
                output_tokens: null,
              },
            },
          },
        }),
      ),
    ).toBeNull();
    expect(
      runTokens(
        run('A', 0, 5, 'success', {
          claude: { models: { 'claude-opus-5-5': { input_tokens: 42, output_tokens: 13293 } } },
        }),
      ),
    ).toBeNull();
    // One model with a count missing leaves the whole run out.
    expect(
      runTokens(
        run('A', 0, 5, 'success', {
          claude: { models: { ...full(1), 'claude-haiku-4-5-20251001': { input_tokens: 1, output_tokens: 1 } } },
        }),
      ),
    ).toBeNull();
  });

  it('takes the median per run, the count and the total per UTC day, with a gap for an empty day', () => {
    const perRun = (scale: number) => runTokens(tokenRun('A', 0, scale))!;
    const runs = [
      // Day 1: WEEKLY_MIN_RUNS runs of A, scales 1 to WEEKLY_MIN_RUNS.
      ...Array.from({ length: WEEKLY_MIN_RUNS }, (_, i) => tokenRun('A', i * 10, i + 1)),
      // Day 3: two runs of A, the second one minute before midnight. Day 2 has none.
      tokenRun('A', 2 * DAY, 3),
      tokenRun('A', 3 * DAY - 1, 5),
      // Under WEEKLY_MIN_RUNS runs with tokens: no series.
      ...Array.from({ length: WEEKLY_MIN_RUNS - 1 }, (_, i) => tokenRun('B', i * 10, 1)),
      // Claude ran with no token counts: left out, and B still has too few.
      run('B', 100, 5, 'success', { claude: { num_turns: 1, models: {} } }),
      run('B', 110, 5, 'success', { claude: { models: { 'claude-opus-5-5': { input_tokens: null, output_tokens: null } } } }),
      // No claude field: neither counted nor left out.
      run('C', 0, 5),
    ];
    const result = dailyTokens(runs);
    expect(result.days).toEqual(['2026-10-26', '2026-10-27', '2026-10-28']);
    expect(result.series.map((s) => s.workflow)).toEqual(['A']);
    const [a] = result.series;
    expect(a.medianTokens).toEqual([perRun(Math.ceil(WEEKLY_MIN_RUNS / 2)), null, perRun(3)]);
    expect(a.counts).toEqual([WEEKLY_MIN_RUNS, 0, 2]);
    const firstWeek = Array.from({ length: WEEKLY_MIN_RUNS }, (_, i) => perRun(i + 1)).reduce((x, y) => x + y, 0);
    expect(a.totals).toEqual([firstWeek, 0, perRun(3) + perRun(5)]);
    expect(result.leftOut).toBe(2);
  });

  it('takes each trend as the median per run of the days of its window that end on each day, null with no run in them (#2368)', () => {
    const perRun = (scale: number) => runTokens(tokenRun('A', 0, scale))!;
    const W = 28;
    const last = W + 2;
    const runs = [
      // Day 0: WEEKLY_MIN_RUNS runs of scale 1. Day 2: one run of scale 9. Day 30: one run of scale 5.
      ...Array.from({ length: WEEKLY_MIN_RUNS }, (_, i) => tokenRun('A', i * 10, 1)),
      tokenRun('A', 2 * DAY, 9),
      tokenRun('A', last * DAY, 5),
    ];
    const [a] = dailyTokens(runs).series;
    expect(TOKEN_TREND_PERIODS).toEqual([7, 28]);
    expect(DEFAULT_TOKEN_TREND_DAYS).toBe(28);
    expect(Object.keys(a.trendTokens).map(Number)).toEqual([7, 28]);
    // 28 days. Days 0 to 27 hold day 0; days 2 to 27 hold day 2 too, where the runs of day 0 outweigh it.
    expect(a.trendTokens[28].slice(0, W)).toEqual(Array(W).fill(perRun(1)));
    // Day 28 drops day 0: only day 2. Day 29: still day 2. Day 30: days 3 to 30 hold day 30 only.
    expect(a.trendTokens[28].slice(W)).toEqual([perRun(9), perRun(9), perRun(5)]);
    // 7 days, on the same runs. Days 0 to 6 hold day 0; days 7 and 8 drop it and hold day 2 only;
    // days 9 to 29 hold no run; day 30 holds day 30.
    expect(a.trendTokens[7]).toEqual([...Array(7).fill(perRun(1)), perRun(9), perRun(9), ...Array(last - 9).fill(null), perRun(5)]);
    // With no run on day 2, the 28-day windows of days 28 and 29 (days 1 to 28, 2 to 29) hold no run: null.
    const gap = dailyTokens([...runs.slice(0, WEEKLY_MIN_RUNS), tokenRun('A', last * DAY, 5)]).series[0];
    expect(gap.trendTokens[28][W]).toBeNull();
    expect(gap.trendTokens[28][W + 1]).toBeNull();
    expect(gap.trendTokens[28][last]).toBe(perRun(5));
  });

  it('has no day and no series with no run with tokens', () => {
    expect(dailyTokens([run('A', 0, 5)])).toEqual({ days: [], series: [], leftOut: 0 });
  });

  it('runs every day across a month end', () => {
    const runs = [tokenRun('A', 5 * DAY, 1), ...Array.from({ length: WEEKLY_MIN_RUNS }, (_, i) => tokenRun('A', i, 1))];
    expect(dailyTokens(runs).days).toEqual(['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31']);
  });

  it('formats a token count', () => {
    expect(formatTokens(null)).toBe('–');
    expect(formatTokens(950)).toBe('950');
    expect(formatTokens(950_400)).toBe('950k');
    expect(formatTokens(999_700)).toBe('1.0M');
    expect(formatTokens(1_612_345)).toBe('1.6M');
  });

  it('carries the series in the summary', () => {
    const runs = Array.from({ length: WEEKLY_MIN_RUNS }, (_, i) => tokenRun('A', i * 10, 1));
    const summary = summarizeStats({ runs, issues: [], items: [] });
    expect(summary.dailyTokens).toEqual(dailyTokens(runs));
    expect(summary.dailyTokensPerTurn).toEqual(dailyTokensPerTurn(runs));
  });

  describe('per turn (#3102)', () => {
    const turnRun = (workflow: string, start: number, scale: number, numTurns: number | null): RunRecord =>
      run(workflow, start, 5, 'success', { claude: { num_turns: numTurns, models: full(scale) } });

    it('divides the tokens of a run by its turns, with none for no tokens, null turns or 0 turns', () => {
      expect(runTokensPerTurn(turnRun('A', 0, 1, 4))).toBe(runTokens(tokenRun('A', 0, 1))! / 4);
      expect(runTokensPerTurn(turnRun('A', 0, 1, null))).toBeNull();
      expect(runTokensPerTurn(turnRun('A', 0, 1, 0))).toBeNull();
      expect(runTokensPerTurn(run('A', 0, 5, 'success', { claude: { num_turns: 3, models: {} } }))).toBeNull();
      expect(runTokensPerTurn(run('A', 0, 5))).toBeNull();
    });

    it('takes the median of the runs’ own ratios per day, and leaves out the runs with no turns', () => {
      const perRun = runTokens(tokenRun('A', 0, 1))!;
      const runs = [
        // Day 1: the same tokens over 1, 2, … WEEKLY_MIN_RUNS turns.
        ...Array.from({ length: WEEKLY_MIN_RUNS }, (_, i) => turnRun('A', i * 10, 1, i + 1)),
        // Day 2: a long run of 100 turns and a short one of 1 turn.
        turnRun('A', DAY, 10, 100),
        turnRun('A', DAY + 10, 1, 1),
        // Left out: null turns, 0 turns, no tokens.
        turnRun('A', DAY + 20, 1, null),
        turnRun('A', DAY + 30, 1, 0),
        run('A', DAY + 40, 5, 'success', { claude: { num_turns: 3, models: {} } }),
      ];
      const result = dailyTokensPerTurn(runs);
      expect(result.days).toEqual(['2026-10-26', '2026-10-27']);
      const [a] = result.series;
      const day1 = Array.from({ length: WEEKLY_MIN_RUNS }, (_, i) => perRun / (i + 1)).sort((x, y) => x - y);
      // The nearest-rank median of `median`: the lower middle of an even count.
      expect(a.medianTokens[0]).toBe(day1[WEEKLY_MIN_RUNS / 2 - 1]);
      // The long run's ratio is the lower one; a day's tokens over its turns would mix the two.
      expect(a.medianTokens[1]).toBe(runTokens(tokenRun('A', 0, 10))! / 100);
      expect(a.counts).toEqual([WEEKLY_MIN_RUNS, 2]);
      expect(Object.keys(a.trendTokens).map(Number)).toEqual([...TOKEN_TREND_PERIODS]);
      expect(result.leftOut).toBe(3);
      // The per-run chart counts the run with no turns, and leaves out only the one with no tokens.
      expect(dailyTokens(runs).leftOut).toBe(1);
    });
  });
});

describe('the tool calls of the Claude workflows (#3162)', () => {
  const calls = (total: number, firstEdit: number | null, folders: Record<string, number> = { 'src/lib': total }): ToolCalls => ({
    total,
    by_tool: { Bash: total - 1, Edit: 1 },
    per_message: { '1': total - 2, '2': 1 },
    bash_kinds: { edit: 1, read: total - 2 },
    folders,
    first_edit: firstEdit,
  });
  const claudeRun = (workflow: string, i: number, subtype: string, toolCalls?: ToolCalls) =>
    run(workflow, i * 60, 10, 'success', { claude: { num_turns: 10, subtype, ...(toolCalls ? { tool_calls: toolCalls } : {}) } });

  it('splits the runs that hit the turn limit from the rest and sums each group', () => {
    const runs = [
      ...Array.from({ length: WEEKLY_MIN_RUNS - 3 }, (_, i) => claudeRun('Impl', i, 'success', calls(20, 5))),
      claudeRun('Impl', 20, 'error_max_turns', calls(80, 30)),
      claudeRun('Impl', 21, 'error_max_turns', calls(90, null)),
      claudeRun('Impl', 22, 'error_max_turns', calls(100, 40)),
      // No tool calls: filed before #3162.
      claudeRun('Impl', 23, 'success'),
    ];
    const [impl] = toolCallStats(runs);
    expect(impl.workflow).toBe('Impl');
    expect(impl.finished).toMatchObject({ runs: WEEKLY_MIN_RUNS - 3, calls: 20 * (WEEKLY_MIN_RUNS - 3), medianFirstEdit: 5, noEdit: 0 });
    expect(impl.stopped).toEqual({
      runs: 3,
      calls: 270,
      byTool: { Bash: 267, Edit: 3 },
      bashKinds: { edit: 3, read: 264 },
      folders: [{ folder: 'src/lib', calls: 270 }],
      medianCalls: 90,
      medianFirstEdit: 30,
      noEdit: 1,
      messages: 267,
      singleCallMessages: 264,
    });
  });

  it('leaves out a workflow with fewer than WEEKLY_MIN_RUNS runs with tool calls', () => {
    const runs = Array.from({ length: WEEKLY_MIN_RUNS - 1 }, (_, i) => claudeRun('Rare', i, 'success', calls(10, 2)));
    expect(toolCallStats(runs)).toEqual([]);
    expect(toolCallStats([...runs, claudeRun('Rare', 30, 'success')])).toEqual([]);
  });

  it('keeps the folders with the most calls and sums the rest under other', () => {
    const folders = Object.fromEntries(Array.from({ length: TOOL_CALL_FOLDERS + 2 }, (_, i) => [`f${i}`, 20 - i]));
    const runs = Array.from({ length: WEEKLY_MIN_RUNS }, (_, i) => claudeRun('Impl', i, 'success', calls(30, 1, { ...folders, other: 1 })));
    const group = toolCallStats(runs)[0].finished!;
    expect(group.folders.map((f) => f.folder)).toEqual([...Array.from({ length: TOOL_CALL_FOLDERS }, (_, i) => `f${i}`), 'other']);
    expect(group.folders[group.folders.length - 1].calls).toBe(WEEKLY_MIN_RUNS * (12 + 11 + 1));
    expect(toolCallStats(runs)[0].stopped).toBeNull();
  });
});
