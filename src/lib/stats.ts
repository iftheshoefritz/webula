// The stats page (#1417): the aggregates of the records that `scripts/collect_stats.mjs` (#1431)
// writes under `stats/`. This module reads no file, so the API route, the page and the tests share it.
// `statsServer.ts` reads the files.

export interface RunJob {
  name: string;
  conclusion: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface RunRecord {
  repository: string;
  workflow: string;
  number?: number | null;
  conclusion: string | null;
  created_at: string;
  started_at?: string | null;
  completed_at: string | null;
  jobs?: RunJob[];
  claude?: {
    /** Null for a run before #2385's cutoff whose log had expired (`docs/stats.md`). */
    num_turns?: number | null;
    subtype?: string | null;
    total_cost_usd_estimate?: number;
    models?: Record<string, ModelTokens>;
    tool_calls?: ToolCalls;
  } | null;
}

/**
 * What the main thread's tool calls of a run did (#3162), from `scripts/stats/toolCalls.mjs`.
 * `per_message` counts the messages by the calls they hold; a call counts under each folder it
 * names, and the folders under 1% of the calls sum under `other`. `first_edit` is 1-based.
 */
export interface ToolCalls {
  total: number;
  by_tool: Record<string, number>;
  per_message: Record<string, number>;
  bash_kinds: Record<string, number>;
  folders: Record<string, number>;
  first_edit: number | null;
}

/**
 * The token counts of one model of a run (#2116). A record filed before #2116 has no cache keys; a
 * short result record (Claude Issue Outcome before #2116) has null counts.
 */
export interface ModelTokens {
  input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  output_tokens?: number | null;
}

export interface IssueSnapshot {
  repository: string;
  date: string;
  counts: Record<string, number>;
  open_prs?: { draft: number; ready: number };
}

export interface ItemRecord {
  repository: string;
  kind: 'issue' | 'pr';
  number: number;
  opened_at: string;
  closed_at: string;
  state_reason: string | null;
  first_label_at?: string | null;
  first_linked_pr_at?: string | null;
}

export interface StatsRecords {
  runs: RunRecord[];
  issues: IssueSnapshot[];
  items: ItemRecord[];
}

export interface WorkflowStats {
  workflow: string;
  runs: number;
  medianSeconds: number | null;
  p90Seconds: number | null;
  /** Runs whose conclusion is not `success`. */
  notSuccess: number;
  failure: number;
  cancelled: number;
  /** Every other conclusion that is not `success`, such as `timed_out`. */
  other: number;
  claudeRuns: number;
  medianTurns: number | null;
  totalCostUsd: number | null;
  medianCostUsd: number | null;
}

export interface JobStats {
  job: string;
  runs: number;
  medianSeconds: number | null;
  p90Seconds: number | null;
}

export interface WeeklySeries {
  /** ISO weeks, `YYYY-Www`, in order. */
  weeks: string[];
  /** The median run duration of each workflow in each week; null for a week with no run. */
  series: { workflow: string; medianSeconds: (number | null)[] }[];
}

/** The token use of the Claude workflows by UTC day (#2116). */
export interface DailyTokens {
  /** Every UTC date, `YYYY-MM-DD`, from the first to the last day of the runs with tokens, none skipped. */
  days: string[];
  /**
   * Per workflow and day: the median tokens per run, the runs counted and the day's total; null and 0
   * for no run. `trendTokens` holds the trend (#2368) of each window of `TOKEN_TREND_PERIODS`: the
   * median per run of the days of the window that end on the day, null when those days have no run.
   */
  series: {
    workflow: string;
    medianTokens: (number | null)[];
    counts: number[];
    totals: number[];
    trendTokens: Record<TokenTrendDays, (number | null)[]>;
  }[];
  /** The runs where Claude ran that have no value (`runTokens` null, or for tokens per turn no turns), left out of the chart. */
  leftOut: number;
}

export interface StatusSeries {
  dates: string[];
  series: { status: string; counts: number[] }[];
}

export interface LatestSnapshot {
  date: string;
  counts: Record<string, number>;
  openPrs: { draft: number; ready: number } | null;
}

export interface SlowIssue {
  repository: string;
  number: number;
  url: string;
  firstLabelAt: string;
  firstLinkedPrAt: string | null;
  closedAt: string;
  seconds: number;
}

export interface CompletionSeries {
  /** The median completion time of each week; null for a week with no issue that counts. */
  medianSeconds: (number | null)[];
  /** The number of issues behind each week's median. */
  counts: number[];
}

export interface WeeklyCompletion {
  /** Every ISO week, `YYYY-Www`, from the first to the last week of the counted issues, none skipped. */
  weeks: string[];
  /** The outliers, over `CYCLE_TIME_CAP_SECONDS` (`overCycleTimeCap`), left out. The page's default. */
  withoutOutliers: CompletionSeries;
  /** Every counted issue, the outliers too. */
  withOutliers: CompletionSeries;
}

/** The tool calls of a group of runs of one workflow (#3162), summed. */
export interface ToolCallGroup {
  runs: number;
  calls: number;
  byTool: Record<string, number>;
  bashKinds: Record<string, number>;
  /** The `TOOL_CALL_FOLDERS` folders with the most calls, most first, then `other`; a call can count under several. */
  folders: { folder: string; calls: number }[];
  medianCalls: number | null;
  /** The median `first_edit` of the runs that edit. */
  medianFirstEdit: number | null;
  /** The runs with no edit call. */
  noEdit: number;
  /** The assistant messages with a tool call, and those with exactly one. */
  messages: number;
  singleCallMessages: number;
}

/** The tool calls of a Claude workflow (#3162): the runs that hit the turn limit beside the rest. */
export interface WorkflowToolCalls {
  workflow: string;
  /** `subtype: 'error_max_turns'`; null for none. */
  stopped: ToolCallGroup | null;
  finished: ToolCallGroup | null;
}

export interface StatsSummary {
  latestRunAt: string | null;
  workflows: WorkflowStats[];
  ciJobs: JobStats[];
  weekly: WeeklySeries;
  dailyTokens: DailyTokens;
  /** The median tokens per turn by day (#3102), in the same form. */
  dailyTokensPerTurn: DailyTokens;
  toolCalls: WorkflowToolCalls[];
  latestSnapshot: LatestSnapshot | null;
  statuses: StatusSeries;
  slowestIssues: SlowIssue[];
  cycleTime: CycleTimeHistogram;
  weeklyCompletion: WeeklyCompletion;
}

/** The counts of one period of the cycle-time chart, one per bucket of `CYCLE_TIME_BUCKETS`. */
export interface CycleTimePeriodCounts {
  period: string;
  days: number | null;
  counts: number[];
  total: number;
}

/** The cycle-time chart (#2064): the bucket labels, the end of the periods, and each period's counts. */
export interface CycleTimeHistogram {
  buckets: string[];
  endAt: string | null;
  periods: CycleTimePeriodCounts[];
}

/** The jobs of the `CI` workflow, in the order of `.github/workflows/ci.yml`. */
export const CI_JOBS = ['test', 'typecheck', 'lint', 'build'];
export const CI_WORKFLOW = 'CI';
export const SLOWEST_ISSUES = 20;

const HOUR = 3600;
const DAY = 24 * HOUR;
/**
 * The cap of the cycle time (#2064): a cycle time over 30 days is an outlier. The cycle-time chart
 * counts it in one last bucket, and the weekly median of #2065 uses the same rule, `overCycleTimeCap`.
 */
export const CYCLE_TIME_CAP_SECONDS = 30 * DAY;
export const overCycleTimeCap = (seconds: number) => seconds > CYCLE_TIME_CAP_SECONDS;
/**
 * The buckets of the cycle-time chart, in order. A bucket holds its lower bound and not its `below`,
 * except that exactly the cap goes into the last bounded bucket; the last bucket holds every cycle
 * time over the cap, so an outlier does not stretch the axis.
 */
export const CYCLE_TIME_BUCKETS: { label: string; below: number | null }[] = [
  { label: '<1h', below: HOUR },
  { label: '1–6h', below: 6 * HOUR },
  { label: '6–24h', below: DAY },
  { label: '1–3d', below: 3 * DAY },
  { label: '3–7d', below: 7 * DAY },
  { label: '7–14d', below: 14 * DAY },
  { label: '14–30d', below: CYCLE_TIME_CAP_SECONDS },
  { label: 'more than 30d', below: null },
];
/** The periods of the cycle-time chart, by `closed_at`; `days: null` counts every issue. */
export const CYCLE_TIME_PERIODS: { period: string; days: number | null }[] = [
  { period: '7d', days: 7 },
  { period: '30d', days: 30 },
  { period: '90d', days: 90 },
  { period: 'all', days: null },
];
export const DEFAULT_CYCLE_TIME_PERIOD = '30d';
/**
 * The fewest runs a workflow needs for a series in the weekly chart (#1989). The one-off workflows,
 * such as a Copilot session on one PR, would each take a legend entry for one point. The workflow
 * table keeps them. Every run counts here, a ghost run too.
 */
export const WEEKLY_MIN_RUNS = 10;
/** The records of a JSON Lines text; a blank or broken line is skipped. */
export function parseJsonLines<T>(text: string): T[] {
  const out: T[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line) as T);
    } catch {
      // A broken line must not break the page.
    }
  }
  return out;
}

