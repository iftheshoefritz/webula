// The bold runs of a dilemma (#1978). Every card of the join tests is invented.
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  formatDilemmaRequirementsTsv,
  joinDilemmaRequirements,
  parseDilemmaRequirementsTsv,
  requirementRuns,
} from '../../lib/dilemmaRequirementsRule.js';
import { dilemmaRequirementsOf } from '../../lib/dilemmaRequirements';

const card = (CollectorsInfo: string, Name: string, Type: string, Text: string) => ({ CollectorsInfo, Name, Type, Text });
const row = (CollectorsInfo: string, Name: string, Requirements: string) => ({ CollectorsInfo, Name, Requirements });

describe('joinDilemmaRequirements', () => {
  const QUANDARY = card(
    '90V001',
    'Invented Quandary',
    'Dilemma',
    'Unless you have Diplomacy and 2 Law, randomly select a Medical personnel to be stopped.',
  );
  const PUZZLE = card('90V002', 'Invented Puzzle', 'Dilemma', 'Unless you have Cunning>30, all your personnel are stopped.');
  const RIDDLE = card('90V003', 'Invented Riddle', 'Dilemma', 'Randomly select a personnel to be stopped.');
  const EVENT = card('90V004', 'Invented Event', 'Event', 'Unless you have Diplomacy, draw a card.');

  it('carries the runs to the key of their card', () => {
    const joined = joinDilemmaRequirements(
      [QUANDARY, PUZZLE, EVENT],
      [row('90V002', 'Invented Puzzle', 'Cunning>30'), row('90V001', 'Invented Quandary', 'Diplomacy and 2 Law')],
    );
    expect(joined.byKey.get('90V001\tInvented Quandary')).toBe('Diplomacy and 2 Law');
    expect(joined.byKey.get('90V002\tInvented Puzzle')).toBe('Cunning>30');
    expect(joined.rows.map((r) => r.Name)).toEqual(['Invented Puzzle', 'Invented Quandary']);
    expect([joined.stale, joined.dropped, joined.missing]).toEqual([[], [], []]);
  });

  it('drops and reports the row of a renamed card', () => {
    const gone = row('90V001', 'Invented Quandery', 'Diplomacy and 2 Law');
    const joined = joinDilemmaRequirements([QUANDARY], [gone]);
    expect(joined.dropped).toEqual([gone]);
    expect(joined.rows).toEqual([]);
    expect(joined.missing).toEqual([QUANDARY]);
  });

  it('reports a run that is no longer in the text, and still carries it', () => {
    const stale = row('90V002', 'Invented Puzzle', 'Cunning>32');
    const joined = joinDilemmaRequirements([PUZZLE], [stale]);
    expect(joined.stale).toEqual([{ row: stale, run: 'Cunning>32' }]);
    expect(joined.byKey.get('90V002\tInvented Puzzle')).toBe('Cunning>32');
    expect(joined.rows).toEqual([stale]);
  });

  it('reports a dilemma with no row, and never a card of another type', () => {
    const joined = joinDilemmaRequirements([RIDDLE, EVENT, RIDDLE], []);
    expect(joined.missing).toEqual([RIDDLE]);
  });

  it('writes the file back as it reads it', () => {
    const text = 'CollectorsInfo\tName\tRequirements\n90V001\tInvented Quandary\tDiplomacy | 2 Law\n';
    expect(formatDilemmaRequirementsTsv(parseDilemmaRequirementsTsv(text))).toBe(text);
  });
});

describe('dilemmaRequirementsOf', () => {
  it('splits the runs, and reads a row with none as undefined', () => {
    expect(dilemmaRequirementsOf({ requirements: 'diplomacy | 2 law' })).toEqual(['diplomacy', '2 law']);
    expect(dilemmaRequirementsOf({ requirements: '' })).toBeUndefined();
    expect(dilemmaRequirementsOf({})).toBeUndefined();
    expect(dilemmaRequirementsOf(undefined)).toBeUndefined();
    expect(requirementRuns(' | a |  | b')).toEqual(['a', 'b']);
  });
});

describe('the Requirements of the card data', () => {
  const root = join(__dirname, '..', '..', '..');
  // The file read by hand, in printed case: each field in quotes, an inner quote doubled.
  const [header, ...lines] = readFileSync(join(root, 'public', 'cards_with_processed_columns.txt'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((field) => field.replace(/^"(.*)"$/, '$1').replace(/""/g, '"')));
  const data = lines.map((values) => Object.fromEntries(header.map((h, i) => [h, values[i] ?? ''])));
  const rows = parseDilemmaRequirementsTsv(readFileSync(join(root, 'data', 'dilemma_requirements.tsv'), 'utf8'));

  it("belong to dilemmas, and each run is in its dilemma's text", () => {
    const withRuns = data.filter((c) => c.Requirements);
    expect(withRuns.length).toBeGreaterThan(0);
    for (const c of withRuns) {
      expect([c.Name, c.Type]).toEqual([c.Name, 'Dilemma']);
      for (const run of requirementRuns(c.Requirements)) expect([c.Name, run, c.gametext.includes(run)]).toEqual([c.Name, run, true]);
    }
  });

  it('carry every row of data/dilemma_requirements.tsv to its card', () => {
    const carried = new Map(data.map((c) => [`${c.CollectorsInfo}\t${c.Name}`, c.Requirements]));
    expect(rows.filter((r) => carried.get(`${r.CollectorsInfo}\t${r.Name}`) !== r.Requirements)).toEqual([]);
  });
});
