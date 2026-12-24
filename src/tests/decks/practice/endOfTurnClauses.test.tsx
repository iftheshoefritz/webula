import React from 'react';
import { render, screen } from '@testing-library/react';
import { CardInstance, initialTableState, MISSION_SLOTS, MissionSlot, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { turnMissionFactsOf, turnPlaysOf } from '../../../app/decks/practice/game/record/facts';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  endOfTurnOffered,
  offerSkippable,
  pendingTriggersOf,
  triggerViewOf,
  triggerWindowOf,
  type TriggerOffer,
} from '../../../app/decks/practice/triggers';
import { TriggerOffers } from '../../../app/decks/practice/TriggerOffers';
import { triggerRowsOf } from '../../../lib/triggers';
import { firstTurnEnding } from '../../../lib/triggers/titles/turnEnd';
import { cardData } from '../../fixtures/botFixtureTables';

// Issue #2189: the mandatory clauses of the end of the turn, a flip of the source mission, the facts of this turn, and
// Tosk Noble Prey, Meridian Explore Extradimensional World and Neutral Sector Support Gorkon Initiative. The cards are
// real rows of the card data; the hand and the deck are invented.

// A double-sided mission's `front,back` image file splits in two, as the loaded card data splits it, so it can flip.
const row = (name: string) => {
  const found = cardData.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  const [front, back] = String(found.imagefile).split(',');
  return back ? { ...found, imagefile: front, backimagefile: back } : found;
};
const instance = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: row(name),
  face: 'up',
  ...extra,
});
const filler = (id: string): CardInstance => ({
  id,
  card: { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' },
  face: 'down',
});

const EARTH = 'Earth Cradle of the Federation';
const MOAB = 'Moab IV Avert Danger';
const TOSK = 'Tosk Noble Prey';
const MERIDIAN = 'Meridian Explore Extradimensional World';
const GORKON = 'Neutral Sector Support Gorkon Initiative';
const STORIL = 'Storil Courageous Captain';
// A Maneuver event: "Maneuver."
const MANEUVER = 'BaH!';

// Earth (0), a headquarters; Moab IV (1); Meridian (2); the Neutral Sector (3). Tosk stands in the away team of
// `toskAt`, when given.
function table(
  options: { toskAt?: number; meridianBack?: boolean; gorkonBack?: boolean; core?: CardInstance[]; score?: number } = {},
): TableState {
  const slots: Partial<MissionSlot>[] = [
    { mission: instance('m0', EARTH) },
    { mission: instance('m1', MOAB) },
    { mission: instance('m2', MERIDIAN, options.meridianBack ? { flipped: true } : {}) },
    { mission: instance('m3', GORKON, options.gorkonBack ? { flipped: true } : {}) },
  ];
  if (options.toskAt !== undefined) slots[options.toskAt] = { ...slots[options.toskAt], awayTeam: [instance('tosk', TOSK)] };
  return {
    ...initialTableState,
    segment: 'orders',
    turn: 2,
    score: options.score ?? 10,
    core: options.core ?? [],
    hand: Array.from({ length: 3 }, (_, i) => filler(`h${i}`)),
    drawDeck: Array.from({ length: 5 }, (_, i) => filler(`d${i}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  };
}

// An attempt at `mission` in `turn`, as the log records it.
const attempted = (mission: string, turn: number): RecordEntry => ({
  kind: 'attemptStarted',
  mission,
  personnel: 1,
  subtract: 0,
  turn,
  segment: 'orders',
});

const gameOf = (t: TableState, log: RecordEntry[] = []): GameState => ({ ...initialGameState(t), log });
const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const advance = { type: 'advanceSegment' } as const;
const offersOf = (game: GameState): [string, string][] => pendingTriggersOf(game).map((o) => [o.row.title, o.target.source]);
const offerFor = (game: GameState, source: string): TriggerOffer => {
  const found = pendingTriggersOf(game).find((o) => o.target.source === source);
  if (!found) throw new Error(`no offer for ${source}`);
  return found;
};
const use = (game: GameState, source: string): GameState => dispatch(game, { type: 'useTrigger', target: offerFor(game, source).target });
const lastText = (game: GameState): string => logEntryText(game.log[game.log.length - 1]);

describe('a mandatory clause of the end of the turn (#2189)', () => {
  it('has no Skip: the chip shows none and the reducer refuses one', () => {
    const discard = dispatch(gameOf(table({ toskAt: 0 })), advance);
    expect(discard.table.segment).toBe('discard');
    const offer = offerFor(discard, 'tosk');
    expect(offerSkippable(offer)).toBe(false);
    expect(dispatch(discard, { type: 'skipTrigger', target: offer.target })).toBe(discard);
    // No Pass either: the window's stage is mandatory.
    expect(triggerWindowOf(discard)).toMatchObject({ stage: 'mandatory', pass: [] });
    render(<TriggerOffers offers={[offer]} chipShown={false} hidden={false} escapeActive onUse={jest.fn()} onSkip={jest.fn()} />);
    expect(screen.getByTestId('trigger-offer-use')).toBeInTheDocument();
    expect(screen.queryByTestId('trigger-offer-skip')).toBeNull();
  });

  it('warns and does not hold the turn: the next-turn button still ends it', () => {
    const start = gameOf(table({ toskAt: 0 }));
    expect(endOfTurnOffered(start)).toBe(true);
    const discard = dispatch(start, advance);
    expect(offersOf(discard)).toEqual([[TOSK, 'tosk']]);
    const next = dispatch(discard, advance);
    expect([next.table.turn, next.table.score]).toEqual([3, 10]);
  });

  it('keeps Skip for an optional end-of-turn row, a delayed kill (#1835) and a mandatory start-of-turn row', () => {
    const delayed = triggerRowsOf(STORIL).find((r) => r.afterAbility !== undefined)!;
    expect(delayed.may).toBe(false);
    expect(offerSkippable({ row: delayed, event: { kind: 'turnEnding', turn: 2 } })).toBe(true);
    const tosk = triggerRowsOf(TOSK)[0];
    expect(offerSkippable({ row: tosk, event: { kind: 'turnStarted', turn: 2 } })).toBe(true);
    expect(offerSkippable({ row: { ...tosk, may: true }, event: { kind: 'turnEnding', turn: 2 } })).toBe(true);
  });

  it('counts the end of turn 1 as the end of "your first turn"', () => {
    expect(firstTurnEnding({ kind: 'turnEnding', turn: 1 })).toBe(true);
    expect(firstTurnEnding({ kind: 'turnEnding', turn: 2 })).toBe(false);
  });
});

describe('Tosk Noble Prey (#2189)', () => {
  // "At the end of your turn, if you command this personnel and he is at a headquarters mission, lose 5 points."
  it('loses 5 points at a headquarters mission, once', () => {
    const discard = dispatch(gameOf(table({ toskAt: 0 })), advance);
    const done = use(discard, 'tosk');
    expect(done.table.score).toBe(5);
    expect(lastText(done)).toBe('Tosk Noble Prey: lost 5 points');
    expect(offersOf(done)).toEqual([]);
    expect(dispatch(done, { type: 'undo' }).table.score).toBe(10);
  });

  it('stops the score at 0', () => {
    const done = use(dispatch(gameOf(table({ toskAt: 0, score: 3 })), advance), 'tosk');
    expect(done.table.score).toBe(0);
    expect(lastText(done)).toBe('Tosk Noble Prey: lost 3 points');
  });

  it('is not offered at a mission that is no headquarters', () => {
    const start = gameOf(table({ toskAt: 1 }));
    expect(endOfTurnOffered(start)).toBe(false);
    expect(dispatch(start, advance).table.turn).toBe(3);
  });
});

describe('Meridian Explore Extradimensional World (#2189)', () => {
  // The front: "At the end of your turn, if your personnel attempted this mission this turn, flip this mission."
  it('flips its front at the end of a turn it was attempted, logged and undone as one stage', () => {
    const discard = dispatch(gameOf(table(), [attempted(MERIDIAN, 2)]), advance);
    expect(offersOf(discard)).toEqual([[MERIDIAN, 'm2']]);
    expect(offerSkippable(offerFor(discard, 'm2'))).toBe(false);
    const done = use(discard, 'm2');
    expect(done.table.missions[2].mission?.flipped).toBe(true);
    expect(done.log).toHaveLength(discard.log.length + 1);
    expect(lastText(done)).toBe(`${MERIDIAN}: flipped ${MERIDIAN} to its back`);
    // The back's "if this mission has not flipped this turn" fails now: no second flip.
    expect(offersOf(done)).toEqual([]);
    const undone = dispatch(done, { type: 'undo' });
    expect(undone.table.missions[2].mission?.flipped).toBeUndefined();
    expect(offersOf(undone)).toEqual([[MERIDIAN, 'm2']]);
  });

  it('does not flip its front without an attempt this turn', () => {
    for (const log of [[], [attempted(MERIDIAN, 1)], [attempted(MOAB, 2)]]) {
      const start = gameOf(table(), log);
      expect(endOfTurnOffered(start)).toBe(false);
    }
  });

  // The back: "At the end of your turn, if this mission has not flipped this turn, flip this mission."
  it('flips its back to the front, unless it flipped this turn', () => {
    const discard = dispatch(gameOf(table({ meridianBack: true })), advance);
    expect(offersOf(discard)).toEqual([[MERIDIAN, 'm2']]);
    expect(offerFor(discard, 'm2').row.text).toBe('At the end of your turn, if this mission has not flipped this turn, flip this mission.');
    const done = use(discard, 'm2');
    expect(done.table.missions[2].mission?.flipped).toBeUndefined();
    expect(lastText(done)).toBe(`${MERIDIAN}: flipped ${MERIDIAN} to its front`);
    // Flipped by hand earlier this turn: no offer.
    const flipped = dispatch(gameOf(table()), { type: 'flipMission', id: 'm2' });
    expect(endOfTurnOffered(flipped)).toBe(false);
  });
});

describe('Neutral Sector Support Gorkon Initiative (#2189)', () => {
  // The back: "At the end of your turn, if you do not command a Maneuver event, flip this mission."
  it('flips its back with no Maneuver event in play', () => {
    const discard = dispatch(gameOf(table({ gorkonBack: true })), advance);
    expect(offersOf(discard)).toEqual([[GORKON, 'm3']]);
    const done = use(discard, 'm3');
    expect(done.table.missions[3].mission?.flipped).toBeUndefined();
    expect(lastText(done)).toBe(`${GORKON}: flipped ${GORKON} to its front`);
  });

  it('is not offered while a Maneuver event is in play, nor on its front', () => {
    expect(endOfTurnOffered(gameOf(table({ gorkonBack: true, core: [instance('bah', MANEUVER)] })))).toBe(false);
    expect(endOfTurnOffered(gameOf(table()))).toBe(false);
  });
});

describe("Neutral Sector Support Gorkon Initiative's front (#2856)", () => {
  // "While you command a Maneuver event, flip this mission."
  // A play, in the play and draw segment: a move there from the hand.
  const inHand = (t: TableState, ...cards: CardInstance[]): TableState => ({ ...t, segment: 'playAndDraw', hand: [...t.hand, ...cards] });
  const playToCore = (game: GameState, id: string): GameState => dispatch(game, { type: 'move', id, to: 'core' });
  const other = (): CardInstance => ({
    id: 'plain',
    card: { type: 'event', name: 'plain', originalName: 'Plain Event', cost: '0' },
    face: 'up',
  });

  it('flips its front when a Maneuver event is played into the core', () => {
    const played = playToCore(gameOf(inHand(table(), instance('bah', MANEUVER))), 'bah');
    expect(played.table.core.map((c) => c.id)).toEqual(['bah']);
    expect(offersOf(played)).toEqual([[GORKON, 'm3']]);
    const done = use(played, 'm3');
    expect(done.table.missions[3].mission?.flipped).toBe(true);
    expect(lastText(done)).toBe(`${GORKON}: flipped ${GORKON} to its back`);
  });

  it('flips on another event while a Maneuver event is in the core, and not without one, nor on its back', () => {
    const withManeuver = table({ core: [instance('bah', MANEUVER)] });
    expect(offersOf(playToCore(gameOf(inHand(withManeuver, other())), 'plain'))).toEqual([[GORKON, 'm3']]);
    expect(offersOf(playToCore(gameOf(inHand(table(), other())), 'plain'))).toEqual([]);
    expect(offersOf(playToCore(gameOf(inHand(table({ gorkonBack: true }), instance('bah', MANEUVER))), 'bah'))).toEqual([]);
  });
});

describe('the facts of this turn for the conditions (#2189)', () => {
  it('reads the attempts and the flips of the current turn from the log, and the plays', () => {
    const game = dispatch(gameOf(table(), [attempted(MERIDIAN, 1), attempted(MOAB, 2)]), { type: 'flipMission', id: 'm3' });
    expect(turnMissionFactsOf(game.log, game.table)).toEqual({ attempted: [1], flipped: [3] });
    const view = triggerViewOf(game.table, game.log);
    // The view adds the card titles downloaded this turn (#2958).
    expect(view.thisTurn).toEqual({ attempted: [1], flipped: [3], downloaded: [] });
    expect(view.plays).toEqual(turnPlaysOf(game.log, 2));
  });
});