function secondsBetween(from: string | null | undefined, to: string | null | undefined): number | null {
  if (!from || !to) return null;
  const ms = Date.parse(to) - Date.parse(from);
  return Number.isFinite(ms) && ms >= 0 ? ms / 1000 : null;
}

/**
 * Whether any job of the run started (#1989). A run none of whose jobs started is a ghost: GitHub
 * ends it after 30 days, or after its queue time, and that time is not work. A ghost counts as a run
 * and as not-success, but gives no duration. The collector always writes `jobs`, so an absent list
 * counts as an empty one.
 */
export function runStartedAJob(run: RunRecord): boolean {
  return (run.jobs ?? []).some((j) => !!j.started_at);
}

/**
 * The duration of a run, from `started_at` (or `created_at`) to `completed_at`, in seconds; null for
 * a run that started no job.
 */
export function runSeconds(run: RunRecord): number | null {
  if (!runStartedAJob(run)) return null;
  return secondsBetween(run.started_at || run.created_at, run.completed_at);
}

/** The nearest-rank percentile `p` (0 to 100) of the values; null for no value. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1];
}

export const median = (values: number[]) => percentile(values, 50);

/** The ISO week of a time, `YYYY-Www`. */
export function isoWeek(time: string): string {
  const d = new Date(time);
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((date.getTime() - yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function present(values: (number | null)[]): number[] {
  return values.filter((v): v is number => v !== null);
}

export function workflowStats(runs: RunRecord[]): WorkflowStats[] {
  const byWorkflow = new Map<string, RunRecord[]>();
  for (const run of runs) byWorkflow.set(run.workflow, [...(byWorkflow.get(run.workflow) ?? []), run]);
  return Array.from(byWorkflow, ([workflow, list]) => {
    const durations = present(list.map(runSeconds));
    const claude = list.filter((r) => r.claude);
    const turns = present(claude.map((r) => r.claude?.num_turns ?? null));
    const costs = present(claude.map((r) => r.claude?.total_cost_usd_estimate ?? null));
    const failure = list.filter((r) => r.conclusion === 'failure').length;
    const cancelled = list.filter((r) => r.conclusion === 'cancelled').length;
    const notSuccess = list.filter((r) => r.conclusion !== 'success').length;
    return {
      workflow,
      runs: list.length,
      medianSeconds: median(durations),
      p90Seconds: percentile(durations, 90),
      notSuccess,
      failure,
      cancelled,
      other: notSuccess - failure - cancelled,
      claudeRuns: claude.length,
      medianTurns: median(turns),
      totalCostUsd: costs.length ? costs.reduce((a, b) => a + b, 0) : null,
      medianCostUsd: median(costs),
    };
  }).sort((a, b) => b.runs - a.runs || a.workflow.localeCompare(b.workflow));
}

export function ciJobStats(runs: RunRecord[]): JobStats[] {
  const ci = runs.filter((r) => r.workflow === CI_WORKFLOW);
  return CI_JOBS.map((job) => {
    const durations = present(
      ci.flatMap((r) => (r.jobs ?? []).filter((j) => j.name === job)).map((j) => secondsBetween(j.started_at, j.completed_at)),
    );
    return { job, runs: durations.length, medianSeconds: median(durations), p90Seconds: percentile(durations, 90) };
  });
}

export function weeklySeries(runs: RunRecord[]): WeeklySeries {
  const weeks = Array.from(new Set(runs.map((r) => isoWeek(r.created_at)))).sort();
  const workflows = workflowStats(runs)
    .filter((w) => w.runs >= WEEKLY_MIN_RUNS)
    .map((w) => w.workflow);
  return {
    weeks,
    series: workflows.map((workflow) => ({
      workflow,
      medianSeconds: weeks.map((week) =>
        median(present(runs.filter((r) => r.workflow === workflow && isoWeek(r.created_at) === week).map(runSeconds))),
      ),
    })),
  };
}

/**
 * The windows, in days, of the rolling median of the token chart's trend lines (#2368), which the
 * page picks between: 7 days shows when a change landed within a few days, 28 days the direction
 * over the months with less noise.
 */
export const TOKEN_TREND_PERIODS = [7, 28] as const;
export type TokenTrendDays = (typeof TOKEN_TREND_PERIODS)[number];
/** The window the page shows first. */
export const DEFAULT_TOKEN_TREND_DAYS: TokenTrendDays = 28;

const TOKEN_KEYS = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'] as const;

/**
 * The tokens of a run (#2116): the input, cache creation, cache read and output tokens of all its
 * models together. Null unless the run has at least one model and every model has all four counts:
 * a run with no `claude`, with `models: {}` (Claude stopped at once), with a null count (a short
 * result record) or with no cache keys (filed before #2116) has no figure.
 */
export function runTokens(run: RunRecord): number | null {
  const models = Object.values(run.claude?.models ?? {});
  if (models.length === 0) return null;
  let total = 0;
  for (const model of models) {
    for (const key of TOKEN_KEYS) {
      const n = model?.[key];
      if (typeof n !== 'number') return null;
      total += n;
    }
  }
  return total;
}

/**
 * The median tokens per run of each workflow by UTC day of `created_at` (#2116), with the runs
 * counted and the day's total. A day shows a change of the workflows, such as a smaller AGENTS.md,
 * on the day it landed, where a week mixes the days before and after it. A workflow needs
 * `WEEKLY_MIN_RUNS` runs with tokens for a series; the workflows come from the data. The trend is
 * a rolling median of the runs, not of the daily medians, so a busy day weighs by its runs.
 */
export function dailyTokens(runs: RunRecord[]): DailyTokens {
  return dailySeries(runs, runTokens);
}

/**
 * The tokens per turn of a run (#3102): `runTokens` divided by `num_turns`. Null when the run has
 * no tokens, or no turns: `num_turns` null (the log had expired) or 0.
 */
export function runTokensPerTurn(run: RunRecord): number | null {
  const tokens = runTokens(run);
  const turns = run.claude?.num_turns;
  if (tokens === null || typeof turns !== 'number' || turns <= 0) return null;
  return tokens / turns;
}

/**
 * The median tokens per turn of each workflow by UTC day (#3102), as `dailyTokens` but of
 * `runTokensPerTurn`: the median of the runs' own ratios, so a long run weighs as one run, as on the
 * per-run chart. `totals` sums the ratios, which the page does not show. `leftOut` counts the Claude
 * runs with no tokens or no turns.
 */
export function dailyTokensPerTurn(runs: RunRecord[]): DailyTokens {
  return dailySeries(runs, runTokensPerTurn);
}

/** The daily medians, counts, totals and trends of a per-run value of the Claude runs. */
function dailySeries(runs: RunRecord[], valueOf: (run: RunRecord) => number | null): DailyTokens {
  const counted: { run: RunRecord; tokens: number; day: string }[] = [];
  let leftOut = 0;
  for (const run of runs) {
    if (!run.claude) continue;
    const tokens = valueOf(run);
    if (tokens === null) leftOut++;
    else counted.push({ run, tokens, day: utcDate(run.created_at) });
  }
  const sorted = counted.map((c) => c.day).sort();
  const days = sorted.length ? daysBetween(sorted[0], sorted[sorted.length - 1]) : [];
  const byWorkflow = new Map<string, typeof counted>();
  for (const c of counted) byWorkflow.set(c.run.workflow, [...(byWorkflow.get(c.run.workflow) ?? []), c]);
  const series = Array.from(byWorkflow)
    .filter(([, list]) => list.length >= WEEKLY_MIN_RUNS)
    .sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b))
    .map(([workflow, list]) => {
      const values = days.map((day) => list.filter((c) => c.day === day).map((c) => c.tokens));
      return {
        workflow,
        medianTokens: values.map(median),
        counts: values.map((v) => v.length),
        totals: values.map((v) => v.reduce((a, b) => a + b, 0)),
        trendTokens: Object.fromEntries(
          TOKEN_TREND_PERIODS.map((window) => [
            window,
            values.map((_, i) => median(values.slice(Math.max(0, i - window + 1), i + 1).flat())),
          ]),
        ) as Record<TokenTrendDays, (number | null)[]>,
      };
    });
  return { days, series, leftOut };
}

/** The UTC date of a time, `YYYY-MM-DD`. */
function utcDate(time: string): string {
  return new Date(time).toISOString().slice(0, 10);
}

/** Every UTC date from `first` to `last`, both `YYYY-MM-DD`. */
function daysBetween(first: string, last: string): string[] {
  const days: string[] = [];
  for (const day = new Date(`${first}T00:00:00Z`); utcDate(day.toISOString()) <= last; day.setUTCDate(day.getUTCDate() + 1)) {
    days.push(utcDate(day.toISOString()));
  }
  return days;
}

/** The folders a group of the tool-call chart (#3162) keeps by name; the rest sum under `other`. */
export const TOOL_CALL_FOLDERS = 8;

function sumInto(target: Record<string, number>, counts: Record<string, number> | undefined) {
  for (const [key, n] of Object.entries(counts ?? {})) target[key] = (target[key] ?? 0) + n;
}

const sortedRecord = (counts: Record<string, number>) => Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));

