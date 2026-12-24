// Issue #2954 (7c-1 of #2766): an attempt's start, "When . . . begins a mission attempt" (Rulebook v4, Glossary ›
// attempting missions, p. 16, step 1.b), that changes the attempted mission's requirements or the attributes and skills
// of the attempting personnel until the end of the attempt (`Attempt.timed`). The two cards are their real rows of the
// card data; every other card is invented.
import { coverChoiceOf } from '../../../app/decks/practice/attempt';
import { skillsNowOf } from '../../../app/decks/practice/attemptAbilities';
import { nameableRegions } from '../../../app/decks/practice/dilemmaTitles';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { requirementAttributesReductionOf } from '../../../lib/modifiers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const CHAKOTAY = 'Chakotay Steadfast Commander';
const WIXIBAN = 'Wixiban Old Friend';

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
const person = (id: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, 'personnel', {
    integrity: '5',
    cunning: '5',
    strength: '5',
    skills: 'Physics',
    affiliation: 'Federation',
    species: 'Human',
    ...extra,
  });
const real = (title: string, id: string): CardInstance => {
  const found = cardData.find((r) => r.originalName === title);
  if (!found) throw new Error(`no row ${title}`);
  return { id, card: { ...found, count: 1 } as CardInstance['card'], face: 'up' };
};
const mission = (id: string, extra: Record<string, unknown> = {}) =>
  card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills: 'Physics', keywords: '', ...extra });
const space = (id: string, extra: Record<string, unknown> = {}) => mission(id, { missiontype: 's', ...extra });

function soloTable(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offerOf = (game: GameState, name: string): TriggerOffer | undefined =>
  pendingTriggersOf(game).find((o) => o.name === name && o.row.event.kind === 'attemptStarted');
const ended = (game: GameState): TableState => tableReducer(game.table, { type: 'endAttempt' });
const reductionAt = (table: TableState, i: number): number => {
  const view = tableViewOf(table);
  return requirementAttributesReductionOf(view, view.missions[i]);
};

describe('Chakotay Steadfast Commander (#2954)', () => {
  // "When you begin a mission attempt involving this personnel, if you do not command a planet mission, reduce all
  // attribute requirements of that mission by 2 for each of your completed space missions until the end of that mission
  // attempt."
  const attempted = space('m0', { skills: 'Physics, Cunning>30' });
  /** A crewed ship's attempt at the space mission of slot 0, with `others` in the other slots. */
  function started(crew: CardInstance[], others: Partial<MissionSlot>[]): GameState {
    const ship = { ...card('s1', 'ship', { range: '8', weapons: '5', shields: '5' }), crew };
    const game = initialGameState(soloTable([{ mission: attempted, ships: [ship] }, ...others]));
    return dispatch(game, { type: 'startAttempt', missionIndex: 0, shipId: 's1', personnel: crew.length, subtract: 0 });
  }
  const completedSpace = (id: string): Partial<MissionSlot> => ({ mission: space(id), completed: true });
  const hq = { mission: mission('hq', { missiontype: 'h' }) };

  it('is mandatory, and reduces each attribute requirement of the attempted mission by 2 per completed space mission', () => {
    const game = started([real(CHAKOTAY, 'c'), person('p1')], [completedSpace('m1'), completedSpace('m2'), hq]);
    const offer = offerOf(game, CHAKOTAY)!;
    expect(offer.row.may).toBe(false);
    const used = dispatch(game, { type: 'useTrigger', target: offer.target });
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({ targetId: 'm0', sourceId: 'c', requirement: { reduceAttributes: -4 } }),
    ]);
    expect(reductionAt(used.table, 0)).toBe(4);
    // The cover step and the bot's search read the reduced number after the `>`.
    expect(coverChoiceOf(used.table, 0)!.branches[0].attrs[1]).toBe(26);
    expect(gameLogText(used.log)).toMatch(/reduced each attribute requirement of m0 by 4/);
    // The end of the attempt clears it.
    expect(reductionAt(ended(used), 0)).toBe(0);
  });

  it('reduces nothing with no completed space mission', () => {
    const game = started([real(CHAKOTAY, 'c')], [{ mission: space('m1') }, hq]);
    const used = dispatch(game, { type: 'useTrigger', target: offerOf(game, CHAKOTAY)!.target });
    expect(used.table.attempt!.timed ?? []).toEqual([]);
    expect(reductionAt(used.table, 0)).toBe(0);
  });

  it('is not offered while the player commands a planet mission, or when he is not in the attempt', () => {
    expect(offerOf(started([real(CHAKOTAY, 'c')], [completedSpace('m1'), { mission: mission('p1') }]), CHAKOTAY)).toBeUndefined();
    expect(offerOf(started([person('p1')], [completedSpace('m1')]), CHAKOTAY)).toBeUndefined();
  });
});

