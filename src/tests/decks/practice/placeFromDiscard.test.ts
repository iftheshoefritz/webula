// Issue #2359 (7e1 of #2297): the cards of the discard pile the player picks into the draw deck, or onto its top, are the
// verb place with the source `discardPile`. Rulebook v4, Glossary › play and place (p. 18): "When you "place" a card
// somewhere in play … you have not "played" that card." The verb records the shape the kind `fromDiscardToDeck` wrote,
// so a saved game reads and replays the same, and emits `placed`. The cards are invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pickedFromSourceCandidates, runPlace } from '../../../app/decks/practice/game/instructions/place';
import type { EffectStepRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import {
  fromDiscardToDeck,
  fromDiscardToDeckTop,
  isAutomaticInstruction,
  type PickedFromSourceOf,
  type PlaceInstruction,
} from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';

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
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The discard pile d1, d2 and a card removed from the game; the draw deck k0 to k2; the bot's brig b1.
const table = (): TableState => ({
  ...initialTableState,
  discard: [card('d1'), card('d2'), { ...card('gone'), removedFromGame: true }],
  drawDeck: ['k0', 'k1', 'k2'].map((id) => card(id)),
  botBrig: [card('b1', { type: 'personnel' })],
});

const of = (step: PlaceInstruction) => step.of as PickedFromSourceOf;
const run = (t: TableState, step: PlaceInstruction, picked: unknown) =>
  runPlace(t, undefined, undefined, step, { ids: picked, candidates: pickedFromSourceCandidates(t, of(step)) });

const entry = (record: EffectStepRecord): RecordEntry => ({
  kind: 'triggerUsed',
  turn: 1,
  target: { entry: 0, source: 'src', row: 0, event: { kind: 'played', n: 0 } },
  card: 'src',
  effect: { steps: [record] },
});
const placed = (record: EffectStepRecord, t: TableState) => gameEventsOf(entry(record), t).filter((e) => e.kind === 'placed');

describe('the verb place from the discard pile into the draw deck (#2359)', () => {
  it('is a row of a selector, with the source `discardPile`, and keeps the record name of the kind it replaced', () => {
    expect(fromDiscardToDeck(4)).toEqual({
      kind: 'place',
      of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 4 },
      to: { kind: 'drawDeck' },
    });
    expect(fromDiscardToDeckTop()).toEqual({
      kind: 'place',
      of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 1 },
      to: { kind: 'drawDeckTop' },
    });
    expect(recordStepName(fromDiscardToDeck(4))).toBe('fromDiscard');
    expect(recordStepName(fromDiscardToDeckTop())).toBe('fromDiscard');
    expect(isAutomaticInstruction(fromDiscardToDeck(4))).toBe(false);
    expect(STEP_OF_EVENT.placed).toBe('cards.placed');
  });

  it('offers the discard pile, never a card removed from the game, and an `orFrom` source after it', () => {
    expect(ids(pickedFromSourceCandidates(table(), of(fromDiscardToDeck(4))))).toEqual(['d1', 'd2']);
    expect(ids(pickedFromSourceCandidates(table(), { ...of(fromDiscardToDeck(4)), orFrom: { kind: 'botBrig' } }))).toEqual([
      'd1',
      'd2',
      'b1',
    ]);
  });

  it('places the picked cards into the draw deck, and emits a place event', () => {
    const ran = run(table(), fromDiscardToDeck(4), ['d2', 'd1'])!;
    expect(ids(ran.table.discard)).toEqual(['gone']);
    expect(ids(ran.table.drawDeck).sort()).toEqual(['d1', 'd2', 'k0', 'k1', 'k2']);
    expect(ran.record).toEqual({ step: 'fromDiscard', cards: ['d2', 'd1'] });
    expect(placed(ran.record, ran.table)).toEqual([
      {
        kind: 'placed',
        cards: [
          { id: 'd2', name: 'd2' },
          { id: 'd1', name: 'd1' },
        ],
        to: 'drawDeck',
        step: 'cards.placed',
      },
    ]);
    expect(logEntryText(entry(ran.record))).toContain('took d2 and d1 from the discard pile into the draw deck');
  });

  it('places the picked card on top of the draw deck, and emits a place event there', () => {
    const ran = run(table(), fromDiscardToDeckTop(), ['d2'])!;
    expect(ids(ran.table.drawDeck)).toEqual(['d2', 'k0', 'k1', 'k2']);
    expect(ran.record).toEqual({ step: 'fromDiscard', cards: ['d2'], to: 'deckTop' });
    expect(placed(ran.record, ran.table)).toEqual([
      { kind: 'placed', cards: [{ id: 'd2', name: 'd2' }], to: 'drawDeckTop', step: 'cards.placed' },
    ]);
    expect(logEntryText(entry(ran.record))).toContain('took d2 from the discard pile onto the top of the draw deck');
  });

  it('places no card on a pick of 0, and emits no event', () => {
    const t = table();
    const ran = run(t, fromDiscardToDeckTop(), [])!;
    expect(ran.table).toBe(t);
    expect(ran.record).toEqual({ step: 'fromDiscard', cards: [], to: 'deckTop' });
    expect(placed(ran.record, ran.table)).toEqual([]);
  });

  it('refuses more than `upTo`, a card not offered, a repeat or no pick, the table unchanged', () => {
    const t = table();
    for (const picked of [['d1', 'd2'], ['gone'], ['k0'], ['b1'], ['d1', 'd1'], 'd1', undefined])
      expect(run(t, fromDiscardToDeckTop(), picked)).toBeNull();
    expect(runPlace(t, undefined, undefined, fromDiscardToDeck(4))).toBeNull();
  });

  it('gives no place event for an exchange of the discard pile or a take into the hand, which share the record name', () => {
    const t = { ...table(), hand: [card('d1')] };
    expect(placed({ step: 'fromDiscard', cards: ['d1'], fromDeck: ['k0'] }, t)).toEqual([]);
    expect(placed({ step: 'fromDiscard', cards: ['d1'], to: 'hand' }, t)).toEqual([]);
  });
});

