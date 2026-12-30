// #3096: card text always applies to attributes, so every read of the bot's label takes the attributes on the table.
// `pileTableInputOf` builds the reader of the table once for the whole group and its ship: one per personnel doubled the
// time of the label.
jest.mock('../../../app/decks/practice/tableView', () => {
  const actual = jest.requireActual('../../../app/decks/practice/tableView');
  return { ...actual, tableReadOf: jest.fn(actual.tableReadOf) };
});

import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { type CardInstance, initialTableState, MISSION_SLOTS, type TableState } from '../../../app/decks/practice/tableReducer';
import { tableReadOf } from '../../../app/decks/practice/tableView';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, name: id.toLowerCase(), originalName: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});

const tableWithCrew = (size: number): TableState => {
  const crew = Array.from({ length: size }, (_, i) =>
    card(`Person ${i}`, { type: 'personnel', skills: 'Physics', integrity: 5, cunning: 5, strength: 5 }),
  );
  return {
    ...initialTableState,
    opponent: 'bot',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('Space', { type: 'mission', missiontype: 's', skills: 'Physics', points: 35 }) : null,
      ships: i === 0 ? [card('Ship', { type: 'ship', range: 7, weapons: 6, shields: 6 }, { crew })] : [],
      awayTeam: [],
      underMission: [],
    })),
  };
};

describe('the reader of the table in pileTableInputOf (#3096)', () => {
  it.each([1, 9])('is built once for a crew of %i and its ship', (size) => {
    const table = tableWithCrew(size);
    (tableReadOf as jest.Mock).mockClear();
    const input = pileTableInputOf(table, 0, 'Ship');
    expect(input.cards).toHaveLength(size);
    expect(input.ship).toMatchObject({ range: 7, weapons: 6, shields: 6 });
    expect(tableReadOf).toHaveBeenCalledTimes(1);
  });
});
