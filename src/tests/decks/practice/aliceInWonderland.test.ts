import {
  initialTableState,
  applyResolveChange,
  Attempt,
  CardInstance,
  TableState,
  MISSION_SLOTS,
} from '../../../app/decks/practice/tableReducer';
import { botResolveOf, botResolvePressOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { DeckList } from '../../../types';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #3310: Alice in Wonderland on the table. "Randomly select three personnel. You may exchange them with an equal
// number of your personnel aboard your ship at this mission whose total cost is less than or equal to the total cost of
// the selected personnel. If no personnel were exchanged by this dilemma, the selected personnel are stopped."

const row = (collectorsinfo: string, type: string, name: string, extra: Record<string, string> = {}) => ({
  collectorsinfo,
  name,
  originalName: name,
  imagefile: collectorsinfo,
  type,
  ...extra,
});
const stats = (cost: number) => ({ integrity: '5', cunning: '5', strength: '5', cost: String(cost) });
const deck: DeckList = {
  mission: { count: 1, row: row('1M1', 'mission', 'Moab IV', { missiontype: 'p', skills: 'Cunning>0' }) },
  ship: { count: 1, row: row('1S1', 'ship', 'Enterprise', { range: '8', weapons: '8', shields: '8' }) },
  data: { count: 1, row: row('1P1', 'personnel', 'Data', stats(3)) },
  worf: { count: 1, row: row('1P2', 'personnel', 'Worf', stats(3)) },
  troi: { count: 1, row: row('1P3', 'personnel', 'Troi', stats(3)) },
  riker: { count: 1, row: row('1P4', 'personnel', 'Riker', stats(2)) },
  crusher: { count: 1, row: row('1P5', 'personnel', 'Crusher', stats(3)) },
  laforge: { count: 1, row: row('1P6', 'personnel', 'La Forge', stats(4)) },
  alice: { count: 1, row: row('1D1', 'dilemma', 'Alice in Wonderland', { cost: '2' }) },
};
const inst = (id: string, key: string, face: 'up' | 'down' = 'up', extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { ...deck[key].row },
  face,
  ...extra,
});

const BOT: Partial<Attempt> = { botDraw: 1, botSpend: 2, botStack: ['card-9'], botRevealed: [] };

// Data, Worf and Troi attempt Moab IV (total cost 9); the Enterprise there holds Riker, Crusher and La Forge (2 + 3 + 4).
const startTable = (
  crew: CardInstance[] = [inst('card-6', 'riker'), inst('card-7', 'crusher'), inst('card-8', 'laforge')],
): TableState => ({
  ...initialTableState,
  opponent: 'bot',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? inst('card-1', 'mission') : null,
    ships: i === 0 ? [inst('card-5', 'ship', 'up', { crew })] : [],
    awayTeam: i === 0 ? [inst('card-2', 'data', 'down'), inst('card-3', 'worf', 'down'), inst('card-4', 'troi', 'down')] : [],
    underMission: [],
  })),
  dilemmaStack: [inst('card-9', 'alice', 'down')],
  attempt: { missionIndex: 0, personnel: 3, subtract: 0, draw: 1, spend: 2, phase: 'face', drawn: 1, ...BOT },
});
const PICKS = [['card-2', 'card-3', 'card-4']];
const flipped = (table = startTable()) => gameReducer(initialGameState(table), { type: 'flip', id: 'card-9', picks: PICKS });

const awayTeamIds = (table: TableState) => table.missions[0].awayTeam.map((c) => c.id);
const crewIds = (table: TableState) => table.missions[0].ships[0].crew?.map((c) => c.id);

