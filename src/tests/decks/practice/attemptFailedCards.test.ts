// Issue #2197 (part D of #2088): the optional "when … fail a mission attempt" rows of Fel Hands-on, Savar Alien Pawn
// and U.S.S. Phoenix Wayward Starship, and Cavit Apprehensive First Officer's kill or stop beside his attempt ability.
//
// "c. Active Player shows all requirements needed to complete the mission. If he or she cannot, all of the personnel
// involved are stopped and all "When . . . fail a mission attempt" triggers and "When . . . mission attempt fails"
// triggers process." (Rulebook v4, Glossary › attempting missions, 5.c, p. 16)
//
// The four cards are real rows of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingTriggerOf, triggerUnstopCandidatesOf } from '../../../app/decks/practice/game/pending';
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
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import type { UnstopInstruction } from '../../../lib/effectSteps';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const FEL = 'Fel Hands-on';
const SAVAR = 'Savar Alien Pawn';
const PHOENIX = 'U.S.S. Phoenix Wayward Starship';
const CAVIT = 'Cavit Apprehensive First Officer';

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
const person = (id: string, extra: Record<string, unknown> = {}, stopped = false): CardInstance => ({
  ...card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Diplomacy', affiliation: 'Federation', ...extra }),
  ...(stopped ? { stopped: true } : {}),
});
const breen = (id: string, stopped = false) => person(id, { affiliation: 'Non-Aligned', species: 'Breen' }, stopped);
const dom = (id: string, stopped = false) => person(id, { affiliation: 'Dominion', species: 'Vorta' }, stopped);
const bluegill = (id: string, stopped = false) => person(id, { keywords: 'Bluegill.' }, stopped);
const real = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up', ...extra };
};
const dilemma = (id: string) => card(id, 'dilemma', { dilemmatype: 'p' });

