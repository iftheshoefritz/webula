// Issue #2264 (C1 of #2094): "When this personnel uses a skill to complete a mission", the first half.
//
// "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement (these requirements are
// always in bold), …" (Rulebook v4, Glossary › skills, p. 19)
//
// Each card of the issue is a real row of the card data; every other card is invented. The completion records the
// default cover (`defaultCoverOf`): the fewest personnel, in team order, whose skills meet the requirement.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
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

const KIRA = 'Kira Nerys Impassioned Major';
const KASSEM = 'Kassem Stern Operative';
const DURAN = "Duran'Adar Attentive Sixth";
const BEJAL = 'Bejal Otner Wormhole Theorist';
const MAYWEATHER = 'Paul Mayweather Burdened with Command';
const NEELIX = 'Neelix Culinary Usurper';
const BARAN = 'Arctus Baran Treasure Seeker';
const TPOL = "T'Pol Non-believer";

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
const mission = (id: string, skills: string, extra: Record<string, unknown> = {}) =>
  card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills, ...extra });

function soloTable(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const complete: GameAction = { type: 'setMissionCompleted', missionIndex: 0, completed: true };
// An attempt at slot 0 by its away team, then the completion.
const completed = (m: CardInstance, team: CardInstance[], extra: Partial<TableState> = {}): GameState =>
  run(
    initialGameState(soloTable([{ mission: m, awayTeam: team }], extra)),
    { type: 'startAttempt', missionIndex: 0, personnel: team.length, subtract: 0 },
    complete,
  );
// An attempt at the space mission of slot 0 by the crew of its ship, then the completion.
const completedInSpace = (m: CardInstance, crew: CardInstance[], extra: Partial<TableState> = {}): GameState => {
  const ship = card('ship', 'ship', { range: '8', weapons: '5', shields: '5', staff: '' });
  return run(
    initialGameState(soloTable([{ mission: m, ships: [{ ...ship, crew }] }], extra)),
    { type: 'startAttempt', missionIndex: 0, shipId: 'ship', personnel: crew.length, subtract: 0 },
    complete,
  );
};
const lastCompletion = (game: GameState) =>
  game.log.filter((e): e is Extract<RecordEntry, { kind: 'missionCompleted' }> => e.kind === 'missionCompleted').pop()!;
const offerOf = (game: GameState, name: string): TriggerOffer | undefined => pendingTriggersOf(game).find((o) => o.name === name);
const use = (game: GameState, name: string, ids?: string[]): GameState =>
  dispatch(game, { type: 'useTrigger', target: offerOf(game, name)!.target, ...(ids ? { ids } : {}) });
const users = (game: GameState) => lastCompletion(game).usedSkills?.map((u) => u.id);

describe('the scores of a user of the cover (#2264)', () => {
  // Each: "When this personnel uses a skill to complete a … mission, score 5 points. You may do this only once each
  // turn." He has the skill the mission needs, so he is in the default cover; with a teammate first who covers it, he
  // is not.
  it.each<[string, string, Record<string, unknown>, Record<string, unknown>]>([
    // "a non-[Rom] mission"
    [KASSEM, 'Medical', { affiliation: '[Fed]' }, { affiliation: '[Car][Rom]' }],
    // "an [AQ] mission"
    [DURAN, 'Engineer', { quadrant: 'a' }, { quadrant: 'g' }],
    // "a [GQ] mission"
    [BEJAL, 'Astrometrics', { quadrant: 'g' }, { quadrant: 'a' }],
  ])('%s scores 5, once, only when he is a user at a mission that passes', (name, skill, passes, fails) => {
    const game = completed(mission('rock', skill, passes), [real('him', name)]);
    expect(completionReadsCover(game.table, 0)).toBe(true);
    expect(users(game)).toEqual(['him']);
    const offer = offerOf(game, name)!;
    expect(offer.row.may).toBe(false);
    const used = use(game, name);
    expect(used.table.score - game.table.score).toBe(5);
    expect(offerOf(used, name)).toBeUndefined();

    // Another personnel covers the skill first: he uses none, and is offered nothing.
    const notUser = completed(mission('rock', skill, passes), [person('ann', skill), real('him', name)]);
    expect(users(notUser)).toEqual(['ann']);
    expect(offerOf(notUser, name)).toBeUndefined();

    // The mission does not pass.
    expect(offerOf(completed(mission('rock', skill, fails), [real('him', name)]), name)).toBeUndefined();
  });

  it(`${MAYWEATHER} scores 5 at a space mission he helps complete, and not at a planet`, () => {
    const game = completedInSpace(mission('void', 'Navigation', { missiontype: 's' }), [real('paul', MAYWEATHER)]);
    expect(users(game)).toEqual(['paul']);
    const used = use(game, MAYWEATHER);
    expect(used.table.score - game.table.score).toBe(5);
    expect(offerOf(completed(mission('rock', 'Navigation'), [real('paul', MAYWEATHER)]), MAYWEATHER)).toBeUndefined();
  });

  it('is offered nothing for a completion from before the cover', () => {
    const game = completed(mission('rock', 'Medical'), [real('him', KASSEM)]);
    const old = { ...game, log: game.log.map((e) => (e.kind === 'missionCompleted' ? { ...e, usedSkills: undefined } : e)) };
    expect(offerOf(old, KASSEM)).toBeUndefined();
  });
});

describe(`${NEELIX} (#2264)`, () => {
  // "When this personnel uses a skill to complete a space mission, you may discard a card from hand to draw two cards."
  const deck = () => [card('d1', 'event'), card('d2', 'event'), card('d3', 'event')];

  it('discards a card from hand to draw two, when he is a user at a space mission', () => {
    const game = completedInSpace(mission('void', 'Honor', { missiontype: 's' }), [real('nee', NEELIX)], {
      hand: [card('h1', 'event')],
      drawDeck: deck(),
    });
    expect(users(game)).toEqual(['nee']);
    expect(offerOf(game, NEELIX)!.row.may).toBe(true);
    const used = use(game, NEELIX, ['h1']);
    expect(used.table.discard.map((c) => c.id)).toEqual(['h1']);
    expect(used.table.hand.map((c) => c.id)).toEqual(['d1', 'd2']);
  });

  it('is offered nothing at a planet mission, or when he used no skill', () => {
    expect(offerOf(completed(mission('rock', 'Honor'), [real('nee', NEELIX)], { hand: [card('h1', 'event')] }), NEELIX)).toBeUndefined();
    const notUser = completedInSpace(mission('void', 'Honor', { missiontype: 's' }), [person('ann', 'Honor'), real('nee', NEELIX)], {
      hand: [card('h1', 'event')],
    });
    expect(offerOf(notUser, NEELIX)).toBeUndefined();
  });
});

describe(`${BARAN} (#2264)`, () => {
  // "… you may download an Artifact card and place it in your core (if it is an event) or present with this personnel
  // (if it is an equipment)." He has Archaeology.
  const artifacts = () => [
    card('plain', 'event'),
    card('relic', 'equipment', { keywords: 'Artifact' }),
    card('scroll', 'event', { keywords: 'Artifact' }),
  ];

  it('places a downloaded Artifact equipment present with him, and an Artifact event in the core', () => {
    const game = completed(mission('rock', 'Archaeology'), [real('bar', BARAN)], { drawDeck: artifacts() });
    expect(users(game)).toEqual(['bar']);
    const used = use(game, BARAN);
    const equipment = dispatch(used, { type: 'effectStep', ids: ['relic'] });
    expect(equipment.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['bar', 'relic']);
    expect(logEntryText(equipment.log[equipment.log.length - 1])).toContain(`present with ${BARAN}`);
    const event = dispatch(used, { type: 'effectStep', ids: ['scroll'] });
    expect(event.table.core.map((c) => c.id)).toEqual(['scroll']);
    // Not an Artifact.
    expect(dispatch(used, { type: 'effectStep', ids: ['plain'] })).toBe(used);
  });

  it('is offered nothing when he used no skill', () => {
    const game = completed(mission('rock', 'Archaeology'), [person('ann', 'Archaeology'), real('bar', BARAN)], { drawDeck: artifacts() });
    expect(offerOf(game, BARAN)).toBeUndefined();
  });
});

describe(`${TPOL} (#2264)`, () => {
  // "… you may take an Artifact or event from your discard pile into hand. You may do this only once each turn." She
  // has Leadership.
  const discard = () => [card('ship1', 'ship'), card('relic', 'equipment', { keywords: 'Artifact' }), card('ev', 'event')];

  it('takes an Artifact or an event from the discard pile into hand, once each turn', () => {
    const game = completed(mission('rock', 'Leadership'), [real('tp', TPOL)], { discard: discard() });
    expect(users(game)).toEqual(['tp']);
    const used = use(game, TPOL);
    expect(dispatch(used, { type: 'effectStep', ids: ['ship1'] })).toBe(used);
    const taken = dispatch(used, { type: 'effectStep', ids: ['relic'] });
    expect(taken.table.hand.map((c) => c.id)).toEqual(['relic']);
    expect(offerOf(taken, TPOL)).toBeUndefined();
  });

  it('is offered nothing when she used no skill', () => {
    const game = completed(mission('rock', 'Leadership'), [person('ann', 'Leadership'), real('tp', TPOL)], { discard: discard() });
    expect(offerOf(game, TPOL)).toBeUndefined();
  });
});

describe(`${KIRA} (#2264)`, () => {
  // "… you may take one of your personnel from an opponent's brig or from your discard pile into hand." The bot's brig
  // is an opponent's; she has Leadership.
  const table = { discard: [card('ev', 'event'), person('dead', 'Honor')], botBrig: [person('held', 'Honor')] };

  it("takes a personnel from the discard pile or the bot's brig into hand", () => {
    const game = completed(mission('rock', 'Leadership'), [real('kira', KIRA)], table);
    expect(users(game)).toEqual(['kira']);
    const used = use(game, KIRA);
    expect(dispatch(used, { type: 'effectStep', ids: ['ev'] })).toBe(used);
    const fromDiscard = dispatch(used, { type: 'effectStep', ids: ['dead'] });
    expect(fromDiscard.table.hand.map((c) => c.id)).toEqual(['dead']);
    const fromBrig = dispatch(used, { type: 'effectStep', ids: ['held'] });
    expect(fromBrig.table.hand.map((c) => c.id)).toEqual(['held']);
    expect(fromBrig.table.botBrig).toEqual([]);
    expect(logEntryText(fromBrig.log[fromBrig.log.length - 1])).toContain("from the opponent's brig into hand");
  });

  it('is offered nothing when she used no skill', () => {
    const game = completed(mission('rock', 'Leadership'), [person('ann', 'Leadership'), real('kira', KIRA)], table);
    expect(offerOf(game, KIRA)).toBeUndefined();
  });
});