function toolCallGroup(list: ToolCalls[]): ToolCallGroup | null {
  if (list.length === 0) return null;
  const byTool: Record<string, number> = {};
  const bashKinds: Record<string, number> = {};
  const folderCounts: Record<string, number> = {};
  const perMessage: Record<string, number> = {};
  for (const t of list) {
    sumInto(byTool, t.by_tool);
    sumInto(bashKinds, t.bash_kinds);
    sumInto(folderCounts, t.folders);
    sumInto(perMessage, t.per_message);
  }
  const named = Object.entries(folderCounts)
    .filter(([folder]) => folder !== 'other')
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
  const rest = named.slice(TOOL_CALL_FOLDERS).reduce((sum, [, n]) => sum + n, folderCounts.other ?? 0);
  const folders = named.slice(0, TOOL_CALL_FOLDERS).map(([folder, calls]) => ({ folder, calls }));
  if (rest > 0) folders.push({ folder: 'other', calls: rest });
  const edits = present(list.map((t) => t.first_edit));
  return {
    runs: list.length,
    calls: list.reduce((sum, t) => sum + t.total, 0),
    byTool: sortedRecord(byTool),
    bashKinds: sortedRecord(bashKinds),
    folders,
    medianCalls: median(list.map((t) => t.total)),
    medianFirstEdit: median(edits),
    noEdit: list.length - edits.length,
    messages: Object.values(perMessage).reduce((a, b) => a + b, 0),
    singleCallMessages: perMessage['1'] ?? 0,
  };
}

