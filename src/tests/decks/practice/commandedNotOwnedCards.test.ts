import { initialTableState, CardInstance, TableState, MISSION_SLOTS, findInstanceAnywhere } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { ruleWarningsOf, ruleWarningText } from '../../../app/decks/practice/playRules';
import { costFactsOf } from '../../../app/decks/practice/costFacts';
import { limitGrantsOf } from '../../../lib/costModels/registry';
import { moveCharge } from '../../../lib/playCost';

// Issue #2461: three cards that count "each personnel you command but do not own" (Play and Draw Cards › Important
// Game Terms, p. 9: "You remain the owner of a card for the entire game, even if an opponent takes command of that
// card"). A stopped personnel meets no "for each … you command" (#1751). The three titles are real; every other card is
// invented, and the tables are built by hand: in a solo game the player commands no card of the bot's.

const row = (name: string, type = 'personnel', extra: Record<string, unknown> = {}) => ({
  collectorsinfo: name,
  imagefile: name,
  type,
  name: name.toLowerCase(),
  originalName: name,
  cost: '2',
  ...extra,
});
const drone = (id: string, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: row(`Invented Drone ${id}`, 'personnel', { affiliation: 'Borg', species: 'Borg' }),
  face: 'up',
  ...extra,
});
const borrowed = (id: string, extra: Partial<CardInstance> = {}) => drone(id, { owner: 'bot', commander: 'player', ...extra });
const ONE_WITH = (id = 'owtb'): CardInstance => ({
  id,
  card: row('One With the Borg', 'event', { cost: '3', unique: 'Y' }),
  face: 'up',
});
const ACCLIMATION = { ...row('Acclimation Drone', 'personnel', { affiliation: 'Borg', species: 'Borg' }) };
const PERFECT_TOOL: CardInstance = { id: 'tool', card: row('The Perfect Tool', 'event', { unique: 'Y' }), face: 'up' };

// Slot 0 holds the away team, with a mission card; every other zone is given.
function table(awayTeam: CardInstance[], zones: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? { id: 'm0', face: 'up' as const, card: row('Invented Mission', 'mission') } : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...zones,
  };
}

const mine = [drone('d1'), drone('d2'), drone('d3')];
const twoBorrowed = [...mine, borrowed('b1'), borrowed('b2')];

describe("One With the Borg's order (#2461)", () => {
  const scored = (awayTeam: CardInstance[], zones: Partial<TableState> = {}) => {
    const before = initialGameState(table(awayTeam, { segment: 'orders', core: [ONE_WITH()], ...zones }));
    expect(availableOrdersOf(before).map((o) => o.instance.id)).toEqual(['owtb']);
    const used = gameReducer(before, { type: 'useOrder', id: 'owtb', order: 0 });
    // The score is a stage that needs no input of the player (`stageNeedsNoInput`), run as the effect step.
    const after = gameReducer(used, { type: 'effectStep' });
    expect(after.table.core).toEqual([]);
    expect(after.table.discard.map((c) => c.id)).toEqual(['owtb']);
    return after.table.score - before.table.score;
  };

  it('destroys the event to score 5 for each personnel the player commands but does not own', () => {
    expect(scored(twoBorrowed)).toBe(10);
  });

  it('scores 0 with none', () => {
    expect(scored(mine)).toBe(0);
  });

  it('counts no equipment, no stopped personnel, and none in the brig', () => {
    const gear: CardInstance = { id: 'gear', card: row('Invented Gear', 'equipment'), face: 'up', owner: 'bot', commander: 'player' };
    expect(scored([...mine, gear, borrowed('b1', { stopped: true })], { brig: [drone('captive', { owner: 'bot' })] })).toBe(0);
  });

  it('warns on a play with fewer than three [Bor] personnel', () => {
    const event = ONE_WITH('hand');
    const warn = (awayTeam: CardInstance[]) => {
      const t = table(awayTeam, { hand: [event] });
      return ruleWarningsOf(t, findInstanceAnywhere(t, 'hand')!.instance, 'core', true).map(ruleWarningText);
    };
    expect(warn(mine.slice(0, 2))).toEqual(['One With the Borg: you must command three [Bor] personnel']);
    expect(warn(mine)).toEqual([]);
  });
});

describe("Acclimation Drone's cost (#2461)", () => {
  const cost = (awayTeam: CardInstance[]) =>
    moveCharge('playAndDraw', 'hand', 'awayTeam', ACCLIMATION, costFactsOf(table(awayTeam, { hand: [] })), 'ad');

  it('is cost -1 for each personnel the player commands but does not own', () => {
    expect(cost(twoBorrowed)).toMatchObject({ kind: 'play', cost: 0 });
  });

  it('is its printed cost with none, and a stopped one does not count', () => {
    expect(cost(mine)).toMatchObject({ kind: 'play', cost: 2 });
    expect(cost([...mine, borrowed('b1', { stopped: true })])).toMatchObject({ kind: 'play', cost: 2 });
  });
});

describe("The Perfect Tool's limit (#2461)", () => {
  const grants = (awayTeam: CardInstance[], core = [PERFECT_TOOL]) => limitGrantsOf(costFactsOf(table(awayTeam, { core })));

  it('adds 1 to the limit for each personnel the player commands but does not own, from the core', () => {
    expect(grants(twoBorrowed)).toEqual([{ title: 'The Perfect Tool', amount: 2, reason: 'you command 2 personnel you do not own' }]);
    expect(grants(twoBorrowed, [])).toEqual([]);
  });

  it('adds nothing with none', () => {
    expect(grants(mine)).toEqual([]);
  });
});
