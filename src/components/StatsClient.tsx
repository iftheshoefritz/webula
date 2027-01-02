'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Bar, Line } from 'react-chartjs-2';
import { BarController, BarElement, Chart, CategoryScale, LinearScale, LineController, LineElement, PointElement, Tooltip } from 'chart.js';
import {
  CYCLE_TIME_CAP_SECONDS,
  DEFAULT_CYCLE_TIME_PERIOD,
  DEFAULT_TOKEN_TREND_DAYS,
  TOKEN_TREND_PERIODS,
  WEEKLY_MIN_RUNS,
  formatDuration,
  formatTokens,
  isoWeek,
  isoWeekMonday,
  dateTickLabels,
} from '../lib/stats';
import type { CycleTimeHistogram, StatsSummary, TokenTrendDays, ToolCallGroup, WorkflowToolCalls } from '../lib/stats';
import { STATS_FIXTURE, statsFixtureAllowed } from '../lib/statsFixture';

Chart.register(LineController, LineElement, PointElement, BarController, BarElement, LinearScale, CategoryScale, Tooltip);

type LoadState = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; stats: StatsSummary };

/** A distinct colour for series `i` of `n`. */
function seriesColor(i: number, n: number): string {
  return `hsl(${Math.round((360 * i) / Math.max(n, 1))}, 70%, 60%)`;
}

/**
 * The colour of each name, from the sorted list of all of them (#3140): a workflow or a status keeps
 * its colour on every chart, whichever of the others a chart leaves out. A new name shifts the others.
 */
function colorsByName(names: Iterable<string>): ReadonlyMap<string, string> {
  const sorted = [...new Set(names)].sort((a, b) => a.localeCompare(b));
  return new Map(sorted.map((name, i) => [name, seriesColor(i, sorted.length)]));
}

/**
 * The width, in CSS px, that one x tick of `LineChart`'s `xTick` needs: the widest label,
 * `28 Dec 2026`, and a gap. One stride serves every tick, so it fits the widest.
 */
const X_TICK_PX = 80;

const usd = (n: number | null) => (n === null ? '–' : `$${n.toFixed(2)}`);
const date = (iso: string | null) => (iso ? iso.slice(0, 10) : '–');

/**
 * A line chart with its legend as HTML under the canvas (#1989): a wrapping list of toggles, one per
 * series, so every series has an entry at any width. The Chart.js legend drops the rows it has no
 * room for, with no sign that it did. A hidden series is kept by its label, which stays stable when
 * the data changes.
 *
 * `colors` gives a series the colour of its label, so it matches on every chart; a series with no
 * entry takes a colour by its position.
 *
 * A series with a `trend` gets a second, dashed line in its colour (#2368), with no points and no
 * tooltip, hidden with the series by its toggle. One more toggle hides and shows every trend line.
 */
