/**
 * @jest-environment node
 */

import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const mockGetToken = jest.fn();
jest.mock('next-auth/jwt', () => ({ getToken: (...args: unknown[]) => mockGetToken(...args) }));

// The route reads a small folder of invented records, not the real stats/ folder: that one grows with
// every merge of `stats/update`, and aggregating it timed the test out in CI (#3281).
jest.mock('../../lib/statsServer', () => {
  const actual = jest.requireActual('../../lib/statsServer');
  const fixtureDir = jest.requireActual('path').join(__dirname, '..', 'fixtures', 'stats');
  return { ...actual, readStatsSummary: () => actual.readStatsSummary(fixtureDir) };
});

import { GET } from '../../app/api/stats/route';
import { STATS_DIR } from '../../lib/statsServer';

describe('/api/stats (#1417)', () => {
  it('gives every caller the aggregated stats (#1990)', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual([
      'ciJobs',
      'cycleTime',
      'dailyTokens',
      'dailyTokensPerTurn',
      'latestRunAt',
      'latestSnapshot',
      'slowestIssues',
      'statuses',
      'toolCalls',
      'weekly',
      'weeklyCompletion',
      'workflows',
    ]);
    expect(body.workflows.length).toBeGreaterThan(0);
    // The invented records fill every key of the summary.
    expect(body.latestSnapshot).not.toBeNull();
    for (const series of [body.weekly, body.dailyTokens, body.dailyTokensPerTurn]) {
      expect(series.series.length).toBeGreaterThan(0);
    }
    expect(body.toolCalls.length).toBeGreaterThan(0);
    expect(body.slowestIssues.length).toBeGreaterThan(0);
    expect(body.ciJobs.map((j: { job: string }) => j.job)).toEqual(['test', 'typecheck', 'lint', 'build']);
  });

  it('answers a signed-out caller and a caller who is not early-access with the stats (#1990)', async () => {
    const original = process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS;
    process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS = 'early@example.com';
    try {
      for (const token of [null, { email: 'other@example.com' }]) {
        mockGetToken.mockResolvedValue(token);
        const response = await GET();
        expect(response.status).toBe(200);
        expect((await response.json()).workflows.length).toBeGreaterThan(0);
      }
      expect(mockGetToken).not.toHaveBeenCalled();
    } finally {
      process.env.NEXT_PUBLIC_EARLY_ACCESS_EMAILS = original;
    }
  });

  // A cheap check of the real folder that aggregates nothing (#3281): each kind has a month file, and
  // the first lines of the newest one parse as records.
  it.each(['runs', 'issues', 'items'])('has records of %s in the real stats/ folder', (kind) => {
    const files = readdirSync(join(STATS_DIR, kind))
      .filter((name) => name.endsWith('.jsonl'))
      .sort();
    expect(files.length).toBeGreaterThan(0);
    const lines = readFileSync(join(STATS_DIR, kind, files[files.length - 1]), 'utf-8')
      .split('\n')
      .filter((line) => line.trim())
      .slice(0, 3);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(typeof JSON.parse(line).repository).toBe('string');
  });

  it('keeps no stats file under public/', () => {
    expect(existsSync(join(process.cwd(), 'public', 'stats'))).toBe(false);
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? (entry.name === 'cardimages' ? [] : walk(join(dir, entry.name))) : [entry.name],
      );
    expect(walk(join(process.cwd(), 'public')).filter((name) => name.endsWith('.jsonl'))).toEqual([]);
  });
});
