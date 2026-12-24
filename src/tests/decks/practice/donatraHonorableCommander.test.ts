// Issue #2978 (12a-3 of #2758): Donatra Honorable Commander may remove herself from the game to prevent and overcome a
// dilemma she faces that has a cost of 1 or more and does not require a skill. She is her real row of the card data;
// every other card is invented, but for the dilemmas' titles, which the dilemma models read.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const DONATRA = 'Donatra Honorable Commander';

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
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Physics', affiliation: 'Romulan', species: 'Romulan' });
const donatra = (extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === DONATRA);
  if (!row) throw new Error(`no row ${DONATRA}`);
  return { id: 'don', card: { ...row, count: 1 }, face: 'up', ...extra };
};
const mission = (id: string) => card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills: 'Physics' });
const dilemma = (id: string, title: string, cost = '2', gametext = '') =>
  card(id, 'dilemma', { name: title.toLowerCase(), originalName: title, cost, dilemmatype: 'p', gametext });

// Racial Tension: cost 2, a check of species, no skill. Environmental Contaminants: a check of skills.
const NO_SKILL = 'Racial Tension';
const SKILL = 'Environmental Contaminants';

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const preventOf = (game: GameState): TriggerOffer | undefined =>
  pendingTriggersOf(game).find((o) => o.name === DONATRA && o.row.event.kind === 'dilemmaRevealed');

function revealed(team: CardInstance[], top: CardInstance, { bot = true } = {}): GameState {
  const stack = [{ ...top, face: 'down' as const }];
  const table: TableState = {
    ...initialTableState,
    segment: 'orders',
    ...(bot ? { opponent: 'bot' as const } : {}),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0') : null,
      ships: [],
      awayTeam: i === 0 ? team : [],
      underMission: [],
    })),
    dilemmaStack: stack,
    attempt: {
      missionIndex: 0,
      personnel: team.length,
      subtract: 0,
      draw: 9,
      spend: 9,
      phase: 'face',
      drawn: 0,
      ...(bot ? { botDraw: 9, botSpend: 9 } : {}),
      botStack: stack.map((c) => c.id),
      botRevealed: [],
    },
  };
  const game = initialGameState(table);
  return gameReducer(game, withShuffleOrders(game.table, { type: 'flip', id: top.id }));
}

describe('Donatra Honorable Commander (#2978)', () => {
  // "While this personnel is facing a dilemma that has a cost of 1 or more and does not require a skill, you may remove
  // this personnel from the game to prevent and overcome that dilemma."
  it('offers a "may" prevent of a dilemma she faces that costs 1 or more and requires no skill', () => {
    const offer = preventOf(revealed([donatra(), person('p1')], dilemma('d1', NO_SKILL)));
    expect(offer?.row.may).toBe(true);
  });

  it('removes her from the game, and prevents the dilemma', () => {
    const game = revealed([donatra(), person('p1')], dilemma('d1', NO_SKILL));
    const used = dispatch(game, { type: 'useTrigger', target: preventOf(game)!.target });
    expect(used.table.attempt?.revealSnapshot?.preventedBy).toBe(DONATRA);
    expect(used.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['p1']);
    expect(used.table.discard.find((c) => c.id === 'don')?.removedFromGame).toBe(true);
  });

  it('is not offered for a dilemma that requires a skill, or that costs 0', () => {
    expect(preventOf(revealed([donatra(), person('p1')], dilemma('d1', SKILL)))).toBeUndefined();
    expect(
      preventOf(revealed([donatra(), person('p1')], dilemma('d1', 'Invented Quandary', '0', 'Randomly select a personnel to be stopped.'))),
    ).toBeUndefined();
  });

  it('is offered for an invented dilemma of cost 1 that names no skill', () => {
    expect(
      preventOf(revealed([donatra(), person('p1')], dilemma('d1', 'Invented Quandary', '1', 'Randomly select a personnel to be stopped.'))),
    ).toBeDefined();
  });

  it('is not offered when she is stopped', () => {
    expect(preventOf(revealed([donatra({ stopped: true }), person('p1')], dilemma('d1', NO_SKILL)))).toBeUndefined();
  });
});
