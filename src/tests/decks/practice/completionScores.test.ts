// Issue #2942 (7a-1 of #2758): the scores when a mission is completed, of a user of the cover and of a ship at the
// mission.
//
// "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement (these requirements are
// always in bold), …" (Rulebook v4, Glossary › skills, p. 19)
//
// Each card of the issue is a real row of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { completionReadsCover, pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const DANEEKA = 'Daneeka Reassuring Physician';
const KIRA = 'Kira Nerys Pious Major';
const ENVOY = 'U.S.S. Enterprise-D Diplomatic Envoy';
const FLAGSHIP = 'U.S.S. Enterprise-D Federation Flagship';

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
const person = (id: string, skills: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills, affiliation: 'Federation', species: 'Human', ...extra });
const real = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up', ...extra };
};
const mission = (id: string, skills: string, extra: Record<string, unknown> = {}) =>
  card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills, ...extra });

function soloTable(slots: Partial<MissionSlot>[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const complete: GameAction = { type: 'setMissionCompleted', missionIndex: 0, completed: true };
// An attempt at slot 0 by its away team, then the completion; `ships` wait on its ship row.
const completed = (m: CardInstance, team: CardInstance[], ships: CardInstance[] = []): GameState =>
  run(
    initialGameState(soloTable([{ mission: m, awayTeam: team, ships }])),
    { type: 'startAttempt', missionIndex: 0, personnel: team.length, subtract: 0 },
    complete,
  );
// An attempt at the space mission of slot 0 by the crew of `ship`, then the completion.
const completedInSpace = (m: CardInstance, ship: CardInstance): GameState =>
  run(
    initialGameState(soloTable([{ mission: m, ships: [ship] }])),
    { type: 'startAttempt', missionIndex: 0, shipId: ship.id, personnel: ship.crew?.length ?? 0, subtract: 0 },
    complete,
  );
const users = (game: GameState) =>
  game.log.filter((e): e is Extract<RecordEntry, { kind: 'missionCompleted' }> => e.kind === 'missionCompleted').pop()!.usedSkills;
const offersOf = (game: GameState, name: string): TriggerOffer[] => pendingTriggersOf(game).filter((o) => o.name === name);
const use = (game: GameState, offer: TriggerOffer): GameState => dispatch(game, { type: 'useTrigger', target: offer.target });

describe(`${DANEEKA} (#2942)`, () => {
  // "When this personnel uses Biology to complete a mission, score 5 points." She has Anthropology, Biology, Medical and
  // Science.
  it('scores 5 when she uses Biology', () => {
    const game = completed(mission('rock', 'Biology'), [real('dan', DANEEKA)]);
    expect(completionReadsCover(game.table, 0)).toBe(true);
    expect(users(game)).toEqual([{ id: 'dan', skills: ['Biology'] }]);
    const [offer] = offersOf(game, DANEEKA);
    expect(offer.row.may).toBe(false);
    expect(use(game, offer).table.score - game.table.score).toBe(5);
  });

  it('is offered nothing when she uses another skill, or none', () => {
    expect(offersOf(completed(mission('rock', 'Medical'), [real('dan', DANEEKA)]), DANEEKA)).toEqual([]);
    expect(offersOf(completed(mission('rock', 'Biology'), [person('ann', 'Biology'), real('dan', DANEEKA)]), DANEEKA)).toEqual([]);
  });
});

describe(`${KIRA} (#2942)`, () => {
  // "When this personnel uses a skill to complete a [Baj] mission, score 5 points. You may do this only once each turn."
  it('scores 5, once, when she uses a skill at a [Baj] mission', () => {
    const game = completed(mission('rock', 'Diplomacy', { affiliation: '[Baj]' }), [real('kira', KIRA)]);
    const [offer] = offersOf(game, KIRA);
    expect(offer.row.may).toBe(false);
    const used = use(game, offer);
    expect(used.table.score - game.table.score).toBe(5);
    expect(offersOf(used, KIRA)).toEqual([]);
  });

  it('is offered nothing at a mission with no [Baj] icon, or when she uses no skill', () => {
    expect(offersOf(completed(mission('rock', 'Diplomacy', { affiliation: '[Fed]' }), [real('kira', KIRA)]), KIRA)).toEqual([]);
    const notUser = completed(mission('rock', 'Diplomacy', { affiliation: '[Baj]' }), [person('ann', 'Diplomacy'), real('kira', KIRA)]);
    expect(offersOf(notUser, KIRA)).toEqual([]);
  });
});

// Four Federation personnel: a [Cmd] and three [Stf], the staffing of either Enterprise-D, [Cmd][Stf][Stf][Stf].
const staff = (extra: Record<string, unknown> = {}): CardInstance[] => [
  person('c1', 'Navigation', { icons: '[Cmd]', ...extra }),
  person('s1', '', { icons: '[Stf]' }),
  person('s2', '', { icons: '[Stf]' }),
  person('s3', '', { icons: '[Stf]' }),
];

describe(`${ENVOY} (#2942)`, () => {
  // "When you complete this mission, if this ship is staffed, score 5 points." and "When you complete this mission, if
  // this ship's Commander is aboard, each player scores 5 points.": the mission it is at.
  const commander = { keywords: 'Commander: U.S.S. Enterprise-D' };

  it('scores 5 when it is staffed, and 5 more when its Commander is aboard, at a space mission', () => {
    const game = completedInSpace(mission('void', 'Navigation', { missiontype: 's' }), real('ent', ENVOY, { crew: staff(commander) }));
    const offers = offersOf(game, ENVOY);
    expect(offers.map((o) => o.row.text)).toEqual([
      'When you complete this mission, if this ship is staffed, score 5 points.',
      "When you complete this mission, if this ship's Commander is aboard, each player scores 5 points.",
    ]);
    const once = use(game, offers[0]);
    expect(once.table.score - game.table.score).toBe(5);
    expect(use(once, offersOf(once, ENVOY)[0]).table.score - game.table.score).toBe(10);
  });

  it('reads the ship at a planet mission an away team completes', () => {
    const game = completed(mission('rock', 'Biology'), [person('ann', 'Biology')], [real('ent', ENVOY, { crew: staff() })]);
    expect(offersOf(game, ENVOY).map((o) => o.row.text)).toEqual([
      'When you complete this mission, if this ship is staffed, score 5 points.',
    ]);
  });

  it('is offered nothing when it is not staffed and has no Commander, or is at another mission', () => {
    const unstaffed = completed(
      mission('rock', 'Biology'),
      [person('ann', 'Biology')],
      [real('ent', ENVOY, { crew: staff().slice(0, 3) })],
    );
    expect(offersOf(unstaffed, ENVOY)).toEqual([]);
    const elsewhere = run(
      initialGameState(
        soloTable([
          { mission: mission('rock', 'Biology'), awayTeam: [person('ann', 'Biology')] },
          { ships: [real('ent', ENVOY, { crew: staff(commander) })] },
        ]),
      ),
      { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 },
      complete,
    );
    expect(offersOf(elsewhere, ENVOY)).toEqual([]);
  });
});

describe(`${FLAGSHIP} (#2942)`, () => {
  // "When you complete a space mission, if this ship is at that mission and you have three [Cmd] aboard this ship, score
  // 10 points."
  const cmd = (id: string) => person(id, 'Navigation', { icons: '[Cmd]' });

  it('scores 10 with three [Cmd] aboard at the completed space mission', () => {
    const game = completedInSpace(
      mission('void', 'Navigation', { missiontype: 's' }),
      real('ent', FLAGSHIP, { crew: [cmd('a'), cmd('b'), cmd('c')] }),
    );
    const [offer] = offersOf(game, FLAGSHIP);
    expect(offer.row.may).toBe(false);
    expect(use(game, offer).table.score - game.table.score).toBe(10);
  });

  it('is offered nothing with two [Cmd] aboard, or at a planet mission', () => {
    const two = completedInSpace(
      mission('void', 'Navigation', { missiontype: 's' }),
      real('ent', FLAGSHIP, { crew: [cmd('a'), cmd('b')] }),
    );
    expect(offersOf(two, FLAGSHIP)).toEqual([]);
    const planet = completed(
      mission('rock', 'Biology'),
      [person('ann', 'Biology')],
      [real('ent', FLAGSHIP, { crew: [cmd('a'), cmd('b'), cmd('c')] })],
    );
    expect(offersOf(planet, FLAGSHIP)).toEqual([]);
  });
});
