import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { shownEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { isPlayEffectRecord } from '../../../app/decks/practice/game/record/entries';
import { orderModelsOf } from '../../../lib/orderModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { MODIFIER_ROWS } from '../../../lib/modifiers';
import { costFactsSource } from '../../../lib/costModels/factsSource';
import { costFactsOf } from '../../../app/decks/practice/costFacts';
import { tableViewOf } from '../../../app/decks/practice/tableView';

// Issue #2604 (batch 15 of #2361, part A): the interrupts whose Order places a card of the discard pile on the top or
// the bottom of the draw deck, takes one into hand, downloads a card title, or examines the top of the bot's dilemma
// pile. An interrupt's order is used from the hand, and its use plays it: "You may execute only one order at a time.
// This includes playing interrupts" (Rulebook v4, 2. Execute Orders, p. 10). The interrupts are the real cards; the
// other cards are invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const interrupt = (id: string, name: string) => card(id, { type: 'interrupt', name: name.toLowerCase(), originalName: name });
const person = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'federation',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const event = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'event', name: name.toLowerCase(), originalName: name, ...row });
const dilemma = (id: string, name: string) => card(id, { type: 'dilemma', name: name.toLowerCase(), originalName: name }, { face: 'down' });
const mission = (id: string, name: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: 'P', quadrant: 'A' });

function table(over: Partial<TableState> = {}, awayTeam: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', 'Invented Planet') : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const dispatch = (state: GameState, action: GameAction): GameState => gameReducer(state, withShuffleOrders(state.table, action, state.log));
const offered = (state: GameState) => availableOrdersOf(state).map((o) => [o.instance.id, o.model.index]);
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);
const requirementOf = (title: string) => {
  const [row] = MODIFIER_ROWS.filter((r) => r.title === title);
  expect(row.changes.play).toBe('forbid');
  return (t: TableState) => row.condition!.holds(costFactsSource(costFactsOf(t, [])));
};

