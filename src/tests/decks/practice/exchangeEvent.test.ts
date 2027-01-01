// Issue #2303 (part 2b of #2292): the rest of the exchange family on the verb, Observation Drone's exchange of the discard
// pile with the draw deck, and the exchange event. Glossary › play and place (p. 18): "When you "place" a card somewhere
// in play (or "exchange" or "replace" a card in play with another card), you have not "played" that card." So an
// exchange is its own event, `exchanged`, derived from the verb's record in each entry kind that carries effect records.
// The cards are invented.
import { exchangeRecordName, runExchange } from '../../../app/decks/practice/game/instructions/exchange/run';
import { isPlayEffectRecord, type EffectStepRecord, type RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { runStage } from '../../../app/decks/practice/game/runStage';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { exchangeDiscardWithDeck, isAutomaticInstruction, shuffle } from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';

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
  face: type === 'mission' || type === 'personnel' ? 'up' : 'down',
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The discard pile holds d1, d2 and r1 (removed from the game); the draw deck k1, k2, k3; the hand h1; the away team at
// the rock ann; beneath the rock the dilemma pit; the dilemma pile top.
function table(): TableState {
  return {
    ...initialTableState,
    hand: [card('h1', 'personnel')],
    discard: [card('d1', 'event'), card('d2', 'event'), { ...card('r1', 'event'), removedFromGame: true }],
    drawDeck: [card('k1', 'event'), card('k2', 'event'), card('k3', 'event')],
    dilemmaPile: [card('top', 'dilemma')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('rock', 'mission', { missiontype: 'p' }) : null,
      ships: [],
      awayTeam: i === 0 ? [card('ann', 'personnel')] : [],
      underMission: i === 0 ? [card('pit', 'dilemma')] : [],
    })),
  };
}

const exchangedOf = (entry: RecordEntry, t: TableState) => gameEventsOf(entry, t).filter((e) => e.kind === 'exchanged');
const effect = (...steps: EffectStepRecord[]) => ({ steps });

