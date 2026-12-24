// Issue #2943 (7a-2 of #2758): a completion with a stop, an unstop, a shuffle, and the end of an attempt.
//
// "c. Active Player shows all requirements needed to complete the mission. If he or she cannot, all of the personnel
// involved are stopped and all "When . . . fail a mission attempt" triggers and "When . . . mission attempt fails"
// triggers process." (Rulebook v4, Glossary › attempting missions, 5.c, p. 16)
//
// Each card of the issue is a real row of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ENTERPRISE_B = 'U.S.S. Enterprise-B Ill-Prepared Successor';
const SHAKAAR = 'Shakaar Edon First Minister of Bajor';
const DANARA = 'Danara Pel Ethical Hematologist';
const TIMICIN = 'Timicin Irresolute Scientist';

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
const complete: GameAction = { type: 'setMissionCompleted', missionIndex: 0, completed: true };
// An attempt at slot 0 by its away team, then the completion, or the end that fails it.
const attempted = (end: GameAction, slots: Partial<MissionSlot>[], rest: Partial<TableState> = {}): GameState =>
  run(
    initialGameState(soloTable(slots, rest)),
    { type: 'startAttempt', missionIndex: 0, personnel: slots[0].awayTeam?.length ?? 0, subtract: 0 },
    end,
  );
const offersOf = (game: GameState, name: string): TriggerOffer[] => pendingTriggersOf(game).filter((o) => o.name === name);
const use = (game: GameState, offer: TriggerOffer): GameState => dispatch(game, { type: 'useTrigger', target: offer.target });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe(`${ENTERPRISE_B} (#2943)`, () => {
  // "When your complete a mission, if three of youe [TOS] personnel are aboard at that mission, you may stop this ship to
  // score 10 points."
  const tos = (id: string) => person(id, 'Navigation', { icons: '[TOS]' });
  const ship = (id: string, crew: CardInstance[]): CardInstance => ({ ...card(id, 'ship'), crew });

  it('stops the ship to score 10 with three [TOS] personnel aboard ships at the completed mission', () => {
    const game = attempted(complete, [
      {
        mission: mission('rock', 'Biology'),
        awayTeam: [person('ann', 'Biology')],
        ships: [real('ent', ENTERPRISE_B, { crew: [tos('a'), tos('b')] }), ship('other', [tos('c')])],
      },
    ]);
    const [offer] = offersOf(game, ENTERPRISE_B);
    expect(offer.row.may).toBe(true);
    const used = use(game, offer);
    expect(used.table.missions[0].ships[0].stopped).toBe(true);
    expect(used.table.score - game.table.score).toBe(10);
  });

  it('is offered nothing with two [TOS] personnel aboard there, and a stopped ship cannot pay the stop', () => {
    const two = attempted(complete, [
      {
        mission: mission('rock', 'Biology'),
        awayTeam: [person('ann', 'Biology'), tos('c')],
        ships: [real('ent', ENTERPRISE_B, { crew: [tos('a'), tos('b')] })],
      },
    ]);
    expect(offersOf(two, ENTERPRISE_B)).toEqual([]);
    const stopped = attempted(complete, [
      {
        mission: mission('rock', 'Biology'),
        awayTeam: [person('ann', 'Biology')],
        ships: [real('ent', ENTERPRISE_B, { stopped: true, crew: [tos('a'), tos('b'), tos('c')] })],
      },
    ]);
    // "refused when the card is already stopped, as a trigger's stop of its own card is" (`costs.ts`).
    expect(use(stopped, offersOf(stopped, ENTERPRISE_B)[0]).table.score).toBe(stopped.table.score);
  });
});