/**
 * The tool calls of each Claude workflow (#3162), the runs that hit the turn limit
 * (`error_max_turns`) beside the rest. A workflow needs `WEEKLY_MIN_RUNS` runs with `tool_calls`; a
 * run filed before #3162, or whose log held no assistant message, has none and is not counted.
 */
export function toolCallStats(runs: RunRecord[]): WorkflowToolCalls[] {
  const byWorkflow = new Map<string, { stopped: ToolCalls[]; finished: ToolCalls[] }>();
  for (const run of runs) {
    const toolCalls = run.claude?.tool_calls;
    if (!toolCalls) continue;
    const entry = byWorkflow.get(run.workflow) ?? { stopped: [], finished: [] };
    (run.claude?.subtype === 'error_max_turns' ? entry.stopped : entry.finished).push(toolCalls);
    byWorkflow.set(run.workflow, entry);
  }
  return Array.from(byWorkflow)
    .filter(([, g]) => g.stopped.length + g.finished.length >= WEEKLY_MIN_RUNS)
    .sort(([a, x], [b, y]) => y.stopped.length + y.finished.length - (x.stopped.length + x.finished.length) || a.localeCompare(b))
    .map(([workflow, g]) => ({ workflow, stopped: toolCallGroup(g.stopped), finished: toolCallGroup(g.finished) }));
}