// A solo table: the mission `slots[i]` at slot i, the rest empty.
function soloTable(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    dilemmaPile: ['pit', 'wall'].map((id) => ({ ...dilemma(id), face: 'down' as const })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}
const planet = (id: string, extra: Record<string, unknown> = {}) => card(id, 'mission', { missiontype: 'p', quadrant: 'a', ...extra });
const space = (id: string) => card(id, 'mission', { missiontype: 's', quadrant: 'a' });

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const offerOf = (game: GameState, name: string): TriggerOffer | undefined => pendingTriggersOf(game).find((o) => o.name === name);
const use = (game: GameState, name: string): GameState => {
  const offer = offerOf(game, name);
  if (!offer) throw new Error(`no offer of ${name}`);
  return dispatch(game, { type: 'useTrigger', target: offer.target });
};
const stoppedIds = (game: GameState, slot = 0): string[] => game.table.missions[slot].awayTeam.filter((c) => c.stopped).map((c) => c.id);
const plantAttempt = (personnel: number): GameAction => ({ type: 'startAttempt', missionIndex: 0, personnel, subtract: 0 });
const fail: GameAction = { type: 'endAttempt' };

describe('Fel Hands-on (#2197)', () => {
  // "When you fail a mission attempt involving this personnel, you may remove him from the game to unstop up to two
  // stopped Breen and an equal number of stopped [Dom] personnel at that mission."
  const team = () => [real('fel', FEL), breen('b1'), breen('b2'), dom('d1'), dom('d2'), person('ann')];
  const failed = (slots: Partial<MissionSlot>[] = []) =>
    run(initialGameState(soloTable([{ mission: planet('rock'), awayTeam: team() }, ...slots])), plantAttempt(6), fail);

  it('is offered, as a may, after the stop of 5.c', () => {
    const game = failed();
    expect(stoppedIds(game)).toEqual(['fel', 'b1', 'b2', 'd1', 'd2', 'ann']);
    const offer = offerOf(game, FEL)!;
    expect(offer).toBeDefined();
    expect(offer.event).toMatchObject({ kind: 'attemptFailed', missionIndex: 0 });
    expect(offer.row.may).toBe(true);
  });

  it('removes him from the game as its cost, and offers the stopped Breen and [Dom] at that mission, not elsewhere', () => {
    // Elsewhere: a stopped Breen at another mission.
    const used = use(failed([{ mission: planet('far'), awayTeam: [breen('b9', true)] }]), FEL);
    expect(used.table.discard.find((c) => c.id === 'fel')).toMatchObject({ removedFromGame: true });
    expect(used.table.missions[0].awayTeam.some((c) => c.id === 'fel')).toBe(false);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/removed it from the game/);

    const pending = pendingTriggerOf(used)!;
    expect(pending.stage.lead.kind).toBe('unstop');
    const candidates = triggerUnstopCandidatesOf(used, pending, pending.stage.lead as UnstopInstruction).map((c) => c.id);
    expect(candidates.sort()).toEqual(['b1', 'b2', 'd1', 'd2']);
  });

  it('unstops two equal groups: up to two Breen and as many [Dom]', () => {
    const used = use(failed(), FEL);
    const one = dispatch(used, { type: 'effectStep', ids: ['b1', 'd1'] });
    expect(stoppedIds(one)).toEqual(['b2', 'd2', 'ann']);
    const two = dispatch(used, { type: 'effectStep', ids: ['b1', 'b2', 'd1', 'd2'] });
    expect(stoppedIds(two)).toEqual(['ann']);
  });

  it('refuses a pick of unequal groups, of more than two each, or of a card of neither', () => {
    const used = use(failed(), FEL);
    expect(stoppedIds(dispatch(used, { type: 'effectStep', ids: ['b1', 'b2', 'd1'] }))).toEqual(stoppedIds(used));
    expect(stoppedIds(dispatch(used, { type: 'effectStep', ids: ['b1', 'b2'] }))).toEqual(stoppedIds(used));
    expect(stoppedIds(dispatch(used, { type: 'effectStep', ids: ['b1', 'ann'] }))).toEqual(stoppedIds(used));
    expect(pendingTriggerOf(dispatch(used, { type: 'effectStep', ids: ['b1', 'ann'] }))).not.toBeNull();
  });

  it('is not offered when the mission was completed', () => {
    const game = run(
      initialGameState(soloTable([{ mission: planet('rock'), awayTeam: team() }])),
      plantAttempt(6),
      { type: 'setMissionCompleted', missionIndex: 0, completed: true },
      fail,
    );
    expect(offerOf(game, FEL)).toBeUndefined();
  });
});

describe('Savar Alien Pawn (#2197)', () => {
  // "When you fail a mission attempt involving this personnel, if there are one or less dilemmas overcome at this
  // mission, you may kill him to unstop each of your stopped Bluegill personnel present."
  const failed = (under: CardInstance[], slots: Partial<MissionSlot>[] = []) =>
    run(
      initialGameState(
        soloTable([
          { mission: planet('rock'), awayTeam: [real('savar', SAVAR), bluegill('holmes'), person('ann')], underMission: under },
          ...slots,
        ]),
      ),
      plantAttempt(3),
      fail,
    );

  it('with one or less dilemmas overcome there, kills him and unstops each stopped Bluegill present, with no pick', () => {
    // Not present: a stopped Bluegill at another mission.
    const game = failed([dilemma('u1')], [{ mission: planet('far'), awayTeam: [bluegill('quinn', true)] }]);
    expect(offerOf(game, SAVAR)?.row.may).toBe(true);
    const used = use(game, SAVAR);
    expect(used.table.discard.map((c) => c.id)).toEqual(['savar']);
    expect(used.table.discard[0].removedFromGame).toBeUndefined();
    expect(stoppedIds(used)).toEqual(['ann']);
    expect(stoppedIds(used, 1)).toEqual(['quinn']);
    expect(pendingTriggerOf(used)).toBeNull();
  });

  it('is not offered with two dilemmas overcome at the mission', () => {
    expect(offerOf(failed([dilemma('u1'), dilemma('u2')]), SAVAR)).toBeUndefined();
  });
});

