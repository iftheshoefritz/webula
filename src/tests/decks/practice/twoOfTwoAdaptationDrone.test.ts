// Issue #2920 (6d-1 of #2809): Two of Two Adaptation Drone names a dilemma beneath one of the player's missions as he
// begins a mission attempt, and may prevent and overcome that dilemma when he faces it this turn. He is his real row
// of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { dilemmasBeneathMissionsTitles } from '../../../app/decks/practice/dilemmaTitles';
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

const TWO_OF_TWO = 'Two of Two Adaptation Drone';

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
const person = (id: string): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Physics', affiliation: 'Borg', species: 'Borg' });
const twoOfTwo = (extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === TWO_OF_TWO);
  if (!row) throw new Error(`no row ${TWO_OF_TWO}`);
  return { id: 'two', card: { ...row, count: 1 }, face: 'up', ...extra };
};
const mission = (id: string) => card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills: 'Physics' });
const dilemma = (id: string, title: string) =>
  card(id, 'dilemma', { name: title.toLowerCase(), originalName: title, cost: '2', dilemmatype: 'p' });

function soloTable(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offerOf = (game: GameState): TriggerOffer[] => pendingTriggersOf(game).filter((o) => o.name === TWO_OF_TWO);

// Slot 1 holds Racial Tension and Environmental Contaminants beneath it; slot 0 is the mission attempted.
const beneath = [dilemma('u1', 'Racial Tension'), dilemma('u2', 'Environmental Contaminants')];

describe('Two of Two Adaptation Drone (#2920)', () => {
  // "When this personnel begins a mission attempt, you may name a dilemma that is beneath one of your missions."
  it('offers the names of the dilemmas beneath the missions, sorted, each once', () => {
    const table = soloTable([
      { mission: mission('m0') },
      { mission: mission('m1'), underMission: [...beneath, dilemma('u3', 'Racial Tension')] },
    ]);
    expect(dilemmasBeneathMissionsTitles(table)).toEqual(['Environmental Contaminants', 'Racial Tension']);
  });

  function started(team: CardInstance[]): GameState {
    const game = initialGameState(
      soloTable([
        { mission: mission('m0'), awayTeam: team },
        { mission: mission('m1'), underMission: beneath },
      ]),
    );
    return dispatch(game, { type: 'startAttempt', missionIndex: 0, personnel: team.length, subtract: 0 });
  }

  it('is a "may" offer when he begins an attempt, and names a dilemma beneath a mission for this turn', () => {
    const game = started([twoOfTwo(), person('p1')]);
    const [offer] = offerOf(game).filter((o) => o.row.event.kind === 'attemptStarted');
    expect(offer.row.may).toBe(true);
    const taken = dispatch(game, { type: 'useTrigger', target: offer.target });
    // A title that is beneath no mission is refused.
    expect(dispatch(taken, { type: 'effectStep', name: 'Limited Welcome' }).table.missions[0].awayTeam[0].named).toBeUndefined();
    const done = dispatch(taken, { type: 'effectStep', name: 'Racial Tension' });
    const named = done.table.missions[0].awayTeam[0];
    expect(named.named).toBe('Racial Tension');
    expect(named.namedTurn).toBe(done.table.turn);
  });

  it('is not offered when he is not in the attempt', () => {
    const game = initialGameState(
      soloTable([
        { mission: mission('m0'), awayTeam: [person('p1')] },
        { mission: mission('m1'), underMission: beneath, awayTeam: [twoOfTwo()] },
      ]),
    );
    const startedElsewhere = dispatch(game, { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 });
    expect(offerOf(startedElsewhere).filter((o) => o.row.event.kind === 'attemptStarted')).toEqual([]);
  });

  // "When he faces that dilemma, you may prevent that dilemma and overcome it. This effect lasts until the end of this
  // turn."
  function revealed(drone: CardInstance, title: string, turn = 1): GameState {
    const team = [drone, person('p1')];
    const stack = [{ ...dilemma('d1', title), face: 'down' as const }];
    const table = soloTable(
      [
        { mission: mission('m0'), awayTeam: team },
        { mission: mission('m1'), underMission: beneath },
      ],
      {
        opponent: 'bot',
        turn,
        dilemmaStack: stack,
        attempt: {
          missionIndex: 0,
          personnel: team.length,
          subtract: 0,
          draw: 9,
          spend: 9,
          phase: 'face',
          drawn: 0,
          botDraw: 9,
          botSpend: 9,
          botStack: stack.map((c) => c.id),
          botRevealed: [],
        },
      },
    );
    const game = initialGameState(table);
    return gameReducer(game, withShuffleOrders(game.table, { type: 'flip', id: 'd1' }));
  }
  const preventOf = (game: GameState) => offerOf(game).find((o) => o.row.event.kind === 'dilemmaRevealed');

  it('offers a "may" prevent of the dilemma he named this turn, and the use prevents and overcomes it', () => {
    const game = revealed(twoOfTwo({ named: 'Racial Tension', namedTurn: 3 }), 'Racial Tension', 3);
    const offer = preventOf(game);
    expect(offer?.row.may).toBe(true);
    const used = dispatch(game, { type: 'useTrigger', target: offer!.target });
    expect(used.table.attempt?.revealSnapshot?.preventedBy).toBe(TWO_OF_TWO);
  });

  it('prevents no other dilemma, no name of an earlier turn, and nothing when he named nothing', () => {
    expect(preventOf(revealed(twoOfTwo({ named: 'Racial Tension', namedTurn: 3 }), 'Environmental Contaminants', 3))).toBeUndefined();
    expect(preventOf(revealed(twoOfTwo({ named: 'Racial Tension', namedTurn: 2 }), 'Racial Tension', 3))).toBeUndefined();
    expect(preventOf(revealed(twoOfTwo(), 'Racial Tension', 3))).toBeUndefined();
  });
});
