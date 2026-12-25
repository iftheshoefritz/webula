// Issue #2823 (part of #2775): completion effects of missions that each need a general extension of the effect steps.
//
// Each trigger is of step 5.d (Rulebook v4, Glossary › attempting missions, p. 16). The mission under test is its real
// row of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, skills = 'Honor', extra: Record<string, unknown> = {}): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills, affiliation: 'Federation', species: 'Human', ...extra });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const ship = (id: string, crew: CardInstance[]): CardInstance => ({ ...card(id, 'ship'), crew });
const tableOf = (slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  ...extra,
});

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
// An attempt at slot 0 by its away team, or by the crew of its first ship, then the completion.
function completed(table: TableState): GameState {
  const [first] = table.missions[0].ships;
  const started = send(initialGameState(table), {
    type: 'startAttempt',
    missionIndex: 0,
    ...(first ? { shipId: first.id } : {}),
    personnel: (first?.crew ?? table.missions[0].awayTeam).length,
    subtract: 0,
  });
  return send(started, { type: 'setMissionCompleted', missionIndex: 0, completed: true });
}
const offerOf = (game: GameState, title: string) => pendingTriggersOf(game).find((o) => o.name === title);
// The trigger used, then its pending stage with `input`.
const used = (game: GameState, title: string): GameState => send(game, { type: 'useTrigger', target: offerOf(game, title)!.target });
const stage = (game: GameState, input: Record<string, unknown>): GameState => send(game, { type: 'effectStep', ...input } as GameAction);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const lastLog = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe('Monac Shipyards Honor the Fallen (#2823)', () => {
  const NAME = 'Monac Shipyards Honor the Fallen';
  const TEXT =
    'When you complete this mission, you may remove a personnel in your discard pile from the game to restore all Range your ships have used this turn.';
  const at = (discard: CardInstance[]) =>
    completed(
      tableOf([{ mission: real('m', NAME), ships: [ship('s1', [person('a')])] }, { ships: [ship('s2', [])] }], {
        discard,
        rangeUsed: { s1: 4, s2: 3, gone: 1 },
      }),
    );

  it('removes a personnel of the discard pile from the game to restore the Range each ship used this turn', () => {
    const game = at([card('ev', 'event'), person('dead')]);
    const offer = offerOf(game, NAME)!;
    expect(offer.row.text).toBe(TEXT);
    expect(offer.row.may).toBe(true);
    // The cost is a personnel: not an event.
    expect(send(game, { type: 'useTrigger', target: offer.target, ids: ['ev'] })).toBe(game);
    const done = send(game, { type: 'useTrigger', target: offer.target, ids: ['dead'] });
    // A card removed from the game stays in the discard pile, flagged (#1564).
    expect(done.table.discard.filter((c) => c.removedFromGame).map((c) => c.id)).toEqual(['dead']);
    // Each of the player's ships has its full Range again; an entry of no ship in play stays.
    expect(done.table.rangeUsed).toEqual({ gone: 1 });
    expect(lastLog(done)).toContain('restored the Range s1 and s2 used this turn');
    expect(isRecordEntry(done.log[done.log.length - 1])).toBe(true);
    expect(pendingTriggersOf(done)).toEqual([]);
  });

  it('is undone with its removal', () => {
    const game = at([person('dead')]);
    const done = send(game, { type: 'useTrigger', target: offerOf(game, NAME)!.target, ids: ['dead'] });
    const undone = send(done, { type: 'undo' });
    expect(undone.table.rangeUsed).toEqual({ s1: 4, s2: 3, gone: 1 });
    expect(undone.table.discard.some((c) => c.removedFromGame)).toBe(false);
  });

  it('is offered nothing with no personnel in the discard pile', () => {
    expect(offerOf(at([card('ev', 'event')]), NAME)).toBeUndefined();
  });
});