/** Sums the snapshots of one date across repositories. */
function snapshotsByDate(snapshots: IssueSnapshot[]): Map<string, LatestSnapshot> {
  const byDate = new Map<string, LatestSnapshot>();
  for (const s of snapshots) {
    const entry = byDate.get(s.date) ?? { date: s.date, counts: {}, openPrs: null };
    for (const [status, n] of Object.entries(s.counts ?? {})) entry.counts[status] = (entry.counts[status] ?? 0) + n;
    if (s.open_prs) {
      entry.openPrs = {
        draft: (entry.openPrs?.draft ?? 0) + s.open_prs.draft,
        ready: (entry.openPrs?.ready ?? 0) + s.open_prs.ready,
      };
    }
    byDate.set(s.date, entry);
  }
  return byDate;
}

export function latestSnapshot(snapshots: IssueSnapshot[]): LatestSnapshot | null {
  const byDate = snapshotsByDate(snapshots);
  const latest = Array.from(byDate.keys()).sort().pop();
  return latest ? byDate.get(latest)! : null;
}

/** One point per snapshot date for every status of any snapshot, 0 where a snapshot lacks it. */
export function statusSeries(snapshots: IssueSnapshot[]): StatusSeries {
  const byDate = snapshotsByDate(snapshots);
  const dates = Array.from(byDate.keys()).sort();
  const statuses = Array.from(new Set(snapshots.flatMap((s) => Object.keys(s.counts ?? {})))).sort();
  return {
    dates,
    series: statuses.map((status) => ({ status, counts: dates.map((d) => byDate.get(d)!.counts[status] ?? 0) })),
  };
}

