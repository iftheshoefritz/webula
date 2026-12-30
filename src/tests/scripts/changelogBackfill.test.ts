import { mondayOf as libMondayOf } from '../../lib/changelog';
import {
  changelogFileDate,
  closedIssues,
  commitItem,
  isoWeek,
  isUserFacing,
  mondayOf,
  prItem,
  worksheets,
} from '../../../scripts/changelog/backfill.mjs';

describe('the changelog backfill (#3163)', () => {
  it('names the ISO week, and its Monday agrees with the page', () => {
    expect(isoWeek('2026-12-30')).toBe('2026-W53');
    expect(isoWeek('2027-01-04')).toBe('2027-W01');
    expect(isoWeek('2023-03-27')).toBe('2023-W13');
    for (const date of ['2026-12-27', '2027-01-01', '2024-02-29', '2023-03-27']) expect(mondayOf(date)).toBe(libMondayOf(date));
  });

  it('drops the areas no player sees', () => {
    expect(isUserFacing('Practice table: a thing (#1)')).toBe(true);
    expect(isUserFacing('Stats: a thing')).toBe(false);
    expect(isUserFacing('Tooling: a thing')).toBe(false);
    expect(isUserFacing('A title with no area')).toBe(true);
  });

  it('reads a pull request and a commit', () => {
    expect(prItem({ number: 5, title: 'Search: x', merged_at: '2026-12-30T10:00:00Z', body: 'Closes #4\nfixes #2' })).toEqual({
      kind: 'pr',
      number: 5,
      date: '2026-12-30',
      title: 'Search: x',
      closes: [2, 4],
    });
    expect(prItem({ number: 6, title: 'x', merged_at: null, body: '' })).toBeNull();
    expect(closedIssues(null)).toEqual([]);
    expect(commitItem('a1b2c3d4e5f6\t2023-03-27T10:00:00+02:00\tInitial commit')).toEqual({
      kind: 'commit',
      sha: 'a1b2c3d',
      date: '2023-03-27',
      title: 'Initial commit',
    });
    expect(changelogFileDate('# 2026-12-28\n\n- A: b (#1)\n')).toBe('2026-12-28');
    expect(changelogFileDate('- A: b (#1)\n')).toBeNull();
  });

  it('writes sorted worksheets for the weeks no file covers, the same on a second run', () => {
    const items = [
      { kind: 'pr', number: 9, date: '2026-12-29', title: 'Search: b', closes: [] },
      { kind: 'pr', number: 3, date: '2026-12-22', title: 'Search: covered', closes: [] },
      { kind: 'pr', number: 8, date: '2026-12-29', title: 'Search: a', closes: [] },
      { kind: 'pr', number: 7, date: '2026-12-28', title: 'Stats: dropped', closes: [] },
      { kind: 'commit', sha: 'abcdef0', date: '2023-03-28', title: 'Initial page' },
    ];
    const first = worksheets(items, ['2026-12-21']);
    expect(first.map((s) => [s.week, s.monday, s.items.map((i) => i.title)])).toEqual([
      ['2023-W13', '2023-03-27', ['Initial page']],
      ['2026-W53', '2026-12-28', ['Search: a', 'Search: b']],
    ]);
    expect(JSON.stringify(worksheets([...items].reverse(), ['2026-12-21']))).toBe(JSON.stringify(first));
  });
});
