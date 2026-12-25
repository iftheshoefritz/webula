// Issue #2977 (12a-2 of #2816, of #2771): three "While this personnel is facing a dilemma" actions, each with a part of
// the engine of its own: a requirement replace with a condition of the game's completions (Charles Tucker III Chief
// Engineer), a level of a skill subtracted from the requirements (Azeni Meressa Resistance Spy), and a lost level of a
// skill of his own (Cal Hudson Nostalgic Rebel). `?fixture=bot-drills` faces Bynars'
// Password, "2 Engineer or 2 Programming".
//
// Azeni Meressa Resistance Spy (26V027): "While this personnel is facing a dilemma that requires two or more levels of a
// skill, you may lose 5 points to subtract one level of that skill from that dilemma's requirements."
//
// Cal Hudson Nostalgic Rebel (44V008): "While this personnel is facing a dilemma, you may discard a card from hand to
// make him lose a skill until the end of that dilemma. You may do this only once each dilemma."
//
// Charles Tucker III Chief Engineer (10R103): "While this personnel is facing a dilemma and the first mission you
// completed this game was a space mission, you may stop this personnel to replace all levels of any one skill in that
// dilemma's requirements with 2 Engineer. You may do this only once each turn."
import { act, renderHook } from '@testing-library/react';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import {
  facingDilemmaOffersOf,
  gainOptionsOfOffer,
  requirementSkillLevelsOf,
  requirementSkillOptionsOf,
} from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { skillLevelsOnTableOf } from '../../../app/decks/practice/orders';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { type CardInstance, type TableAction, type TableState } from '../../../app/decks/practice/tableReducer';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { ONCE_EACH_TURN, ONCE_PER_DILEMMA } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TUCKER = 'Charles Tucker III Chief Engineer';
const AZENI = 'Azeni Meressa Resistance Spy';
const HUDSON = 'Cal Hudson Nostalgic Rebel'; // Diplomacy Law Navigation Officer Treachery
const EVENT = 'Martial Law';
const INTERRUPT = 'Alternate Identity';

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// The slot of the first mission of the type `type` ("S" or "P") on the table.
const slotOf = (table: TableState, type: string) =>
  table.missions.findIndex((m) => String(m.mission?.card?.mission ?? '').toUpperCase() === type);

// `?fixture=bot-drills` with `crew` at the end of the attempting crew, only `hand` in the hand, and the missions of
// `completions` completed this game, in order.
const deal = (crew: string[], options: { hand?: string[]; completions?: ('S' | 'P')[]; score?: number } = {}): GameState => {
  const { hand = [], completions = [], score = 10 } = options;
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    crew: rowsOf(...crew),
    ...(hand.length ? { hand: rowsOf(...hand) } : {}),
  });
  const dealt: TableState = { ...table, score, hand: table.hand.filter((c) => hand.includes(c.card!.originalName!)) };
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
const resolve = (s: GameState): GameState => {
  const r = botResolveOf(s.table);
  if (!r.resolvable) throw new Error('not resolvable');
  const action: TableAction = {
    type: 'resolveDilemma',
    dilemmaId: s.table.dilemmaStack[0].id,
    dilemma: "Bynars' Password",
    changes: r.changes,
    notes: r.notes,
    ...(r.move ? { move: r.move } : {}),
  };
  return run(s, action);
};

