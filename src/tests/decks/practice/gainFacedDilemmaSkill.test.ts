// Issue #2983 (11b-1 of #2789, of #2770): three personnel who gain a skill the dilemma they face requires, each with
// another cost and another length. "While this personnel is facing a dilemma" is `facingDilemma`, offered at the
// moments of the facing (Glossary › attempting missions, 3.h, p. 17); the cost is what comes before "to" (Glossary ›
// actions, p. 15). The skill is one the faced dilemma's requirements name (`skillRequiredByFacedDilemma`); `?fixture=
// bot-drills` faces Bynars' Password, "2 Engineer or 2 Programming".
//
// Noah Lessing Driven Officer (20V028): "While this personnel is facing a dilemma, you may lose 5 points to have him
// gain a skill required by that dilemma until the end of that dilemma. You may do this only once each turn."
//
// Silik Chameleon (8R088): "While this personnel is facing a dilemma, you may discard a random card from hand to make
// him gain a skill that is required by that dilemma until the end of this turn. You may do this only once each turn."
//
// Jadzia Dax Exhilarated Explorer (66V018): "While this personnel is facing a dilemma at a [GQ] mission, you may discard
// a card from hand to make her gain a skill required by that dilemma until the end of this mission attempt. You may do
// this only once each turn."
import { act, renderHook } from '@testing-library/react';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, gainOptionsOfOffer } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { type CardInstance, type TableAction, type TableState } from '../../../app/decks/practice/tableReducer';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { timedSkillsOf } from '../../../lib/modifiers';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const NOAH = 'Noah Lessing Driven Officer';
const SILIK = 'Silik Chameleon';
const JADZIA = 'Jadzia Dax Exhilarated Explorer';
const EVENT = 'Martial Law';
const INTERRUPT = 'Alternate Identity';

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// The attempted mission, Bilana System, moved to the Gamma Quadrant for Jadzia Dax.
const inGamma = (table: TableState): TableState => ({
  ...table,
  missions: table.missions.map((m, i) =>
    i === table.attempt!.missionIndex && m.mission ? { ...m, mission: { ...m.mission, card: { ...m.mission.card!, quadrant: 'g' } } } : m,
  ),
});
// `?fixture=bot-drills` with `crew` at the end of the attempting crew and only `hand` in the hand.
const deal = (crew: string, hand: string[] = [], options: { gamma?: boolean; score?: number } = {}): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    crew: rowsOf(crew),
    ...(hand.length ? { hand: rowsOf(...hand) } : {}),
  });
  const dealt = { ...table, hand: table.hand.filter((c) => hand.includes(c.card!.originalName!)), score: options.score ?? 10 };
  return initialGameState(options.gamma ? inGamma(dealt) : dealt);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const inPlay = (s: GameState, name: string) => {
  const ship = s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
  return find(ship.crew ?? [], name);
};
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
// The faced dilemma with requirements that name no skill.
const noSkillRequired = (s: GameState): GameState => ({
  ...s,
  table: {
    ...s.table,
    dilemmaStack: s.table.dilemmaStack.map((d, i) =>
      i === 0 ? { ...d, card: { ...d.card!, requirements: 'Cunning>30', gametext: 'Cunning>30' } } : d,
    ),
  },
});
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
const endTurn = (s: GameState): GameState => {
  let end = run(s, { type: 'endAttempt' });
  for (let i = 0; i < 8 && end.table.turn === s.table.turn; i++) end = run(end, { type: 'advanceSegment' });
  return end;
};

describe('the rows (#2983)', () => {
  it.each([NOAH, SILIK, JADZIA])('%s quotes its game text', (title) => {
    const row = rowOf(title);
    expect(gametextOf(title)).toContain(row.text.toLowerCase());
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf(title)!.abilities.some((a) => a.clause === row.text)).toBe(true);
    expect(row).toMatchObject({ window: 'facingDilemma', limit: ONCE_EACH_TURN });
    expect(row.steps).toEqual([expect.objectContaining({ kind: 'gain', target: 'self', of: { kind: 'skillRequiredByFacedDilemma' } })]);
  });

  it('last as their text says', () => {
    expect(rowOf(NOAH).steps[0]).toMatchObject({ until: 'dilemma' });
    expect(rowOf(SILIK).steps[0]).toMatchObject({ until: 'turn' });
    expect(rowOf(JADZIA).steps[0]).toMatchObject({ until: 'attempt' });
    expect(rowOf(JADZIA).mission).toEqual({ quadrant: 'g' });
  });
});

