// Issue #2950 (7b-2 of #2791): two responses to an interrupt played while attempting, and an exclusion for the attempt.
// - K'rad: "When you play an interrupt, if this personnel is attempting a mission, draw a card."
// - Eleven of Eighteen Augmentation Drone: "When you play an interrupt, if this personnel is attempting a mission and
//   there are nine or more of your [Bor] personnel present, you may place that interrupt on the bottom of your deck."
// - Fennim Incisive Physician: "When this personnel attempts a mission worth 50 or more points, you may exclude a
//   personnel present from random selections until the end of the mission attempt."
// The real cards beside invented personnel, interrupts and missions.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { faceExcludedOf } from '../../../app/decks/practice/attempt';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, preventableSubjectsOf } from '../../../app/decks/practice/triggers';
import { tableReadOf, viewCardOf } from '../../../app/decks/practice/tableView';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import type { GameEvent } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const KRAD = "K'rad";
const ELEVEN = 'Eleven of Eighteen Augmentation Drone';
const FENNIM = 'Fennim Incisive Physician';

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
  face: 'up',
});
const person = (id: string, affiliation = 'Klingon') =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Honor', affiliation, species: 'Klingon' });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const planet = (id: string, points: string) =>
  card(id, 'mission', { missiontype: 'p', quadrant: 'a', points, skills: 'Honor', mission: 'p' });

