// Issue #3024 (12b-1-2 of #2758): Reyga Young Scientist may stop himself and remove two Rule cards from beneath the
// player's Ferenginar from the game to prevent and overcome a dilemma he faces that has a cost of 1 or more and does not
// require a skill. He is his real row of the card data; every other card is invented, but for the dilemmas' titles,
// which the dilemma models read.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick, triggerUseStepOf, type TriggerUsePick } from '../../../app/decks/practice/triggerUsePick';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const REYGA = 'Reyga Young Scientist';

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
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Physics', affiliation: 'Ferengi', species: 'Ferengi' });
const reyga = (extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === REYGA);
  if (!row) throw new Error(`no row ${REYGA}`);
  return { id: 'rey', card: { ...row, count: 1 }, face: 'up', ...extra };
};
const mission = (id: string, title = id) =>
  card(id, 'mission', {
    name: title.toLowerCase(),
    originalName: title,
    title,
    missiontype: 'p',
    quadrant: 'a',
    points: '30',
    skills: 'Physics',
  });
const rule = (id: string) => card(id, 'event', { keywords: 'Rule.' });
const dilemma = (id: string, title: string, cost = '2') =>
  card(id, 'dilemma', { name: title.toLowerCase(), originalName: title, cost, dilemmatype: 'p' });

// Racial Tension: cost 2, a check of species, no skill. Environmental Contaminants: a check of skills.
const NO_SKILL = 'Racial Tension';
const SKILL = 'Environmental Contaminants';

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const preventOf = (game: GameState): TriggerOffer | undefined =>
  pendingTriggersOf(game).find((o) => o.name === REYGA && o.row.event.kind === 'dilemmaRevealed');

// The attempt at mission 0 with the team, and Ferenginar at mission 1 with `beneath` beneath it.
function revealed(team: CardInstance[], top: CardInstance, beneath: CardInstance[]): GameState {
  const stack = [{ ...top, face: 'down' as const }];
  const table: TableState = {
    ...initialTableState,
    segment: 'orders',
    opponent: 'bot',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0') : i === 1 ? mission('m1', 'Ferenginar') : null,
      ships: [],
      awayTeam: i === 0 ? team : [],
      underMission: i === 1 ? beneath : [],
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
      botDraw: 9,
      botSpend: 9,
      botStack: stack.map((c) => c.id),
      botRevealed: [],
    },
  };
  const game = initialGameState(table);
  return gameReducer(game, withShuffleOrders(game.table, { type: 'flip', id: top.id }));
}

const twoRules = () => [rule('r1'), rule('r2'), card('e3', 'event')];

describe('Reyga Young Scientist (#3024)', () => {
  // "While this personnel is facing a dilemma that has a cost of 1 or more and does not require a skill, you may stop
  // him and remove two Rule cards from beneath your {Ferenginar} from the game to prevent and overcome that dilemma."
  it('offers a "may" prevent of a dilemma he faces that costs 1 or more and requires no skill', () => {
    const game = revealed([reyga(), person('p1')], dilemma('d1', NO_SKILL), twoRules());
    expect(preventOf(game)?.row.may).toBe(true);
  });

  it('stops him, removes the two picked Rule cards from beneath Ferenginar from the game, and prevents the dilemma', () => {
    const game = revealed([reyga(), person('p1')], dilemma('d1', NO_SKILL), twoRules());
    const used = dispatch(game, { type: 'useTrigger', target: preventOf(game)!.target, ids: ['r1', 'r2'] });
    expect(used.table.attempt?.revealSnapshot?.preventedBy).toBe(REYGA);
    expect(used.table.missions[0].awayTeam.find((c) => c.id === 'rey')?.stopped).toBe(true);
    expect(used.table.missions[1].underMission.map((c) => c.id)).toEqual(['e3']);
    expect(used.table.discard.filter((c) => c.removedFromGame).map((c) => c.id)).toEqual(['r1', 'r2']);
    expect(gameLogText(used.log)).toContain('removed r1 and r2 from the game');
  });

  it('refuses a pick of a card that is no Rule', () => {
    const game = revealed([reyga(), person('p1')], dilemma('d1', NO_SKILL), twoRules());
    expect(dispatch(game, { type: 'useTrigger', target: preventOf(game)!.target, ids: ['r1', 'e3'] })).toBe(game);
  });

  it("asks the page for the two Rule cards beneath Ferenginar, and uses the trigger with the player's pick", () => {
    const game = revealed([reyga(), person('p1')], dilemma('d1', NO_SKILL), twoRules());
    const offer = preventOf(game)!;
    expect(triggerUseNeedsPick(offer, game.table)).toBe(true);
    let pick: TriggerUsePick = { target: offer.target };
    const used: GameAction[] = [];
    const step = triggerUseStepOf(
      offer,
      game.table,
      pick,
      (p) => (pick = p),
      (a) => used.push(a),
    )!;
    expect(step).toMatchObject({ action: 'Remove', count: 2 });
    expect(step.task).toContain('Remove two Rule cards from beneath your Ferenginar from the game');
    expect(step.cards.map((c) => c.id)).toEqual(['r1', 'r2']);
    step.onPay(['r1', 'r2']);
    expect(used).toEqual([{ type: 'useTrigger', target: offer.target, ids: ['r1', 'r2'] }]);
    expect(dispatch(game, used[0]).table.attempt?.revealSnapshot?.preventedBy).toBe(REYGA);
  });

  it("is not offered with fewer than two of the player's Rule cards beneath Ferenginar", () => {
    expect(preventOf(revealed([reyga(), person('p1')], dilemma('d1', NO_SKILL), [rule('r1'), card('e3', 'event')]))).toBeUndefined();
    // An overcome dilemma of the bot's is no card of the player's, even with the keyword.
    const bots = { ...rule('r2'), owner: 'bot' as const };
    expect(preventOf(revealed([reyga(), person('p1')], dilemma('d1', NO_SKILL), [rule('r1'), bots]))).toBeUndefined();
  });

  it('is not offered for a dilemma that requires a skill, or when he is stopped', () => {
    expect(preventOf(revealed([reyga(), person('p1')], dilemma('d1', SKILL), twoRules()))).toBeUndefined();
    expect(preventOf(revealed([reyga({ stopped: true }), person('p1')], dilemma('d1', NO_SKILL), twoRules()))).toBeUndefined();
  });
});
