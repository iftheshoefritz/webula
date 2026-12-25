// Issue #3017 (13a-2 of #2758): two personnel whose "While this personnel is attempting a mission" action, for the
// whole attempt (Glossary › attempting missions, p. 16), pays a cost before "to" (Glossary › actions, p. 15).
//
// Julian Bashir "Unnatural Freak" (2U124): "While this personnel is attempting a mission, you may remove two cards in
// your discard pile from the game to make him gain Treachery until the end of this turn. You may do this only once
// each turn."
//
// Santos Squad Leader (6P051): "While this personnel is attempting a mission, you may destroy your event to add that
// event's cost to this personnel's attributes until the end of that mission attempt." "Destroy … means that the card
// comes from in play" (Play and Draw Cards › Important Game Terms, p. 9): the event and the cards on it go to the discard
// pile, and only the event's printed cost counts.
import { act, renderHook } from '@testing-library/react';
import { attemptAbilitiesOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { findInstanceAnywhere, type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf, timedSkillsOf } from '../../../lib/modifiers';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const JULIAN = 'Julian Bashir "Unnatural Freak"';
const SANTOS = 'Santos Squad Leader';
const ATT = 'Advanced Tactical Training';
const EVENT = 'Diplomatic Overture';
const OTHER = 'Martial Law';

// The file doubles a quote in a name, as Julian Bashir ""Unnatural Freak"", and the fixture reader keeps both.
const rowsOf = (...names: string[]) =>
  names.map((name) => {
    const row = cardData.find((r) => r.originalName.replace(/""/g, '"') === name);
    if (!row) throw new Error(`no row ${name}`);
    return { ...row, originalName: name, count: 1 };
  });

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System) with the cards of a test at the end of the crew,
// the core, the hand and the discard pile; only `discard` in the discard pile.
const deal = (cards: { crew: string[]; core?: string[]; hand?: string[]; discard?: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    crew: rowsOf(...cards.crew),
    ...(cards.core ? { core: rowsOf(...cards.core) } : {}),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
    ...(cards.discard ? { discard: rowsOf(...cards.discard) } : {}),
  });
  const discard = table.discard.filter((c) => (cards.discard ?? []).includes(c.card!.originalName!));
  return initialGameState({ ...table, discard });
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const inPlay = (s: GameState, name: string) => {
  const ship = s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
  return find(ship.crew ?? [], name);
};
const offersOf = (s: GameState, title: string) => attemptAbilitiesOf(s).filter((o) => o.name.startsWith(title));
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
const gametextOf = (title: string) => String(rowsOf(title)[0].gametext).replace(/""/g, '"');
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
const attribute = (s: GameState, id: string, q: 'integrity' | 'cunning' | 'strength') =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), q);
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
// The page's hook over the game, with a dispatch that runs the reducer.
const hookOf = (s: GameState) => {
  const box = { game: s };
  const dispatch = jest.fn((action: GameAction) => {
    box.game = gameReducer(box.game, action);
  });
  const view = renderHook(() => useEffectOffers({ table: box.game.table, game: box.game, dispatch } as never));
  return { box, dispatch, view };
};

describe('the rows (#3017)', () => {
  it.each([JULIAN, SANTOS])('%s quotes its game text, an action of his own for the whole attempt', (title) => {
    const row = rowOf(title);
    expect(gametextOf(title)).toBe(row.text.toLowerCase());
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf(title)!.abilities.some((a) => a.clause === row.text)).toBe(true);
    expect(row.window).toBeUndefined();
    expect(row.source).toBeUndefined();
  });

  it('Julian Bashir is limited once each turn, Santos has no limit', () => {
    expect(rowOf(JULIAN).limit).toBe(ONCE_EACH_TURN);
    expect(rowOf(SANTOS).limit).toBeUndefined();
  });
});

