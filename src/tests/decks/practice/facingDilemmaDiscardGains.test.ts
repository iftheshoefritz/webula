// Issue #2914 (part 6a-1 of #2806, of #2765): three personnel that, "When this personnel is facing a dilemma", discard
// a card from hand to gain a skill, or all of another personnel. Each is an attempt ability of the card itself
// (`source: 'self'`), offered at the moments of the facing as Security Drills is (Execute Orders › Facing Dilemmas,
// p. 11). The discard is the cost, what comes before "to": "Each action that requires a cost will use the word "to"
// … The cost is what is written before the word "to"" (Glossary › actions, p. 15).
//
// Elim Garak Crafty Underling (13R053): "When this personnel is facing a dilemma, you may discard an [AU] card from hand
// to make him gain a skill of your choice until the end of that mission attempt."
//
// Martok Welcome Presence (33V044): "When this personnel is facing a dilemma, you may discard an interrupt from hand to
// make him gain all skills and attributes on a [DS9] personnel in your discard pile until the end of that dilemma. You
// may do this only once each turn."
//
// John Harriman Captain of the Enterprise (24V031): "When this personnel is facing a dilemma, if your staffed ship is at
// this mission, you may discard a random card from hand to make him gain a skill from a [TOS] personnel aboard that ship
// until the end of that mission attempt."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, gainOptionsOfOffer } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { findInstanceAnywhere, type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf, timedSkillsOf } from '../../../lib/modifiers';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const GARAK = 'Elim Garak Crafty Underling';
const MARTOK = 'Martok Welcome Presence';
const HARRIMAN = 'John Harriman Captain of the Enterprise';

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System, a space mission) with the cards of a test: `crew`
// at the end of the attempting crew, `hand` at the end of the hand and `discard` in the discard pile.
const deal = (cards: { crew?: string[]; hand?: string[]; discard?: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
    ...(cards.discard ? { discard: rowsOf(...cards.discard) } : {}),
  });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const inPlay = (s: GameState, name: string) => {
  const ship = s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
  return find(ship.crew ?? [], name);
};
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const attribute = (s: GameState, id: string) =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), 'strength');
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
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

