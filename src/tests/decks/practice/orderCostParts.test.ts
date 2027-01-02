import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { attributesOnTableOf } from '../../../app/decks/practice/attributesOnTable';
import { draw } from '../../../lib/effectSteps';
import type { AttemptAbility } from '../../../lib/attemptAbilities';
import { costNeedsPick, pickStepsOf, type Cost } from '../../../lib/costSteps';
import type { OrderModel } from '../../../lib/orderModels';

// Issue #2012: a cost of several parts, paid in their order as one payment, and the cost part `discardTop`, the top N
// cards of the draw deck to the discard pile. "You cannot play these cards unless you pay all of their costs" (Play
// and Draw Cards › Paying Costs, p. 8): a part that cannot be paid refuses the whole payment. The rows and the cards
// are invented; the drone's cost has the shape of Three of Nine Tactician Drone's.

const DRONE_COST: Cost = [
  { kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } },
  { kind: 'discard', of: { kind: 'drawDeckTop', count: 4 } },
];
const DRONE: OrderModel = {
  title: 'Invented Drone',
  index: 0,
  text: "Place this personnel on the bottom of her owner's deck and discard four cards from the top of your deck to draw a card.",
  cost: DRONE_COST,
  steps: [draw(1)],
};
const TWO_PICKS: Cost = [
  { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
  { kind: 'stop', of: { kind: 'yourPersonnel', test: [{ types: ['personnel'] }], text: 'one of your personnel' } },
];
const MUSTER: OrderModel = {
  title: 'Invented Muster',
  index: 0,
  text: 'Discard a card from hand and stop one of your personnel to draw a card.',
  cost: TWO_PICKS,
  steps: [],
};
const ABILITY: AttemptAbility = {
  title: 'Invented Drills',
  index: 0,
  text: 'While your personnel is facing a dilemma, you may discard a card from hand and discard two cards from the top of your deck to make one of them Integrity +2.',
  label: 'Integrity +2',
  window: 'facingDilemma',
  source: 'core',
  cost: [
    { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
    { kind: 'discard', of: { kind: 'drawDeckTop', count: 2 } },
  ],
  steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: { integrity: 2 } }],
};

jest.mock('../../../lib/orderModels', () => {
  const actual = jest.requireActual('../../../lib/orderModels');
  const orderModelsOf = (name: string) =>
    name === 'Invented Drone' ? [DRONE] : name === 'Invented Muster' ? [MUSTER] : actual.orderModelsOf(name);
  return {
    ...actual,
    orderModelsOf,
    orderModelOf: (name: string, index: number) => orderModelsOf(name).find((m: OrderModel) => m.index === index),
  };
});