describe('Julian Bashir "Unnatural Freak" (#3017)', () => {
  const s = deal({ crew: [JULIAN], discard: [EVENT, OTHER] });
  const julian = inPlay(s, JULIAN).id;
  const discardIds = [EVENT, OTHER].map((n) => find(s.table.discard, n).id);
  const use: GameAction = { type: 'useAttemptAbility', id: julian, index: rowOf(JULIAN).index, targetId: julian, gains: ['Treachery'] };

  it('is offered while the discard pile holds two cards to remove, and not with one', () => {
    expect(offersOf(s, JULIAN).map((o) => o.targetId)).toEqual([julian]);
    const one = { ...s, table: { ...s.table, discard: s.table.discard.filter((c) => c.id !== discardIds[0]) } };
    expect(offersOf(one, JULIAN)).toEqual([]);
    // A card already removed from the game does not count.
    const removed = {
      ...s,
      table: { ...s.table, discard: s.table.discard.map((c) => (c.id === discardIds[0] ? { ...c, removedFromGame: true } : c)) },
    };
    expect(offersOf(removed, JULIAN)).toEqual([]);
  });

  it('removes two cards from the game, and he gains Treachery until the end of the turn, once each turn', () => {
    expect(run(s, { ...use, picks: [[discardIds[0]]] })).toBe(s);
    const used = run(s, { ...use, picks: [discardIds] });
    for (const id of discardIds) expect(findInstanceAnywhere(used.table, id)!.instance.removedFromGame).toBe(true);
    expect(skillsGained(used, julian)).toEqual(['Treachery']);
    expect(offersOf(used, JULIAN)).toEqual([]);
    // It outlasts the dilemma and the attempt, and ends with the turn.
    expect(skillsGained(resolve(used), julian)).toEqual(['Treachery']);
    expect(skillsGained(run(used, { type: 'endAttempt' }), julian)).toEqual(['Treachery']);
    expect(skillsGained(endTurn(used), julian)).toEqual([]);
  });

  it('his button asks for the two cards, and the pick pays the use', () => {
    const { box, dispatch, view } = hookOf(s);
    const offer = view.result.current.abilityOffers.find((o) => o.name.startsWith(JULIAN))!;
    act(() => view.result.current.takeStripAbility(offer));
    expect(dispatch).not.toHaveBeenCalled();
    const cost = view.result.current.abilityCostStep;
    if (cost?.step !== 'orderCost') throw new Error('no cost pick');
    expect(cost.task).toBe('Remove two cards in your discard pile from the game');
    expect(cost.cards.map((c) => c.id).sort()).toEqual([...discardIds].sort());
    act(() => cost.onPay(discardIds));
    expect(box.game.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed' });
    expect(skillsGained(box.game, julian)).toEqual(['Treachery']);
  });

  it("a gained Treachery reaches the bot's Resolve", () => {
    const used = run(s, { ...use, picks: [discardIds] });
    expect(botResolveOf(used.table).resolvable).toBe(true);
    expect(skillsGained(used, julian)).toContain('Treachery');
  });
});

describe('Santos Squad Leader (#3017)', () => {
  const s = deal({ crew: [SANTOS], core: [EVENT] });
  const santos = inPlay(s, SANTOS).id;
  const event = find(s.table.core, EVENT).id;
  const use: GameAction = { type: 'useAttemptAbility', id: santos, index: rowOf(SANTOS).index, targetId: santos };
  const cost = Number(find(s.table.core, EVENT).card!.cost);

  it('is offered while the player commands an event, and not with none', () => {
    expect(offersOf(s, SANTOS).map((o) => o.targetId)).toEqual([santos]);
    expect(offersOf({ ...s, table: { ...s.table, core: [] } }, SANTOS)).toEqual([]);
  });

  it('destroys the event and adds its cost to his attributes until the end of the attempt, with no limit', () => {
    expect(cost).toBeGreaterThan(0);
    const used = run(s, { ...use, picks: [[event]] });
    expect(used.table.discard.map((c) => c.id)).toContain(event);
    expect(attribute(used, santos, 'cunning')).toBe(attribute(s, santos, 'cunning') + cost);
    expect(attribute(used, santos, 'strength')).toBe(attribute(s, santos, 'strength') + cost);
    expect(attribute(resolve(used), santos, 'cunning')).toBe(attribute(s, santos, 'cunning') + cost);
    expect(attribute(run(used, { type: 'endAttempt' }), santos, 'cunning')).toBe(attribute(s, santos, 'cunning'));
    const two = deal({ crew: [SANTOS], core: [EVENT, OTHER] });
    const twice = run(two, {
      ...use,
      id: inPlay(two, SANTOS).id,
      targetId: inPlay(two, SANTOS).id,
      picks: [[find(two.table.core, EVENT).id]],
    });
    expect(offersOf(twice, SANTOS)).toHaveLength(1);
  });

  it("counts the event's cost alone, not the cost of a card placed on it", () => {
    const placed = find(
      rowsOf(OTHER).map((card, i) => ({ id: `placed-${i}`, card }) as CardInstance),
      OTHER,
    );
    const held = { ...s, table: { ...s.table, core: s.table.core.map((c) => (c.id === event ? { ...c, placedOn: [placed] } : c)) } };
    const used = run(held, { ...use, picks: [[event]] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([event, placed.id]));
    expect(attribute(used, santos, 'cunning')).toBe(attribute(s, santos, 'cunning') + cost);
  });

  it("Advanced Tactical Training counts the event's cost alone too", () => {
    const g = deal({ crew: [SANTOS], core: [EVENT], hand: [ATT] });
    const target = inPlay(g, SANTOS).id;
    const ev = find(g.table.core, EVENT).id;
    const placed = find(
      rowsOf(OTHER).map((card, i) => ({ id: `placed-${i}`, card }) as CardInstance),
      OTHER,
    );
    const held = { ...g, table: { ...g.table, core: g.table.core.map((c) => (c.id === ev ? { ...c, placedOn: [placed] } : c)) } };
    const used = run(held, { type: 'useAttemptAbility', id: find(g.table.hand, ATT).id, index: 0, targetId: target, picks: [[ev]] });
    expect(used.table.discard.map((c) => c.id)).toContain(placed.id);
    expect(attribute(used, target, 'cunning')).toBe(attribute(g, target, 'cunning') + cost);
  });

  it('his button asks for the event, and the pick pays the use', () => {
    const { box, dispatch, view } = hookOf(s);
    const offer = view.result.current.abilityOffers.find((o) => o.name.startsWith(SANTOS))!;
    act(() => view.result.current.takeStripAbility(offer));
    expect(dispatch).not.toHaveBeenCalled();
    const pick = view.result.current.abilityCostStep;
    if (pick?.step !== 'orderCost') throw new Error('no cost pick');
    expect(pick.cards.map((c) => c.id)).toContain(event);
    act(() => pick.onPay([event]));
    expect(box.game.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed' });
    expect(attribute(box.game, santos, 'cunning')).toBe(attribute(s, santos, 'cunning') + cost);
  });
});