describe('Souls of the Dead (#2604): "To play this interrupt, you must command three [Baj] personnel. Order - Place a card from your discard pile on top of your deck."', () => {
  const baj = (id: string) => person(id, `Invented Bajoran ${id}`, { affiliation: 'bajoran' });
  const start = (crew = [baj('b1'), baj('b2'), baj('b3')]) =>
    initialGameState(
      table(
        {
          hand: [interrupt('sd', 'Souls of the Dead')],
          discard: [event('d1', 'Invented Lost'), person('d2', 'Invented Gone')],
          drawDeck: [event('t1', 'Invented Top')],
        },
        crew,
      ),
    );

  it('models the play requirement and the order', () => {
    expect(cardDefinitionOf('Souls of the Dead')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    const holds = requirementOf('Souls of the Dead');
    expect([holds(start().table), holds(start([baj('b1'), baj('b2'), person('f1', 'Invented Fed')]).table)]).toEqual([true, false]);
  });

  it('places the picked card of the discard pile on top of the draw deck, and the interrupt in the discard pile', () => {
    const s = start();
    expect(offered(s)).toEqual([['sd', 0]]);
    const used = run(s, { type: 'useOrder', id: 'sd', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('place');
    const done = run(used, { type: 'effectStep', ids: ['d2'] });
    expect(ids(done.table.drawDeck)).toEqual(['d2', 't1']);
    expect(ids(done.table.discard)).toEqual(['d1', 'sd']);
    expect(pendingOrderOf(done)).toBeNull();
  });

  it('shows the play requirement as not met with two [Baj] personnel', () => {
    const used = run(start([baj('b1'), baj('b2')]), { type: 'useOrder', id: 'sd', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('notMet');
  });
});

describe('The Prophets\' Guidance (#2604): "To play this interrupt, you must command two Vedeks. Order - Take a [Baj] personnel from your discard pile into hand."', () => {
  const vedek = (id: string) => person(id, `Invented Vedek ${id}`, { affiliation: 'bajoran', keywords: 'Vedek.' });
  const start = (crew = [vedek('v1'), vedek('v2')]) =>
    initialGameState(
      table(
        {
          hand: [interrupt('pg', "The Prophets' Guidance")],
          discard: [
            person('fed', 'Invented Federation'),
            person('baj', 'Invented Bajoran', { affiliation: 'bajoran' }),
            event('ev', 'Invented Bajoran Event', { affiliation: 'bajoran' }),
          ],
        },
        crew,
      ),
    );

  it('models the play requirement: two unstopped Vedeks', () => {
    expect(cardDefinitionOf("The Prophets' Guidance")?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    const holds = requirementOf("The Prophets' Guidance");
    expect([
      holds(start().table),
      holds(start([vedek('v1'), person('p2', 'Invented Bajoran Two', { affiliation: 'bajoran' })]).table),
    ]).toEqual([true, false]);
  });

  it('takes a [Baj] personnel of the discard pile into hand, never another card', () => {
    const used = run(start(), { type: 'useOrder', id: 'pg', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    expect(run(used, { type: 'effectStep', ids: ['fed'] })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: ['ev'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['baj'] });
    expect(ids(done.table.hand)).toEqual(['baj']);
    expect(ids(done.table.discard)).toEqual(['fed', 'ev', 'pg']);
  });

  it('shows the play requirement as not met with one Vedek', () => {
    const used = run(start([vedek('v1')]), { type: 'useOrder', id: 'pg', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('notMet');
  });
});

describe('Pooling Resources (#2604): "Order - Download {Display of Wealth}. Order - Discard a Crime card from hand …"', () => {
  const start = () =>
    initialGameState(
      table({
        hand: [interrupt('pr', 'Pooling Resources')],
        drawDeck: [event('ot', 'Invented Other'), event('dw', 'Display of Wealth'), event('o2', 'Invented Second')],
      }),
    );

  it("models the first order; the second, on an opponent's hand, stays unmodelled (#2443)", () => {
    expect(orderModelsOf('Pooling Resources').map((r) => [r.index, r.text])).toEqual([[0, 'Download {Display of Wealth}.']]);
  });

  it('downloads Display of Wealth into the hand, never another card, and shuffles the deck', () => {
    const used = run(start(), { type: 'useOrder', id: 'pr', order: 0 });
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('download');
    expect(run(used, { type: 'effectStep', ids: ['ot'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['dw'], order: ['o2', 'ot'] });
    expect(ids(done.table.hand)).toEqual(['dw']);
    expect(ids(done.table.drawDeck)).toEqual(['o2', 'ot']);
    expect(ids(done.table.discard)).toEqual(['pr']);
  });
});

describe('Curious Companion (#2604): "… Order - Place a Temporal card from your discard pile on the bottom of its owner\'s deck."', () => {
  const start = () =>
    initialGameState(
      table({
        hand: [interrupt('cc', 'Curious Companion')],
        discard: [event('ot', 'Invented Other'), event('tm', 'Invented Temporal', { keywords: 'Temporal.' })],
        drawDeck: [event('d1', 'Invented Deck')],
      }),
    );

  it('models only the order: the "When a card an opponent owns …" response waits for #2443', () => {
    expect(orderModelsOf('Curious Companion').map((r) => r.index)).toEqual([0]);
  });

  it('places a Temporal card of the discard pile on the bottom of the draw deck, never another card', () => {
    const used = run(start(), { type: 'useOrder', id: 'cc', order: 0 });
    expect(run(used, { type: 'effectStep', ids: ['ot'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['tm'] });
    expect(ids(done.table.drawDeck)).toEqual(['d1', 'tm']);
    expect(ids(done.table.discard)).toEqual(['ot', 'cc']);
  });
});

describe('Diversionary Tactics (#2604): "To play this interrupt, discard two [Fed] cards from hand. … Order - Take a [Fed] card from your discard pile and place it on top of its owner\'s deck."', () => {
  const fed = (id: string) => event(id, `Invented Fed ${id}`, { affiliation: 'federation' });
  const start = (hand = [fed('h1'), fed('h2'), event('h3', 'Invented Plain')]) =>
    initialGameState(
      table({
        hand: [interrupt('dt', 'Diversionary Tactics'), ...hand],
        discard: [event('nf', 'Invented Not Fed'), fed('df')],
        drawDeck: [event('d1', 'Invented Deck')],
      }),
    );

  it("models the play requirement as the order's cost: the rule check warns with fewer than two [Fed] cards in hand", () => {
    expect(cardDefinitionOf('Diversionary Tactics')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    const [row] = MODIFIER_ROWS.filter((r) => r.title === 'Diversionary Tactics');
    const holds = (t: TableState) => row.condition!.holds(tableViewOf(t));
    expect([holds(start().table), holds(start([fed('h1'), event('h3', 'Invented Plain')]).table)]).toEqual([true, false]);
  });

  it('discards two [Fed] cards as its cost, never another card', () => {
    const s = start();
    expect(run(s, { type: 'useOrder', id: 'dt', order: 0, ids: ['h1', 'h3'] })).toBe(s);
    expect(run(s, { type: 'useOrder', id: 'dt', order: 0, ids: ['h1'] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'dt', order: 0, ids: ['h1', 'h2'] });
    expect(ids(used.table.hand)).toEqual(['h3']);
    expect(ids(used.table.resolving)).toEqual(['dt']);
  });

  it('places a [Fed] card of the discard pile on top of the draw deck, never another card', () => {
    const used = run(start(), { type: 'useOrder', id: 'dt', order: 0, ids: ['h1', 'h2'] });
    expect(run(used, { type: 'effectStep', ids: ['nf'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['df'] });
    expect(ids(done.table.drawDeck)).toEqual(['df', 'd1']);
    expect(ids(done.table.discard)).toEqual(['nf', 'h1', 'h2', 'dt']);
  });
});

describe('Improved Scenery (#2604): "Order - Discard a random card from hand to examine a number of dilemmas on the top of an opponent\'s dilemma pile equal to the cost of the discarded card. Remove this interrupt from the game."', () => {
  const pile = () => [
    dilemma('x1', 'Invented One'),
    dilemma('x2', 'Invented Two'),
    dilemma('x3', 'Invented Three'),
    dilemma('x4', 'Invented Four'),
  ];
  const start = (hand = [event('c3', 'Invented Cost Three', { cost: '3' })], bot = true) =>
    initialGameState(
      table({
        ...(bot ? { opponent: 'bot' as const } : {}),
        hand: [interrupt('is', 'Improved Scenery'), ...hand],
        dilemmaPile: pile(),
      }),
    );

  it('is offered in a bot game only, and only with another card in hand to discard', () => {
    expect(offered(start())).toEqual([['is', 0]]);
    expect(offered(start(undefined, false))).toEqual([]);
    expect(offered(start([]))).toEqual([]);
  });

  it('pays with the card the page rolled, never itself, and refuses a card it did not roll', () => {
    const s = start();
    expect(run(s, { type: 'useOrder', id: 'is', order: 0, ids: ['is'] })).toBe(s);
    expect(withShuffleOrders(s.table, { type: 'useOrder', id: 'is', order: 0 }, s.log)).toEqual({
      type: 'useOrder',
      id: 'is',
      order: 0,
      ids: ['c3'],
    });
  });

  it('examines as many top dilemmas as the discarded card costs, leaves them in order, and removes itself from the game', () => {
    const used = dispatch(start(), { type: 'useOrder', id: 'is', order: 0 });
    expect(ids(used.table.discard)).toEqual(['c3']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('examine');
    const done = dispatch(used, { type: 'effectStep' });
    expect(ids(done.table.dilemmaPile)).toEqual(['x1', 'x2', 'x3', 'x4']);
    expect(done.table.discard.find((c) => c.id === 'is')?.removedFromGame).toBe(true);
    expect(pendingOrderOf(done)).toBeNull();
    // The bot's dilemmas are counted, never named (#1561).
    const text = logEntryText(done.log[0]);
    expect(text).toMatch(/examined the top 3 cards of the dilemma pile/);
    expect(text).not.toMatch(/Invented One/);
    const effect = (done.log[0] as { effect?: unknown }).effect;
    expect(isPlayEffectRecord(effect) ? shownEventsOf(done.table, effect) : []).toEqual([
      { kind: 'cardsExamined', from: 'dilemmaPileTop', count: 3 },
    ]);
  });

  it('examines none for a card of cost 0, and every dilemma there for a cost above the pile', () => {
    const zero = dispatch(dispatch(start([event('c0', 'Invented Free', { cost: '0' })]), { type: 'useOrder', id: 'is', order: 0 }), {
      type: 'effectStep',
    });
    expect(logEntryText(zero.log[0])).toMatch(/examined the top 0 cards of the dilemma pile/);
    const nine = dispatch(dispatch(start([event('c9', 'Invented Dear', { cost: '9' })]), { type: 'useOrder', id: 'is', order: 0 }), {
      type: 'effectStep',
    });
    expect(logEntryText(nine.log[0])).toMatch(/examined the top 4 cards of the dilemma pile/);
  });
});