describe('the exchange of the discard pile with the draw deck (#2303, Observation Drone)', () => {
  const step = exchangeDiscardWithDeck(3);

  it('is the verb, with a pick on both sides, and records the shape fromDiscard had', () => {
    expect(step).toEqual({
      kind: 'exchange',
      original: { place: { kind: 'discardPile' }, pick: 'player', upTo: 3 },
      replacement: { place: { kind: 'drawDeck' }, pick: 'player' },
    });
    expect(isAutomaticInstruction(step)).toBe(false);
    expect(exchangeRecordName(step)).toBe('fromDiscard');
  });

  it('moves the picked cards of each side to the other, and refuses a pick that does not fit', () => {
    const t = table();
    const ran = runExchange(t, [], undefined, step, { ids: ['d1', 'd2'], deckIds: ['k1', 'k3'] })!;
    expect(ids(ran.table.discard)).toEqual(['r1', 'k1', 'k3']);
    expect(ids(ran.table.drawDeck)).toEqual(['k2', 'd1', 'd2']);
    expect(ran.record).toEqual({ step: 'fromDiscard', cards: ['d1', 'd2'], fromDeck: ['k1', 'k3'] });
    // Not as many of each side, more than three, a card removed from the game, a card not in the draw deck, a repeat.
    for (const input of [
      { ids: ['d1', 'd2'], deckIds: ['k1'] },
      { ids: ['d1'] },
      { ids: ['r1'], deckIds: ['k1'] },
      { ids: ['d1'], deckIds: ['d2'] },
      { ids: ['d1', 'd1'], deckIds: ['k1', 'k2'] },
    ]) {
      expect(runExchange(t, [], undefined, step, input)).toBeNull();
    }
    const four = {
      ...t,
      discard: [...t.discard, card('d3', 'event'), card('d4', 'event')],
      drawDeck: [...t.drawDeck, card('k4', 'event')],
    };
    expect(runExchange(four, [], undefined, step, { ids: ['d1', 'd2', 'd3', 'd4'], deckIds: ['k1', 'k2', 'k3', 'k4'] })).toBeNull();
  });

  it('takes a pick of none, and changes nothing', () => {
    const t = table();
    expect(runExchange(t, [], undefined, step, { ids: [], deckIds: [] })).toEqual({
      table: t,
      record: { step: 'fromDiscard', cards: [], fromDeck: [] },
    });
  });

  it('replays a saved stage of the old shape, ids, deckIds and the shuffle order, to the same table', () => {
    // A save from before the verb holds the action `{ ids, deckIds, order }` of the stage `fromDiscardToDeck` with
    // `exchange`, then `shuffle`; the verb's stage takes the same action.
    const t = table();
    const subject = { kind: 'spend' as const, slot: 0, stage: { index: 0, lead: step, steps: [step, shuffle()], may: true } };
    const order = ['d2', 'k2', 'd1'];
    const ran = runStage(initialGameState(t), subject, { ids: ['d1', 'd2'], deckIds: ['k1', 'k3'], order })!;
    expect(ids(ran.table.drawDeck)).toEqual(order);
    expect(ids(ran.table.discard)).toEqual(['r1', 'k1', 'k3']);
    expect(ran.record).toMatchObject({ step: 'fromDiscard', cards: ['d1', 'd2'], fromDeck: ['k1', 'k3'] });
  });

  it('keeps the old record shape valid, with its log line', () => {
    const record = { step: 'fromDiscard', cards: ['d1', 'd2'], fromDeck: ['k1', 'k3'] } as EffectStepRecord;
    expect(isPlayEffectRecord(effect(record))).toBe(true);
    const entry: RecordEntry = { kind: 'orderEffect', turn: 1, target: 0, card: 'src', effect: effect(record) };
    expect(logEntryText(entry)).toContain('exchanged d1 and d2 of the discard pile with k1 and k3 of the draw deck');
  });
});

