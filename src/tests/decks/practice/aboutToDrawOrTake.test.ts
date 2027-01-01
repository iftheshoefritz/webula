// Issue #2439 (part of #2425): two events of the core that replace a move of cards before it happens, at the steps
// `cards.aboutToDraw` and `cards.aboutToTake`. The rows are the cards' own; every other card is invented.
// Rulebook v4, Play and Draw Cards (p. 8): "You may pay one counter to draw a card." Glossary › discarding (p. 17):
// "Whenever you take a card from your discard pile, you must reveal that card to all players." Glossary › instead
// (p. 17): "Only the word "prevent" will prevent … from occurring in the first place".
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { runTake } from '../../../app/decks/practice/game/instructions/take';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText, segmentCounters } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { fromDiscardToHand } from '../../../lib/effectSteps';
import { responseOfRow, triggerRowsOf } from '../../../lib/triggers';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type: 'event',
    name: id,
    originalName: id,
    ...row,
  } as CardInstance['card'],
  face: 'up',
});
const real = (id: string, name: string): CardInstance => ({
  id,
  card: { ...cardData.find((r) => r.originalName === name)!, count: 1 },
  face: 'up',
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const play = (state: GameState, ...actions: GameAction[]) =>
  actions.reduce((s, a) => gameReducer(s, withShuffleOrders(s.table, a, s.log)), state);
const DRAW: GameAction = { type: 'drawCard', from: 'drawDeck', to: 'hand' };
const counters = (state: GameState) => segmentCounters(state.log)?.draws ?? 0;

const PROTECTORATE = 'Cardassian Protectorate';
const PROTECTORATE_TEXT =
  'When you spend 1 counter to draw a card, instead examine the top three cards of your deck, place one of them on this event, and take the other two into hand.';

describe('Cardassian Protectorate: the counter draw, held (#2439)', () => {
  const start = (core: CardInstance[] = [real('cp', PROTECTORATE)], segment: TableState['segment'] = 'playAndDraw'): GameState =>
    initialGameState({ ...initialTableState, segment, core, drawDeck: ['d1', 'd2', 'd3', 'd4', 'd5'].map((id) => card(id)) });

  it('is a mandatory response at its own step, before the draw, and not a prevent', () => {
    const [row] = triggerRowsOf(PROTECTORATE);
    expect(row).toMatchObject({ text: PROTECTORATE_TEXT, source: 'core', may: false, event: { kind: 'aboutToDrawCard' } });
    expect(responseOfRow(row)).toEqual({ kind: 'other', mandatory: true });
    expect(STEP_OF_EVENT.aboutToDrawCard).toBe('cards.aboutToDraw');
  });

  it('spends the counter, moves no card, and stands one mandatory offer', () => {
    const held = play(start(), DRAW);
    expect(held.table.heldDraw).toBe(true);
    expect(ids(held.table.hand)).toEqual([]);
    expect(held.table.drawDeck).toHaveLength(5);
    expect(counters(held)).toBe(1);
    const last = held.log[held.log.length - 1];
    expect(last).toMatchObject({ kind: 'draw', cost: 1, held: true });
    expect(gameEventsOf(last, held.table).map((e) => e.kind)).toEqual(['aboutToDrawCard']);
    expect(logEntryText(last)).toContain('the draw waits');
    const offers = pendingTriggersOf(held);
    expect(offers.map((o) => o.name)).toEqual([PROTECTORATE]);
    // A second draw while it stands does nothing.
    expect(play(held, DRAW)).toBe(held);
  });

  it('examines the top three on a use: one on the event, two into the hand, and no draw', () => {
    const held = play(start(), DRAW);
    const used = play(held, { type: 'useTrigger', target: pendingTriggersOf(held)[0].target });
    expect(used.table.heldDraw).toBeUndefined();
    const done = play(used, { type: 'effectStep', take: ['d1', 'd3'], top: ['d2'] });
    expect(ids(done.table.hand)).toEqual(['d1', 'd3']);
    expect(ids(done.table.core[0].placedOn ?? [])).toEqual(['d2']);
    expect(ids(done.table.drawDeck)).toEqual(['d4', 'd5']);
    expect(counters(done)).toBe(1);
    expect(done.log.flatMap((e) => gameEventsOf(e, done.table)).some((e) => e.kind === 'drew')).toBe(false);
    // The log names the two cards taken and the card on the event.
    expect(logEntryText(done.log[done.log.length - 1])).toBe(
      `${PROTECTORATE}: examined 3 cards, took d1 and d3 into hand, put 1 back on top, placed d2 on this card`,
    );
    expect(pendingTriggersOf(done)).toEqual([]);
    // The undo of every entry back to the held draw puts the deck, the hand and the counter back.
    let back = done;
    while (back.log.length > 1) back = gameReducer(back, { type: 'undo' });
    expect(back.table.heldDraw).toBe(true);
    expect(ids(back.table.drawDeck)).toEqual(['d1', 'd2', 'd3', 'd4', 'd5']);
    back = gameReducer(back, { type: 'undo' });
    expect(back.table.heldDraw).toBeUndefined();
    expect(counters(back)).toBe(0);
  });

  it('completes the ordinary draw on a Skip, at no second charge', () => {
    const held = play(start(), DRAW);
    const offer = triggerWindowOf(held)!;
    expect(offer).not.toBeNull();
    const skipped = play(held, { type: 'skipTrigger', target: pendingTriggersOf(held)[0].target });
    expect(skipped.table.heldDraw).toBeUndefined();
    expect(ids(skipped.table.hand)).toEqual(['d1']);
    expect(counters(skipped)).toBe(1);
    const last = skipped.log[skipped.log.length - 1];
    expect(gameEventsOf(last, skipped.table).map((e) => e.kind)).toEqual(['drew']);
    // The undo of the completion leaves the draw held with no offer, and a draw completes it again.
    const undone = gameReducer(skipped, { type: 'undo' });
    expect(undone.table.heldDraw).toBe(true);
    expect(pendingTriggersOf(undone)).toEqual([]);
    const again = play(undone, DRAW);
    expect(ids(again.table.hand)).toEqual(['d1']);
    expect(counters(again)).toBe(1);
  });

  it('takes exactly two: a take of one is refused', () => {
    const held = play(start(), DRAW);
    const used = play(held, { type: 'useTrigger', target: pendingTriggersOf(held)[0].target });
    expect(play(used, { type: 'effectStep', take: ['d1'], top: ['d2', 'd3'] })).toBe(used);
  });

  // (#2497) Glossary › actions › Effects (p. 15): "you must perform as much as you can and ignore the rest". One card
  // goes on the event whenever one was examined, and the rest, up to two, into hand.
  const shortDeck = (n: number) => {
    const base = start();
    const held = play({ ...base, table: { ...base.table, drawDeck: ['d1', 'd2', 'd3'].slice(0, n).map((id) => card(id)) } }, DRAW);
    return play(held, { type: 'useTrigger', target: pendingTriggersOf(held)[0].target });
  };

  it('on a deck of three, takes exactly two and places one', () => {
    const used = shortDeck(3);
    expect(play(used, { type: 'effectStep', take: ['d1', 'd2', 'd3'], top: [] })).toBe(used);
    const done = play(used, { type: 'effectStep', take: ['d2', 'd3'], top: ['d1'] });
    expect(ids(done.table.hand)).toEqual(['d2', 'd3']);
    expect(ids(done.table.core[0].placedOn ?? [])).toEqual(['d1']);
    expect(done.table.drawDeck).toEqual([]);
  });

  it('on a deck of two, takes exactly one and places the other on the event', () => {
    const used = shortDeck(2);
    expect(play(used, { type: 'effectStep', take: ['d1', 'd2'], top: [] })).toBe(used);
    expect(play(used, { type: 'effectStep', take: [], top: ['d1', 'd2'] })).toBe(used);
    const done = play(used, { type: 'effectStep', take: ['d2'], top: ['d1'] });
    expect(ids(done.table.hand)).toEqual(['d2']);
    expect(ids(done.table.core[0].placedOn ?? [])).toEqual(['d1']);
    expect(done.table.drawDeck).toEqual([]);
  });

  it('on a deck of one, takes none and places the card on the event', () => {
    const used = shortDeck(1);
    expect(play(used, { type: 'effectStep', take: ['d1'], top: [] })).toBe(used);
    const done = play(used, { type: 'effectStep', take: [], top: ['d1'] });
    expect(ids(done.table.hand)).toEqual([]);
    expect(ids(done.table.core[0].placedOn ?? [])).toEqual(['d1']);
    expect(done.table.drawDeck).toEqual([]);
  });

  it('completes the draw before another action, as a Skip would, in an entry undo takes back on its own', () => {
    const base = start();
    const held = play({ ...base, table: { ...base.table, hand: [card('h1')] } }, DRAW);
    const moved = play(held, { type: 'move', id: 'h1', to: 'discard' });
    expect(moved.table.heldDraw).toBeUndefined();
    expect(ids(moved.table.hand)).toEqual(['d1']);
    expect(ids(moved.table.discard)).toEqual(['h1']);
    expect(counters(moved)).toBe(1);
    expect(moved.log).toHaveLength(held.log.length + 2);
    expect(gameEventsOf(moved.log[held.log.length], moved.table).map((e) => e.kind)).toEqual(['drew']);
    // One undo takes back the move, the next the completion, which holds the draw with its offer again.
    const unmoved = gameReducer(moved, { type: 'undo' });
    expect(ids(unmoved.table.hand)).toEqual(['h1', 'd1']);
    expect(unmoved.table.heldDraw).toBeUndefined();
    const back = gameReducer(unmoved, { type: 'undo' });
    expect(back.table).toBe(held.table);
    expect(pendingTriggersOf(back).map((o) => o.name)).toEqual([PROTECTORATE]);
  });

  it('holds no free draw, no draw outside the segment, and no draw without the event in the core', () => {
    for (const state of [start([real('cp', PROTECTORATE)], 'orders'), start([])]) {
      const drawn = play(state, DRAW);
      expect(drawn.table.heldDraw).toBeUndefined();
      expect(ids(drawn.table.hand)).toEqual(['d1']);
      expect(pendingTriggersOf(drawn)).toEqual([]);
    }
  });
});

const EMANATIONS = 'Emanations';
const TPOL = "T'Pol Non-believer";

describe('Emanations: the take from the discard pile, prevented (#2439)', () => {
  const toHand = fromDiscardToHand(2, 'Artifact or event', [{ keywords: ['artifact'] }, { types: ['event'] }]);
  const table = (core: CardInstance[] = [real('em', EMANATIONS)]): TableState => ({
    ...initialTableState,
    core,
    discard: [card('ev'), card('art', { type: 'equipment', keywords: 'Artifact.' })],
    drawDeck: [card('k0')],
  });

  it('is a mandatory prevent at its own step', () => {
    const [row] = triggerRowsOf(EMANATIONS);
    expect(row).toMatchObject({ source: 'core', may: false, event: { kind: 'aboutToTake' } });
    expect(responseOfRow(row)).toEqual({ kind: 'prevent', mandatory: true });
    expect(STEP_OF_EVENT.aboutToTake).toBe('cards.aboutToTake');
  });

  it('puts a picked event on the bottom of the draw deck, unrevealed, and takes the Artifact into the hand', () => {
    const ran = runTake(table(), toHand, ['ev', 'art'])!;
    expect(ids(ran.table.hand)).toEqual(['art']);
    expect(ids(ran.table.drawDeck)).toEqual(['k0', 'ev']);
    expect(ran.record).toEqual({ step: 'fromDiscard', cards: ['art'], to: 'hand', prevented: { by: EMANATIONS, cards: ['ev'] } });
    const entry = {
      kind: 'triggerUsed' as const,
      turn: 1,
      target: { entry: 0, source: 'src', row: 0, event: { kind: 'played' as const, n: 0 } },
      card: 'src',
      effect: { steps: [ran.record] },
    };
    const events = gameEventsOf(entry, ran.table);
    expect(events.filter((e) => e.kind === 'taken')).toEqual([
      { kind: 'taken', cards: [{ id: 'art', name: 'art' }], to: 'hand', step: 'cards.taken' },
    ]);
    expect(events.filter((e) => e.kind === 'placed')).toEqual([
      { kind: 'placed', cards: [{ id: 'ev', name: 'ev' }], to: 'drawDeckBottom', step: 'cards.placed' },
    ]);
    expect(logEntryText(entry)).toContain('Emanations prevented the take of ev and placed it on the bottom of the draw deck');
  });

  it('changes nothing without Emanations in the core', () => {
    const ran = runTake(table([]), toHand, ['ev', 'art'])!;
    expect(ids(ran.table.hand)).toEqual(['ev', 'art']);
    expect(ran.record).toEqual({ step: 'fromDiscard', cards: ['ev', 'art'], to: 'hand' });
  });

  it("applies to T'Pol Non-believer's take of an event", () => {
    const start = play(
      initialGameState({
        ...initialTableState,
        segment: 'orders',
        core: [real('em', EMANATIONS)],
        discard: [card('ev')],
        drawDeck: [card('k0')],
        missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
          mission:
            i === 0
              ? card('m0', { type: 'mission', missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills: 'Leadership' })
              : null,
          ships: [],
          awayTeam: i === 0 ? [real('tp', TPOL)] : [],
          underMission: [],
        })),
      }),
      { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 },
      { type: 'setMissionCompleted', missionIndex: 0, completed: true },
    );
    const used = play(start, { type: 'useTrigger', target: pendingTriggersOf(start).find((o) => o.name === TPOL)!.target });
    const done = play(used, { type: 'effectStep', ids: ['ev'] });
    expect(ids(done.table.hand)).toEqual([]);
    expect(ids(done.table.drawDeck)).toEqual(['k0', 'ev']);
    expect(logEntryText(done.log[done.log.length - 1])).toContain('Emanations prevented the take of ev');
  });
});