jest.mock('../../../lib/attemptAbilities', () => {
  const actual = jest.requireActual('../../../lib/attemptAbilities');
  return {
    ...actual,
    attemptAbilitiesOfTitle: (name: string) => (name === 'Invented Drills' ? [ABILITY] : actual.attemptAbilitiesOfTitle(name)),
  };
});

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, name = `Crewman ${id}`) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'borg',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const deckCard = (id: string) => card(id, { type: 'event', name: `deck ${id}`, originalName: `Deck ${id}` });
const event = (id: string, name: string) => card(id, { type: 'event', name: name.toLowerCase(), originalName: name });
const planet = card('m0', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p', quadrant: 'a' });
const deck = (n: number) => Array.from({ length: n }, (_, i) => deckCard(`k${i}`));

function table(over: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: [deckCard('h1'), deckCard('h2')],
    drawDeck: deck(10),
    core: [event('muster', 'Invented Muster'), event('drills', 'Invented Drills')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? planet : null,
      ships: [],
      awayTeam: i === 0 ? [person('drone', 'Invented Drone'), person('p1')] : [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const useDrone: GameAction = { type: 'useOrder', id: 'drone', order: 0 };

describe('a cost of two parts with no pick: place this on the bottom and discard the top 4 (#2012)', () => {
  it('needs no pick', () => {
    expect(costNeedsPick(DRONE_COST)).toBe(false);
    expect(pickStepsOf(TWO_PICKS)).toEqual(TWO_PICKS);
  });

  it('pays both parts as one payment, in one orderUsed entry that names each part in order', () => {
    const before = initialGameState(table());
    const used = run(before, useDrone);
    expect(used.table.discard.map((c) => c.id)).toEqual(['k0', 'k1', 'k2', 'k3']);
    expect(used.table.drawDeck).toHaveLength(7);
    expect(used.table.drawDeck.at(-1)?.id).toBe('drone');
    expect(used.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['p1']);
    expect(used.log).toHaveLength(1);
    expect(used.log[0]).toMatchObject({
      kind: 'orderUsed',
      cost: { parts: [{ placed: ['Invented Drone'] }, { discardedTop: ['Deck k0', 'Deck k1', 'Deck k2', 'Deck k3'] }] },
    });
    expect(logEntryText(used.log[0])).toBe(
      "Used Invented Drone's order: placed Invented Drone on the bottom of the draw deck, discarded Deck k0, Deck k1, Deck k2 and Deck k3 from the top of the draw deck",
    );
  });

  it('is refused, the state unchanged, when the draw deck holds too few cards to discard', () => {
    // Paid in order: placing the drone makes a deck of 2 into 3, still fewer than 4.
    const before = initialGameState(table({ drawDeck: deck(2) }));
    expect(run(before, useDrone)).toBe(before);
  });

  it('takes back the whole cost and every step with one undo', () => {
    const before = initialGameState(table());
    const used = run(before, useDrone);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('draw');
    const drew = run(used, { type: 'effectStep' });
    expect(pendingOrderOf(drew)).toBeNull();
    expect(drew.log).toHaveLength(1);
    expect(logEntryText(drew.log[0])).toMatch(/from the top of the draw deck, drew 1 card$/);
    const undone = run(drew, { type: 'undo' });
    expect(undone.table).toBe(before.table);
    expect(undone.log).toEqual([]);
  });

  it('restores a log with the new record, and a malformed part shows no words and does not throw', () => {
    const used = run(initialGameState(table()), useDrone);
    const restored = JSON.parse(JSON.stringify(used.log[0]));
    expect(isRecordEntry(restored)).toBe(true);
    expect(logEntryText(restored)).toBe(logEntryText(used.log[0]));
    const bad = { ...restored, cost: { parts: [{ placed: ['Invented Drone'] }, { discardedTop: 4 }, null] } };
    expect(isRecordEntry(bad)).toBe(true);
    expect(logEntryText(bad)).toBe("Used Invented Drone's order: placed Invented Drone on the bottom of the draw deck");
    expect(logEntryText({ ...restored, cost: { parts: 'x' } })).toBe("Used Invented Drone's order");
  });
});

describe('a cost of two parts that each take a pick (#2012)', () => {
  const use = (action: Partial<Extract<GameAction, { type: 'useOrder' }>>): GameAction => ({
    type: 'useOrder',
    id: 'muster',
    order: 0,
    ...action,
  });

  it('pays both picks as one payment, and the stop part makes a stopped event', () => {
    const before = initialGameState(table());
    const used = run(before, use({ picks: [['h1'], ['p1']] }));
    expect(ids(used.table.hand)).toEqual(['h2']);
    expect(used.table.missions[0].awayTeam.find((c) => c.id === 'p1')?.stopped).toBe(true);
    expect(used.log).toHaveLength(1);
    expect(logEntryText(used.log[0])).toBe("Used Invented Muster's order: discarded Deck h1, stopped Crewman p1");
    expect(gameEventsOf(used.log[0], used.table)).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'stopped', cards: [expect.objectContaining({ id: 'p1' })] })]),
    );
  });

  it('refuses a wrong pick for either part, a missing pick, or a lone ids, the state unchanged', () => {
    const before = initialGameState(table());
    expect(run(before, use({ picks: [['p1'], ['p1']] }))).toBe(before);
    expect(run(before, use({ picks: [['h1'], ['h2']] }))).toBe(before);
    expect(run(before, use({ picks: [['h1']] }))).toBe(before);
    expect(run(before, use({ picks: [['h1'], []] }))).toBe(before);
    expect(run(before, use({ ids: ['h1'] }))).toBe(before);
    expect(run(before, use({}))).toBe(before);
  });
});