/**
 * The completed issues with their cycle time, from the first label to the close, in seconds: a
 * `kind: 'issue'` with `state_reason: 'completed'` and a `first_label_at`. The slowest-issues table,
 * the cycle-time chart and the weekly median (#2065) all count these.
 */
export function completedIssueCycleTimes(items: ItemRecord[]): { item: ItemRecord & { first_label_at: string }; seconds: number }[] {
  const out: { item: ItemRecord & { first_label_at: string }; seconds: number }[] = [];
  for (const item of items) {
    if (item.kind !== 'issue' || item.state_reason !== 'completed' || !item.first_label_at) continue;
    const seconds = secondsBetween(item.first_label_at, item.closed_at);
    if (seconds === null) continue;
    out.push({ item: { ...item, first_label_at: item.first_label_at }, seconds });
  }
  return out;
}

/** The index of the bucket of `CYCLE_TIME_BUCKETS` that a cycle time counts in. */
export function cycleTimeBucket(seconds: number): number {
  const last = CYCLE_TIME_BUCKETS.length - 1;
  if (overCycleTimeCap(seconds)) return last;
  const i = CYCLE_TIME_BUCKETS.findIndex((b) => b.below !== null && seconds < b.below);
  return i === -1 ? last - 1 : i;
}

/**
 * The cycle-time chart's counts per period (#2064). A period ends at the newest `closed_at` of the
 * completed issues, not now: the records reach the deployment only when `stats/update` merges, so a
 * period counted back from now could be empty. An issue counts in a period of N days when it closed
 * later than that end minus N days.
 */