function LineChart({
  labels,
  series,
  yTitle,
  unitSeconds,
  formatPoint,
  countLabel,
  legendTestId,
  spanGaps = true,
  xTick,
  formatTitle,
  colors,
}: {
  labels: string[];
  /** `counts`, with `countLabel`, adds the count behind each point to its tooltip. */
  series: { label: string; data: (number | null)[]; counts?: number[]; trend?: (number | null)[] }[];
  yTitle: string;
  /** The seconds in one unit of y, for a tooltip that reads as a duration. */
  unitSeconds?: number;
  /** A tooltip line after the series label, for a point that is not a duration; wins over `unitSeconds`. */
  formatPoint?: (seriesIndex: number, dataIndex: number, y: number) => string;
  countLabel?: string;
  legendTestId: string;
  /** False leaves a null point as a break in the line, as the weekly completion chart's empty weeks (#2065). */
  spanGaps?: boolean;
  /**
   * The day, `YYYY-MM-DD`, that the x tick of a label stands for, or null for no tick: the label and
   * its grid line are not drawn. `dateTickLabels` names the ticks drawn (#3286). Every label otherwise.
   */
  xTick?: (label: string) => string | null;
  /** The tooltip title of a label; the label itself otherwise. */
  formatTitle?: (label: string) => string;
  /** The colour of a series by its label (#3140). */
  colors?: ReadonlyMap<string, string>;
}) {
  const color = (label: string, i: number) => colors?.get(label) ?? seriesColor(i, series.length);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const [trendsShown, setTrendsShown] = useState(true);
  const hasTrends = series.some((s) => s.trend);
  const toggle = (label: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  return (
    <>
      <div className="relative h-56 sm:h-72 w-full">
        <Line
          data={{
            labels,
            datasets: series
              .map((s, i) => ({
                label: s.label,
                data: s.data,
                borderColor: color(s.label, i),
                backgroundColor: color(s.label, i),
                spanGaps,
                tension: 0.2,
                hidden: hidden.has(s.label),
              }))
              .concat(
                series.flatMap((s, i) =>
                  s.trend
                    ? [
                        {
                          label: `${s.label} trend`,
                          data: s.trend,
                          borderColor: color(s.label, i),
                          backgroundColor: color(s.label, i),
                          spanGaps,
                          tension: 0.2,
                          hidden: hidden.has(s.label) || !trendsShown,
                          borderDash: [6, 4],
                          borderWidth: 2,
                          pointRadius: 0,
                          pointHoverRadius: 0,
                          pointHitRadius: 0,
                        },
                      ]
                    : [],
                ),
              ),
          }}
          options={{
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            scales: {
              ...(xTick
                ? {
                    x: {
                      ticks: {
                        autoSkip: false,
                        maxRotation: 0,
                        // Every `stride`th tick, so each has X_TICK_PX of the chart's width: 14 weeks
                        // of labels overlap on a phone. The year goes on the ticks drawn, so the
                        // labels follow the stride.
                        callback(this: { chart: { width: number } }, _value: unknown, index: number) {
                          if (xTick(labels[index] ?? '') === null) return null;
                          const ticked = labels.flatMap((l, i) => (xTick(l) === null ? [] : [i]));
                          const stride = Math.max(1, Math.ceil((ticked.length * X_TICK_PX) / Math.max(this.chart.width, 1)));
                          const shown = ticked.filter((_, k) => k % stride === 0);
                          const at = shown.indexOf(index);
                          return at < 0 ? null : dateTickLabels(shown.map((i) => xTick(labels[i])!))[at];
                        },
                      },
                    },
                  }
                : {}),
              y: { beginAtZero: true, title: { display: true, text: yTitle } },
            },
            plugins: {
              legend: { display: false },
              tooltip:
                unitSeconds || formatPoint
                  ? {
                      // The trend lines come after the series and have no tooltip of their own.
                      filter: (item: { datasetIndex: number }) => item.datasetIndex < series.length,
                      callbacks: {
                        ...(formatTitle ? { title: (items: { label: string }[]) => formatTitle(items[0]?.label ?? '') } : {}),
                        label: (ctx) => {
                          const y = ctx.parsed.y ?? 0;
                          const value = formatPoint
                            ? formatPoint(ctx.datasetIndex, ctx.dataIndex, y)
                            : formatDuration(y * (unitSeconds ?? 1));
                          const n = series[ctx.datasetIndex]?.counts?.[ctx.dataIndex];
                          const count = n === undefined || !countLabel ? '' : ` (${n} ${countLabel})`;
                          return `${ctx.dataset.label}: ${value}${count}`;
                        },
                      },
                    }
                  : {},
            },
          }}
        />
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-3xs" data-testid={legendTestId}>
        {series.map((s, i) => {
          const shown = !hidden.has(s.label);
          return (
            <li key={s.label}>
              <button
                type="button"
                aria-pressed={shown}
                onClick={() => toggle(s.label)}
                className={`flex items-center gap-1 rounded px-1 py-0.5 hover:bg-white/10 ${shown ? 'text-gray-200' : 'text-gray-500 line-through'}`}
              >
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: color(s.label, i), opacity: shown ? 1 : 0.3 }}
                />
                {s.label}
              </button>
            </li>
          );
        })}
        {hasTrends && (
          <li>
            <button
              type="button"
              aria-pressed={trendsShown}
              onClick={() => setTrendsShown((v) => !v)}
              className={`flex items-center gap-1 rounded px-1 py-0.5 hover:bg-white/10 ${trendsShown ? 'text-gray-200' : 'text-gray-500 line-through'}`}
            >
              <span
                aria-hidden="true"
                className="inline-block w-4 border-t-2 border-dashed border-gray-300"
                style={{ opacity: trendsShown ? 1 : 0.3 }}
              />
              Trend lines
            </button>
          </li>
        )}
      </ul>
    </>
  );
}

