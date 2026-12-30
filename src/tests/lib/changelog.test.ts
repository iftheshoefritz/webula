import fs from 'fs';
import path from 'path';

import {
  groupByWeek,
  mondayOf,
  parseChangelogFile,
  readChangelogEntries,
  refUrl,
  unauthorizedDeckNames,
  type ChangelogEntry,
} from '../../lib/changelog';

const ROOT = path.join(__dirname, '..', '..', '..');

describe('parseChangelogFile (#3163)', () => {
  it('reads the date, the area, the line and the refs of each bullet', () => {
    const entries = parseChangelogFile(
      '3163.md',
      '# 2026-12-30\n\n- About: a page with the changelog (#3163)\n- Deck builder: older work (a1b2c3d, #12)\n',
    );
    expect(entries).toEqual([
      { file: '3163.md', date: '2026-12-30', area: 'About', text: 'a page with the changelog', refs: [{ kind: 'number', number: 3163 }] },
      {
        file: '3163.md',
        date: '2026-12-30',
        area: 'Deck builder',
        text: 'older work',
        refs: [
          { kind: 'commit', sha: 'a1b2c3d' },
          { kind: 'number', number: 12 },
        ],
      },
    ]);
  });

  it.each([
    ['no date line', '- About: a line (#1)\n'],
    ['an impossible date', '# 2026-02-30\n\n- About: a line (#1)\n'],
    ['no blank line', '# 2026-12-30\n- About: a line (#1)\n'],
    ['no entry', '# 2026-12-30\n\n'],
    ['a bullet with no ref', '# 2026-12-30\n\n- About: a line\n'],
    ['a bullet with no area', '# 2026-12-30\n\n- a line (#1)\n'],
    ['a blank line between bullets', '# 2026-12-30\n\n- About: a (#1)\n\n- About: b (#2)\n'],
  ])('throws with the file name on %s', (_why, content) => {
    expect(() => parseChangelogFile('bad.md', content)).toThrow('changelog/bad.md');
  });

  it('links a number to its issue or pull request, and a hash to its commit', () => {
    expect(refUrl({ kind: 'number', number: 3163 })).toBe('https://github.com/iftheshoefritz/webula/issues/3163');
    expect(refUrl({ kind: 'commit', sha: 'a1b2c3d' })).toBe('https://github.com/iftheshoefritz/webula/commit/a1b2c3d');
  });
});

describe('groupByWeek', () => {
  const entry = (file: string, date: string, text: string): ChangelogEntry => ({ file, date, area: 'Search', text, refs: [] });

  it('groups by ISO week, newest week first and newest date first in a week', () => {
    const weeks = groupByWeek([
      entry('2026-W52.md', '2026-12-21', 'old'),
      entry('2026-W53.md', '2026-12-28', 'monday'),
      entry('3163.md', '2026-12-30', 'wednesday'),
      entry('3164.md', '2027-01-03', 'sunday'),
    ]);
    expect(weeks.map((w) => [w.monday, w.entries.map((e) => e.text)])).toEqual([
      ['2026-12-28', ['sunday', 'wednesday', 'monday']],
      ['2026-12-21', ['old']],
    ]);
  });

  it('takes the Monday of the ISO week', () => {
    expect(mondayOf('2026-12-28')).toBe('2026-12-28');
    expect(mondayOf('2027-01-03')).toBe('2026-12-28');
  });
});

describe('the changelog/ folder', () => {
  const entries = readChangelogEntries(path.join(ROOT, 'changelog'));

  it('parses every file', () => {
    expect(entries.length).toBeGreaterThan(0);
  });

  it('names no Championship deck, nor its player, that its owner has not cleared', () => {
    const decks = JSON.parse(fs.readFileSync(path.join(ROOT, 'championship-decks', 'index.json'), 'utf8'));
    const found = entries.flatMap((e) => unauthorizedDeckNames(e, decks).map((name) => `changelog/${e.file}: ${name}`));
    expect(found).toEqual([]);
  });

  it('fails on an entry that names a deck with authorizedUse: false', () => {
    const decks = [
      { deckName: 'Invented Secret Deck', player: 'Pat Q', authorizedUse: false },
      { deckName: 'Invented Open Deck', player: 'Sam R', authorizedUse: true },
    ];
    const [named] = parseChangelogFile('x.md', '# 2026-12-30\n\n- Deck builder: play the invented secret deck (#1)\n');
    const [open] = parseChangelogFile('y.md', '# 2026-12-30\n\n- Deck builder: play the Invented Open Deck of Sam R (#1)\n');
    expect(unauthorizedDeckNames(named, decks)).toEqual(['Invented Secret Deck']);
    expect(unauthorizedDeckNames(open, decks)).toEqual([]);
  });
});