describe('the exchange event (#2303)', () => {
  it('is its own step of the timing sequences, not a play', () => {
    expect(STEP_OF_EVENT.exchanged).toBe('cards.exchanged');
  });

  it('is derived from an order entry, with each card found where it went', () => {
    const t = table();
    const ran = runExchange(t, [], undefined, exchangeDiscardWithDeck(3), { ids: ['d1'], deckIds: ['k2'] })!;
    const used: RecordEntry = { kind: 'orderUsed', turn: 1, id: 'src', card: 'src', order: 0, effect: effect(ran.record) };
    expect(gameEventsOf(used, ran.table)).toEqual([
      {
        kind: 'exchanged',
        original: [{ id: 'd1', name: 'd1' }],
        replacement: [{ id: 'k2', name: 'k2' }],
        originalPlace: 'discardPile',
        replacementPlace: 'drawDeck',
        step: 'cards.exchanged',
      },
    ]);
    const more: RecordEntry = { kind: 'orderEffect', turn: 1, target: 0, card: 'src', effect: effect(ran.record) };
    expect(exchangedOf(more, ran.table)).toHaveLength(1);
  });

  it('is derived from a resolve: a playEffect entry and a move that carries the step', () => {
    // Vidiian Organ Bank, after the exchange: ann in the hand, h1 in the away team.
    const t = table();
    const after = {
      ...t,
      hand: [t.missions[0].awayTeam[0]],
      missions: t.missions.map((m, i) => (i === 0 ? { ...m, awayTeam: [t.hand[0]] } : m)),
    };
    const record: EffectStepRecord = { step: 'exchange', fromHand: 'h1', fromTable: 'ann' };
    const target = { entry: 0, move: 0, card: 0 };
    const resolve: RecordEntry = { kind: 'playEffect', turn: 1, target, card: 'ev', effect: effect(record) };
    const expected = {
      kind: 'exchanged',
      original: [{ id: 'ann', name: 'ann' }],
      replacement: [{ id: 'h1', name: 'h1' }],
      originalPlace: 'commandedPersonnel',
      replacementPlace: 'hand',
    };
    expect(exchangedOf(resolve, after)).toEqual([expect.objectContaining(expected)]);
    const move: RecordEntry = { kind: 'move', turn: 1, moves: [], effectOf: { target, card: 'ev', effect: effect(record) } };
    expect(exchangedOf(move, after)).toEqual([expect.objectContaining(expected)]);
    // The Crossing: the replaced personnel went to the discard pile.
    const discarded = { ...after, hand: [], discard: [t.missions[0].awayTeam[0]] };
    const crossing: RecordEntry = { kind: 'playEffect', turn: 1, target, card: 'ev', effect: effect({ ...record, replaced: true }) };
    expect(exchangedOf(crossing, discarded)).toEqual([expect.objectContaining({ original: [{ id: 'ann', name: 'ann' }] })]);
  });

  it('is derived from a trigger entry, before the overcome it transferred', () => {
    // The Trial Never Ended: the faced dilemma (pit) went to the top of the dilemma pile, its top card beneath the rock.
    const t = table();
    const after = {
      ...t,
      dilemmaPile: [t.missions[0].underMission[0]],
      missions: t.missions.map((m, i) => (i === 0 ? { ...m, underMission: [t.dilemmaPile[0]] } : m)),
    };
    const record: EffectStepRecord = { step: 'exchangeDilemma', card: 'pit', took: 'top', mission: 'rock' };
    const used: RecordEntry = {
      kind: 'triggerUsed',
      turn: 1,
      target: { entry: 0, source: 'src', row: 0, event: { kind: 'aboutToOvercome', n: 0 } },
      card: 'src',
      effect: effect(record),
    };
    expect(gameEventsOf(used, after).map((e) => e.kind)).toEqual(['exchanged', 'dilemmaOvercome']);
    expect(exchangedOf(used, after)[0]).toMatchObject({
      original: [{ id: 'pit', name: 'pit' }],
      replacement: [{ id: 'top', name: 'top' }],
      originalPlace: 'eventDilemma',
      replacementPlace: 'dilemmaPileTop',
    });
    const more: RecordEntry = {
      kind: 'triggerEffect',
      turn: 1,
      target: { entry: 0, source: 'src', row: 0, event: { kind: 'aboutToOvercome', n: 0 } },
      card: 'src',
      effect: effect(record),
    };
    expect(exchangedOf(more, after)).toHaveLength(1);
  });

  it('names no card taken from the top of the draw deck, as a draw names none', () => {
    const used: RecordEntry = {
      kind: 'orderUsed',
      turn: 1,
      id: 'src',
      card: 'src',
      order: 0,
      effect: effect({ step: 'exchangeTop', card: 'h1' }),
    };
    const after = { ...table(), hand: [], drawDeck: [card('h1', 'personnel'), ...table().drawDeck] };
    expect(exchangedOf(used, after)).toEqual([
      expect.objectContaining({
        original: [{ id: 'h1', name: 'h1' }],
        replacement: [],
        originalPlace: 'hand',
        replacementPlace: 'drawDeckTop',
      }),
    ]);
  });

  it('is absent for a stage with no exchange, an exchange with no effect, and a pick of none', () => {
    const t = table();
    for (const record of [
      { step: 'draw', count: 1 },
      { step: 'fromDiscard', cards: ['d1'] },
      { step: 'fromDiscard', cards: [], fromDeck: [] },
      { step: 'exchangeTop' },
      { step: 'exchangeDilemma' },
      { step: 'exchangeFacedDilemma' },
    ] as EffectStepRecord[]) {
      const used: RecordEntry = { kind: 'orderUsed', turn: 1, id: 'src', card: 'src', order: 0, effect: effect(record) };
      expect(exchangedOf(used, t)).toEqual([]);
    }
  });
});