describe('a save from before the verb (#2359)', () => {
  // Three of Nine Tactician Drone's order (#2015) at Moab IV: the row is the card's, the other cards invented.
  const person = (id: string, name: string) =>
    card(id, {
      type: 'personnel',
      name: name.toLowerCase(),
      originalName: name,
      affiliation: 'borg',
      integrity: '5',
      cunning: '5',
      strength: '5',
    });
  const start = (): GameState =>
    initialGameState({
      ...initialTableState,
      segment: 'orders',
      drawDeck: ['k0', 'k1', 'k2', 'k3', 'k4', 'k5'].map((id) => card(id)),
      discard: [card('d1')],
      missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
        mission:
          i === 0 ? card('m0', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p', quadrant: 'a' }) : null,
        ships: [],
        awayTeam: i === 0 ? [person('drone', 'Three of Nine Tactician Drone'), person('p1', 'Crewman P1')] : [],
        underMission: [],
      })),
    });
  const play = (state: GameState, ...actions: GameAction[]) => actions.reduce((s, a) => gameReducer(s, a), state);

  it('replays its saved actions to the same table and log line, and its record gives the place event', () => {
    const used = play(start(), withShuffleOrders(start().table, { type: 'useOrder', id: 'drone', order: 0 }, []));
    // The action as a save from `main` holds it: the picked ids and the order of the shuffle after them.
    const order = ['k4', 'd1', 'drone', 'k5', 'k1'];
    const done = play(used, { type: 'effectStep', ids: ['d1', 'k1'], order });
    expect(ids(done.table.drawDeck)).toEqual(order);
    expect(ids(done.table.discard).sort()).toEqual(['k0', 'k2', 'k3']);
    expect(done.log[0]).toMatchObject({
      kind: 'orderUsed',
      effect: { steps: [{ step: 'fromDiscard', cards: ['d1', 'k1'], shuffled: true }] },
    });
    expect(logEntryText(done.log[0])).toBe(
      "Used Three of Nine Tactician Drone's order: placed Three of Nine Tactician Drone on the bottom of the draw deck, discarded k0, k1, k2 and k3 from the top of the draw deck, took d1 and k1 from the discard pile into the draw deck, shuffled the draw deck",
    );
    // The record of the old shape, read back as a save holds it.
    const saved = JSON.parse(JSON.stringify(done.log[0])) as RecordEntry;
    expect(gameEventsOf(saved, done.table).filter((e) => e.kind === 'placed')).toEqual([
      {
        kind: 'placed',
        cards: [
          { id: 'd1', name: 'd1' },
          { id: 'k1', name: 'k1' },
        ],
        to: 'drawDeck',
        step: 'cards.placed',
      },
    ]);
  });

  it('refuses a stage the verb does not take, the state unchanged', () => {
    const used = play(start(), withShuffleOrders(start().table, { type: 'useOrder', id: 'drone', order: 0 }, []));
    for (const picked of [['d1', 'k0', 'k1', 'k2', 'k3'], ['drone'], ['d1', 'd1']])
      expect(gameReducer(used, { type: 'effectStep', ids: picked })).toBe(used);
  });
});