export function cycleTimeHistogram(items: ItemRecord[]): CycleTimeHistogram {
  const issues = completedIssueCycleTimes(items).map(({ item, seconds }) => ({
    closed: Date.parse(item.closed_at),
    closedAt: item.closed_at,
    seconds,
  }));
  let end: { closed: number; closedAt: string } | null = null;
  for (const issue of issues) if (!end || issue.closed > end.closed) end = issue;
  return {
    buckets: CYCLE_TIME_BUCKETS.map((b) => b.label),
    endAt: end?.closedAt ?? null,
    periods: CYCLE_TIME_PERIODS.map(({ period, days }) => {
      const counts = CYCLE_TIME_BUCKETS.map(() => 0);
      for (const issue of issues) {
        if (days !== null && end && !(issue.closed > end.closed - days * DAY * 1000)) continue;
        counts[cycleTimeBucket(issue.seconds)] += 1;
      }
      return { period, days, counts, total: counts.reduce((a, b) => a + b, 0) };
    }),
  };
}

/**
 * The completed issues that took longest from the first label to the close. An issue closes when its
 * PR merges through `Closes #n`, so `closed_at` stands in for the merge.
 */
export function slowestIssues(items: ItemRecord[], limit = SLOWEST_ISSUES): SlowIssue[] {
  return completedIssueCycleTimes(items)
    .map(({ item, seconds }) => ({
      repository: item.repository,
      number: item.number,
      url: `https://github.com/${item.repository}/issues/${item.number}`,
      firstLabelAt: item.first_label_at!,
      firstLinkedPrAt: item.first_linked_pr_at ?? null,
      closedAt: item.closed_at,
      seconds,
    }))
    .sort((a, b) => b.seconds - a.seconds || a.number - b.number)
    .slice(0, limit);
}

/** The Monday of the ISO week of a time, at 00:00 UTC. */
function mondayOf(time: string): Date {
  const d = new Date(time);
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  day.setUTCDate(day.getUTCDate() + 1 - (day.getUTCDay() || 7));
  return day;
}

/**
 * The Monday of an ISO week `YYYY-Www`, `YYYY-MM-DD` (#3286). 4 January is always in week 1, so
 * `2026-W01` starts on 2025-12-29 and `2027-W01` on 2027-01-04.
 */