describe('Wixiban Old Friend (#2954)', () => {
  // "When you play this personnel, name a region. When this personnel attempts a mission in that region, add the span of
  // that mission to his Cunning and he gains one level of each skill in that mission's requirements. These effects last
  // until the end of the mission attempt."
  const badlands = mission('m0', { keywords: 'Region: Badlands.', span: '3', skills: '2 Astrometrics, Physics, Cunning>30' });
  const elsewhere = mission('m1', { keywords: 'Region: Briar Patch.', span: '4' });

  /** Wixiban played to the away team of slot 0, with the region named. */
  function named(region: string, first = badlands): GameState {
    const slots = [{ mission: first, awayTeam: [person('p1')] }, { mission: elsewhere }];
    const table = soloTable(slots, { segment: 'playAndDraw', hand: [real(WIXIBAN, 'w')] });
    const played = dispatch(initialGameState(table), {
      type: 'move',
      id: 'w',
      to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' },
    });
    return dispatch(played, { type: 'effectStep', name: region });
  }
  const wixibanIn = (t: TableState): CardInstance => t.missions.flatMap((m) => m.awayTeam).find((c) => c.id === 'w')!;
  const attempting = (game: GameState, missionIndex = 0): GameState =>
    dispatch(
      { ...game, table: { ...game.table, segment: 'orders' } },
      { type: 'startAttempt', missionIndex, personnel: game.table.missions[missionIndex].awayTeam.length, subtract: 0 },
    );

  it('names a region of the card data as he is played, and no other text', () => {
    expect(nameableRegions()).toEqual(expect.arrayContaining(['Badlands', 'Briar Patch', "Qo'noS System"]));
    const game = named('Badlands');
    expect(wixibanIn(game.table).named).toBe('Badlands');
    expect(gameLogText(game.log)).toMatch(/Wixiban.*Badlands/);
    expect(wixibanIn(named('Nowhere').table).named).toBeUndefined();
  });

  it('adds the span to his Cunning and one level of each required skill, for the attempt alone', () => {
    const game = attempting(named('Badlands'));
    const offer = offerOf(game, WIXIBAN)!;
    expect(offer.row.may).toBe(false);
    const used = dispatch(game, { type: 'useTrigger', target: offer.target });
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({ targetId: 'w', sourceId: 'w', changes: { cunning: 3 }, skills: ['Astrometrics', 'Physics'] }),
    ]);
    expect(skillsNowOf(used.table, 'w')).toContain('Physics');
    expect(skillsNowOf(ended(used), 'w')).not.toContain('Physics');
  });

  it('is not offered at a mission of another region, or when he is not among the attempting personnel', () => {
    expect(offerOf(attempting(named('Briar Patch')), WIXIBAN)).toBeUndefined();
    const game = named('Badlands');
    const away = dispatch(game, { type: 'move', id: 'w', to: { zone: 'missionPile', missionIndex: 1, pile: 'awayTeam' } });
    expect(offerOf(attempting(away), WIXIBAN)).toBeUndefined();
  });

  it('keeps the region as he moves between two missions, and loses it out of play', () => {
    const moved = dispatch(named('Briar Patch'), { type: 'move', id: 'w', to: { zone: 'missionPile', missionIndex: 1, pile: 'awayTeam' } });
    expect(wixibanIn(moved.table).named).toBe('Briar Patch');
    expect(offerOf(attempting(moved, 1), WIXIBAN)).toBeDefined();
    const back = dispatch(moved, { type: 'move', id: 'w', to: 'hand' });
    expect(back.table.hand[0].named).toBeUndefined();
  });
});