describe(`${SHAKAAR} (#2943)`, () => {
  // "When your personnel complete a mission worth 40 or more points, you may unstop each of your stopped [Baj]
  // personnel."
  const baj = (id: string) => person(id, 'Law', { affiliation: 'Bajoran', species: 'Bajoran' });
  const stoppedTable = (points: string) =>
    attempted(complete, [
      { mission: mission('rock', 'Biology', { points }), awayTeam: [person('ann', 'Biology')] },
      {
        mission: mission('far', 'Law'),
        awayTeam: [real('sha', SHAKAAR), { ...baj('b1'), stopped: true }, { ...person('f1', 'Law'), stopped: true }],
      },
    ]);

  it('unstops each stopped [Baj] personnel anywhere at a completion worth 40 or more', () => {
    const game = stoppedTable('40');
    const [offer] = offersOf(game, SHAKAAR);
    expect(offer.row.may).toBe(true);
    const used = use(game, offer);
    const far = used.table.missions[1].awayTeam;
    expect(far.find((c) => c.id === 'b1')?.stopped).toBeFalsy();
    expect(far.find((c) => c.id === 'f1')?.stopped).toBe(true);
  });

  it('is offered nothing at a mission worth less than 40', () => {
    expect(offersOf(stoppedTable('35'), SHAKAAR)).toEqual([]);
  });
});

describe(`${DANARA} (#2943)`, () => {
  // "When a mission is completed, you may choose a [Vid] personnel in your discard pile to be shuffled into their owner's
  // deck."
  const vid = (id: string) => person(id, 'Medical', { affiliation: 'Vidiian', species: 'Vidiian' });

  it('takes one [Vid] personnel of the discard pile into the draw deck', () => {
    const game = attempted(complete, [{ mission: mission('rock', 'Biology'), awayTeam: [person('ann', 'Biology'), real('dan', DANARA)] }], {
      discard: [vid('v1'), vid('v2'), person('f1', 'Law')],
      drawDeck: [card('k1', 'event')],
    });
    const [offer] = offersOf(game, DANARA);
    expect(offer.row.may).toBe(true);
    const taken = use(game, offer);
    // A Federation personnel is not one, nor two of them.
    expect(dispatch(taken, { type: 'effectStep', ids: ['f1'] })).toBe(taken);
    expect(dispatch(taken, { type: 'effectStep', ids: ['v1', 'v2'] })).toBe(taken);
    const done = dispatch(taken, { type: 'effectStep', ids: ['v2'] });
    expect(ids(done.table.drawDeck).sort()).toEqual(['k1', 'v2']);
    expect(ids(done.table.discard)).toEqual(['v1', 'f1']);
  });
});

describe(`${TIMICIN} (#2943)`, () => {
  // "When a mission attempt involving this personnel ends, if you have more than 60 points, remove him from the game."
  const slots = (): Partial<MissionSlot>[] => [
    { mission: mission('rock', 'Biology'), awayTeam: [person('ann', 'Biology'), real('tim', TIMICIN)] },
  ];
  const removed = (game: GameState) => game.table.discard.find((c) => c.id === 'tim')?.removedFromGame;
  // Uses the offer, then runs its stages to the end.
  const useAll = (game: GameState, offer: TriggerOffer): GameState => {
    let next = use(game, offer);
    for (let i = 0; i < 5 && pendingTriggerOf(next); i++) next = dispatch(next, { type: 'effectStep' });
    return next;
  };

  it('is removed from the game at a completion with more than 60 points', () => {
    const game = attempted(complete, slots(), { score: 61 });
    const [offer] = offersOf(game, TIMICIN);
    expect(offer.row.may).toBe(false);
    const done = useAll(game, offer);
    expect(ids(done.table.missions[0].awayTeam)).toEqual(['ann']);
    expect(removed(done)).toBe(true);
  });

  it('is removed from the game at a fail with more than 60 points', () => {
    const game = attempted({ type: 'endAttempt' }, slots(), { score: 70 });
    const [offer] = offersOf(game, TIMICIN);
    expect(offer.event.kind).toBe('attemptFailed');
    expect(removed(useAll(game, offer))).toBe(true);
  });

  it('is offered nothing with 60 points, or at an attempt he is not involved in', () => {
    expect(offersOf(attempted(complete, slots(), { score: 60 }), TIMICIN)).toEqual([]);
    const elsewhere = attempted(
      complete,
      [
        ...slots().map((s) => ({ ...s, awayTeam: [person('ann', 'Biology')] })),
        { mission: mission('far', 'Law'), awayTeam: [real('tim', TIMICIN)] },
      ],
      {
        score: 70,
      },
    );
    expect(offersOf(elsewhere, TIMICIN)).toEqual([]);
  });
});
