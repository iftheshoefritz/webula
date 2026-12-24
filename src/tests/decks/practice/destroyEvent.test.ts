import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry, isPlayEffectRecord } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { destroyEventCandidates } from '../../../app/decks/practice/orders';
import { destroyEvent } from '../../../lib/effectSteps';
import type { OrderModel } from '../../../lib/orderModels';

// Issue #2014: the effect step "destroy an event", an event in play (the core, or placed on a mission card) to the
// discard pile, and with no event in play an order that still runs, with no effect (Rulebook v4, Glossary ›
// actions › Effects, p. 15). The order, its card and the events are invented.

const ORDER: OrderModel = {
  title: 'Invented Saboteur',
  index: 0,
  text: 'Discard a card from hand to destroy an event.',
  cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
  steps: [destroyEvent()],
};

jest.mock('../../../lib/orderModels', () => {
  const actual = jest.requireActual('../../../lib/orderModels');
  const orderModelsOf = (name: string) => (name === 'Invented Saboteur' ? [ORDER] : actual.orderModelsOf(name));
  return {
    ...actual,
    orderModelsOf,
    orderModelOf: (name: string, index: number) => orderModelsOf(name).find((m: OrderModel) => m.index === index),
  };
});

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const event = (id: string, name: string, extra: Partial<CardInstance> = {}) =>
  card(id, { type: 'event', name: name.toLowerCase(), originalName: name }, extra);
const person = (id: string, name: string) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'federation',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const dilemma = (id: string) => card(id, { type: 'dilemma', name: `snare ${id}`, originalName: `Snare ${id}` });

const SABOTEUR = person('sab', 'Invented Saboteur');
const FODDER = person('h1', 'Invented Fodder');
const HAND_EVENT = event('h-ev', 'Hand Event');
const NOT_IN_PLAY = event('nip', 'Kept Event', { notInPlay: true });
const BANNER = event('banner', 'Invented Banner', { placedOn: [NOT_IN_PLAY] });
const OUTPOST = card('outpost', { type: 'equipment', name: 'invented tool', originalName: 'Invented Tool' });
const MISSION_EVENT = event('m-ev', 'Mission Event');
const planet = (placedOn: CardInstance[]) =>
  card(
    'm0',
    { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p', quadrant: 'a' },
    placedOn.length ? { placedOn } : {},
  );

function table(events: boolean): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: [FODDER, HAND_EVENT],
    discard: [event('d-ev', 'Discarded Event')],
    core: events ? [BANNER, OUTPOST] : [OUTPOST],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? planet(events ? [MISSION_EVENT] : []) : null,
      ships: [],
      awayTeam: i === 0 ? [SABOTEUR] : [],
      underMission: i === 0 ? [dilemma('u1')] : [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const use: GameAction = { type: 'useOrder', id: 'sab', order: 0, ids: ['h1'] };

describe('the step "destroy an event" (#2014)', () => {
  it('offers the events in the core and on the mission cards, and nothing else', () => {
    expect(destroyEventCandidates(table(true)).map((c) => c.id)).toEqual(['banner', 'm-ev']);
    expect(destroyEventCandidates(table(false))).toEqual([]);
  });

  it('destroys the picked event with the cards on it, in the entry of the cost, which one undo takes back', () => {
    const start = initialGameState(table(true));
    const used = run(start, use);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('destroy');
    // A pick outside the candidates, two picks, or no pick changes nothing.
    for (const ids of [['h-ev'], ['d-ev'], ['outpost'], ['nip'], ['u1'], ['banner', 'm-ev'], []])
      expect(run(used, { type: 'effectStep', ids })).toBe(used);
    expect(run(used, { type: 'effectStep' })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['banner'] });
    expect(done.table.core.map((c) => c.id)).toEqual(['outpost']);
    expect(done.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining(['d-ev', 'h1', 'banner', 'nip']));
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.log).toHaveLength(1);
    expect(logEntryText(done.log[0])).toBe("Used Invented Saboteur's order: discarded Invented Fodder, destroyed Invented Banner");
    expect(run(done, { type: 'undo' }).table).toBe(start.table);
  });

  it('destroys an event placed on a mission card', () => {
    const done = run(initialGameState(table(true)), use, { type: 'effectStep', ids: ['m-ev'] });
    expect(done.table.missions[0].mission?.placedOn ?? []).toEqual([]);
    expect(done.table.discard.map((c) => c.id)).toContain('m-ev');
    expect(logEntryText(done.log[0])).toBe("Used Invented Saboteur's order: discarded Invented Fodder, destroyed Mission Event");
  });

  it('with no event in play, is offered and pays its cost, and the step destroys nothing', () => {
    const start = initialGameState(table(false));
    expect(availableOrdersOf(start).map((o) => o.instance.id)).toEqual(['sab']);
    const used = run(start, use);
    expect(used.table.discard.map((c) => c.id)).toContain('h1');
    expect(run(used, { type: 'effectStep', ids: ['h-ev'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: [] });
    // The step changes no card; only the order in progress ends (#2220).
    const { effect: _ended, ...cards } = done.table;
    const { effect: _started, ...before } = used.table;
    expect(cards).toEqual(before);
    expect(done.table.effect).toBeUndefined();
    expect(pendingOrderOf(done)).toBeNull();
    expect(logEntryText(done.log[0])).toBe("Used Invented Saboteur's order: discarded Invented Fodder, destroyed no event");
    expect(run(done, { type: 'undo' }).table).toBe(start.table);
  });

  it('restores a saved log with the record, and rejects a malformed record', () => {
    const done = run(initialGameState(table(true)), use, { type: 'effectStep', ids: ['banner'] });
    const saved = JSON.parse(JSON.stringify(done.log[0]));
    // The card placed on it goes to the discard pile with it, named in the record (#2959).
    expect(saved.effect.steps).toEqual([{ step: 'destroy', cards: ['Invented Banner'], placedOn: [['Kept Event']] }]);
    expect(isRecordEntry(saved)).toBe(true);
    expect(isPlayEffectRecord(saved.effect)).toBe(true);
    expect(isPlayEffectRecord({ steps: [{ step: 'destroy', cards: [] }] })).toBe(true);
    // One list of placed cards for each destroyed card.
    expect(isPlayEffectRecord({ steps: [{ step: 'destroy', cards: ['A'], placedOn: [] }] })).toBe(false);
    expect(isPlayEffectRecord({ steps: [{ step: 'destroy', cards: ['A'], placedOn: [[3]] }] })).toBe(false);
    expect(isPlayEffectRecord({ steps: [{ step: 'destroy', cards: 'Invented Banner' }] })).toBe(false);
    expect(isPlayEffectRecord({ steps: [{ step: 'destroy' }] })).toBe(false);
    expect(logEntryText(saved)).toBe("Used Invented Saboteur's order: discarded Invented Fodder, destroyed Invented Banner");
  });
});