describe('Noah Lessing Driven Officer (#2983)', () => {
  const s = deal(NOAH);
  const noah = inPlay(s, NOAH).id;
  const use = (g: GameState, skill: string) =>
    run(g, { type: 'useAttemptAbility', id: noah, index: rowOf(NOAH).index, targetId: noah, gains: [skill] });

  it('offers the skills the dilemma requires, and nothing when it requires none or with no points', () => {
    const [offer] = offersOf(s, NOAH);
    expect(offer.targetId).toBe(noah);
    expect(gainOptionsOfOffer(s.table, offer, 0)).toEqual(['Engineer', 'Programming']);
    expect(offersOf(noSkillRequired(s), NOAH)).toEqual([]);
    expect(offersOf(deal(NOAH, [], { score: 0 }), NOAH)).toEqual([]);
    // A skill the dilemma does not require is refused.
    expect(use(s, 'Medical')).toBe(s);
  });

  it('loses 5 points, and he gains the skill until the end of the dilemma, once each turn', () => {
    const used = use(s, 'Programming');
    expect(used.table.score).toBe(s.table.score - 5);
    expect(skillsGained(used, noah)).toEqual(['Programming']);
    expect(offersOf(used, NOAH)).toEqual([]);
    expect(use(used, 'Engineer')).toBe(used);
    expect(skillsGained(resolve(used), noah)).toEqual([]);
  });
});

describe('Silik Chameleon (#2983)', () => {
  const s = deal(SILIK, [EVENT, INTERRUPT]);
  const silik = inPlay(s, SILIK).id;
  const use: GameAction = { type: 'useAttemptAbility', id: silik, index: rowOf(SILIK).index, targetId: silik, gains: ['Engineer'] };

  it('is offered with a card in hand, and not with none', () => {
    expect(offersOf(s, SILIK).map((o) => o.targetId)).toEqual([silik]);
    expect(offersOf(deal(SILIK), SILIK)).toEqual([]);
  });

  it('discards a random card of the hand, and he gains the skill until the end of the turn, once each turn', () => {
    const rolled = withShuffleOrders(s.table, use, s.log) as Extract<GameAction, { type: 'useAttemptAbility' }>;
    expect(rolled.picks).toHaveLength(1);
    const [[discarded]] = rolled.picks!;
    const used = run(s, rolled);
    expect(used.table.discard.map((c) => c.id)).toContain(discarded);
    expect(used.table.hand).toHaveLength(1);
    expect(skillsGained(used, silik)).toEqual(['Engineer']);
    expect(offersOf(used, SILIK)).toEqual([]);
    // It outlasts the dilemma and the attempt, and ends with the turn.
    expect(skillsGained(resolve(used), silik)).toEqual(['Engineer']);
    expect(skillsGained(run(used, { type: 'endAttempt' }), silik)).toEqual(['Engineer']);
    expect(skillsGained(endTurn(used), silik)).toEqual([]);
  });
});

describe('Jadzia Dax Exhilarated Explorer (#2983)', () => {
  const s = deal(JADZIA, [EVENT, INTERRUPT], { gamma: true });
  const jadzia = inPlay(s, JADZIA).id;
  const event = find(s.table.hand, EVENT).id;
  const use = (g: GameState) =>
    run(g, { type: 'useAttemptAbility', id: jadzia, index: rowOf(JADZIA).index, targetId: jadzia, ids: [event], gains: ['Engineer'] });

  it('is offered only at a [GQ] mission', () => {
    expect(offersOf(s, JADZIA).map((o) => o.targetId)).toEqual([jadzia]);
    expect(offersOf(deal(JADZIA, [EVENT]), JADZIA)).toEqual([]);
    expect(offersOf(deal(JADZIA, [], { gamma: true }), JADZIA)).toEqual([]);
  });

  it('discards the card, and she gains the skill until the end of the attempt, once each turn', () => {
    const used = use(s);
    expect(used.table.discard.map((c) => c.id)).toContain(event);
    expect(skillsGained(used, jadzia)).toEqual(['Engineer']);
    expect(offersOf(used, JADZIA)).toEqual([]);
    expect(skillsGained(resolve(used), jadzia)).toEqual(['Engineer']);
    expect(skillsGained(run(used, { type: 'endAttempt' }), jadzia)).toEqual([]);
  });

  it('her button asks for the skill, then the card of the cost, and the pick pays the use', () => {
    let game = s;
    const dispatch = jest.fn((action: GameAction) => {
      game = gameReducer(game, action);
    });
    const view = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
    const offer = view.result.current.abilityOffers.find((o) => o.name.startsWith(JADZIA))!;
    act(() => view.result.current.takeStripAbility(offer));
    const skill = view.result.current.abilityCostStep;
    if (skill?.step !== 'chooseSkill') throw new Error('no skill pick');
    expect(skill.skills).toEqual(['Engineer', 'Programming']);
    act(() => skill.onChoose('Programming'));
    expect(dispatch).not.toHaveBeenCalled();
    const cost = view.result.current.abilityCostStep;
    if (cost?.step !== 'orderCost') throw new Error('no cost pick');
    expect(cost.cards.map((c) => c.card!.originalName)).toEqual([EVENT, INTERRUPT]);
    act(() => cost.onPay([event]));
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(game.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed' });
    expect(game.table.discard.map((c) => c.id)).toContain(event);
    expect(skillsGained(game, jadzia)).toEqual(['Programming']);
  });
});