describe('an attempt ability with a cost of several parts (#2012)', () => {
  const attempt = (drawDeck: CardInstance[]) =>
    initialGameState(
      table({
        segment: 'playAndDraw',
        drawDeck,
        dilemmaStack: [card('d1', { type: 'dilemma', name: 'invented snare', originalName: 'Invented Snare' })],
        attempt: { missionIndex: 0, personnel: 2, subtract: 0, draw: 1, spend: 1, phase: 'face', drawn: 0 },
      }),
    );
  const use = (ids?: string[]): GameAction => ({
    type: 'useAttemptAbility',
    id: 'drills',
    index: 0,
    targetId: 'p1',
    ...(ids ? { ids } : {}),
  });

  it('pays the pick and the discard from the deck through the one picking part, in one entry', () => {
    const before = attempt(deck(5));
    const used = run(before, use(['h1']));
    expect(ids(used.table.discard)).toEqual(['h1', 'k0', 'k1']);
    expect(attributesOnTableOf(used.table).p1?.integrity).toBe(7);
    expect(used.log).toHaveLength(1);
    expect(logEntryText(used.log[0])).toBe(
      'Invented Drills: discarded Deck h1, discarded Deck k0 and Deck k1 from the top of the draw deck, made Crewman p1 Integrity +2 until the end of Invented Snare',
    );
    expect(run(used, { type: 'undo' }).table).toBe(before.table);
  });

  it('is refused with fewer than 2 cards in the draw deck, or with no pick', () => {
    const short = attempt(deck(1));
    expect(run(short, use(['h1']))).toBe(short);
    const before = attempt(deck(5));
    expect(run(before, use())).toBe(before);
  });
});

// The cost steps (#2296) keep the record of a cost: a log written before them, with an `orderUsed` entry whose cost has
// `parts`, renders the same log lines and derives the same game events, and the same use today writes the same entry.
// The entries, the lines and the events are those the code before #2296 wrote for these uses.
describe('a log written before the cost steps (#2296)', () => {
  const at = { turn: 1, segment: 'orders' } as const;
  const segment = [
    { kind: 'segmentEnded', segment: 'playAndDraw', step: 'segment.ended' },
    { kind: 'segmentStarted', segment: 'orders', step: 'segment.started' },
  ];
  const DRONE_ENTRY = {
    kind: 'orderUsed',
    id: 'drone',
    card: 'Invented Drone',
    order: 0,
    cost: { parts: [{ placed: ['Invented Drone'] }, { discardedTop: ['Deck k0', 'Deck k1', 'Deck k2', 'Deck k3'] }] },
    effect: { steps: [{ step: 'draw', count: 1 }] },
    ...at,
  };
  const MUSTER_ENTRY = {
    kind: 'orderUsed',
    id: 'muster',
    card: 'Invented Muster',
    order: 0,
    cost: { parts: [{ discarded: ['Deck h1'] }, { stopped: ['Crewman p1'] }] },
    effect: { steps: [] },
    ...at,
  };
  const cases = [
    {
      entry: DRONE_ENTRY,
      actions: [useDrone, { type: 'effectStep' }] as GameAction[],
      text: "Used Invented Drone's order: placed Invented Drone on the bottom of the draw deck, discarded Deck k0, Deck k1, Deck k2 and Deck k3 from the top of the draw deck, drew 1 card",
      // The verb draw gives `drew` (#2355), as the manual Draw does, and the cost's discard `discarded` (#2958), after it.
      // The card verbs' module follows the turn's (#3302), so the discard follows the change of segment.
      events: [
        { kind: 'drew', count: 1, step: 'cards.drawn' },
        ...segment,
        {
          kind: 'discarded',
          from: 'drawDeckTop',
          count: 4,
          cards: ['k0', 'k1', 'k2', 'k3'].map((id) => ({ id, name: `Deck ${id}` })),
          step: 'cards.discarded',
        },
      ],
    },
    {
      entry: MUSTER_ENTRY,
      actions: [{ type: 'useOrder', id: 'muster', order: 0, picks: [['h1'], ['p1']] }] as GameAction[],
      text: "Used Invented Muster's order: discarded Deck h1, stopped Crewman p1",
      // The cost's discard from the hand gives `discarded` from the hand (#2799), after the stop.
      events: [
        { kind: 'stopped', cards: [{ id: 'p1', name: 'Crewman p1' }], byDilemma: false, step: 'stopped' },
        ...segment,
        { kind: 'discarded', from: 'hand', count: 1, cards: [{ id: 'h1', name: 'Deck h1' }], step: 'cards.discarded' },
      ],
    },
  ];

  it.each(cases)(
    'renders $entry.card the same, derives the same events, and writes the same entry today',
    ({ entry, actions, text, events }) => {
      expect(isRecordEntry(entry)).toBe(true);
      const old = entry as unknown as GameState['log'][number];
      const used = run(initialGameState(table()), ...actions);
      expect(logEntryText(old)).toBe(text);
      expect(gameEventsOf(old, used.table)).toEqual(events);
      expect(used.log).toEqual([entry]);
      expect(gameEventsOf(used.log[0], used.table)).toEqual(events);
    },
  );
});
