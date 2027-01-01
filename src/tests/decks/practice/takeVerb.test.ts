// Issue #2360 (7e2 of #2297): the cards of the discard pile into the hand, and the cards removed from the game into the
// draw deck, are the verb take. Rulebook v4, Glossary › discarding (p. 17): "Whenever you take a card from your discard
// pile, you must reveal that card to all players." The hand is not in play, so a take there is no place (Glossary › play
// and place, p. 18). The verb records the shape the kind `fromDiscardToDeck` wrote, so a saved game reads and replays the
// same, and a take into the hand emits `taken`. The cards are invented but the one whose row the save plays.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import type { EffectStepRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { runTake, takeCandidates } from '../../../app/decks/practice/game/instructions/take';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import {
  cardSourceText,
  fromDiscardOrBotBrigToHand,
  fromDiscardToHand,
  isAutomaticInstruction,
  removedToDeck,
} from '../../../lib/effectSteps';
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
const person = (id: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', affiliation: 'starfleet', species: 'vulcan', integrity: '5', cunning: '5', strength: '5', ...row });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The discard pile: the events e1 and e2, the personnel p1, and the personnel gone and human removed from the game; the
// draw deck k0; the bot's brig b1.
const table = (): TableState => ({
  ...initialTableState,
  discard: [
    card('e1'),
    person('p1'),
    card('e2'),
    { ...person('gone'), removedFromGame: true },
    { ...person('human', { species: 'human' }), removedFromGame: true },
  ],
  drawDeck: [card('k0')],
  botBrig: [person('b1')],
});

const toHand = fromDiscardToHand(1, 'event', [{ types: ['event'] }]);
const kira = fromDiscardOrBotBrigToHand(1, 'personnel', [{ types: ['personnel'] }]);
const removed = removedToDeck('non-Human personnel', [{ types: ['personnel'], notSpecies: ['human'] }]);

const entry = (record: EffectStepRecord): RecordEntry => ({
  kind: 'triggerUsed',
  turn: 1,
  target: { entry: 0, source: 'src', row: 0, event: { kind: 'played', n: 0 } },
  card: 'src',
  effect: { steps: [record] },
});
const eventsOf = (record: EffectStepRecord, t: TableState, kind: 'taken' | 'placed') =>
  gameEventsOf(entry(record), t).filter((e) => e.kind === kind);

describe('the verb take (#2360)', () => {
  it('is a row of a selector and a destination, and keeps the record name of the kind it replaced', () => {
    expect(toHand).toEqual({
      kind: 'take',
      of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 1, test: [{ types: ['event'] }], testText: 'event' },
      to: { kind: 'hand' },
    });
    expect(kira.of).toMatchObject({ source: { kind: 'discardPile' }, orFrom: { kind: 'botBrig' } });
    expect(removed).toMatchObject({
      kind: 'take',
      of: { kind: 'eachFromSource', source: { kind: 'removedFromGame' } },
      to: { kind: 'drawDeck' },
    });
    for (const step of [toHand, kira, removed]) {
      expect(recordStepName(step)).toBe('fromDiscard');
      expect(isAutomaticInstruction(step)).toBe(false);
    }
    expect(STEP_OF_EVENT.taken).toBe('cards.taken');
    expect(cardSourceText({ kind: 'removedFromGame' })).toBe('the cards removed from the game');
  });

  it('offers the cards of its source that pass the test, never one removed from the game, then those of `orFrom`', () => {
    expect(ids(takeCandidates(table(), toHand.of))).toEqual(['e1', 'e2']);
    expect(ids(takeCandidates(table(), kira.of))).toEqual(['p1', 'b1']);
    expect(ids(takeCandidates(table(), removed.of))).toEqual(['gone']);
  });

  it('takes the picked card into the hand, revealed, and emits a take event', () => {
    const ran = runTake(table(), toHand, ['e2'])!;
    expect(ids(ran.table.hand)).toEqual(['e2']);
    expect(ids(ran.table.discard)).toEqual(['e1', 'p1', 'gone', 'human']);
    expect(ran.record).toEqual({ step: 'fromDiscard', cards: ['e2'], to: 'hand' });
    expect(eventsOf(ran.record, ran.table, 'taken')).toEqual([
      { kind: 'taken', cards: [{ id: 'e2', name: 'e2' }], to: 'hand', step: 'cards.taken' },
    ]);
    expect(eventsOf(ran.record, ran.table, 'placed')).toEqual([]);
    expect(logEntryText(entry(ran.record))).toContain('took e2 from the discard pile into hand');
  });

  it("takes a card of the bot's brig into the hand, named apart, and emits a take event", () => {
    const ran = runTake(table(), kira, ['b1'])!;
    expect(ids(ran.table.hand)).toEqual(['b1']);
    expect(ran.table.botBrig).toEqual([]);
    expect(ran.record).toEqual({ step: 'fromDiscard', cards: ['b1'], to: 'hand', fromBotBrig: ['b1'] });
    expect(eventsOf(ran.record, ran.table, 'taken')).toEqual([
      { kind: 'taken', cards: [{ id: 'b1', name: 'b1' }], to: 'hand', step: 'cards.taken' },
    ]);
    expect(logEntryText(entry(ran.record))).toContain("took b1 from the opponent's brig into hand");
  });

  it('takes each card removed from the game of the test into the draw deck, the flag cleared, as a place there', () => {
    const ran = runTake(table(), removed, ['gone'])!;
    expect(ids(ran.table.drawDeck).sort()).toEqual(['gone', 'k0']);
    expect(ran.table.drawDeck.find((c) => c.id === 'gone')?.removedFromGame).toBeFalsy();
    expect(ran.record).toEqual({ step: 'fromDiscard', cards: ['gone'] });
    // The record is the one a place into the draw deck writes (#2359), so it reads back as that place.
    expect(eventsOf(ran.record, ran.table, 'placed')).toEqual([
      { kind: 'placed', cards: [{ id: 'gone', name: 'gone' }], to: 'drawDeck', step: 'cards.placed' },
    ]);
    expect(eventsOf(ran.record, ran.table, 'taken')).toEqual([]);
  });

  it('takes none with no candidate, and emits no event', () => {
    const t = { ...table(), discard: [person('p1')] };
    const ran = runTake(t, toHand, [])!;
    expect(ran.table).toBe(t);
    expect(ran.record).toEqual({ step: 'fromDiscard', cards: [], to: 'hand' });
    expect(eventsOf(ran.record, ran.table, 'taken')).toEqual([]);
  });

  it('refuses more than `upTo`, a card not offered, a repeat, none while one is there, or no pick, the table unchanged', () => {
    const t = table();
    for (const picked of [['e1', 'e2'], ['p1'], ['gone'], ['e1', 'e1'], [], 'e1', undefined]) expect(runTake(t, toHand, picked)).toBeNull();
    // Each one, or none: a pick of fewer than every card of the source.
    expect(runTake({ ...t, discard: [...t.discard, { ...person('gone2'), removedFromGame: true }] }, removed, ['gone'])).toBeNull();
    expect(runTake(t, removed, [])).toBeNull();
  });
});

