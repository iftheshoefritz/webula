import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry, isPlayEffectRecord } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { chooseOne, destroyEvent, download, draw, shuffle, stagesOf } from '../../../lib/effectSteps';
import { orderModelOf, type OrderModel } from '../../../lib/orderModels';

// Issue #2018: the effect step "choose one" of several effects (Two of Nine Transtator Drone). The player picks one
// option once the cost is paid, the pick is recorded, and only that option's steps run, as stages of their own, in
// the entry of the cost, so one undo takes back the cost, the choice and the steps. The order, its card and the
// other cards are invented.

const STEPS = [
  chooseOne(
    { text: 'destroy an event', steps: [destroyEvent()] },
    {
      text: 'download a card that has a cost of 5 or more',
      steps: [download(1, 'a card that has a cost of 5 or more', [{ costAtLeast: 5 }]), shuffle()],
    },
    { text: 'draw three cards', steps: [draw(3)] },
  ),
];

const ORDER: OrderModel = {
  title: 'Invented Chooser',
  index: 0,
  text: "Place this personnel on the bottom of his owner's deck to choose one: destroy an event; download a card that has a cost of 5 or more; or draw three cards.",
  cost: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } }],
  steps: STEPS,
};

jest.mock('../../../lib/orderModels', () => {
  const actual = jest.requireActual('../../../lib/orderModels');
  const orderModelsOf = (name: string) => (name === 'Invented Chooser' ? [ORDER] : actual.orderModelsOf(name));
  return {
    ...actual,
    orderModelsOf,
    orderModelOf: (name: string, index: number) => orderModelsOf(name).find((m: OrderModel) => m.index === index),
  };
});

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const event = (id: string, name: string) => card(id, { type: 'event', name: name.toLowerCase(), originalName: name });
const person = (id: string, name: string, cost = '1') =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'borg',
    cost,
    integrity: '5',
    cunning: '5',
    strength: '5',
  });

const CHOOSER = person('ch', 'Invented Chooser');
const DECK = [
  person('d1', 'Invented One'),
  person('d2', 'Invented Two'),
  person('big', 'Invented Big', '5'),
  person('d4', 'Invented Four'),
];