describe.each([TUCKER, AZENI, HUDSON])('the row of %s (#2977)', (title) => {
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

describe('Azeni Meressa Resistance Spy (#2977)', () => {
  const s = deal([AZENI]);
  const azeni = inPlay(s, AZENI).id;
  const use = (g: GameState, skill: string) => {
    const id = inPlay(g, AZENI).id;
    return run(g, { type: 'useAttemptAbility', id, index: rowOf(AZENI).index, targetId: id, requirementSkill: skill });
  };
  const preview = (g: GameState) => {
    const r = botResolveOf(g.table);
    return r.resolvable ? r.preview : `no Resolve: ${r.reason}`;
  };

  it('is offered while the requirements name a skill at two levels, and the score is above 0', () => {
    expect(Object.fromEntries(requirementSkillLevelsOf(s.table))).toEqual({ Engineer: 2, Programming: 2 });
    expect(offersOf(s, AZENI).map((o) => o.targetId)).toEqual([azeni]);
    expect(offersOf(deal([AZENI], { score: 0 }), AZENI)).toEqual([]);
  });

  it('loses 5 points and subtracts one level of the skill until the end of the dilemma, so one level meets it', () => {
    // No personnel of the crew has 2 Engineer or 2 Programming; Seven of Nine has Engineer.
    expect(preview(s)).not.toBe('No effect');
    // A skill not named at two levels is refused.
    expect(use(s, 'Medical')).toBe(s);
    const used = use(s, 'Engineer');
    expect(used.table.score).toBe(5);
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt?.timed).toEqual(
      expect.arrayContaining([expect.objectContaining({ targetId: top.id, untilDilemma: top.id, requirement: { subtract: 'Engineer' } })]),
    );
    expect(Object.fromEntries(requirementSkillLevelsOf(used.table))).toEqual({ Engineer: 1, Programming: 2 });
    expect(requirementSkillOptionsOf(used.table)).toEqual(['Engineer', 'Programming']);
    expect(gameLogText(used.log)).toContain("subtracted one level of Engineer from the requirements of Bynars' Password");
    expect(preview(used)).toBe('No effect');
  });

  it('may take a further level only while two are left', () => {
    const once = use(s, 'Engineer');
    // Engineer is at one level now: only Programming may lose one more.
    expect(use(once, 'Engineer')).toBe(once);
    const twice = use(once, 'Programming');
    expect(Object.fromEntries(requirementSkillLevelsOf(twice.table))).toEqual({ Engineer: 1, Programming: 1 });
    expect(twice.table.score).toBe(0);
    expect(offersOf(deal([AZENI], { score: 20 }), AZENI)).toHaveLength(1);
    const rich = deal([AZENI], { score: 20 });
    expect(offersOf(use(use(rich, 'Engineer'), 'Programming'), AZENI)).toEqual([]);
  });

  it('counts the levels of each branch by itself after a replace', () => {
    // Each branch of "2 Engineer or 2 Programming" asks for 2 Programming once Engineer is replaced with 2 Programming.
    const faced = s.table.dilemmaStack[0].id;
    const requirement = { skill: 'Engineer', with: 'Programming', level: 2 };
    const timed = [{ title: 'Test', sourceId: azeni, targetId: faced, untilDilemma: faced, changes: {}, requirement }];
    const replaced: GameState = { ...s, table: { ...s.table, attempt: { ...s.table.attempt!, timed } } };
    expect(Object.fromEntries(requirementSkillLevelsOf(replaced.table))).toEqual({ Programming: 2 });
    const used = use(replaced, 'Programming');
    expect(Object.fromEntries(requirementSkillLevelsOf(used.table))).toEqual({ Programming: 1 });
    expect(offersOf(used, AZENI)).toEqual([]);
  });

  it("the dilemma's chip offers one pick per skill named at two levels", () => {
    let game = s;
    const dispatch = jest.fn((action: GameAction) => {
      game = gameReducer(game, action);
    });
    const view = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
    const picks = view.result.current.facingAbilities.find((a) => a.name.startsWith(AZENI))!.picks;
    expect(picks.map((p) => p.text)).toEqual(['Subtract one level of Engineer', 'Subtract one level of Programming']);
    act(() => picks[0].onPick());
    expect(game.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed' });
    expect(Object.fromEntries(requirementSkillLevelsOf(game.table))).toEqual({ Engineer: 1, Programming: 2 });
  });
});

describe('Cal Hudson Nostalgic Rebel (#2977)', () => {
  const s = deal([HUDSON], { hand: [EVENT, INTERRUPT] });
  const hudson = inPlay(s, HUDSON).id;
  const [first, second] = s.table.hand.map((c) => c.id);
  const use = (g: GameState, skill: string, ids = [first]) =>
    run(g, { type: 'useAttemptAbility', id: hudson, index: rowOf(HUDSON).index, targetId: hudson, ids, gains: [skill] });
  const skills = (g: GameState) => skillLevelsOnTableOf(g.table, hudson);
  // A timed change that gave him `more` levels of skills until the end of the turn.
  const gaining = (g: GameState, more: string[]): GameState => ({
    ...g,
    table: {
      ...g.table,
      turnTimed: [...(g.table.turnTimed ?? []), { title: 'Test', sourceId: hudson, targetId: hudson, changes: {}, skills: more }],
    },
  });

  it('is his own row, once each dilemma, offering the skills he has', () => {
    expect(rowOf(HUDSON)).toMatchObject({ limit: ONCE_PER_DILEMMA });
    const offers = offersOf(s, HUDSON);
    expect(offers.map((o) => o.targetId)).toEqual([hudson]);
    expect(gainOptionsOfOffer(s.table, offers[0])).toEqual(
      expect.arrayContaining(['Diplomacy', 'Law', 'Navigation', 'Officer', 'Treachery']),
    );
    // With no card in hand, none.
    expect(offersOf(deal([HUDSON]), HUDSON)).toEqual([]);
  });

  it('discards a card and he loses the skill until the end of the dilemma, once each dilemma', () => {
    const used = use(s, 'Treachery');
    expect(used.table.discard.map((c) => c.id)).toContain(first);
    expect(skills(used)).not.toContain('Treachery');
    expect(skills(used)).toEqual(expect.arrayContaining(['Diplomacy', 'Law', 'Navigation', 'Officer']));
    expect(gameLogText(used.log)).toContain('Treachery');
    expect(offersOf(used, HUDSON)).toEqual([]);
    expect(use(used, 'Law', [second])).toBe(used);
    expect(skills(resolve(used))).toEqual(skills(s));
  });

  it('loses one level of a skill he has at two levels', () => {
    const two = gaining(s, ['Diplomacy']);
    expect(skills(two).filter((k) => k === 'Diplomacy')).toHaveLength(2);
    expect(skills(use(two, 'Diplomacy')).filter((k) => k === 'Diplomacy')).toEqual(['Diplomacy']);
  });
});
