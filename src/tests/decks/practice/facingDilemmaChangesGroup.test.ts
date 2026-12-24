// Issue #2969 (batch 10a-2 of #2842, of #2758): three personnel whose own "While this personnel is facing a dilemma"
// action changes him or each personnel present it names. The window is the facing of 2. Execute Orders › Facing
// Dilemmas (Glossary › attempting missions, 3.h, p. 17); the cost is what comes before "to" (Glossary › actions, p. 15).
//
// Kravin (58V036): "While this personnel is facing a dilemma, you may discard a card from hand to make him attributes +1
// until the end of that dilemma. You may do this only once each turn."
//
// Orta Resistance Leader (23V036): "While this personnel is facing a dilemma, you may lose 5 points to make each Bajoran
// Resistance personnel present attributes +1 until the end of this turn. You may do this only once each turn."
//
// Revised Neelix Hedgehog Ops Officer (13U076): "While this personnel is facing a dilemma, you may discard a card titled
// {Neelix} or Revised Neelix from hand to make each of your Treachery personnel present attributes +1 until the end of
// this dilemma."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { findInstanceAnywhere, type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf } from '../../../lib/modifiers';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const KRAVIN = 'Kravin';
const ORTA = 'Orta Resistance Leader';
const NEELIX = 'Revised Neelix Hedgehog Ops Officer';
// A Bajoran Resistance personnel with no Treachery, a Treachery personnel with no keyword, and a personnel with neither.
const RESISTANCE = 'Kulan Militia Soldier';
const TREACHERY = 'Shankar Maquis Soldier';
const NEITHER = 'Annexation Drone';
const NEELIX_CARD = 'Neelix Morale Officer';
const OTHER_CARD = 'Martial Law';

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System, a space mission) with the cards of a test: `crew`
// at the end of the attempting crew and `hand` at the end of the hand.
const deal = (cards: { crew: string[]; hand?: string[]; score?: number }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    crew: rowsOf(...cards.crew),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
  });
  const s = initialGameState(table);
  return cards.score === undefined ? s : { ...s, table: { ...s.table, score: cards.score } };
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const inPlay = (s: GameState, name: string) => {
  const ship = s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
  return find(ship.crew ?? [], name).id;
};
const facingOffersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const strength = (s: GameState, id: string) =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), 'strength');
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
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
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;

describe('the rows (#2969)', () => {
  it.each([KRAVIN, ORTA, NEELIX])('%s quotes its game text', (title) => {
    const row = rowOf(title);
    expect(gametextOf(title)).toContain(row.text.toLowerCase());
    expect(row.source).toBeUndefined();
    expect(row.window).toBe('facingDilemma');
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf(title)!.abilities.some((a) => a.clause === row.text)).toBe(true);
  });

  it('limit them as their text does', () => {
    expect(rowOf(KRAVIN).limit).toBe(ONCE_EACH_TURN);
    expect(rowOf(ORTA).limit).toBe(ONCE_EACH_TURN);
    expect(rowOf(NEELIX).limit).toBeUndefined();
  });

  it("refuses a personnel's own row that changes each personnel it names and another target", () => {
    const row = rowOf(ORTA);
    expect(attemptAbilityRowValid({ ...row, steps: [...row.steps, { kind: 'modify', target: 'self', changes: {} }] })).toBe(false);
  });
});

describe('Kravin (#2969)', () => {
  const s = deal({ crew: [KRAVIN], hand: [OTHER_CARD, NEELIX_CARD] });
  const kravin = inPlay(s, KRAVIN);
  const index = rowOf(KRAVIN).index;
  const card = find(s.table.hand, OTHER_CARD).id;
  const use = (g: GameState) => run(g, { type: 'useAttemptAbility', id: kravin, index, targetId: kravin, ids: [card] });

  it('is offered while he faces a dilemma, and not with an empty hand', () => {
    expect(facingOffersOf(s, KRAVIN).map((o) => o.targetId)).toEqual([kravin]);
    expect(facingOffersOf({ ...s, table: { ...s.table, hand: [] } }, KRAVIN)).toEqual([]);
    expect(facingOffersOf(resolve(s), KRAVIN)).toEqual([]);
  });

  it('discards the card, and he is attributes +1 until the end of that dilemma, once each turn', () => {
    const before = strength(s, kravin);
    const used = use(s);
    expect(used.table.discard.map((c) => c.id)).toContain(card);
    expect(strength(used, kravin)).toBe(before + 1);
    expect(facingOffersOf(used, KRAVIN)).toEqual([]);
    expect(strength(resolve(used), kravin)).toBe(before);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });
});

describe('Orta Resistance Leader (#2969)', () => {
  const s = deal({ crew: [ORTA, RESISTANCE, NEITHER], score: 10 });
  const orta = inPlay(s, ORTA);
  const resistance = inPlay(s, RESISTANCE);
  const neither = inPlay(s, NEITHER);
  const index = rowOf(ORTA).index;
  const use: GameAction = { type: 'useAttemptAbility', id: orta, index, targetId: orta };

  it('is offered while he faces a dilemma, one offer, and not with no points to lose', () => {
    expect(facingOffersOf(s, ORTA).map((o) => o.targetId)).toEqual([orta]);
    expect(facingOffersOf({ ...s, table: { ...s.table, score: 0 } }, ORTA)).toEqual([]);
  });

  it('loses 5 points, and each Bajoran Resistance personnel present is attributes +1 until the end of the turn, once each turn', () => {
    const before = [orta, resistance, neither].map((id) => strength(s, id));
    const used = run(s, use);
    expect(used.table.score).toBe(5);
    expect([orta, resistance, neither].map((id) => strength(used, id))).toEqual([before[0] + 1, before[1] + 1, before[2]]);
    expect(facingOffersOf(used, ORTA)).toEqual([]);
    // It outlasts the dilemma and the attempt.
    const ended = run(resolve(used), { type: 'endAttempt' });
    expect(strength(ended, resistance)).toBe(before[1] + 1);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });
});

describe('Revised Neelix Hedgehog Ops Officer (#2969)', () => {
  const s = deal({ crew: [NEELIX, TREACHERY, NEITHER], hand: [OTHER_CARD, NEELIX_CARD] });
  const neelix = inPlay(s, NEELIX);
  const treachery = inPlay(s, TREACHERY);
  const neither = inPlay(s, NEITHER);
  const index = rowOf(NEELIX).index;
  const titled = find(s.table.hand, NEELIX_CARD).id;
  const other = find(s.table.hand, OTHER_CARD).id;
  const use = (g: GameState, id: string) => run(g, { type: 'useAttemptAbility', id: neelix, index, targetId: neelix, ids: [id] });

  it('is offered while he faces a dilemma, and not with no card titled Neelix in hand', () => {
    expect(facingOffersOf(s, NEELIX).map((o) => o.targetId)).toEqual([neelix]);
    expect(facingOffersOf(deal({ crew: [NEELIX], hand: [OTHER_CARD] }), NEELIX)).toEqual([]);
    expect(use(s, other)).toBe(s);
  });

  it('discards the Neelix, and each Treachery personnel present is attributes +1 until the end of this dilemma', () => {
    const before = [neelix, treachery, neither].map((id) => strength(s, id));
    const used = use(s, titled);
    expect(used.table.discard.map((c) => c.id)).toContain(titled);
    expect([neelix, treachery, neither].map((id) => strength(used, id))).toEqual([before[0] + 1, before[1] + 1, before[2]]);
    const resolved = resolve(used);
    expect([neelix, treachery].map((id) => strength(resolved, id))).toEqual([before[0], before[1]]);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });
});
