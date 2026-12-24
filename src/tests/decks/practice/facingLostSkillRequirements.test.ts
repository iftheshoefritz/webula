// Issue #2977 (12a-2 of #2816, of #2771): three "While this personnel is facing a dilemma" actions, each with a part of
// the engine of its own: a requirement replace with a condition of the game's completions (Charles Tucker III Chief
// Engineer). `?fixture=bot-drills` faces Bynars' Password, "2 Engineer or 2 Programming".
//
// Charles Tucker III Chief Engineer (10R103): "While this personnel is facing a dilemma and the first mission you
// completed this game was a space mission, you may stop this personnel to replace all levels of any one skill in that
// dilemma's requirements with 2 Engineer. You may do this only once each turn."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, requirementSkillOptionsOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TUCKER = 'Charles Tucker III Chief Engineer';

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// The slot of the first mission of the type `type` ("S" or "P") on the table.
const slotOf = (table: TableState, type: string) =>
  table.missions.findIndex((m) => String(m.mission?.card?.mission ?? '').toUpperCase() === type);

// `?fixture=bot-drills` with `crew` at the end of the attempting crew, only `hand` in the hand, and the missions of
// `completions` completed this game, in order.
const deal = (crew: string[], options: { hand?: string[]; completions?: ('S' | 'P')[] } = {}): GameState => {
  const { hand = [], completions = [] } = options;
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    crew: rowsOf(...crew),
    ...(hand.length ? { hand: rowsOf(...hand) } : {}),
  });
  const dealt: TableState = { ...table, hand: table.hand.filter((c) => hand.includes(c.card!.originalName!)) };
  return initialGameState(completions.length ? { ...dealt, completions: completions.map((t) => slotOf(dealt, t)) } : dealt);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) =>
  s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!.crew ?? [];
const inPlay = (s: GameState, name: string) => find(crewOf(s), name);
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;

describe.each([TUCKER])('the row of %s (#2977)', (title) => {
  it('quotes its game text', () => {
    const row = rowOf(title);
    expect(gametextOf(title)).toContain(row.text.toLowerCase());
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf(title)!.abilities.some((a) => a.clause === row.text)).toBe(true);
    expect(row.window).toBe('facingDilemma');
  });
});

describe('Charles Tucker III Chief Engineer (#2977)', () => {
  const s = deal([TUCKER], { completions: ['S', 'P'] });
  const tucker = inPlay(s, TUCKER).id;
  const use = (g: GameState, skill: string) =>
    run(g, { type: 'useAttemptAbility', id: tucker, index: rowOf(TUCKER).index, targetId: tucker, requirementSkill: skill });

  it('is his own row, once each turn', () => {
    expect(rowOf(TUCKER)).toMatchObject({ limit: ONCE_EACH_TURN });
    expect(rowOf(TUCKER).source).toBeUndefined();
  });

  it('is offered only when the first mission completed this game was a space mission', () => {
    expect(slotOf(s.table, 'S')).toBeGreaterThanOrEqual(0);
    expect(slotOf(s.table, 'P')).toBeGreaterThanOrEqual(0);
    expect(offersOf(s, TUCKER).map((o) => o.targetId)).toEqual([tucker]);
    expect(offersOf(deal([TUCKER]), TUCKER)).toEqual([]);
    expect(offersOf(deal([TUCKER], { completions: ['P', 'S'] }), TUCKER)).toEqual([]);
  });

  it("stops him and replaces a skill of the dilemma's requirements with 2 Engineer until the end of the dilemma", () => {
    expect(requirementSkillOptionsOf(s.table)).toEqual(['Engineer', 'Programming']);
    // A skill the requirements do not name is refused.
    expect(use(s, 'Medical')).toBe(s);
    const used = use(s, 'Programming');
    expect(inPlay(used, TUCKER).stopped).toBe(true);
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt?.timed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          targetId: top.id,
          untilDilemma: top.id,
          requirement: { skill: 'Programming', with: 'Engineer', level: 2 },
        }),
      ]),
    );
    expect(requirementSkillOptionsOf(used.table)).toEqual(['Engineer']);
    expect(gameLogText(used.log)).toContain('replaced Programming');
    // Once each turn, and he is stopped.
    expect(offersOf(used, TUCKER)).toEqual([]);
    expect(use(used, 'Engineer')).toBe(used);
  });
});