function table(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    drawDeck: [card('d1', 'event'), card('d2', 'event'), card('d3', 'event')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const offered = (game: GameState) => pendingTriggersOf(game).map((o) => o.name);
const offerOf = (game: GameState, name: string) => pendingTriggersOf(game).find((o) => o.name === name);
const take = (game: GameState, name: string) => dispatch(game, { type: 'useTrigger', target: offerOf(game, name)!.target });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const attempt = (count: number): GameAction => ({ type: 'startAttempt', missionIndex: 0, personnel: count, subtract: 0 });

// Relative Dimensions, a real interrupt with an attempt ability, played from the hand on `?fixture=bot-drills` (a bot
// attempt at Bilana System aboard a ship), with `crew` added to the attempting crew. The play of an interrupt is its use
// (#2675): the card goes to the resolving zone, and the responses to its play are offered there.
const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const BORG = [
  ...new Set(
    cardData
      .filter((r) => r.type === 'personnel' && r.affiliation?.toLowerCase() === 'borg' && r.originalName !== ELEVEN)
      .map((r) => r.originalName),
  ),
].slice(0, 8);
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const crewOf = (t: TableState) => t.missions[t.attempt!.missionIndex].ships.find((ship) => ship.id === t.attempt!.shipId)!.crew ?? [];
const playInterrupt = (crew: string[], change: (t: TableState) => TableState = (t) => t) => {
  const { table: dealt } = dealRevealFixtureWithDeck('bot-drills', false, {
    crew: rowsOf('Callaghan', ...crew),
    hand: rowsOf('Relative Dimensions'),
  });
  const game = initialGameState(change(dealt));
  const id = idOf(game.table.hand, 'Relative Dimensions');
  const paid = game.table.hand.find((c) => c.id !== id)!.id;
  const played = dispatch(game, { type: 'useAttemptAbility', id, index: 0, targetId: idOf(crewOf(game.table), 'Callaghan'), ids: [paid] });
  expect(played.log.at(-1)).not.toBe(game.log.at(-1));
  expect(ids(played.table.hand)).not.toContain(id);
  return { game, played, id };
};
// The table with the crew member `name` of the attempting ship changed.
const withCrewMember = (t: TableState, name: string, change: Partial<CardInstance>): TableState => ({
  ...t,
  missions: t.missions.map((m) => ({
    ...m,
    ships: m.ships.map((ship) => ({ ...ship, crew: ship.crew?.map((c) => (c.card?.originalName === name ? { ...c, ...change } : c)) })),
  })),
});
// Whether the row of `name` takes the play's event with no attempt on it, as at a play outside one.
const passesOutsideAttempt = (game: GameState, name: string): boolean => {
  const offer = offerOf(game, name)!;
  const { attempt: _attempt, ...event } = offer.event as Extract<GameEvent, { kind: 'played' }>;
  const where = (offer.row.event as { where: (e: unknown, context: unknown) => boolean }).where;
  const context = { view: tableReadOf(game.table).view, source: viewCardOf(offer.source!) };
  expect(where(offer.event, context)).toBe(true);
  return where(event, context);
};

describe('the attempt in progress on a `played` event (#2950)', () => {
  it('names the attempt at a play during it, and none outside one', () => {
    const { played } = playInterrupt([]);
    const eventOf = (t: TableState) => gameEventsOf(played.log.at(-1)!, t).find((e) => e.kind === 'played');
    const { attempt: at, ...outside } = played.table;
    expect(eventOf(played.table)).toMatchObject({ type: 'interrupt', attempt: { missionIndex: at!.missionIndex, shipId: at!.shipId } });
    expect(eventOf(outside)).toMatchObject({ type: 'interrupt' });
    expect(eventOf(outside)).not.toHaveProperty('attempt');
  });
});

describe("K'rad (#2950)", () => {
  it('draws a card when the player plays an interrupt while he is attempting a mission', () => {
    const { played } = playInterrupt([KRAD]);
    expect(offered(played)).toEqual([KRAD]);
    // Mandatory: no "may".
    expect(offerOf(played, KRAD)!.row.may).toBe(false);
    const top = played.table.drawDeck[0].id;
    const drawn = take(played, KRAD);
    expect(ids(drawn.table.hand)).toContain(top);
    expect(passesOutsideAttempt(played, KRAD)).toBe(false);
  });

  it('is not offered when he is stopped, or not in the attempting group', () => {
    expect(offered(playInterrupt([KRAD], (t) => withCrewMember(t, KRAD, { stopped: true })).played)).toEqual([]);
    const elsewhere = playInterrupt([], (t) => {
      const other = t.attempt!.missionIndex === 0 ? 1 : 0;
      return { ...t, missions: t.missions.map((m, i) => (i === other ? { ...m, awayTeam: [...m.awayTeam, real('krad', KRAD)] } : m)) };
    });
    expect(offered(elsewhere.played)).toEqual([]);
  });
});

describe('Eleven of Eighteen Augmentation Drone (#2950)', () => {
  it('is offered with nine [Bor] personnel present, himself among them, and not with eight', () => {
    const { played, id } = playInterrupt([ELEVEN, ...BORG]);
    expect(offered(played)).toEqual([ELEVEN]);
    expect(offerOf(played, ELEVEN)!.row.may).toBe(true);
    expect(preventableSubjectsOf(offerOf(played, ELEVEN)!, played.table)).toEqual([id]);
    expect(passesOutsideAttempt(played, ELEVEN)).toBe(false);
    expect(offered(playInterrupt([ELEVEN, ...BORG.slice(1)]).played)).toEqual([]);
  });

  it('places that interrupt on the bottom of the deck in place of the discard pile, after its own effect', () => {
    const { game, played, id } = playInterrupt([ELEVEN, ...BORG]);
    const taken = take(played, ELEVEN);
    // The window closes with the use: the interrupt's change is made, and it leaves the resolving zone.
    expect(taken.log.at(-1)).toMatchObject({ kind: 'attemptAbilityEffect' });
    expect(taken.table.attempt!.timed?.length).toBeGreaterThan(game.table.attempt!.timed?.length ?? 0);
    expect(taken.table.resolving).toEqual([]);
    expect(ids(taken.table.discard)).not.toContain(id);
    expect(taken.table.drawDeck.at(-1)!.id).toBe(id);
    expect(taken.log.map(logEntryText).join('\n')).toContain('placed Relative Dimensions on the bottom of the draw deck');
    // Undone, the interrupt resolves again.
    const undone = run(taken, { type: 'undo' }, { type: 'undo' });
    expect(ids(undone.table.resolving)).toEqual([id]);
    expect(ids(undone.table.drawDeck)).not.toContain(id);
  });

  it('is discarded as usual when the use is declined', () => {
    const { played, id } = playInterrupt([ELEVEN, ...BORG]);
    const declined = dispatch(played, { type: 'skipTrigger', target: offerOf(played, ELEVEN)!.target });
    expect(ids(declined.table.discard)).toContain(id);
  });
});

describe('Fennim Incisive Physician (#2950)', () => {
  const start = (points: string, team: CardInstance[]) => initialGameState(table([{ mission: planet('rock', points), awayTeam: team }]));

  it('is offered when he attempts a mission worth 50 or more points, and not at 45', () => {
    expect(offered(run(start('50', [real('fennim', FENNIM), person('a')]), attempt(2)))).toEqual([FENNIM]);
    expect(offered(run(start('45', [real('fennim', FENNIM), person('a')]), attempt(2)))).toEqual([]);
  });

  it('excludes the named personnel present from the random selections of every dilemma of the attempt, until its end', () => {
    const begun = run(start('50', [real('fennim', FENNIM), person('a'), person('b')]), attempt(3));
    const offer = offerOf(begun, FENNIM)!;
    expect(preventableSubjectsOf(offer, begun.table).sort()).toEqual(['a', 'b', 'fennim']);
    const used = dispatch(begun, { type: 'useTrigger', target: offer.target, subject: 'a' });
    expect(used.table.attempt?.timed).toEqual([
      expect.objectContaining({ targetId: 'a', selection: 'excludeChosen', excluded: 'a', title: FENNIM }),
    ]);
    expect(used.table.attempt?.timed?.[0]).not.toHaveProperty('untilDilemma');
    // Every dilemma of the attempt reads it.
    expect(faceExcludedOf(used.table, 'dilemma-1')).toEqual(['a']);
    expect(faceExcludedOf(used.table, 'dilemma-2')).toEqual(['a']);
    expect(lastText(used)).toContain('a excluded from random selections until the end of the mission attempt');
    // The end of the attempt clears it.
    const ended = dispatch(used, { type: 'endAttempt' } as GameAction);
    expect(ended.table.attempt).toBeUndefined();
    expect(faceExcludedOf(ended.table, 'dilemma-1')).toEqual([]);
  });
});
