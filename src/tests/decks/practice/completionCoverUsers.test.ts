// Issue #2282 (part C2 of #2094): "When this personnel uses a skill to complete a mission", the second half. Each row
// is offered only when its card is a user of the completion's cover (`cover: 'user'`).
//
// "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement (these requirements are
// always in bold), …" (Rulebook v4, Glossary › skills, p. 19)
//
// The seven cards of the issue are real rows of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const BENTEEN = "Erika Benteen Leyton's Adjunct";
const KREM = 'Krem Unidentified Pirate';
const ARCHER = 'Jonathan Archer Covetous Commander';
const AZETBUR = 'Azetbur Visionary Chancellor';
const TELEK = "Telek R'Mor Anachronistic Visitor";
const DRONE = 'Observation Drone';
const TPOL = "Elder T'Pol Displaced Survivor";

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
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const planet = (id: string, skills: string, extra: Record<string, unknown> = {}) =>
  card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', skills, ...extra });

function soloTable(slots: Partial<MissionSlot>[], rest: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...rest,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
// An attempt at slot 0 by the first `attempting` of its away team (all by default), then the completion.
function completed(mission: CardInstance, team: CardInstance[], rest: Partial<TableState> = {}, attempting = team.length): GameState {
  return run(
    initialGameState(soloTable([{ mission, awayTeam: team }], rest)),
    { type: 'startAttempt', missionIndex: 0, personnel: attempting, subtract: 0 },
    { type: 'setMissionCompleted', missionIndex: 0, completed: true },
  );
}
const usersOf = (game: GameState) =>
  (game.log.findLast((e) => e.kind === 'missionCompleted') as Extract<RecordEntry, { kind: 'missionCompleted' }>).usedSkills?.map(
    (u) => u.id,
  );
const offerOf = (game: GameState, name: string): TriggerOffer | undefined => pendingTriggersOf(game).find((o) => o.name === name);
const withTable = (game: GameState, table: TableState): GameState => ({ ...game, table });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe("Erika Benteen Leyton's Adjunct (#2282)", () => {
  // "you may discard a personnel who has a cost of 4 or more from hand to unstop all your stopped [Fed] personnel at
  // this mission."
  const hand = [person('big', 'Medical', { cost: '4' }), person('small', 'Medical', { cost: '3' })];
  const stoppedFed = person('fed', 'Medical');
  const stoppedKli = person('kli', 'Medical', { affiliation: 'Klingon' });

  it('unstops every stopped [Fed] personnel at the mission, for a personnel of cost 4 or more from hand', () => {
    const game = completed(planet('rock', 'Security'), [real('erika', BENTEEN), stoppedFed, stoppedKli], { hand }, 1);
    expect(usersOf(game)).toEqual(['erika']);
    const stopped = withTable(game, tableReducer(game.table, { type: 'setStopped', ids: ['fed', 'kli'], stopped: true }));
    const offer = offerOf(stopped, BENTEEN)!;
    expect(offer.row.may).toBe(true);
    expect(dispatch(stopped, { type: 'useTrigger', target: offer.target, ids: ['small'] })).toBe(stopped);
    const used = dispatch(stopped, { type: 'useTrigger', target: offer.target, ids: ['big'] });
    expect(ids(used.table.discard)).toEqual(['big']);
    const team = used.table.missions[0].awayTeam;
    expect(team.find((c) => c.id === 'fed')?.stopped).toBeFalsy();
    expect(team.find((c) => c.id === 'kli')?.stopped).toBe(true);
  });

  it('is offered nothing when she used no skill', () => {
    const game = completed(planet('rock', 'Medical'), [real('erika', BENTEEN), person('ann', 'Medical')], { hand });
    expect(usersOf(game)).toEqual(['ann']);
    expect(offerOf(game, BENTEEN)).toBeUndefined();
  });
});

describe('Krem Unidentified Pirate (#2282)', () => {
  // "if he is present with two [Pa][Fer] personnel, you may unstop all your stopped [Fer] personnel at this mission."
  const pirate = (id: string) => person(id, 'Medical', { affiliation: 'Ferengi', icons: '[Stf][Pa]', species: 'Ferengi' });

  it('unstops every stopped [Fer] personnel at the mission, present with two [Pa][Fer] personnel', () => {
    const game = completed(planet('rock', 'Geology'), [real('krem', KREM), pirate('p1'), pirate('p2'), pirate('p3')]);
    expect(usersOf(game)).toEqual(['krem']);
    const stopped = withTable(game, tableReducer(game.table, { type: 'setStopped', ids: ['p3'], stopped: true }));
    const offer = offerOf(stopped, KREM)!;
    const used = dispatch(stopped, { type: 'useTrigger', target: offer.target });
    expect(used.table.missions[0].awayTeam.find((c) => c.id === 'p3')?.stopped).toBeFalsy();
  });

  it('is offered nothing with one [Pa][Fer] personnel present, or when he used no skill', () => {
    expect(offerOf(completed(planet('rock', 'Geology'), [real('krem', KREM), pirate('p1')]), KREM)).toBeUndefined();
    const game = completed(planet('rock', 'Medical'), [real('krem', KREM), pirate('p1'), pirate('p2')]);
    expect(usersOf(game)).not.toContain('krem');
    expect(offerOf(game, KREM)).toBeUndefined();
  });
});

describe('Jonathan Archer Covetous Commander (#2282)', () => {
  // "if you have no cards in hand, score 5 points. You may do this only once each turn."
  it('scores 5 with an empty hand', () => {
    const game = completed(planet('rock', 'Treachery'), [real('archer', ARCHER)]);
    const offer = offerOf(game, ARCHER)!;
    expect(offer.row.may).toBe(false);
    const used = dispatch(game, { type: 'useTrigger', target: offer.target });
    expect(used.table.score - game.table.score).toBe(5);
  });

  it('is offered nothing with a card in hand, or when he used no skill', () => {
    expect(
      offerOf(completed(planet('rock', 'Treachery'), [real('archer', ARCHER)], { hand: [card('h', 'event')] }), ARCHER),
    ).toBeUndefined();
    expect(offerOf(completed(planet('rock', 'Medical'), [real('archer', ARCHER), person('ann', 'Medical')]), ARCHER)).toBeUndefined();
  });
});

describe('Azetbur Visionary Chancellor (#2282)', () => {
  // "you may destroy three of your Assault and/or Maneuver events to score 10 points."
  const events = [
    card('as', 'event', { keywords: 'Assault.' }),
    card('ma', 'event', { keywords: 'Maneuver.' }),
    card('am', 'event', { keywords: 'Assault. Maneuver.' }),
    card('ot', 'event'),
  ];

  it('destroys three Assault and/or Maneuver events to score 10', () => {
    const game = completed(planet('rock', 'Law'), [real('az', AZETBUR)], { core: events });
    const offer = offerOf(game, AZETBUR)!;
    const taken = dispatch(game, { type: 'useTrigger', target: offer.target });
    expect(dispatch(taken, { type: 'effectStep', ids: ['as', 'ot', 'ma'] })).toBe(taken);
    expect(dispatch(taken, { type: 'effectStep', ids: ['as', 'ma'] })).toBe(taken);
    const done = dispatch(taken, { type: 'effectStep', ids: ['as', 'ma', 'am'] });
    expect(ids(done.table.discard).sort()).toEqual(['am', 'as', 'ma']);
    expect(ids(done.table.core)).toEqual(['ot']);
    // The score is its own stage, as after any pick.
    expect(run(done, { type: 'effectStep' }).table.score - game.table.score).toBe(10);
  });

  it('is offered nothing with two such events, or when she used no skill', () => {
    expect(offerOf(completed(planet('rock', 'Law'), [real('az', AZETBUR)], { core: events.slice(1) }), AZETBUR)).toBeUndefined();
    expect(
      offerOf(completed(planet('rock', 'Medical'), [real('az', AZETBUR), person('ann', 'Medical')], { core: events }), AZETBUR),
    ).toBeUndefined();
  });
});

describe("Telek R'Mor Anachronistic Visitor (#2282)", () => {
  // "When this personnel uses a skill to complete a [DQ] mission, you may place him in his owner's discard pile to
  // score 5 points."
  it('is discarded to score 5 at a [DQ] mission', () => {
    const game = completed(planet('rock', 'Transporters', { quadrant: 'd' }), [real('telek', TELEK)]);
    const offer = offerOf(game, TELEK)!;
    expect(offer.row.may).toBe(true);
    const used = dispatch(game, { type: 'useTrigger', target: offer.target });
    expect(ids(used.table.discard)).toEqual(['telek']);
    expect(used.table.score - game.table.score).toBe(5);
  });

  it('is offered nothing at an [AQ] mission, or when he used no skill', () => {
    expect(offerOf(completed(planet('rock', 'Transporters', { quadrant: 'a' }), [real('telek', TELEK)]), TELEK)).toBeUndefined();
    expect(
      offerOf(completed(planet('rock', 'Medical', { quadrant: 'd' }), [real('telek', TELEK), person('ann', 'Medical')]), TELEK),
    ).toBeUndefined();
  });
});

describe('Observation Drone (#2282)', () => {
  // "you may exchange up to three cards in your discard pile with the same number of cards from your deck. Then
  // shuffle your deck."
  const discard = [card('d1', 'event'), card('d2', 'event')];
  const drawDeck = [card('k1', 'event'), card('k2', 'event'), card('k3', 'event')];

  it('exchanges cards of the discard pile with as many of the draw deck, then shuffles', () => {
    const game = completed(planet('rock', 'Biology', { quadrant: 'a' }), [real('drone', DRONE)], { discard, drawDeck });
    const offer = offerOf(game, DRONE)!;
    const taken = dispatch(game, { type: 'useTrigger', target: offer.target });
    // Not as many of the deck as of the discard pile.
    expect(dispatch(taken, { type: 'effectStep', ids: ['d1', 'd2'], deckIds: ['k1'] })).toBe(taken);
    const done = dispatch(taken, { type: 'effectStep', ids: ['d1', 'd2'], deckIds: ['k1', 'k3'] });
    expect(ids(done.table.discard).sort()).toEqual(['k1', 'k3']);
    expect(ids(done.table.drawDeck).sort()).toEqual(['d1', 'd2', 'k2']);
    expect(lastText(done)).toContain('exchanged d1 and d2 of the discard pile with k1 and k3 of the draw deck');
  });

  it('is offered nothing at a [DQ] mission, or when it used no skill', () => {
    expect(
      offerOf(completed(planet('rock', 'Biology', { quadrant: 'd' }), [real('drone', DRONE)], { discard, drawDeck }), DRONE),
    ).toBeUndefined();
    expect(
      offerOf(completed(planet('rock', 'Law'), [real('drone', DRONE), person('ann', 'Law')], { discard, drawDeck }), DRONE),
    ).toBeUndefined();
  });
});

describe("Elder T'Pol Displaced Survivor (#2282)", () => {
  // "you may shuffle each non-Human [SF] personnel that you own that has been removed from the game into his or her
  // owner's deck."
  const removed = (c: CardInstance): CardInstance => ({ ...c, removedFromGame: true });
  const discard = [
    removed(person('vul', 'Science', { affiliation: 'Starfleet', species: 'Vulcan' })),
    removed(person('hum', 'Science', { affiliation: 'Starfleet', species: 'Human' })),
    removed(person('fed', 'Science', { affiliation: 'Federation', species: 'Vulcan' })),
    person('dis', 'Science', { affiliation: 'Starfleet', species: 'Andorian' }),
  ];

  it('shuffles each removed non-Human [SF] personnel into the draw deck', () => {
    const game = completed(planet('rock', 'Honor'), [real('tpol', TPOL)], { discard, drawDeck: [card('k1', 'event')] });
    const offer = offerOf(game, TPOL)!;
    const taken = dispatch(game, { type: 'useTrigger', target: offer.target });
    // Every one of them, or none.
    expect(dispatch(taken, { type: 'effectStep', ids: [] })).toBe(taken);
    const done = dispatch(taken, { type: 'effectStep', ids: ['vul'] });
    expect(ids(done.table.drawDeck).sort()).toEqual(['k1', 'vul']);
    expect(done.table.drawDeck.find((c) => c.id === 'vul')?.removedFromGame).toBeFalsy();
    expect(ids(done.table.discard)).toEqual(['hum', 'fed', 'dis']);
  });

  it('is offered nothing when she used no skill', () => {
    expect(offerOf(completed(planet('rock', 'Law'), [real('tpol', TPOL), person('ann', 'Law')], { discard }), TPOL)).toBeUndefined();
  });
});