describe('U.S.S. Phoenix Wayward Starship (#2197)', () => {
  // "When your personnel fail a mission attempt at a space mission, if this ship is at that mission, you may discard
  // the top three cards of your deck to take a [TNG] card in your discard pile into hand. You may do this only once
  // each turn."
  const tng = (id: string) => card(id, 'event', { icons: '[TNG]' });
  const table = (mission: CardInstance) =>
    soloTable([{ mission, ships: [{ ...real('phoenix', PHOENIX), crew: [person('ann'), person('bob')] }] }], {
      drawDeck: [tng('d0'), card('d1', 'event'), card('d2', 'event'), card('d3', 'event')],
      discard: [tng('old'), card('plain', 'event')],
    });
  const failed = () =>
    run(
      initialGameState(table(space('void'))),
      { type: 'startAttempt', missionIndex: 0, shipId: 'phoenix', personnel: 2, subtract: 0 },
      fail,
    );

  it('discards the top three cards of the deck, then takes a [TNG] card of the discard pile into hand', () => {
    const game = failed();
    expect(offerOf(game, PHOENIX)?.row.may).toBe(true);
    const used = use(game, PHOENIX);
    expect(used.table.drawDeck.map((c) => c.id)).toEqual(['d3']);
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining(['d0', 'd1', 'd2', 'old', 'plain']));

    // A card of no [TNG] icon, and none at all while one is there, are refused.
    expect(dispatch(used, { type: 'effectStep', ids: ['plain'] }).table.hand).toEqual([]);
    expect(dispatch(used, { type: 'effectStep', ids: [] }).table.hand).toEqual([]);
    // One of the three it discarded may be the card taken.
    const taken = dispatch(used, { type: 'effectStep', ids: ['d0'] });
    expect(taken.table.hand.map((c) => c.id)).toEqual(['d0']);
    expect(logEntryText(taken.log.at(-1)!)).toMatch(/into hand/);
  });

  it('is not offered at a planet mission', () => {
    const game = run(
      initialGameState(
        soloTable([{ mission: planet('rock'), awayTeam: [person('ann')], ships: [{ ...real('phoenix', PHOENIX), crew: [] }] }], {
          drawDeck: [card('d1', 'event'), card('d2', 'event'), card('d3', 'event')],
        }),
      ),
      plantAttempt(1),
      fail,
    );
    expect(offerOf(game, PHOENIX)).toBeUndefined();
  });
});

describe('Cavit Apprehensive First Officer (#2197)', () => {
  // "While this personnel is attempting a [DQ] mission, you may make him attributes +3 until the end of the turn. If
  // you do this and fail this mission attempt, kill this personnel. Otherwise he is stopped. You may do this only once
  // each turn."
  const attempting = () =>
    run(
      initialGameState(soloTable([{ mission: planet('gamma', { quadrant: 'd' }), awayTeam: [real('cavit', CAVIT), person('ann')] }])),
      plantAttempt(2),
    );
  const ability: GameAction = { type: 'useAttemptAbility', id: 'cavit', index: 0 };
  const complete: GameAction = { type: 'setMissionCompleted', missionIndex: 0, completed: true };

  it('is killed when the attempt he used his ability in fails', () => {
    const game = run(attempting(), ability, fail);
    const offer = offerOf(game, CAVIT)!;
    expect(offer.event.kind).toBe('attemptFailed');
    expect(offer.row.may).toBe(false);
    const used = use(game, CAVIT);
    expect(used.table.discard.map((c) => c.id)).toEqual(['cavit']);
    expect(offerOf(used, CAVIT)).toBeUndefined();
  });

  it('is stopped when the attempt he used his ability in completes the mission', () => {
    const game = run(attempting(), ability, complete);
    const offer = offerOf(game, CAVIT)!;
    expect(offer.event.kind).toBe('missionCompleted');
    const used = use(game, CAVIT);
    expect(used.table.missions[0].awayTeam.find((c) => c.id === 'cavit')?.stopped).toBe(true);
    expect(used.table.discard).toEqual([]);
  });

  it('is offered neither when he did not use his ability', () => {
    expect(offerOf(run(attempting(), fail), CAVIT)).toBeUndefined();
    expect(offerOf(run(attempting(), complete), CAVIT)).toBeUndefined();
  });
});