describe('Alice in Wonderland on the table (#3310)', () => {
  it("reads the unstopped crew of the ships at the planet mission, and none at a space attempt's", () => {
    const stopped = startTable([inst('card-6', 'riker'), inst('card-7', 'crusher', 'up', { stopped: true })]);
    const { attempt, personnelIds, shipIds } = pileAttemptOf(pileTableInputOf(stopped, 0));
    expect(attempt.aboardShips?.map((s) => s.personnel.map((p) => p.name))).toEqual([['Riker']]);
    expect(personnelIds.slice(3)).toEqual(['card-6']);
    expect(shipIds).toEqual(['card-5']);
    expect(pileAttemptOf(pileTableInputOf(startTable(), 0, 'card-5')).attempt.aboardShips).toBeUndefined();
  });

  it('offers the exchange with no selection, and stops the three', () => {
    const before = flipped();
    const r = botResolveOf(before.table);
    if (!r.resolvable) throw new Error(r.reason);
    expect(r.pending).toBeUndefined();
    expect(r.candidates).toEqual(['card-6', 'card-7', 'card-8']);
    expect(r.preview).toMatch(/\(or select 3 personnel aboard Enterprise to exchange\)/);
    const game = gameReducer(before, botResolvePressOf(before.table)!);
    expect(game.table.missions[0].awayTeam.every((c) => c.stopped)).toBe(true);
    expect(crewIds(game.table)).toEqual(['card-6', 'card-7', 'card-8']);
  });

  it('swaps a legal pick: the selected go aboard, the picked join the away team, nobody is stopped, one undo takes it back', () => {
    const before = flipped();
    const selected = ['card-6', 'card-7', 'card-8'];
    const press = botResolvePressOf(before.table, selected)!;
    expect(press.changes).toEqual([
      { op: 'aboard', ids: ['card-2', 'card-3', 'card-4'], ship: 'card-5' },
      { op: 'joinFromShip', ids: selected, ship: 'card-5' },
    ]);
    const game = gameReducer(before, press);
    expect(awayTeamIds(game.table)).toEqual(selected);
    expect(crewIds(game.table)).toEqual(['card-2', 'card-3', 'card-4']);
    expect(game.table.missions[0].awayTeam.some((c) => c.stopped)).toBe(false);
    expect(game.table.missions[0].ships[0].crew?.some((c) => c.stopped)).toBe(false);
    expect(game.table.missions[0].underMission.map((c) => c.id)).toEqual(['card-9']);
    expect(logEntryText(game.log[game.log.length - 1])).toMatch(
      /^Resolved Alice in Wonderland: .*placed aboard the ship Data, Worf and Troi, brought into the attempt from the ship Riker, Crusher and La Forge/,
    );
    expect(gameReducer(game, { type: 'undo' }).table).toEqual(before.table);
  });

  it('refuses a pick of two: the Resolve waits', () => {
    const r = botResolveOf(flipped().table, undefined, ['card-6', 'card-7']);
    expect(r.resolvable && r.pending).toBe(true);
    expect(botResolvePressOf(flipped().table, ['card-6', 'card-7'])).toBeNull();
  });

  it('refuses a pick with a higher total cost', () => {
    const table = startTable([inst('card-6', 'riker'), inst('card-7', 'crusher'), inst('card-8', 'laforge'), inst('card-10', 'laforge')]);
    // Crusher and La Forge twice: 3 + 4 + 4 = 11, over 9.
    const r = botResolveOf(flipped(table).table, undefined, ['card-7', 'card-8', 'card-10']);
    expect(r.resolvable && r.pending).toBe(true);
    expect(r.resolvable && r.preview).toMatch(/must be 9 or less/);
  });

  it('offers nothing with no legal exchange, and stops the three as before', () => {
    const before = flipped(startTable([inst('card-6', 'riker')]));
    const r = botResolveOf(before.table);
    if (!r.resolvable) throw new Error(r.reason);
    expect(r.candidates).toBeUndefined();
    expect(r.preview).not.toMatch(/exchange/);
    expect(r.changes).toEqual([{ op: 'stop', ids: ['card-2', 'card-3', 'card-4'] }]);
  });
});

describe('the exchange of a Resolve (#3310)', () => {
  it('moves no card aboard a ship that is not at the attempted mission, and brings in no card outside a crew there', () => {
    const table = flipped().table;
    expect(applyResolveChange(table, 'aboard', 'card-2', 'nowhere')).toBe(table);
    expect(applyResolveChange(table, 'joinFromShip', 'card-2')).toBe(table);
  });
});