function table(): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    drawDeck: DECK,
    core: [event('banner', 'Invented Banner')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p', quadrant: 'a' }) : null,
      ships: [],
      awayTeam: i === 0 ? [CHOOSER] : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const use: GameAction = { type: 'useOrder', id: 'ch', order: 0 };
const choose = (option: number): GameAction => ({ type: 'effectStep', option });
const COST = "Used Invented Chooser's order: placed Invented Chooser on the bottom of the draw deck";

describe('the step "choose one" (#2018)', () => {
  it("ends the stages at a choice not made, and adds the picked option's stages after it", () => {
    expect(stagesOf(STEPS).map((s) => s.lead.kind)).toEqual(['chooseOne']);
    expect(stagesOf(STEPS, [0]).map((s) => s.lead.kind)).toEqual(['chooseOne', 'destroy']);
    // The download's shuffle joins its stage; the draw, automatic, still leads a stage of its own after the choice.
    expect(stagesOf(STEPS, [1]).map((s) => s.steps.map((t) => t.kind))).toEqual([['chooseOne'], ['download', 'shuffle']]);
    expect(stagesOf(STEPS, [2]).map((s) => s.lead.kind)).toEqual(['chooseOne', 'draw']);
    expect(stagesOf(STEPS, [3]).map((s) => s.lead.kind)).toEqual(['chooseOne']);
  });

  it('models Two of Nine Transtator Drone with its three options', () => {
    const row = orderModelOf('Two of Nine Transtator Drone', 0);
    expect(row?.cost).toEqual([{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } }]);
    const step = row?.steps[0];
    expect(step?.kind === 'chooseOne' && step.options.map((o) => o.text)).toEqual([
      'destroy an event',
      'download a card that has a cost of 5 or more',
      'draw three cards',
    ]);
  });

  it('refuses a choice of no option, and a choice outside an order changes nothing', () => {
    const used = run(initialGameState(table()), use);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('chooseOne');
    for (const option of [3, -1, 1.5]) expect(run(used, choose(option))).toBe(used);
    expect(run(used, { type: 'effectStep' })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: ['banner'] })).toBe(used);
  });

  it('destroys an event: only the first option runs', () => {
    const start = initialGameState(table());
    const used = run(start, use);
    const chosen = run(used, choose(0));
    // The choice changes no card; only the order in progress records it (#2220).
    const { effect: _chosen, ...cards } = chosen.table;
    const { effect: _used, ...before } = used.table;
    expect(cards).toEqual(before);
    expect(chosen.table.effect?.order?.steps).toHaveLength(1);
    expect(pendingOrderOf(chosen)?.stage.lead.kind).toBe('destroy');
    const done = run(chosen, { type: 'effectStep', ids: ['banner'] });
    expect(done.table.core).toEqual([]);
    expect(done.table.hand).toEqual([]);
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(['d1', 'd2', 'big', 'd4', 'ch']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.log).toHaveLength(1);
    expect(logEntryText(done.log[0])).toBe(`${COST}, chose to destroy an event, then destroyed Invented Banner`);
    expect(run(done, { type: 'undo' }).table).toBe(start.table);
  });

  it('downloads a card with a cost of 5 or more: only the second option runs', () => {
    const start = initialGameState(table());
    const chosen = run(start, use, choose(1));
    expect(pendingOrderOf(chosen)?.stage.lead.kind).toBe('download');
    expect(run(chosen, { type: 'effectStep', ids: ['d1'] })).toBe(chosen);
    const done = run(chosen, { type: 'effectStep', ids: ['big'] });
    expect(done.table.hand.map((c) => c.id)).toEqual(['big']);
    expect(done.table.core.map((c) => c.id)).toEqual(['banner']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(logEntryText(done.log[0])).toBe(
      `${COST}, chose to download a card that has a cost of 5 or more, then downloaded Invented Big, shuffled the draw deck`,
    );
    expect(run(done, { type: 'undo' }).table).toBe(start.table);
  });

  it('draws three cards: only the third option runs', () => {
    const start = initialGameState(table());
    const chosen = run(start, use, choose(2));
    expect(pendingOrderOf(chosen)?.stage.lead.kind).toBe('draw');
    const done = run(chosen, { type: 'effectStep' });
    expect(done.table.hand.map((c) => c.id)).toEqual(['d1', 'd2', 'big']);
    expect(done.table.core.map((c) => c.id)).toEqual(['banner']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(logEntryText(done.log[0])).toBe(`${COST}, chose to draw three cards, then drew 3 cards`);
    const undone = run(done, { type: 'undo' });
    expect(undone.table).toBe(start.table);
    expect(undone.log).toEqual([]);
  });

  it('skips the choice, or the chosen option, and the order ends', () => {
    const skipped = run(initialGameState(table()), use, { type: 'effectSkip' });
    expect(pendingOrderOf(skipped)).toBeNull();
    expect(logEntryText(skipped.log[0])).toBe(`${COST}, skipped the option`);
    const after = run(initialGameState(table()), use, choose(2), { type: 'effectSkip' });
    expect(pendingOrderOf(after)).toBeNull();
    expect(logEntryText(after.log[0])).toBe(`${COST}, chose to draw three cards, then skipped the draw`);
  });

  it('restores a saved log with the choice, which sets the stage that comes next, and rejects a malformed one', () => {
    const chosen = run(initialGameState(table()), use, choose(2));
    const saved = JSON.parse(JSON.stringify(chosen.log));
    expect(saved[0].effect.steps).toEqual([{ step: 'option', option: 2, text: 'draw three cards' }]);
    expect(saved.every(isRecordEntry)).toBe(true);
    expect(pendingOrderOf({ table: chosen.table, log: saved })?.stage.lead.kind).toBe('draw');
    expect(isPlayEffectRecord({ steps: [{ step: 'option', option: 0, text: 'destroy an event' }] })).toBe(true);
    expect(isPlayEffectRecord({ steps: [{ step: 'option', skipped: true }] })).toBe(true);
    expect(isPlayEffectRecord({ steps: [{ step: 'option', option: -1, text: 'destroy an event' }] })).toBe(false);
    expect(isPlayEffectRecord({ steps: [{ step: 'option', option: 0 }] })).toBe(false);
    expect(isPlayEffectRecord({ steps: [{ step: 'option', text: 'draw three cards' }] })).toBe(false);
  });
});