describe('the rows (#2914)', () => {
  it.each([GARAK, MARTOK, HARRIMAN])('%s quotes its game text, a "When" of its own while facing a dilemma', (title) => {
    const row = ATTEMPT_ABILITIES.find((a) => a.title === title)!;
    expect(gametextOf(title)).toContain(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', steps: [{ kind: 'gain', target: 'self' }] });
    expect(row.source).toBeUndefined();
    expect(attemptAbilityRowValid(row)).toBe(true);
    const ability = cardDefinitionOf(title)!.abilities.find((a) => a.clause === row.text)!;
    expect(ability.opens).toEqual({ when: 'dilemma.action' });
  });

  it('limits Martok to once each turn', () => {
    expect(ATTEMPT_ABILITIES.find((a) => a.title === MARTOK)!.limit).toEqual(ONCE_EACH_TURN);
  });
});

describe('Elim Garak Crafty Underling (#2914)', () => {
  const s = deal({ crew: [GARAK], hand: ['Defiant Mirror Warship'] });
  const garak = inPlay(s, GARAK).id;
  const au = find(s.table.hand, 'Defiant Mirror Warship').id;
  const index = ATTEMPT_ABILITIES.filter((a) => a.title === GARAK)[0].index;

  it('is offered to himself, and not with no [AU] card in hand', () => {
    expect(offersOf(s, GARAK).map((o) => o.targetId)).toEqual([garak]);
    expect(offersOf(deal({ crew: [GARAK] }), GARAK)).toEqual([]);
  });

  it("discards the [AU] card, and he gains the skill of the player's choice until the end of the attempt", () => {
    const offer = offersOf(s, GARAK)[0];
    expect(gainOptionsOfOffer(s.table, offer)).toContain('Medical');
    const used = run(s, { type: 'useAttemptAbility', id: garak, index, targetId: garak, ids: [au], gains: ['Medical'] });
    expect(used.table.discard.map((c) => c.id)).toContain(au);
    expect(skillsGained(used, garak)).toEqual(['Medical']);
    expect(used.table.attempt?.timed?.[0].untilDilemma).toBeUndefined();
    // The dilemma's end does not end it: it lasts the attempt.
    expect(skillsGained(resolve(used), garak)).toEqual(['Medical']);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });
});

describe('Martok Welcome Presence (#2914)', () => {
  const s = deal({ crew: [MARTOK], hand: ['Alternate Identity'], discard: ['Odo Curzon Odo'] });
  const martok = inPlay(s, MARTOK).id;
  const interrupt = find(s.table.hand, 'Alternate Identity').id;
  const odo = find(s.table.discard, 'Odo Curzon Odo').id;
  const index = ATTEMPT_ABILITIES.filter((a) => a.title === MARTOK)[0].index;

  it('is offered to himself, and not with no interrupt in hand or no [DS9] personnel in the discard pile', () => {
    expect(offersOf(s, MARTOK).map((o) => o.targetId)).toEqual([martok]);
    expect(offersOf(deal({ crew: [MARTOK], discard: ['Odo Curzon Odo'] }), MARTOK)).toEqual([]);
    expect(offersOf(deal({ crew: [MARTOK], hand: ['Alternate Identity'] }), MARTOK)).toEqual([]);
  });

  it('discards the interrupt, and he gains all skills and attributes of the [DS9] personnel until the end of that dilemma', () => {
    const before = attribute(s, martok);
    const used = run(s, { type: 'useAttemptAbility', id: martok, index, targetId: martok, ids: [interrupt], gains: [odo] });
    expect(used.table.discard.map((c) => c.id)).toContain(interrupt);
    expect(attribute(used, martok)).toBe(before + 6);
    expect(skillsGained(used, martok)).toEqual(['Anthropology', 'Diplomacy', 'Law', 'Law', 'Security']);
    expect(used.table.attempt?.timed?.[0].untilDilemma).toBe(s.table.dilemmaStack[0].id);
    // Once each turn: no second offer.
    expect(offersOf(used, MARTOK)).toEqual([]);
    expect(attribute(resolve(used), martok)).toBe(before);
  });
});

describe('John Harriman Captain of the Enterprise (#2914)', () => {
  const s = deal({ crew: [HARRIMAN, 'Saavik Protegee'], hand: ['Alternate Identity'] });
  const harriman = inPlay(s, HARRIMAN).id;
  const index = ATTEMPT_ABILITIES.filter((a) => a.title === HARRIMAN)[0].index;

  it('is offered to himself while a [TOS] personnel is aboard the staffed ship at the mission, and not without one', () => {
    expect(offersOf(s, HARRIMAN).map((o) => o.targetId)).toEqual([harriman]);
    expect(offersOf(deal({ crew: [HARRIMAN], hand: ['Alternate Identity'] }), HARRIMAN)).toEqual([]);
    // A random discard needs a card in hand.
    expect(offersOf({ ...s, table: { ...s.table, hand: [] } }, HARRIMAN)).toEqual([]);
  });

  it('offers the skills of the [TOS] personnel aboard, discards a random card, and he gains one until the end of the attempt', () => {
    const options = gainOptionsOfOffer(s.table, offersOf(s, HARRIMAN)[0]);
    expect(options).toEqual(['Law', 'Leadership', 'Navigation', 'Officer']);
    const skill = 'Navigation';
    const action = withShuffleOrders(
      s.table,
      { type: 'useAttemptAbility', id: harriman, index, targetId: harriman, gains: [skill] },
      s.log,
    );
    const used = run(s, action);
    expect(used.table.hand.length).toBe(s.table.hand.length - 1);
    expect(skillsGained(used, harriman)).toEqual([skill]);
    expect(skillsGained(resolve(used), harriman)).toEqual([skill]);
  });
});