describe('a save from before the verb (#2360)', () => {
  // T'Pol Non-believer's row (#2264): "When this personnel uses a skill to complete a mission, you may take an Artifact
  // or event from your discard pile into hand." The row is the card's, the other cards invented.
  const TPOL = "T'Pol Non-believer";
  const real = (id: string, name: string): CardInstance => ({
    id,
    card: { ...cardData.find((r) => r.originalName === name)!, count: 1 },
    face: 'up',
  });
  const play = (state: GameState, ...actions: GameAction[]) =>
    actions.reduce((s, a) => gameReducer(s, withShuffleOrders(s.table, a, s.log)), state);
  const start = (): GameState =>
    play(
      initialGameState({
        ...initialTableState,
        segment: 'orders',
        discard: [card('ship1', { type: 'ship' }), card('ev')],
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
  const used = () => {
    const game = start();
    return play(game, { type: 'useTrigger', target: pendingTriggersOf(game).find((o) => o.name === TPOL)!.target });
  };

  it('replays its saved action to the same table and log line, and its record gives the take event', () => {
    // The action as a save from `main` holds it: the picked ids.
    const done = play(used(), { type: 'effectStep', ids: ['ev'] });
    expect(ids(done.table.hand)).toEqual(['ev']);
    expect(ids(done.table.discard)).toEqual(['ship1']);
    const last = done.log[done.log.length - 1];
    expect(last).toMatchObject({ kind: 'triggerUsed', effect: { steps: [{ step: 'fromDiscard', cards: ['ev'], to: 'hand' }] } });
    expect(logEntryText(last)).toContain('took ev from the discard pile into hand');
    // The record of the old shape, read back as a save holds it.
    const saved = JSON.parse(JSON.stringify(last)) as RecordEntry;
    expect(gameEventsOf(saved, done.table).filter((e) => e.kind === 'taken')).toEqual([
      { kind: 'taken', cards: [{ id: 'ev', name: 'ev' }], to: 'hand', step: 'cards.taken' },
    ]);
  });

  it('refuses a stage the verb does not take, the state unchanged', () => {
    const before = used();
    for (const picked of [['ship1'], ['ev', 'ev'], [], ['tp']])
      expect(gameReducer(before, { type: 'effectStep', ids: picked })).toBe(before);
  });
});
