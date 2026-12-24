// Issue #2984 (11b-2 of #2789, of #2770): three "While … facing a dilemma" actions, each with a part of the engine of its
// own: an attribute added to another (Resistance Rifle), an attribute replaced (Razka Karn Scavenger), and a lost level
// of a skill as a cost (Chang Gorkon's Chief of Staff). `?fixture=bot-drills` faces Bynars' Password, "2 Engineer or 2
// Programming".
//
// Resistance Rifle (23V013): "While in combat, each of your Bajoran Resistance personnel present is Strength +1. While
// your Bajoran Resistance personnel present is facing a dilemma, you may add that personnel's Strength to his or her
// Cunning or Integrity until the end of that dilemma. You may do this only once each turn."
//
// Razka Karn Scavenger (4C107): "While this personnel is facing a dilemma, you may discard an event from hand to replace
// his Integrity with the Integrity of a [Baj] personnel in your discard pile until the end of that dilemma."
//
// Chang Gorkon's Chief of Staff (14U090): "While this personnel is facing a dilemma, you may have him lose 2 Treachery
// to make him gain Diplomacy and Law until the end of this turn."
import { act, renderHook } from '@testing-library/react';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, gainOptionsOfOffer } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { skillLevelsOnTableOf } from '../../../app/decks/practice/orders';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf } from '../../../lib/modifiers';
import type { PersonnelQuantity } from '../../../lib/modifiers/model';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const RIFLE = 'Resistance Rifle';
const RAZKA = 'Razka Karn Scavenger';
const BAREIL = "Bareil Antos Opaka's Protector"; // [Baj], Integrity 8
const INTENDANT = 'Kira Nerys The Intendant'; // [Baj], Integrity 2
const WORF = 'Worf Son of Mogh'; // [Kli]
const EVENT = 'Martial Law';
const INTERRUPT = 'Alternate Identity';
const CHANG = "Chang Gorkon's Chief of Staff"; // Leadership Officer 2 Security 2 Treachery

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` with `crew` at the end of the attempting crew, only `hand` in the hand, and `discard` last in
// the discard pile.
const deal = (crew: string[], options: { hand?: string[]; discard?: string[] } = {}): GameState => {
  const { hand = [], discard = [] } = options;
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    crew: rowsOf(...crew),
    ...(hand.length ? { hand: rowsOf(...hand) } : {}),
    ...(discard.length ? { discard: rowsOf(...discard) } : {}),
  });
  return initialGameState({ ...table, hand: table.hand.filter((c) => hand.includes(c.card!.originalName!)) });
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) =>
  s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!.crew ?? [];
const inPlay = (s: GameState, name: string) => find(crewOf(s), name);
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const attr = (s: GameState, name: string, q: PersonnelQuantity) =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(inPlay(s, name)), q);
const printed = (name: string, q: PersonnelQuantity) => Number(cardData.find((r) => r.originalName === name)![q]);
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

describe.each([RIFLE, RAZKA, CHANG])('the row of %s (#2984)', (title) => {
  it('quotes its game text', () => {
    const row = rowOf(title);
    expect(gametextOf(title)).toContain(row.text.toLowerCase());
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf(title)!.abilities.some((a) => a.clause === row.text)).toBe(true);
    expect(row.window).toBe('facingDilemma');
  });
});

describe('Resistance Rifle (#2984)', () => {
  const s = deal([RAZKA, RIFLE]);
  const rifle = inPlay(s, RIFLE).id;
  const razka = inPlay(s, RAZKA).id;
  const use = (g: GameState, gain: string) =>
    run(g, { type: 'useAttemptAbility', id: rifle, index: rowOf(RIFLE).index, targetId: razka, gains: [gain] });

  it('is a group row to a Bajoran Resistance personnel present, once each turn', () => {
    expect(rowOf(RIFLE)).toMatchObject({ source: 'group', limit: ONCE_EACH_TURN });
  });

  it('is offered to a Bajoran Resistance personnel only, with Cunning or Integrity', () => {
    const offers = offersOf(s, RIFLE);
    expect(offers.map((o) => o.targetId)).toEqual([razka]);
    expect(gainOptionsOfOffer(s.table, offers[0])).toEqual(['cunning', 'integrity']);
    // With no Bajoran Resistance personnel in the crew, none.
    expect(offersOf(deal([RIFLE]), RIFLE)).toEqual([]);
  });

  it('adds his Strength to his Cunning until the end of the dilemma, once each turn', () => {
    const strength = attr(s, RAZKA, 'strength');
    expect(strength).toBe(printed(RAZKA, 'strength'));
    const used = use(s, 'cunning');
    expect(attr(used, RAZKA, 'cunning')).toBe(attr(s, RAZKA, 'cunning') + strength);
    expect(attr(used, RAZKA, 'integrity')).toBe(attr(s, RAZKA, 'integrity'));
    expect(attr(used, RAZKA, 'strength')).toBe(strength);
    expect(offersOf(used, RIFLE)).toEqual([]);
    expect(use(used, 'integrity')).toBe(used);
    expect(attr(resolve(used), RAZKA, 'cunning')).toBe(printed(RAZKA, 'cunning'));
  });

  it('adds his Strength as the table reads it, a change of it counted', () => {
    const stronger: GameState = {
      ...s,
      table: {
        ...s.table,
        attempt: {
          ...s.table.attempt!,
          timed: [...(s.table.attempt!.timed ?? []), { title: 'Test', sourceId: razka, targetId: razka, changes: { strength: 3 } }],
        },
      },
    };
    const used = use(stronger, 'integrity');
    expect(attr(used, RAZKA, 'integrity')).toBe(printed(RAZKA, 'integrity') + printed(RAZKA, 'strength') + 3);
  });
});

describe('Razka Karn Scavenger (#2984)', () => {
  const s = deal([RAZKA], { hand: [EVENT, INTERRUPT], discard: [BAREIL, INTENDANT, WORF] });
  const razka = inPlay(s, RAZKA).id;
  const event = find(s.table.hand, EVENT).id;
  const bareil = find(s.table.discard, BAREIL).id;
  const intendant = find(s.table.discard, INTENDANT).id;
  const use = (g: GameState, pick: string, ids = [event]) =>
    run(g, { type: 'useAttemptAbility', id: razka, index: rowOf(RAZKA).index, targetId: razka, ids, gains: [pick] });

  it('offers the [Baj] personnel of the discard pile, and nothing with none there or no event in hand', () => {
    const [offer] = offersOf(s, RAZKA);
    expect(offer.targetId).toBe(razka);
    expect(gainOptionsOfOffer(s.table, offer)).toEqual([bareil, intendant]);
    expect(offersOf(deal([RAZKA], { hand: [EVENT], discard: [WORF] }), RAZKA)).toEqual([]);
    expect(offersOf(deal([RAZKA], { hand: [INTERRUPT], discard: [BAREIL] }), RAZKA)).toEqual([]);
  });

  it('discards the event, and his Integrity is the picked one until the end of the dilemma', () => {
    const used = use(s, bareil);
    expect(used.table.discard.map((c) => c.id)).toContain(event);
    expect(attr(used, RAZKA, 'integrity')).toBe(printed(BAREIL, 'integrity'));
    expect(attr(resolve(used), RAZKA, 'integrity')).toBe(printed(RAZKA, 'integrity'));
    // A lower Integrity replaces his too.
    expect(attr(use(s, intendant), RAZKA, 'integrity')).toBe(printed(INTENDANT, 'integrity'));
    // The cost must be an event.
    expect(use(s, bareil, [find(s.table.hand, INTERRUPT).id])).toBe(s);
  });

  it('a second use replaces the first, and does not add to it', () => {
    const two = deal([RAZKA], { hand: [EVENT, 'Days of Atonement'], discard: [BAREIL, INTENDANT] });
    const [first, second] = two.table.hand.filter((c) => c.card!.type === 'event').map((c) => c.id);
    expect(second).toBeDefined();
    const pick = (name: string) => find(two.table.discard, name).id;
    const id = inPlay(two, RAZKA).id;
    const useOf = (g: GameState, name: string, cost: string) =>
      run(g, { type: 'useAttemptAbility', id, index: rowOf(RAZKA).index, targetId: id, ids: [cost], gains: [pick(name)] });
    const once = useOf(two, BAREIL, first);
    expect(attr(once, RAZKA, 'integrity')).toBe(printed(BAREIL, 'integrity'));
    const twice = useOf(once, INTENDANT, second);
    expect(attr(twice, RAZKA, 'integrity')).toBe(printed(INTENDANT, 'integrity'));
  });

  it('keeps his other changes on top of the replaced Integrity', () => {
    const plus: GameState = {
      ...s,
      table: {
        ...s.table,
        attempt: {
          ...s.table.attempt!,
          timed: [...(s.table.attempt!.timed ?? []), { title: 'Test', sourceId: bareil, targetId: razka, changes: { integrity: 2 } }],
        },
      },
    };
    expect(attr(use(plus, bareil), RAZKA, 'integrity')).toBe(printed(BAREIL, 'integrity') + 2);
  });
});

describe("Chang Gorkon's Chief of Staff (#2984)", () => {
  const s = deal([CHANG]);
  const chang = inPlay(s, CHANG).id;
  const use = (g: GameState) =>
    run(g, { type: 'useAttemptAbility', id: chang, index: rowOf(CHANG).index, targetId: chang, gains: ['Diplomacy', 'Law'] });
  const skills = (g: GameState) => skillLevelsOnTableOf(g.table, chang);
  const endTurn = (g: GameState): GameState => {
    let end = run(g, { type: 'endAttempt' });
    for (let i = 0; i < 8 && end.table.turn === g.table.turn; i++) end = run(end, { type: 'advanceSegment' });
    return end;
  };
  // A timed change that gave him `more` levels of skills until the end of the turn.
  const gaining = (g: GameState, more: string[]): GameState => ({
    ...g,
    table: {
      ...g.table,
      turnTimed: [...(g.table.turnTimed ?? []), { title: 'Test', sourceId: chang, targetId: chang, changes: {}, skills: more }],
    },
  });

  it('is offered while he has 2 Treachery on the table', () => {
    expect(skills(s)).toEqual(['Leadership', 'Officer', 'Security', 'Security', 'Treachery', 'Treachery']);
    expect(offersOf(s, CHANG).map((o) => o.targetId)).toEqual([chang]);
  });

  it('loses 2 Treachery and gains Diplomacy and Law until the end of the turn', () => {
    const used = use(s);
    expect(skills(used)).toEqual(['Leadership', 'Officer', 'Security', 'Security', 'Diplomacy', 'Law']);
    expect(gameLogText(used.log)).toContain('lost 2 Treachery');
    // With no Treachery left, no second use.
    expect(offersOf(used, CHANG)).toEqual([]);
    expect(use(used)).toBe(used);
    // Both outlast the dilemma and the attempt, and end with the turn.
    expect(skills(resolve(used))).toEqual(skills(used));
    expect(skills(run(used, { type: 'endAttempt' }))).toEqual(skills(used));
    expect(skillLevelsOnTableOf(endTurn(used).table, chang)).toEqual(skills(s));
  });

  it('may be used again while 2 Treachery are left, and not with 1', () => {
    const twice = use(use(gaining(s, ['Treachery', 'Treachery'])));
    expect(skills(twice).filter((k) => k === 'Treachery')).toEqual([]);
    expect(skills(twice).filter((k) => k === 'Law')).toHaveLength(2);
    const once = use(gaining(s, ['Treachery']));
    expect(skills(once).filter((k) => k === 'Treachery')).toEqual(['Treachery']);
    expect(offersOf(once, CHANG)).toEqual([]);
  });

  it('his button pays the cost and gains both skills with no pick', () => {
    let game = s;
    const dispatch = jest.fn((action: GameAction) => {
      game = gameReducer(game, action);
    });
    const view = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
    const offer = view.result.current.abilityOffers.find((o) => o.name.startsWith(CHANG))!;
    act(() => view.result.current.takeStripAbility(offer));
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(game.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed' });
    expect(skills(game)).toEqual(['Leadership', 'Officer', 'Security', 'Security', 'Diplomacy', 'Law']);
  });

  it("the dilemma's chip offers one pick that gains both skills", () => {
    let game = s;
    const dispatch = jest.fn((action: GameAction) => {
      game = gameReducer(game, action);
    });
    const view = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
    const picks = view.result.current.facingAbilities.find((a) => a.name.startsWith(CHANG))!.picks;
    expect(picks.map((p) => p.text)).toEqual([`${CHANG}: Gain Diplomacy and Law`]);
    act(() => picks[0].onPick());
    expect(game.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed' });
    expect(skills(game)).toEqual(['Leadership', 'Officer', 'Security', 'Security', 'Diplomacy', 'Law']);
  });
});
