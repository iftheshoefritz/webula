import {
  tableReducer,
  initialTableState,
  applyResolveChange,
  Attempt,
  CardInstance,
  TableState,
  MISSION_SLOTS,
} from '../../../app/decks/practice/tableReducer';
import { botLabelOf, botResolveOf, botResolvePressOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import { toSavedGame, toSavedHistory, fromSavedGame } from '../../../app/decks/practice/savedGame';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { costOf } from '../../../lib/dilemmaBot/pile/model';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { DeckList } from '../../../types';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #3189: Inequitable Exchange on the table. The player's personnel in the bot's brig is a captive: the dilemma
// costs 3, its Resolve frees the captive into the attempting group, then the bot places a different personnel in its brig.

const row = (collectorsinfo: string, type: string, name: string, extra: Record<string, string> = {}) => ({
  collectorsinfo,
  name,
  originalName: name,
  imagefile: collectorsinfo,
  type,
  ...extra,
});
const stats = { integrity: '5', cunning: '5', strength: '5', cost: '3' };
const deck: DeckList = {
  mission: { count: 1, row: row('1M1', 'mission', 'Moab IV', { missiontype: 'p', skills: 'Cunning>0' }) },
  space: { count: 1, row: row('1M2', 'mission', 'Gault', { missiontype: 's', skills: 'Cunning>0' }) },
  ship: { count: 1, row: row('1S1', 'ship', 'Enterprise', { range: '8', weapons: '8', shields: '8' }) },
  data: { count: 1, row: row('1P1', 'personnel', 'Data', stats) },
  worf: { count: 1, row: row('1P2', 'personnel', 'Worf', stats) },
  riker: { count: 1, row: row('1P3', 'personnel', 'Riker', { ...stats, skills: '2 Acquisition' }) },
  exchange: { count: 1, row: row('1D1', 'dilemma', 'Inequitable Exchange', { cost: '6' }) },
};
const inst = (id: string, key: string, face: 'up' | 'down' = 'up', extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { ...deck[key].row },
  face,
  ...extra,
});

const BOT: Partial<Attempt> = { botDraw: 1, botSpend: 6, botStack: ['card-6'], botRevealed: [] };

const startTable = (brig: CardInstance[] = [inst('card-5', 'riker')]): TableState => ({
  ...initialTableState,
  opponent: 'bot',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? inst('card-1', 'mission') : null,
    ships: [],
    awayTeam: i === 0 ? [inst('card-2', 'data', 'down'), inst('card-3', 'worf', 'down')] : [],
    underMission: [],
  })),
  botBrig: brig,
  dilemmaStack: [inst('card-6', 'exchange', 'down')],
  attempt: { missionIndex: 0, personnel: 2, subtract: 0, draw: 1, spend: 6, phase: 'face', drawn: 1, ...BOT },
});

const awayTeamIds = (table: TableState) => table.missions[0].awayTeam.map((c) => c.id);
const exchange = REGISTRY.get('Inequitable Exchange')!;

