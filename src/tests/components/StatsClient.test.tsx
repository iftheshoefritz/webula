let mockSearchParams = new URLSearchParams();
jest.mock('next/navigation', () => ({ useSearchParams: () => mockSearchParams }));

// The mock records the datasets of each chart, so a test can read their `hidden`.
type MockDataset = {
  label: string;
  hidden?: boolean;
  data: (number | null)[];
  spanGaps?: boolean;
  borderColor?: string;
  borderDash?: number[];
  pointRadius?: number;
};
const mockCharts: MockDataset[][] = [];
// The x tick callback of each chart, at the same index as its datasets in `mockCharts`.
type MockTick = ((this: { chart: { width: number } }, value: unknown, index: number) => string | null) | undefined;
const mockTicks: MockTick[] = [];
const mockBars: { labels: string[]; data: number[] }[] = [];
jest.mock('react-chartjs-2', () => ({
  Line: ({ data, options }: { data: { datasets: MockDataset[] }; options?: { scales?: { x?: { ticks?: { callback?: MockTick } } } } }) => {
    mockCharts.push(data.datasets);
    mockTicks.push(options?.scales?.x?.ticks?.callback);
    return <div data-testid="line-chart" />;
  },
  Bar: ({ data }: { data: { labels: string[]; datasets: { data: number[] }[] } }) => {
    mockBars.push({ labels: data.labels, data: data.datasets[0].data });
    return <div data-testid="bar-chart" />;
  },
}));

jest.mock(
  'next/link',
  () =>
    function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
      return <a href={href}>{children}</a>;
    },
);

import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import StatsClient from '../../components/StatsClient';
import { STATS_FIXTURE } from '../../lib/statsFixture';

const env = process.env as Record<string, string | undefined>;