/** A bar chart of one series, with no legend. */
function BarChart({ labels, data, yTitle }: { labels: string[]; data: number[]; yTitle: string }) {
  return (
    <div className="relative h-56 sm:h-72 w-full">
      <Bar
        data={{ labels, datasets: [{ label: yTitle, data, backgroundColor: seriesColor(0, 1) }] }}
        options={{
          maintainAspectRatio: false,
          scales: {
            y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: yTitle } },
          },
          plugins: { legend: { display: false } },
        }}
      />
    </div>
  );
}

/** The two groups of the tool-call charts (#3162), in the order of their bars. */
const TOOL_CALL_GROUPS = [
  { key: 'stopped', label: 'Hit the turn limit' },
  { key: 'finished', label: 'Other runs' },
] as const;

const percent = (n: number, of: number) => (of > 0 ? Math.round((1000 * n) / of) / 10 : 0);

/**
 * One horizontal bar per group (#3162), stacked to 100%: each key's share of the group's total, with
 * the legend as a list under the canvas in each key's colour of `colors`.
 */
function StackedShareChart({
  groups,
  countsOf,
  colors,
  testId,
}: {
  groups: { label: string; group: ToolCallGroup }[];
  countsOf: (group: ToolCallGroup) => Record<string, number>;
  colors: ReadonlyMap<string, string>;
  testId: string;
}) {
  const keys = [...new Set(groups.flatMap((g) => Object.keys(countsOf(g.group))))].sort((a, b) => a.localeCompare(b));
  const totals = groups.map((g) => Object.values(countsOf(g.group)).reduce((a, b) => a + b, 0));
  return (
    <>
      <div className="relative w-full" style={{ height: 40 + 32 * groups.length }}>
        <Bar
          data={{
            labels: groups.map((g) => g.label),
            datasets: keys.map((key, i) => ({
              label: key,
              data: groups.map((g, j) => percent(countsOf(g.group)[key] ?? 0, totals[j])),
              backgroundColor: colors.get(key) ?? seriesColor(i, keys.length),
            })),
          }}
          options={{
            indexAxis: 'y',
            maintainAspectRatio: false,
            scales: {
              x: { stacked: true, max: 100, ticks: { callback: (v) => `${v}%` } },
              y: { stacked: true },
            },
            plugins: {
              legend: { display: false },
              tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.x}%` } },
            },
          }}
        />
      </div>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-3xs text-gray-200" data-testid={testId}>
        {keys.map((key, i) => (
          <li key={key} className="flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: colors.get(key) ?? seriesColor(i, keys.length) }}
            />
            {key}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * The tool calls of one Claude workflow (#3162): the runs that hit the turn limit beside the rest, by
 * tool, by kind of Bash command and by folder, with the median calls and first edit.
 */
function WorkflowToolCallsView({
  stats,
  toolColors,
  kindColors,
}: {
  stats: WorkflowToolCalls;
  toolColors: ReadonlyMap<string, string>;
  kindColors: ReadonlyMap<string, string>;
}) {
  const groups = TOOL_CALL_GROUPS.flatMap(({ key, label }) => (stats[key] ? [{ key, label, group: stats[key] }] : []));
  const folders = [...new Set(groups.flatMap((g) => g.group.folders.map((f) => f.folder)))].sort((a, b) =>
    a === 'other' ? 1 : b === 'other' ? -1 : 0,
  );
  const folderCalls = (group: ToolCallGroup, folder: string) => group.folders.find((f) => f.folder === folder)?.calls ?? 0;
  const slug = stats.workflow.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <div className="mb-6" data-testid={`stats-tool-calls-${slug}`}>
      <h3 className="mb-1 text-xs font-semibold text-white">{stats.workflow}</h3>
      <div className="overflow-x-auto">
        <table className="text-2xs">
          <thead>
            <tr className="border-b border-white/20">
              <th className={th}>Runs</th>
              <th className={th}>Count</th>
              <th className={th}>Median calls</th>
              <th className={th}>Median first edit</th>
              <th className={th}>No edit</th>
              <th className={th}>One call per message</th>
            </tr>
          </thead>
          <tbody>
            {groups.map(({ key, label, group }) => (
              <tr key={key} className="border-b border-white/10">
                <td className={td}>{label}</td>
                <td className={tdNum}>{group.runs}</td>
                <td className={tdNum}>{group.medianCalls ?? '–'}</td>
                <td className={tdNum}>{group.medianFirstEdit === null ? '–' : `call ${group.medianFirstEdit}`}</td>
                <td className={tdNum}>{group.noEdit}</td>
                <td className={tdNum}>{percent(group.singleCallMessages, group.messages)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 mb-1 text-2xs text-gray-300">Calls by tool</p>
      <StackedShareChart groups={groups} countsOf={(g) => g.byTool} colors={toolColors} testId={`stats-tool-calls-${slug}-tools`} />
      <p className="mt-3 mb-1 text-2xs text-gray-300">Bash commands by kind</p>
      <StackedShareChart groups={groups} countsOf={(g) => g.bashKinds} colors={kindColors} testId={`stats-tool-calls-${slug}-kinds`} />
      <p className="mt-3 mb-1 text-2xs text-gray-300">Folders the calls name</p>
      <div className="overflow-x-auto">
        <table className="text-2xs" data-testid={`stats-tool-calls-${slug}-folders`}>
          <thead>
            <tr className="border-b border-white/20">
              <th className={th}>Folder</th>
              {groups.map(({ key, label }) => (
                <th key={key} className={th}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {folders.map((folder) => (
              <tr key={folder} className="border-b border-white/10">
                <td className={td}>{folder}</td>
                {groups.map(({ key, group }) => (
                  <td key={key} className={tdNum}>
                    {percent(folderCalls(group, folder), group.calls)}%
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * The cycle time of the completed issues, first label to close, as a histogram (#2064), with a filter
 * of the period by `closed_at`. The periods end at the newest close of the records (`stats.ts`).
 */
function CycleTimeChart({ cycleTime }: { cycleTime: CycleTimeHistogram }) {
  const [selected, setSelected] = useState(DEFAULT_CYCLE_TIME_PERIOD);
  const period = cycleTime.periods.find((p) => p.period === selected) ?? cycleTime.periods[0];
  const label = (days: number | null) => (days === null ? 'All' : `Last ${days} days`);
  return (
    <>
      <ul className="mb-2 flex flex-wrap gap-2 text-2xs" data-testid="stats-cycle-time-periods">
        {cycleTime.periods.map((p) => (
          <li key={p.period}>
            <button
              type="button"
              aria-pressed={p.period === period.period}
              onClick={() => setSelected(p.period)}
              className={`rounded px-2 py-0.5 hover:bg-white/20 ${p.period === period.period ? 'bg-white/20 text-white' : 'bg-white/5 text-gray-300'}`}
            >
              {label(p.days)}
            </button>
          </li>
        ))}
      </ul>
      <p className="mb-2 text-2xs text-gray-400" data-testid="stats-cycle-time-caption">
        {period.total} {period.total === 1 ? 'issue' : 'issues'} closed
        {period.days === null ? '' : ` in the ${period.days} days`} to {date(cycleTime.endAt)}.
      </p>
      {period.total === 0 ? (
        <p className="text-2xs text-gray-400">No completed issue in this period.</p>
      ) : (
        <BarChart labels={cycleTime.buckets} data={period.counts} yTitle="issues" />
      )}
      <p className="mt-2 text-3xs text-gray-400">
        Completed issues only, from the first label to the close. The last bar counts every issue over 30 days.
      </p>
    </>
  );
}

const th = 'px-2 py-1 text-left font-semibold whitespace-nowrap';
const td = 'px-2 py-1 whitespace-nowrap';
const tdNum = `${td} text-right tabular-nums`;

function Section({ title, children, testId }: { title: string; children: React.ReactNode; testId: string }) {
  return (
    <section className="mb-8" data-testid={testId}>
      <h2 className="text-sm font-semibold mb-2 text-white">{title}</h2>
      {children}
    </section>
  );
}

/**
 * The median completion time, first label to close, of the issues closed in each ISO week (#2065).
 * An issue above `CYCLE_TIME_CAP_SECONDS` is an outlier, left out until "Show outliers" is ticked.
 */
function WeeklyCompletionChart({ completion }: { completion: StatsSummary['weeklyCompletion'] }) {
  const [showOutliers, setShowOutliers] = useState(false);
  const shown = showOutliers ? completion.withOutliers : completion.withoutOutliers;
  return (
    <>
      <label className="mb-2 flex items-center gap-2 text-2xs">
        <input
          type="checkbox"
          checked={showOutliers}
          onChange={(e) => setShowOutliers(e.target.checked)}
          data-testid="stats-weekly-completion-outliers"
        />
        Show outliers
      </label>
      <LineChart
        labels={completion.weeks}
        series={[
          {
            label: 'Median completion time',
            data: shown.medianSeconds.map((v) => (v === null ? null : Math.round(v / 360) / 10)),
            counts: shown.counts,
          },
        ]}
        yTitle="hours"
        unitSeconds={3600}
        countLabel="issues"
        legendTestId="stats-weekly-completion-legend"
        spanGaps={false}
        xTick={isoWeekMonday}
      />
      <p className="mt-2 text-3xs text-gray-400">
        Completed issues, from the first label to the close, by the week of the close. An outlier takes more than{' '}
        {CYCLE_TIME_CAP_SECONDS / 86400} days. A week with no issue is a gap.
      </p>
    </>
  );
}

/** The x tick of a UTC day: the day itself for a Monday, the first day of an ISO week; null for any other day. */
function mondayTick(day: string): string | null {
  return new Date(`${day}T00:00:00Z`).getUTCDay() === 1 ? day : null;
}

/**
 * The units of the two token charts: per run (#2116) in millions, per turn (#3102) in thousands, as
 * a turn holds a few tens of thousands of tokens.
 */
const TOKEN_CHARTS = {
  run: { testId: 'stats-daily-tokens', divisor: 1e6, yTitle: 'million tokens' },
  turn: { testId: 'stats-daily-turn-tokens', divisor: 1e3, yTitle: 'thousand tokens' },
} as const;

/**
 * The median tokens per run (#2116) or per turn (#3102) of each Claude workflow by UTC day: input,
 * cache and output tokens together, all models of a run together. The x axis has a tick for each
 * ISO week, on its Monday. The tooltip names the day and its week, and adds the runs counted (and,
 * per run, the day's total). Both charts share the window of the trend lines, which `StatsView` holds.
 */
function DailyTokensChart({
  tokens,
  per,
  colors,
  trendDays,
  setTrendDays,
}: {
  tokens: StatsSummary['dailyTokens'];
  per: keyof typeof TOKEN_CHARTS;
  colors: ReadonlyMap<string, string>;
  trendDays: TokenTrendDays;
  setTrendDays: (days: TokenTrendDays) => void;
}) {
  const { testId, divisor, yTitle } = TOKEN_CHARTS[per];
  // Two decimals of the unit.
  const scale = (v: number | null) => (v === null ? null : Math.round(v / (divisor / 100)) / 100);
  return (
    <>
      <ul className="mb-2 flex flex-wrap gap-2 text-2xs" data-testid={`${testId}-trend-periods`}>
        {TOKEN_TREND_PERIODS.map((days) => (
          <li key={days}>
            <button
              type="button"
              aria-pressed={days === trendDays}
              onClick={() => setTrendDays(days)}
              className={`rounded px-2 py-0.5 hover:bg-white/20 ${days === trendDays ? 'bg-white/20 text-white' : 'bg-white/5 text-gray-300'}`}
            >
              {days}-day trend
            </button>
          </li>
        ))}
      </ul>
      <LineChart
        labels={tokens.days}
        series={tokens.series.map((s) => ({
          label: s.workflow,
          data: s.medianTokens.map(scale),
          counts: s.counts,
          trend: s.trendTokens[trendDays].map(scale),
        }))}
        yTitle={yTitle}
        formatPoint={(i, j) => {
          const s = tokens.series[i];
          const med = formatTokens(s?.medianTokens[j] ?? null);
          return per === 'run' ? `${med} median, ${formatTokens(s?.totals[j] ?? null)} total` : `${med} median per turn`;
        }}
        countLabel="runs"
        legendTestId={`${testId}-legend`}
        colors={colors}
        xTick={mondayTick}
        formatTitle={(day) => `${day} (${isoWeek(day)})`}
      />
      {per === 'run' ? (
        <p className="mt-2 text-3xs text-gray-400" data-testid={`${testId}-caption`}>
          Input, cache and output tokens together, by the UTC day the run was created; a tick marks the Monday of each ISO week. A workflow
          needs {WEEKLY_MIN_RUNS} runs with tokens for a line, and the line joins the days with a run across the days with none. A dashed
          line in the same colour is the trend: the median per run of the {trendDays} days that end on the day. {tokens.leftOut} Claude{' '}
          {tokens.leftOut === 1 ? 'run is' : 'runs are'} left out for no token counts: Claude stopped at once, the log printed a short
          result record, or the run is older than the 90 days of log retention and was filed before the cache counts were kept.
        </p>
      ) : (
        <p className="mt-2 text-3xs text-gray-400" data-testid={`${testId}-caption`}>
          The tokens of each run, counted as on the chart above, divided by its turns; each point is the median of those runs of the UTC
          day. A workflow needs {WEEKLY_MIN_RUNS} such runs for a line. A dashed line in the same colour is the trend: the median per run of
          the {trendDays} days that end on the day, the same window as the chart above. {tokens.leftOut} Claude{' '}
          {tokens.leftOut === 1 ? 'run is' : 'runs are'} left out for no token counts or no turns: the turns are unknown when the log had
          expired before they were recorded.
        </p>
      )}
    </>
  );
}

export function StatsView({ stats }: { stats: StatsSummary }) {
  // The window of the trend lines (#2368), one for both token charts (#3102): a short one shows when a
  // change landed, a long one the direction.
  const [trendDays, setTrendDays] = useState<TokenTrendDays>(DEFAULT_TOKEN_TREND_DAYS);
  const showCancelled = stats.workflows.some((w) => w.cancelled > 0);
  const showOther = stats.workflows.some((w) => w.other > 0);
  // One colour per workflow on every chart (#3140). The series are added in case a chart names a
  // workflow the table does not.
  const workflowColors = colorsByName(
    [stats.workflows, stats.weekly.series, stats.dailyTokens.series, stats.dailyTokensPerTurn.series].flatMap((l) =>
      l.map((w) => w.workflow),
    ),
  );
  const statusColors = colorsByName(stats.statuses.series.map((s) => s.status));
  // A tool or a kind of command keeps its colour in every workflow's chart (#3162).
  const toolGroups = stats.toolCalls.flatMap((w) => [w.stopped, w.finished]).filter((g): g is ToolCallGroup => g !== null);
  const toolColors = colorsByName(toolGroups.flatMap((g) => Object.keys(g.byTool)));
  const kindColors = colorsByName(toolGroups.flatMap((g) => Object.keys(g.bashKinds)));
  return (
    <div data-testid="stats-view">
      <p className="mb-6 text-gray-400" data-testid="stats-lag">
        Latest run: {date(stats.latestRunAt)}. Latest issue snapshot: {date(stats.latestSnapshot?.date ?? null)}. Workflow runs only; cloud
        sessions are not recorded.
      </p>

      <Section title="Workflows" testId="stats-workflows">
        <div className="overflow-x-auto">
          <table className="text-2xs min-w-full">
            <thead>
              <tr className="border-b border-white/20">
                <th className={th}>Workflow</th>
                <th className={th}>Runs</th>
                <th className={th}>Median</th>
                <th className={th}>90th pct</th>
                <th className={th}>Not success</th>
                <th className={th}>Failure</th>
                {showCancelled && <th className={th}>Cancelled</th>}
                {showOther && <th className={th}>Other</th>}
                <th className={th}>Median turns</th>
                <th className={th}>Median cost*</th>
                <th className={th}>Total cost*</th>
              </tr>
            </thead>
            <tbody>
              {stats.workflows.map((w) => (
                <tr key={w.workflow} className="border-b border-white/10">
                  <td className={td}>{w.workflow}</td>
                  <td className={tdNum}>{w.runs}</td>
                  <td className={tdNum}>{formatDuration(w.medianSeconds)}</td>
                  <td className={tdNum}>{formatDuration(w.p90Seconds)}</td>
                  <td className={tdNum}>{Math.round((100 * w.notSuccess) / w.runs)}%</td>
                  <td className={tdNum}>{w.failure}</td>
                  {showCancelled && <td className={tdNum}>{w.cancelled}</td>}
                  {showOther && <td className={tdNum}>{w.other}</td>}
                  <td className={tdNum}>{w.medianTurns ?? '–'}</td>
                  <td className={tdNum}>{usd(w.medianCostUsd)}</td>
                  <td className={tdNum}>{usd(w.totalCostUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-3xs text-gray-400">
          Duration: from the start of the run to its end. &ldquo;Not success&rdquo; is the share of runs with any conclusion other than
          success, cancelled runs too. Turns and cost count only the runs where Claude ran. *Cost is an estimate at API prices; the
          workflows run on a subscription.
        </p>
      </Section>

      <Section title="CI jobs" testId="stats-ci-jobs">
        <div className="overflow-x-auto">
          <table className="text-2xs">
            <thead>
              <tr className="border-b border-white/20">
                <th className={th}>Job</th>
                <th className={th}>Runs</th>
                <th className={th}>Median</th>
                <th className={th}>90th pct</th>
              </tr>
            </thead>
            <tbody>
              {stats.ciJobs.map((j) => (
                <tr key={j.job} className="border-b border-white/10">
                  <td className={td}>{j.job}</td>
                  <td className={tdNum}>{j.runs}</td>
                  <td className={tdNum}>{formatDuration(j.medianSeconds)}</td>
                  <td className={tdNum}>{formatDuration(j.p90Seconds)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Median duration by week" testId="stats-weekly">
        <LineChart
          labels={stats.weekly.weeks}
          series={stats.weekly.series.map((s) => ({
            label: s.workflow,
            data: s.medianSeconds.map((v) => (v === null ? null : Math.round(v / 6) / 10)),
          }))}
          yTitle="minutes"
          unitSeconds={60}
          legendTestId="stats-weekly-legend"
          colors={workflowColors}
          xTick={isoWeekMonday}
        />
      </Section>

      <Section title="Median tokens per run by day" testId="stats-daily-tokens">
        <DailyTokensChart tokens={stats.dailyTokens} per="run" colors={workflowColors} trendDays={trendDays} setTrendDays={setTrendDays} />
      </Section>

      <Section title="Median tokens per turn by day" testId="stats-daily-turn-tokens">
        <DailyTokensChart
          tokens={stats.dailyTokensPerTurn}
          per="turn"
          colors={workflowColors}
          trendDays={trendDays}
          setTrendDays={setTrendDays}
        />
      </Section>

      <Section title="Tool calls" testId="stats-tool-calls">
        {stats.toolCalls.length === 0 ? (
          <p className="text-2xs text-gray-400">No workflow has {WEEKLY_MIN_RUNS} runs with tool calls yet.</p>
        ) : (
          stats.toolCalls.map((w) => <WorkflowToolCallsView key={w.workflow} stats={w} toolColors={toolColors} kindColors={kindColors} />)
        )}
        <p className="mt-2 text-3xs text-gray-400" data-testid="stats-tool-calls-caption">
          The tool calls of the main thread of each run, subagents left out, of the Claude workflows with {WEEKLY_MIN_RUNS} runs whose log
          held them; a run filed before the calls were kept, or whose log printed only its result, has none. The runs that hit the turn
          limit are beside the others. Each bar is the share of the group&rsquo;s calls, or of its Bash calls. A call counts under each
          folder it names, so a folder column does not sum to 100%. The first edit is the index of the first call that edits a file.
        </p>
      </Section>

      <Section title="Issues by status" testId="stats-statuses">
        {stats.latestSnapshot ? (
          <>
            <p className="mb-2 text-2xs text-gray-400">On {stats.latestSnapshot.date}:</p>
            <ul className="mb-4 flex flex-wrap gap-2 text-2xs">
              {Object.entries(stats.latestSnapshot.counts)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([status, n]) => (
                  <li key={status} className="rounded bg-white/10 px-2 py-0.5">
                    {status}: <span className="tabular-nums">{n}</span>
                  </li>
                ))}
              {stats.latestSnapshot.openPrs && (
                <>
                  <li className="rounded bg-white/10 px-2 py-0.5">open PRs, draft: {stats.latestSnapshot.openPrs.draft}</li>
                  <li className="rounded bg-white/10 px-2 py-0.5">open PRs, ready: {stats.latestSnapshot.openPrs.ready}</li>
                </>
              )}
            </ul>
            <LineChart
              labels={stats.statuses.dates}
              series={stats.statuses.series.map((s) => ({ label: s.status, data: s.counts }))}
              yTitle="issues"
              legendTestId="stats-statuses-legend"
              colors={statusColors}
            />
          </>
        ) : (
          <p className="text-2xs text-gray-400">No snapshot yet.</p>
        )}
      </Section>

      <Section title="Cycle time of completed issues" testId="stats-cycle-time">
        <CycleTimeChart cycleTime={stats.cycleTime} />
      </Section>

      <Section title="Median completion time by week" testId="stats-weekly-completion">
        <WeeklyCompletionChart completion={stats.weeklyCompletion} />
      </Section>

      <Section title="Slowest issues, first label to close" testId="stats-slowest-issues">
        <div className="overflow-x-auto">
          <table className="text-2xs">
            <thead>
              <tr className="border-b border-white/20">
                <th className={th}>Issue</th>
                <th className={th}>Took</th>
                <th className={th}>First label</th>
                <th className={th}>First PR</th>
                <th className={th}>Closed</th>
              </tr>
            </thead>
            <tbody>
              {stats.slowestIssues.map((issue) => (
                <tr key={`${issue.repository}#${issue.number}`} className="border-b border-white/10">
                  <td className={td}>
                    <a href={issue.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
                      #{issue.number}
                    </a>
                  </td>
                  <td className={tdNum}>{formatDuration(issue.seconds)}</td>
                  <td className={td}>{date(issue.firstLabelAt)}</td>
                  <td className={td}>{date(issue.firstLinkedPrAt)}</td>
                  <td className={td}>{date(issue.closedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-3xs text-gray-400">
          Completed issues only. An issue closes when its PR merges, so the close stands in for the merge.
        </p>
      </Section>
    </div>
  );
}

/**
 * The stats page (#1417). The stats come from `/api/stats`, which answers every visitor (#1990); only
 * the deck builder's Stats link is for early-access users.
 */
export default function StatsClient() {
  const searchParams = useSearchParams();
  const useFixture = statsFixtureAllowed() && searchParams.get('fixture') === '1';
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  useEffect(() => {
    if (useFixture) return;
    let cancelled = false;
    fetch('/api/stats', { cache: 'no-store' })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) setState({ kind: 'error' });
        else setState({ kind: 'ready', stats: (await res.json()) as StatsSummary });
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [useFixture]);

  let body: React.ReactNode;
  if (useFixture) body = <StatsView stats={STATS_FIXTURE} />;
  else if (state.kind === 'error') body = <p data-testid="stats-error">The stats could not be loaded.</p>;
  else if (state.kind === 'ready') body = <StatsView stats={state.stats} />;
  else body = <p className="text-gray-400">Loading…</p>;

  return (
    <div className="min-h-screen bg-gradient-page font-body text-text-primary">
      <div className="max-w-5xl mx-auto px-3 py-6 sm:px-4 sm:py-10">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h1 className="text-2xl font-bold text-white">Agent stats</h1>
          <Link href="/decks" className="text-2xs underline hover:text-white">
            Deck builder
          </Link>
        </div>
        {body}
      </div>
    </div>
  );
}