describe('Inequitable Exchange on the table (#3189)', () => {
  it("costs 3 at the bot's Start with a captive of the player's, and 6 without", () => {
    const withCaptive = pileAttemptOf(pileTableInputOf(startTable(), 0)).attempt;
    expect(withCaptive.botBrig?.map((p) => p.name)).toEqual(['Riker']);
    expect(costOf(exchange, withCaptive)).toBe(3);
    expect(costOf(exchange, pileAttemptOf(pileTableInputOf(startTable([]), 0)).attempt)).toBe(6);
  });

  it('reads no card the bot owns in its brig as a captive', () => {
    const attempt = pileAttemptOf(pileTableInputOf(startTable([inst('card-5', 'riker', 'up', { owner: 'bot' })]), 0)).attempt;
    expect(attempt.botBrig).toBeUndefined();
    expect(costOf(exchange, attempt)).toBe(6);
  });

  it('frees the captive into the away team, brigs another personnel, logs both, and one undo takes it back', () => {
    const before = gameReducer(initialGameState(startTable()), { type: 'flip', id: 'card-6' });
    expect(botLabelOf(before.table)).toMatch(/^Chose (Data|Worf)$/);
    const r = botResolveOf(before.table);
    if (!r.resolvable) throw new Error(r.reason);
    expect(r.changes[0]).toEqual({ op: 'join', ids: ['card-5'] });

    const press = botResolvePressOf(before.table)!;
    expect(press.actions?.map((a) => a.kind)).toEqual(['join', 'brig', 'overcome']);
    const game = gameReducer(before, press);
    const brigged = press.changes.find((c) => c.op === 'brig')!.ids[0];
    expect(['card-2', 'card-3']).toContain(brigged);
    expect(awayTeamIds(game.table)).toContain('card-5');
    expect(game.table.missions[0].awayTeam.find((c) => c.id === 'card-5')?.stopped).toBeUndefined();
    expect(game.table.botBrig.map((c) => c.id)).toEqual([brigged]);
    const name = brigged === 'card-2' ? 'Data' : 'Worf';
    expect(logEntryText(game.log[game.log.length - 1])).toMatch(
      new RegExp(`^Resolved Inequitable Exchange: freed from the bot's brig Riker, sent to the bot's brig ${name}`),
    );

    const undone = gameReducer(game, { type: 'undo' });
    expect(undone.table).toEqual(before.table);
  });

  it('keeps the freed personnel and the brig through a save', () => {
    const before = gameReducer(initialGameState(startTable()), { type: 'flip', id: 'card-6' });
    const game = gameReducer(before, botResolvePressOf(before.table)!);
    const json = JSON.stringify(toSavedGame(game.table, deck, 'builder', undefined, undefined, game.log));
    const restored = fromSavedGame(json, deck, toSavedHistory(game, deck))!;
    expect(restored.table).toEqual(game.table);
    const undone = gameReducer({ table: restored.table, log: restored.log, undo: restored.undo, redo: restored.redo }, { type: 'undo' });
    expect(undone.table.botBrig.map((c) => c.id)).toEqual(['card-5']);
  });

  it('resumes after the join alone was applied: the captive the Resolve freed is still the one it frees', () => {
    const flipped = gameReducer(initialGameState(startTable()), { type: 'flip', id: 'card-6' }).table;
    const full = botResolvePressOf(flipped)!;
    // The join applied alone, as a press that stops between the actions (#2070) leaves the table.
    const joined = applyResolveChange(flipped, 'join', 'card-5');
    const part: TableState = {
      ...joined,
      attempt: { ...joined.attempt!, revealSnapshot: { ...joined.attempt!.revealSnapshot!, applied: [full.actions![0]] } },
    };
    expect(botLabelOf(part)).toBe(botLabelOf(flipped));
    const rest = botResolvePressOf(part)!;
    expect(rest.actions?.map((a) => a.kind)).toEqual(['brig', 'overcome']);
    expect(rest.changes).toEqual(full.changes.filter((c) => c.op === 'brig'));
  });

  it('resolves as before with an empty brig: the bot brigs one personnel and frees no one', () => {
    const before = gameReducer(initialGameState(startTable([])), { type: 'flip', id: 'card-6' });
    const press = botResolvePressOf(before.table)!;
    expect(press.actions?.map((a) => a.kind)).toEqual(['brig', 'overcome']);
    const game = gameReducer(before, press);
    expect(game.table.botBrig).toHaveLength(1);
    expect(game.table.missions[0].awayTeam).toHaveLength(1);
  });
});

describe('the join of a Resolve (#3189)', () => {
  it('puts the captive aboard the attempting ship at a space attempt', () => {
    const table: TableState = {
      ...startTable(),
      missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
        mission: i === 0 ? inst('card-1', 'space') : null,
        ships: i === 0 ? [inst('card-9', 'ship', 'up', { crew: [inst('card-2', 'data')] })] : [],
        awayTeam: [],
        underMission: [],
      })),
      attempt: { ...startTable().attempt!, shipId: 'card-9' },
    };
    const next = applyResolveChange(table, 'join', 'card-5');
    expect(next.missions[0].ships[0].crew?.map((c) => c.id)).toEqual(['card-2', 'card-5']);
    expect(next.botBrig).toEqual([]);
  });

  it('puts the captive in an empty away team at a planet attempt', () => {
    const base = startTable();
    const table: TableState = { ...base, missions: base.missions.map((m, i) => (i === 0 ? { ...m, awayTeam: [] } : m)) };
    const next = applyResolveChange(table, 'join', 'card-5');
    expect(awayTeamIds(next)).toEqual(['card-5']);
    expect(next.botBrig).toEqual([]);
  });

  it('frees no card the bot owns, and none outside the brig', () => {
    const table = startTable([inst('card-5', 'riker', 'up', { owner: 'bot' })]);
    expect(applyResolveChange(table, 'join', 'card-5')).toBe(table);
    expect(applyResolveChange(table, 'join', 'card-2')).toBe(table);
  });
});
