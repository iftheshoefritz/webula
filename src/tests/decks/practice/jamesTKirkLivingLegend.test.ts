// Issue #3024 (12b-1-2 of #2758): James T. Kirk Living Legend may kill himself to prevent and overcome a dilemma he
// faces that has requirements the group cannot meet. He is his real row of the card data; every other card is invented,
// but for the dilemmas' titles, which the dilemma models read.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick } from '../../../app/decks/practice/triggerUsePick';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const KIRK = 'James T. Kirk Living Legend';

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
const person = (id: string, skills = 'Physics'): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills, affiliation: 'Federation', species: 'Human' });
const kirk = (title = KIRK, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === title);
  if (!row) throw new Error(`no row ${title}`);
  return { id: 'kirk', card: { ...row, count: 1 }, face: 'up', ...extra };
};
const mission = (id: string) => card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills: 'Physics' });
const dilemma = (id: string, title: string, cost = '2') =>
  card(id, 'dilemma', { name: title.toLowerCase(), originalName: title, cost, dilemmatype: 'p' });

// Ki-ty-ha: "Unless you have Telepathy, randomly select a personnel to be stopped." Racial Tension: a check of species,
// with no requirements.
const TELEPATHY = 'Ki-ty-ha';
const NO_REQUIREMENTS = 'Racial Tension';

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const preventOf = (game: GameState): TriggerOffer | undefined =>
  pendingTriggersOf(game).find((o) => o.name === KIRK && o.row.event.kind === 'dilemmaRevealed');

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

describe('James T. Kirk Living Legend (#3024)', () => {
  // "While this personnel is facing a dilemma that has requirements you cannot meet, you may kill this personnel to
  // prevent and overcome that dilemma."
  it('offers a "may" prevent of a dilemma he faces whose requirements the group cannot meet', () => {
    const game = revealed([kirk(), person('p1')], dilemma('d1', TELEPATHY));
    const offer = preventOf(game);
    expect(offer?.row.may).toBe(true);
    // The page's Use asks for no pick: his kill is the whole cost.
    expect(triggerUseNeedsPick(offer!, game.table)).toBe(false);
  });

  it('kills him, and prevents the dilemma', () => {
    const game = revealed([kirk(), person('p1')], dilemma('d1', TELEPATHY));
    const used = dispatch(game, { type: 'useTrigger', target: preventOf(game)!.target });
    expect(used.table.attempt?.revealSnapshot?.preventedBy).toBe(KIRK);
    expect(used.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['p1']);
    expect(used.table.discard.some((c) => c.id === 'kirk')).toBe(true);
    expect(gameLogText(used.log)).toContain('killed it');
  });

  it('is not offered when the group meets the requirements, or for a dilemma with no requirements', () => {
    expect(preventOf(revealed([kirk(), person('p1', 'Telepathy')], dilemma('d1', TELEPATHY)))).toBeUndefined();
    expect(preventOf(revealed([kirk(), person('p1')], dilemma('d1', NO_REQUIREMENTS)))).toBeUndefined();
  });

  // Jailbreak: "Randomly select two personnel. Unless those personnel have Physics or Cunning>13, place them on top of
  // their owners' decks in any order. Unless you have Law or 3 Security, all your personnel are stopped." Whichever two
  // of the four its first sentence takes, one of the three with Security is among them; the group has 3 before it.
  it('reads the requirements with everyone who faces the dilemma, not without those a random selection would take', () => {
    const team = (skill: string) => [kirk(), ...['p1', 'p2', 'p3'].map((id) => person(id, skill))];
    expect(preventOf(revealed(team('Security'), dilemma('d1', 'Jailbreak')))).toBeUndefined();
    expect(preventOf(revealed(team('Biology'), dilemma('d1', 'Jailbreak')))?.row.may).toBe(true);
  });

  it('is not offered when he is stopped, or outside a bot attempt', () => {
    expect(preventOf(revealed([kirk(KIRK, { stopped: true }), person('p1')], dilemma('d1', TELEPATHY)))).toBeUndefined();
    expect(preventOf(revealed([kirk(), person('p1')], dilemma('d1', TELEPATHY), { bot: false }))).toBeUndefined();
  });

  it('is the same row for the promo printing', () => {
    expect(preventOf(revealed([kirk(`${KIRK} (Promo)`), person('p1')], dilemma('d1', TELEPATHY)))?.row.may).toBe(true);
  });
});
