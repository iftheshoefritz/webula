// Issue #2827 (batch 14c of #2773, of #2758): the standing changes of a faced dilemma's random selections (Klag, Neral,
// Jonathan Archer) and Montgomery Scott's standing prevent. Each is its real row of the card data; every other card is
// invented, but for the dilemmas.
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { dilemmaPreventionOf } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const KLAG = 'Klag Second Officer';
const NERAL = 'Neral Seasoned Politician';
const ARCHER = 'Jonathan Archer Novice Mediator';
const SCOTT = 'Montgomery Scott Relic';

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
const person = (id: string, skills = 'Physics', extra: Partial<CardInstance> = {}): CardInstance => ({
  ...card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills, affiliation: 'Federation', species: 'Human' }),
  ...extra,
});
const real = (id: string, title: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === title);
  if (!row) throw new Error(`no row ${title}`);
  return { id, card: { ...row, count: 1 }, face: 'up', ...extra };
};

// Temptation: "Randomly select three personnel. Each of those personnel that does not have Honor or Treachery is
// stopped." Assassination Attempt: two personnel, each without Treachery killed.
const HONOR_OR_TREACHERY = 'Temptation';
const TREACHERY = 'Assassination Attempt';

function revealed(team: CardInstance[], title: string, { affiliation = '', beneath = 0 } = {}): GameState {
  const top = real('d1', title, { face: 'down' });
  const table: TableState = {
    ...initialTableState,
    segment: 'orders',
    opponent: 'bot',
    missions: initialTableState.missions.map((m, i) =>
      i === 0
        ? {
            ...m,
            mission: card('m0', 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation, skills: 'Physics' }),
            awayTeam: team,
            underMission: Array.from({ length: beneath }, (_, k) => card(`u${k}`, 'dilemma')),
          }
        : m,
    ),
    dilemmaStack: [top],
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
      botStack: ['d1'],
      botRevealed: [],
    },
  };
  const game = initialGameState(table);
  return gameReducer(game, withShuffleOrders(game.table, { type: 'flip', id: 'd1' }));
}
const picksOf = (game: GameState) => game.table.attempt?.revealSnapshot?.picks?.map((p) => [...p].sort());

it.each([KLAG, NERAL, ARCHER, SCOTT])('%s quotes his clause', (title) => {
  const text = cardData.find((r) => r.originalName === title)!.gametext;
  expect(cardDefinitionOf(title)!.abilities.map((a) => a.clause.toLowerCase())).toEqual([text.trim()]);
});

describe('Klag Second Officer', () => {
  it('leaves himself and each Honor personnel out of the random selection of a dilemma that requires Honor', () => {
    const game = revealed([real('klag', KLAG), person('h', 'Honor'), person('a'), person('b')], HONOR_OR_TREACHERY);
    expect(picksOf(game)).toEqual([['a', 'b']]);
    const resolve = botResolveOf(game.table);
    expect(resolve.resolvable && resolve.preview).toContain('stops 2');
  });

  it('changes nothing for a dilemma that requires neither, nor while he is stopped', () => {
    expect(picksOf(revealed([real('klag', KLAG), person('h', 'Honor')], TREACHERY))).toEqual([['h', 'klag']]);
    const stopped = revealed([real('klag', KLAG, { stopped: true }), person('h', 'Honor'), person('a')], HONOR_OR_TREACHERY);
    expect(picksOf(stopped)).toEqual([['a', 'h']]);
  });

  it('leaves nobody selected when everyone eligible is excluded', () => {
    const game = revealed([real('klag', KLAG), person('h', 'Honor')], HONOR_OR_TREACHERY);
    expect(picksOf(game)).toEqual([[]]);
    expect(botResolveOf(game.table).resolvable).toBe(true);
  });
});

describe('Neral Seasoned Politician', () => {
  it('leaves himself and each Treachery personnel out for a dilemma that requires Treachery, and not Honor alone', () => {
    const team = [real('neral', NERAL), person('t', 'Treachery'), person('h', 'Honor'), person('a')];
    expect(picksOf(revealed(team, TREACHERY))).toEqual([['a', 'h']]);
  });

  it('changes nothing for a dilemma that requires neither', () => {
    // Racial Tension: "Randomly select two personnel. Unless they are the same species, both are stopped."
    const team = [real('neral', NERAL), person('t', 'Treachery')];
    expect(picksOf(revealed(team, 'Racial Tension'))).toEqual([['neral', 't']]);
  });
});

describe('Jonathan Archer Novice Mediator', () => {
  const team = () => [real('archer', ARCHER), ...['a', 'b', 'c'].map((id) => person(id))];
  const pending = (game: GameState) => {
    const resolve = botResolveOf(game.table);
    return resolve.resolvable && !!resolve.pending;
  };

  it("makes the random selection the player's at an [SF] mission with a dilemma beneath it", () => {
    const game = revealed(team(), HONOR_OR_TREACHERY, { affiliation: '[SF]', beneath: 1 });
    expect(picksOf(game)).toBeUndefined();
    expect(pending(game)).toBe(true);
    const chosen = botResolveOf(game.table, undefined, ['archer', 'a', 'b']);
    // He has Honor, so the two others are stopped.
    expect(chosen.resolvable && chosen.preview).toContain('Stops a, b');
  });

  it.each([
    ['no dilemma beneath it', { affiliation: '[SF]', beneath: 0 }],
    ['another mission', { affiliation: '[Fed]', beneath: 1 }],
  ])('keeps the roll with %s', (_, at) => {
    const game = revealed(team(), HONOR_OR_TREACHERY, at);
    expect(picksOf(game)?.[0]).toHaveLength(3);
    expect(pending(game)).toBe(false);
  });
});

describe('Montgomery Scott Relic', () => {
  // Security Lockout: "Randomly select three personnel. Each of those personnel that does not have Programming or Security is
  // stopped." Close Call: "Unless you have 2 Diplomacy and Security or 2 Programming and Transporters, …"
  const PROGRAMMING = 'Security Lockout';
  const scott = (extra: Partial<CardInstance> = {}) => real('scott', SCOTT, extra);
  const kit = () => card('kit', 'equipment');

  it.each([PROGRAMMING, 'Close Call'])('prevents and overcomes %s while he is equipped', (title) => {
    const game = revealed([scott(), person('a'), kit()], title);
    expect(dilemmaPreventionOf(game)).toBe(SCOTT);
  });

  it('prevents nothing with no equipment, of another dilemma, or while he is stopped', () => {
    expect(dilemmaPreventionOf(revealed([scott(), person('a')], PROGRAMMING))).toBeNull();
    expect(dilemmaPreventionOf(revealed([scott(), person('a'), kit()], HONOR_OR_TREACHERY))).toBeNull();
    expect(dilemmaPreventionOf(revealed([scott({ stopped: true }), person('a'), kit()], PROGRAMMING))).toBeNull();
  });
});