describe('StatsClient (#1417)', () => {
  const originalEnv = env.NODE_ENV;
  let fetchMock: jest.Mock;
  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    env.NODE_ENV = originalEnv;
  });

  it('shows an error when the route fails', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    await act(async () => {
      render(<StatsClient />);
    });
    expect(screen.getByTestId('stats-error')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-view')).not.toBeInTheDocument();
  });

  it('shows the stats the route returns to a signed-out visitor, with no sign-in (#1990)', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => STATS_FIXTURE });
    await act(async () => {
      render(<StatsClient />);
    });
    expect(fetchMock).toHaveBeenCalledWith('/api/stats', expect.anything());
    expect(screen.getByTestId('stats-view')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-sign-in')).not.toBeInTheDocument();
    expect(screen.queryByText(/Sign in/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-denied')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('stats-workflows')).getByText('Claude Issue Implementation')).toBeInTheDocument();
    expect(screen.getByText('typecheck')).toBeInTheDocument();
    const link = screen.getByText(`#${STATS_FIXTURE.slowestIssues[0].number}`);
    expect(link).toHaveAttribute('href', STATS_FIXTURE.slowestIssues[0].url);
  });

  it('renders the fixture with ?fixture=1 in development, without the route', async () => {
    env.NODE_ENV = 'development';
    mockSearchParams = new URLSearchParams('fixture=1');
    await act(async () => {
      render(<StatsClient />);
    });
    expect(screen.getByTestId('stats-view')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the tool calls of each Claude workflow, the stopped runs beside the rest (#3162)', async () => {
    env.NODE_ENV = 'development';
    mockSearchParams = new URLSearchParams('fixture=1');
    await act(async () => {
      render(<StatsClient />);
    });
    const section = screen.getByTestId('stats-tool-calls');
    const impl = within(section).getByTestId('stats-tool-calls-claude-issue-implementation');
    // A row of the table and a column of the folders each.
    expect(within(impl).getAllByText('Hit the turn limit')).toHaveLength(2);
    expect(within(impl).getAllByText('Other runs')).toHaveLength(2);
    expect(within(impl).getByTestId('stats-tool-calls-claude-issue-implementation-tools')).toHaveTextContent('Bash');
    expect(within(impl).getByTestId('stats-tool-calls-claude-issue-implementation-kinds')).toHaveTextContent('read');
    expect(within(impl).getByTestId('stats-tool-calls-claude-issue-implementation-folders')).toHaveTextContent('src/lib/cards');
    // The Visual Check runs never hit the turn limit, so they have one group.
    const visual = within(section).getByTestId('stats-tool-calls-claude-visual-check');
    expect(within(visual).queryByText('Hit the turn limit')).not.toBeInTheDocument();
  });

  it('gives every series of the weekly chart a legend toggle that hides and shows it (#1989)', async () => {
    env.NODE_ENV = 'development';
    mockSearchParams = new URLSearchParams('fixture=1');
    await act(async () => {
      render(<StatsClient />);
    });
    const legend = screen.getByTestId('stats-weekly-legend');
    const buttons = within(legend).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(STATS_FIXTURE.weekly.series.map((s) => s.workflow));
    // The fixture's rare workflow is in the table and not in the chart.
    expect(within(screen.getByTestId('stats-workflows')).getByText('Copilot code review')).toBeInTheDocument();
    expect(within(legend).queryByText('Copilot code review')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('stats-statuses-legend')).getAllByRole('button')).toHaveLength(STATS_FIXTURE.statuses.series.length);

    const weeklyChart = () => mockCharts.filter((c) => c.length === buttons.length && c[0].label === buttons[0].textContent).pop()!;
    const label = buttons[1].textContent!;
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(buttons[1]);
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'false');
    expect(
      weeklyChart()
        .filter((d) => d.hidden)
        .map((d) => d.label),
    ).toEqual([label]);
    fireEvent.click(buttons[1]);
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'true');
    expect(weeklyChart().some((d) => d.hidden)).toBe(false);
  });

  it('charts the cycle time of the completed issues of the selected period (#2064)', async () => {
    env.NODE_ENV = 'development';
    mockSearchParams = new URLSearchParams('fixture=1');
    await act(async () => {
      render(<StatsClient />);
    });
    const section = screen.getByTestId('stats-cycle-time');
    const buttons = within(screen.getByTestId('stats-cycle-time-periods')).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Last 7 days', 'Last 30 days', 'Last 90 days', 'All']);
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'true');
    const period = (key: string) => STATS_FIXTURE.cycleTime.periods.find((p) => p.period === key)!;
    expect(mockBars[mockBars.length - 1]).toEqual({ labels: STATS_FIXTURE.cycleTime.buckets, data: period('30d').counts });
    expect(within(section).getByTestId('stats-cycle-time-caption')).toHaveTextContent(
      `${period('30d').total} issues closed in the 30 days`,
    );

    fireEvent.click(buttons[0]);
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'false');
    expect(mockBars[mockBars.length - 1].data).toEqual(period('7d').counts);
    expect(period('7d').total).not.toBe(period('30d').total);
    expect(within(section).getByTestId('stats-cycle-time-caption')).toHaveTextContent(`${period('7d').total} issues closed in the 7 days`);
  });

  it('shows the empty state for a period with no completed issue (#2064)', async () => {
    const stats = {
      ...STATS_FIXTURE,
      cycleTime: {
        ...STATS_FIXTURE.cycleTime,
        periods: STATS_FIXTURE.cycleTime.periods.map((p) => ({ ...p, counts: p.counts.map(() => 0), total: 0 })),
      },
    };
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => stats });
    await act(async () => {
      render(<StatsClient />);
    });
    expect(within(screen.getByTestId('stats-cycle-time')).getByText('No completed issue in this period.')).toBeInTheDocument();
    expect(within(screen.getByTestId('stats-cycle-time')).queryByTestId('bar-chart')).not.toBeInTheDocument();
  });

  it('charts the weekly median completion time, outliers hidden until the checkbox shows them (#2065)', async () => {
    env.NODE_ENV = 'development';
    mockSearchParams = new URLSearchParams('fixture=1');
    await act(async () => {
      render(<StatsClient />);
    });
    const section = screen.getByTestId('stats-weekly-completion');
    const checkbox = within(section).getByRole('checkbox', { name: 'Show outliers' });
    expect(checkbox).not.toBeChecked();
    const chart = () => mockCharts.filter((c) => c[0].label === 'Median completion time').pop()!;
    const hours = (v: number | null) => (v === null ? null : Math.round(v / 360) / 10);
    const { weeks, withoutOutliers, withOutliers } = STATS_FIXTURE.weeklyCompletion;
    expect(chart()[0].data).toEqual(withoutOutliers.medianSeconds.map(hours));
    expect(chart()[0].data).toHaveLength(weeks.length);
    expect(chart()[0].data).toContain(null);
    // An empty week is a break in the line, not a straight span across it.
    expect(chart()[0].spanGaps).toBe(false);
    // Each week's tick is its Monday's date, with the year on the first and on the first of 2027 (#3286).
    const tick = mockTicks[mockCharts.lastIndexOf(chart())]!;
    const ticks = weeks.map((_, i) => tick.call({ chart: { width: 5000 } }, i, i));
    expect(weeks[0]).toBe('2026-W18');
    expect(ticks[0]).toBe('27 Apr 2026');
    expect(ticks.slice(-2)).toEqual(['28 Dec', '4 Jan 2027']);

    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(chart()[0].data).toEqual(withOutliers.medianSeconds.map(hours));
    expect(chart()[0].data).not.toEqual(withoutOutliers.medianSeconds.map(hours));
  });

  it('charts the median tokens per run of each Claude workflow by day, with a tick per week, toggles and a caption (#2116)', async () => {
    env.NODE_ENV = 'development';
    mockSearchParams = new URLSearchParams('fixture=1');
    await act(async () => {
      render(<StatsClient />);
    });
    const { days, series, leftOut } = STATS_FIXTURE.dailyTokens;
    const legend = screen.getByTestId('stats-daily-tokens-legend');
    const buttons = within(legend).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual([...series.map((s) => s.workflow), 'Trend lines']);
    expect(buttons.length).toBeGreaterThanOrEqual(3);
    // Claude Issue Outcome has only null counts in the fixture, so it has no line.
    expect(within(legend).queryByText('Claude Issue Outcome')).not.toBeInTheDocument();
    const isTokens = (c: MockDataset[]) =>
      c.length === 2 * series.length &&
      c[0].data.length === days.length &&
      c[0].data[0] === Math.round((series[0].medianTokens[0] ?? 0) / 1e4) / 100;
    const chart = () => mockCharts.filter(isTokens).pop()!;
    expect(chart()[0].data).toContain(null);
    // A tick on each Monday, named by its date, with the year on the first and on the first of 2027
    // (#3286), and none on the other days.
    const tick = mockTicks[mockCharts.lastIndexOf(chart())]!;
    const ticks = (width: number) => days.map((_, i) => tick.call({ chart: { width } }, i, i));
    expect(days[0]).toBe('2026-10-12');
    expect(ticks(1200)[0]).toBe('12 Oct 2026');
    expect(ticks(1200)[7]).toBe('19 Oct');
    expect(ticks(1200)[days.indexOf('2027-01-04')]).toBe('4 Jan 2027');
    expect(ticks(1200).filter((t) => t !== null)).toHaveLength(Math.ceil(days.length / 7));
    expect(ticks(1200)[1]).toBeNull();
    // On a narrow chart, every fifth week keeps its tick; the stride skips 2027.
    expect(ticks(250).filter((t) => t !== null)).toEqual(['12 Oct 2026', '16 Nov', '21 Dec']);
    expect(
      ticks(1200)
        .concat(ticks(250))
        .filter((t) => t !== null && /^W\d\d$/.test(t)),
    ).toEqual([]);
    fireEvent.click(buttons[0]);
    expect(
      chart()
        .filter((d) => d.hidden)
        .map((d) => d.label),
    ).toEqual([series[0].workflow, `${series[0].workflow} trend`]);
    expect(leftOut).toBeGreaterThan(0);
    expect(screen.getByTestId('stats-daily-tokens-caption')).toHaveTextContent(`${leftOut} Claude runs are left out`);
  });

  it('draws a dashed trend line in the colour of each workflow, toggled with its line and all together (#2368)', async () => {
    env.NODE_ENV = 'development';
    mockSearchParams = new URLSearchParams('fixture=1');
    await act(async () => {
      render(<StatsClient />);
    });
    const { series } = STATS_FIXTURE.dailyTokens;
    const legend = screen.getByTestId('stats-daily-tokens-legend');
    // The per-run chart, not the per-turn chart (#3102), which has the same labels.
    const perRun = series[0].medianTokens.map((v) => (v === null ? null : Math.round(v / 1e4) / 100));
    const chart = () =>
      mockCharts
        .filter((c) => c.some((d) => d.label === `${series[0].workflow} trend`) && JSON.stringify(c[0].data) === JSON.stringify(perRun))
        .pop()!;
    const trends = () => chart().slice(series.length);
    expect(trends().map((d) => d.label)).toEqual(series.map((s) => `${s.workflow} trend`));
    trends().forEach((d, i) => {
      expect(d.borderColor).toBe(chart()[i].borderColor);
      expect(d.borderDash).toEqual([6, 4]);
      expect(d.pointRadius).toBe(0);
      expect(d.data).toEqual(series[i].trendTokens[28].map((v) => (v === null ? null : Math.round(v / 1e4) / 100)));
    });
    expect(trends().every((d) => !d.hidden)).toBe(true);
    const all = within(legend).getByRole('button', { name: 'Trend lines' });
    expect(all).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(all);
    expect(all).toHaveAttribute('aria-pressed', 'false');
    expect(trends().every((d) => d.hidden)).toBe(true);
    expect(
      chart()
        .slice(0, series.length)
        .some((d) => d.hidden),
    ).toBe(false);
    fireEvent.click(all);
    expect(trends().some((d) => d.hidden)).toBe(false);
  });

  it('gives each workflow one colour on every chart, its legend swatch and its trend line too (#3140)', async () => {
    env.NODE_ENV = 'development';
    mockSearchParams = new URLSearchParams('fixture=1');
    await act(async () => {
      render(<StatsClient />);
    });
    const charts = [STATS_FIXTURE.weekly.series, STATS_FIXTURE.dailyTokens.series, STATS_FIXTURE.dailyTokensPerTurn.series];
    const names = charts.map((series) => series.map((s) => s.workflow));
    // The fixture leaves a workflow out of one chart and keeps it on another, which shifted the
    // colours of the others when a colour followed the position of a series.
    expect(names.some((a) => names.some((b) => a.some((w) => !b.includes(w))))).toBe(true);
    const colorOf = new Map<string, string>();
    for (const testId of ['stats-weekly-legend', 'stats-daily-tokens-legend', 'stats-daily-turn-tokens-legend']) {
      for (const button of within(screen.getByTestId(testId)).getAllByRole('button')) {
        const name = button.textContent ?? '';
        if (name === 'Trend lines') continue;
        const swatch = (button.querySelector('span') as HTMLElement).style.backgroundColor;
        if (!colorOf.has(name)) colorOf.set(name, swatch);
        expect([name, swatch]).toEqual([name, colorOf.get(name)]);
      }
    }
    expect(new Set(colorOf.values()).size).toBe(colorOf.size);
    // The datasets of the latest render of each workflow chart: its lines and its trend lines.
    const workflows = new Set(names.flat());
    const latest = names.map((n) => mockCharts.filter((c) => c.length >= n.length && n.every((w, i) => c[i].label === w)).pop()!);
    const datasetColors = new Map<string, string>();
    for (const chart of latest) {
      for (const d of chart) {
        const workflow = d.label.replace(/ trend$/, '');
        expect(workflows.has(workflow)).toBe(true);
        if (!datasetColors.has(workflow)) datasetColors.set(workflow, d.borderColor!);
        expect([d.label, d.borderColor]).toEqual([d.label, datasetColors.get(workflow)]);
      }
    }
  });

  it('picks the window of the trend lines, 28 days first, with the caption naming it (#2368)', async () => {
    env.NODE_ENV = 'development';
    mockSearchParams = new URLSearchParams('fixture=1');
    await act(async () => {
      render(<StatsClient />);
    });
    const { series } = STATS_FIXTURE.dailyTokens;
    const toMillions = (v: number | null) => (v === null ? null : Math.round(v / 1e4) / 100);
    // The per-run chart, not the per-turn chart (#3102), which has the same labels.
    const perRun = series[0].medianTokens.map((v) => (v === null ? null : Math.round(v / 1e4) / 100));
    const chart = () =>
      mockCharts
        .filter((c) => c.some((d) => d.label === `${series[0].workflow} trend`) && JSON.stringify(c[0].data) === JSON.stringify(perRun))
        .pop()!;
    const trends = () => chart().slice(series.length);
    const periods = screen.getByTestId('stats-daily-tokens-trend-periods');
    const buttons = within(periods).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['7-day trend', '28-day trend']);
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'true');
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'false');
    const caption = screen.getByTestId('stats-daily-tokens-caption');
    expect(caption).toHaveTextContent('the median per run of the 28 days that end on the day');
    trends().forEach((d, i) => expect(d.data).toEqual(series[i].trendTokens[28].map(toMillions)));
    // The fixture's windows differ, so the switch is visible in the data.
    expect(series[0].trendTokens[7]).not.toEqual(series[0].trendTokens[28]);

    fireEvent.click(buttons[0]);
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'false');
    expect(caption).toHaveTextContent('the median per run of the 7 days that end on the day');
    trends().forEach((d, i) => expect(d.data).toEqual(series[i].trendTokens[7].map(toMillions)));
    // The daily medians stay as they were.
    chart()
      .slice(0, series.length)
      .forEach((d, i) => expect(d.data).toEqual(series[i].medianTokens.map(toMillions)));
  });

  it('charts the median tokens per turn by day, with toggles, the trend window it shares with the per-run chart and a caption (#3102)', async () => {
    env.NODE_ENV = 'development';
    mockSearchParams = new URLSearchParams('fixture=1');
    await act(async () => {
      render(<StatsClient />);
    });
    const { days, series, leftOut } = STATS_FIXTURE.dailyTokensPerTurn;
    expect(screen.getByTestId('stats-daily-turn-tokens')).toHaveTextContent('Median tokens per turn by day');
    const legend = screen.getByTestId('stats-daily-turn-tokens-legend');
    expect(
      within(legend)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([...series.map((s) => s.workflow), 'Trend lines']);
    expect(series.length).toBeGreaterThanOrEqual(3);
    const toThousands = (v: number | null) => (v === null ? null : Math.round(v / 10) / 100);
    const perTurn = series[0].medianTokens.map(toThousands);
    const chart = () =>
      mockCharts.filter((c) => c.length === 2 * series.length && JSON.stringify(c[0].data) === JSON.stringify(perTurn)).pop()!;
    expect(chart()[0].data).toHaveLength(days.length);
    chart()
      .slice(0, series.length)
      .forEach((d, i) => expect(d.data).toEqual(series[i].medianTokens.map(toThousands)));
    chart()
      .slice(series.length)
      .forEach((d, i) => expect(d.data).toEqual(series[i].trendTokens[28].map(toThousands)));
    // A run with tokens and no turns: counted per run, left out per turn.
    expect(leftOut).toBe(STATS_FIXTURE.dailyTokens.leftOut + 1);
    const caption = screen.getByTestId('stats-daily-turn-tokens-caption');
    expect(caption).toHaveTextContent(`${leftOut} Claude runs are left out for no token counts or no turns`);
    expect(caption).toHaveTextContent('the median per run of the 28 days that end on the day');

    // One window for both charts: a pick on either moves both.
    const runButtons = within(screen.getByTestId('stats-daily-tokens-trend-periods')).getAllByRole('button');
    const turnButtons = within(screen.getByTestId('stats-daily-turn-tokens-trend-periods')).getAllByRole('button');
    fireEvent.click(turnButtons[0]);
    expect(runButtons[0]).toHaveAttribute('aria-pressed', 'true');
    expect(turnButtons[0]).toHaveAttribute('aria-pressed', 'true');
    expect(caption).toHaveTextContent('the median per run of the 7 days that end on the day');
    expect(screen.getByTestId('stats-daily-tokens-caption')).toHaveTextContent('the median per run of the 7 days that end on the day');
    chart()
      .slice(series.length)
      .forEach((d, i) => expect(d.data).toEqual(series[i].trendTokens[7].map(toThousands)));
    fireEvent.click(runButtons[1]);
    expect(turnButtons[1]).toHaveAttribute('aria-pressed', 'true');
  });

  it('never renders the fixture in production', async () => {
    env.NODE_ENV = 'production';
    mockSearchParams = new URLSearchParams('fixture=1');
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    await act(async () => {
      render(<StatsClient />);
    });
    expect(screen.queryByTestId('stats-view')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/stats', expect.anything());
  });
});
