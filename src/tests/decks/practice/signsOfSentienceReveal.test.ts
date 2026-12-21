// Issue #2555 (part 3 of #2472). Signs of Sentience's second order: "Order - Reveal your hand to destroy an event that
// costs less than the number of Androids revealed." Its cost is the play's two stops ("To play this interrupt, stop your
// Android and your non-Android present together."), then the reveal, which moves no card and records the count of
// Androids in the hand. The destroy takes only an event of a printed cost below that count. Every other card is invented.
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { orderModelsOf } from '../../../lib/orderModels';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const SENTIENCE = card('ss', {
  type: 'interrupt',
  name: 'signs of sentience',
  originalName: 'Signs of Sentience',
  gametext:
    "To play this interrupt, stop your Android and your non-Android present together. Order - Take an Android from your discard pile and place it on the bottom of its owner's deck. Order - Reveal your hand to destroy an event that costs less than the number of Androids revealed.",
});
const person = (id: string, name: string, species: string) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, species, integrity: '5', cunning: '5', strength: '5' });
const event = (id: string, cost: string) =>
  card(id, { type: 'event', name: `invented event ${id}`, originalName: `Invented Event ${id}`, cost });

function table(hand: CardInstance[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: [SENTIENCE, ...hand],
    core: [event('e1', '1'), event('e2', '2')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', { type: 'mission', name: 'invented planet', originalName: 'Invented Planet', missiontype: 'P' }) : null,
      ships: [],
      awayTeam: i === 0 ? [person('an', 'Invented Android', 'Android'), person('hu', 'Invented Human', 'Human')] : [],
      underMission: [],
    })),
  } as TableState;
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const use = { type: 'useOrder', id: 'ss', order: 1, picks: [['an'], ['hu']] } as GameAction;
const twoAndroids = () => [
  person('h1', 'Invented Android Aide', 'Android'),
  person('h2', 'Invented Android Pilot', 'Android'),
  person('h3', 'Invented Bolian', 'Bolian'),
];

describe("Signs of Sentience's second order (#2555)", () => {
  it('is an order whose cost is the two stops and a reveal of the hand that counts its Androids', () => {
    const model = orderModelsOf('Signs of Sentience')[1];
    expect(model.text).toBe('Reveal your hand to destroy an event that costs less than the number of Androids revealed.');
    expect(model.cost.map((s) => s.kind)).toEqual(['stop', 'stop', 'reveal']);
    expect(model.steps).toEqual([{ kind: 'destroy', of: { kind: 'eventsInPlay', costLessThanRevealed: true } }]);
    expect(availableOrdersOf(initialGameState(table(twoAndroids()))).some((o) => o.model.index === 1)).toBe(true);
  });

  it('with two Androids in hand, destroys an event of cost 1 and refuses one of cost 2; the hand stays as it was', () => {
    const start = initialGameState(table(twoAndroids()));
    const used = run(start, use);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('destroy');
    expect(used.table.missions[0].awayTeam.every((c) => c.stopped)).toBe(true);
    expect(used.table.hand.map((c) => c.id)).toEqual(['h1', 'h2', 'h3']);
    expect(run(used, { type: 'effectStep', ids: ['e2'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['e1'] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.core.map((c) => c.id)).toEqual(['e2']);
    expect(done.table.discard.map((c) => c.id).sort()).toEqual(['e1', 'ss']);
    expect(isRecordEntry(JSON.parse(JSON.stringify(done.log[0])))).toBe(true);
    expect(logEntryText(done.log[0])).toBe(
      "Used Signs of Sentience's order: stopped Invented Android, stopped Invented Human, revealed the hand: 2 Androids, destroyed Invented Event e1, discarded Signs of Sentience",
    );
  });

  it('with no Android in hand, no event qualifies and the destroy has no effect', () => {
    const used = run(initialGameState(table([person('h3', 'Invented Bolian', 'Bolian')])), use);
    expect(run(used, { type: 'effectStep', ids: ['e1'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.core.map((c) => c.id)).toEqual(['e1', 'e2']);
  });

  it('keeps the first order and its index', () => {
    expect(orderModelsOf('Signs of Sentience')[0].index).toBe(0);
    expect(orderModelsOf('Signs of Sentience')[0].text).toBe(
      "Take an Android from your discard pile and place it on the bottom of its owner's deck.",
    );
  });
});