export function isoWeekMonday(week: string): string {
  const monday = mondayOf(`${week.slice(0, 4)}-01-04T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() + (Number(week.slice(6)) - 1) * 7);
  return monday.toISOString().slice(0, 10);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The x tick labels of the days a chart shows, `YYYY-MM-DD` in order (#3286): `28 Dec`, with the
 * year on the first and on the first of each new year, `4 Jan 2027`. Pass only the ticks drawn, so
 * the year goes on a drawn tick when the stride skips the first Monday of a year.
 */
export function dateTickLabels(days: string[]): string[] {
  return days.map((day, i) => {
    const short = `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
    return i === 0 || days[i - 1].slice(0, 4) !== day.slice(0, 4) ? `${short} ${day.slice(0, 4)}` : short;
  });
}

/** Every ISO week from the week of `firstTime` to the week `last`, `YYYY-Www`, 7 days at a time. */
function weeksBetween(firstTime: string, last: string): string[] {
  // The Monday of the first week, so each step of 7 days lands in the next ISO week.
  const day = mondayOf(firstTime);
  const weeks: string[] = [];
  for (let week = isoWeek(day.toISOString()); week <= last; week = isoWeek(day.toISOString())) {
    weeks.push(week);
    day.setUTCDate(day.getUTCDate() + 7);
  }
  return weeks;
}

/**
 * The median completion time of the issues closed in each ISO week (#2065), with the outliers left
 * out and with them in. The page has no item records, so the summary carries both for its checkbox.
 */
export function weeklyCompletion(items: ItemRecord[]): WeeklyCompletion {
  const byWeek = new Map<string, number[]>();
  let first: string | null = null;
  for (const { item, seconds } of completedIssueCycleTimes(items)) {
    const week = isoWeek(item.closed_at);
    byWeek.set(week, [...(byWeek.get(week) ?? []), seconds]);
    if (first === null || item.closed_at < first) first = item.closed_at;
  }
  const last = Array.from(byWeek.keys()).sort().pop();
  const weeks = first && last ? weeksBetween(first, last) : [];
  const series = (keep: (s: number) => boolean): CompletionSeries => {
    const values = weeks.map((w) => (byWeek.get(w) ?? []).filter(keep));
    return { medianSeconds: values.map(median), counts: values.map((v) => v.length) };
  };
  return {
    weeks,
    withoutOutliers: series((s) => !overCycleTimeCap(s)),
    withOutliers: series(() => true),
  };
}

export function summarizeStats({ runs, issues, items }: StatsRecords): StatsSummary {
  const latestRunAt =
    runs
      .map((r) => r.created_at)
      .sort()
      .pop() ?? null;
  return {
    latestRunAt,
    workflows: workflowStats(runs),
    ciJobs: ciJobStats(runs),
    weekly: weeklySeries(runs),
    dailyTokens: dailyTokens(runs),
    dailyTokensPerTurn: dailyTokensPerTurn(runs),
    toolCalls: toolCallStats(runs),
    latestSnapshot: latestSnapshot(issues),
    statuses: statusSeries(issues),
    slowestIssues: slowestIssues(items),
    cycleTime: cycleTimeHistogram(items),
    weeklyCompletion: weeklyCompletion(items),
  };
}

/** A duration as `m:ss`, or `h:mm:ss` from an hour, or `Nd hh:mm` from a day; `–` for none. */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '–';
  const s = Math.round(seconds);
  const days = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(h)}:${pad(m)}`;
  if (h > 0) return `${h}:${pad(m)}:${pad(sec)}`;
  return `${m}:${pad(sec)}`;
}

/** A token count as `950`, `950k` or `1.6M`; `–` for none. */
export function formatTokens(tokens: number | null): string {
  if (tokens === null) return '–';
  if (tokens >= 999_500) return `${(tokens / 1e6).toFixed(1)}M`;
  if (tokens >= 1e3) return `${Math.round(tokens / 1e3)}k`;
  return String(Math.round(tokens));
}
