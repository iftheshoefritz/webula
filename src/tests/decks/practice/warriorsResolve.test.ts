// Issue #2689 (17b-4 of #2361): Warrior's Resolve, "Order - Randomly select a card in your discard pile to be removed
// from the game. If that card was a [Kli] personnel, add that personnel's cost to the attributes of each of your [Kli]
// ships until the end of turn. Place this interrupt on the bottom of your deck." The removal is the `removeFromGame`
// selector `randomFromSource`, rolled by the page (`withShuffleOrders`); the change is a `modify` with `byPickedCost`;
// the interrupt leaves by the order's `toDeckBottom`. The interrupt is the published card; every other card is invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { shipRangeOnTable } from '../../../app/decks/practice/shipRange';
import { shipAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { abilityOfClause } from '../../../lib/modelCoverage';
import { cardDefinitionOf } from '../../../lib/cards';
import { orderModelsOf } from '../../../lib/orderModels';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TEXT =
  "Order - Randomly select a card in your discard pile to be removed from the game. If that card was a [Kli] personnel, add that personnel's cost to the attributes of each of your [Kli] ships until the end of turn. Place this interrupt on the bottom of your deck.";

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const resolve = card('wr', { type: 'interrupt', name: "warrior's resolve", originalName: "Warrior's Resolve", cost: '0' });
const person = (id: string, affiliation: string, cost: string) =>
  card(id, { type: 'personnel', name: `invented ${id}`, originalName: `Invented ${id}`, affiliation, cost });
const ship = (id: string, affiliation: string): CardInstance => ({
  ...card(id, {
    type: 'ship',
    name: `invented ship ${id}`,
    originalName: `Invented Ship ${id}`,
    affiliation,
    range: '7',
    weapons: '6',
    shields: '6',
  }),
  crew: [],
});

function table(discard: CardInstance[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: [resolve],
    drawDeck: [card('top', { type: 'event', name: 'invented event', originalName: 'Invented Event' })],
    discard,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'S' }),
      ships: i === 0 ? [ship('kli', 'Klingon'), ship('fed', 'Federation')] : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const step = (game: GameState, action: GameAction) => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const shipOf = (state: GameState, id: string) => state.table.missions.flatMap((s) => s.ships).find((c) => c.id === id)!;
const numbers = (state: GameState, id: string) => {
  const s = shipOf(state, id);
  return [shipRangeOnTable(state.table, s), shipAttributesOnTable(state.table, s).weapons, shipAttributesOnTable(state.table, s).shields];
};
const nextTurn = (state: GameState): GameState => ({ ...state, table: tableReducer(state.table, { type: 'nextTurn' }) });

// The use, then the removal's stage with the roll `roll`.
function played(discard: CardInstance[], roll: number): GameState {
  const used = gameReducer(initialGameState(table(discard)), { type: 'useOrder', id: 'wr', order: 0 });
  return step(used, { type: 'effectStep', roll });
}

describe("Warrior's Resolve's order (#2689)", () => {
  it('quotes its order, with no cost and no play requirement', () => {
    expect(abilityOfClause(cardDefinitionOf("Warrior's Resolve"), TEXT)?.model?.concern).toBe('order');
    const [model] = orderModelsOf("Warrior's Resolve");
    expect(model.cost).toEqual([]);
    expect(model.condition).toBeUndefined();
    expect(model.limit).toBeUndefined();
    expect(model.toDeckBottom).toBe(true);
    expect(availableOrdersOf(initialGameState(table([]))).some((o) => o.instance.id === 'wr')).toBe(true);
  });

  it('removes the rolled [Kli] personnel of cost 3 and makes each [Kli] ship Range, Weapons and Shields +3 until the next turn', () => {
    // A roll of 0.6 takes the second of two cards.
    const done = played([card('ev', { type: 'event', name: 'e', originalName: 'E' }), person('kurn', 'Klingon', '3')], 0.6);
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.discard.find((c) => c.id === 'kurn')?.removedFromGame).toBe(true);
    expect(done.table.discard.find((c) => c.id === 'ev')?.removedFromGame).toBeUndefined();
    expect(numbers(done, 'kli')).toEqual([10, 9, 9]);
    expect(numbers(done, 'fed')).toEqual([7, 6, 6]);
    expect(numbers(nextTurn(done), 'kli')).toEqual([7, 6, 6]);
    expect(logEntryText(done.log[done.log.length - 1])).toContain('removed Invented kurn at random of the discard pile from the game');
    expect(logEntryText(done.log[done.log.length - 1])).toContain('made Invented Ship kli Range +3, Weapons +3, Shields +3');
  });

  it('gives no change for a removed card that is not a [Kli] personnel', () => {
    for (const removed of [
      person('fedp', 'Federation', '3'),
      card('kev', { type: 'event', name: 'e', originalName: 'E', cost: '3', affiliation: 'Klingon' }),
    ]) {
      const done = played([removed], 0.5);
      expect(done.table.discard.find((c) => c.id === removed.id)?.removedFromGame).toBe(true);
      expect(numbers(done, 'kli')).toEqual([7, 6, 6]);
      expect(done.table.turnTimed ?? []).toEqual([]);
    }
  });

  it('removes nothing from an empty discard pile, nor a card removed from the game already', () => {
    const gone = { ...person('old', 'Klingon', '4'), removedFromGame: true as const };
    const done = played([gone], 0.5);
    expect(pendingOrderOf(done)).toBeNull();
    expect(numbers(done, 'kli')).toEqual([7, 6, 6]);
    expect(done.table.discard.map((c) => c.id)).toEqual(['old']);
  });

  it('places the interrupt on the bottom of the draw deck, not in the discard pile', () => {
    const done = played([person('kurn', 'Klingon', '3')], 0.1);
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(['top', 'wr']);
    expect(done.table.discard.some((c) => c.id === 'wr')).toBe(false);
    expect(done.table.resolving).toEqual([]);
    const use = done.log.find((e) => e.kind === 'orderUsed');
    expect(logEntryText(use!)).toContain("placed Warrior's Resolve on the bottom of the draw deck");
  });

  it('refuses the removal with no roll while the discard pile holds a card, and undo puts the card back', () => {
    const used = gameReducer(initialGameState(table([person('kurn', 'Klingon', '3')])), { type: 'useOrder', id: 'wr', order: 0 });
    expect(gameReducer(used, { type: 'effectStep' })).toBe(used);
    const done = step(used, { type: 'effectStep', roll: 0 });
    const undone = gameReducer(done, { type: 'undo' });
    expect(undone.table.discard.find((c) => c.id === 'kurn')?.removedFromGame).toBeUndefined();
  });
});
