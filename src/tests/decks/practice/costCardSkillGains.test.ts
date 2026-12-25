// Issue #3016 (13a-1 of #2819): three personnel that, "While this personnel is attempting a mission", discard a card from
// hand to gain a skill until the end of that mission attempt. Each is an attempt ability of the card itself, offered on
// the attempt strip for the whole attempt: "(When/While) . . . is attempting a mission" triggers may be used until the
// end of the mission attempt (Glossary › attempting missions, p. 16). The discard is the cost, what comes before "to"
// (Glossary › actions, p. 15).
//
// Gannet Brooks Undercover Operative (18V044): "While this personnel is attempting a mission, you may discard a [SF]
// personnel from hand to give her one of the discarded personnel's skills until the end of that mission attempt."
//
// Elim Garak Agent of the Obsidian Order (1R236): "While this personnel is attempting a mission, you may discard a
// personnel from hand to give him one of the discarded personnel's skills until the end of that mission attempt."
//
// Aamin Marritza Honorable Patriot (4U116): "While this personnel is attempting a mission, you may discard an event from
// hand to make him gain a skill of your choice that he does not already have until the end of that mission attempt. You
// may do this only once each turn."
import { act, renderHook } from '@testing-library/react';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { attemptAbilitiesOf, deferredGain, gainOptionsOf, gainOptionsOfOffer } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { type CardInstance } from '../../../app/decks/practice/tableReducer';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid, gainStepsOf } from '../../../lib/attemptAbilities';
import { timedSkillsOf } from '../../../lib/modifiers';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const GANNET = 'Gannet Brooks Undercover Operative';
const GARAK = 'Elim Garak Agent of the Obsidian Order';
const AAMIN = 'Aamin Marritza Honorable Patriot';
const CALLAGHAN = 'Callaghan'; // [SF], Engineer Physics Programming
const SAAVIK = 'Saavik Protegee'; // [Fed], Law Leadership Navigation Officer
const DORIAN = 'Dorian Collins Acting Chief Petty Officer'; // [Fed], no skill

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System: "Unless you have a personnel who has 2 Engineer or
// a personnel who has 2 Programming, your opponent chooses an Engineer or Programming personnel to be stopped"), with
// `crew` at the end of the attempting crew and `hand` at the end of the hand, which holds events already.
const deal = (cards: { crew: string[]; hand?: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    crew: rowsOf(...cards.crew),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
  });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const inPlay = (s: GameState, name: string) => {
  const ship = s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
  return find(ship.crew ?? [], name);
};
const offersOf = (s: GameState, title: string) => attemptAbilitiesOf(s).filter((o) => o.name.startsWith(title));
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
const stops = (s: GameState) => {
  const r = botResolveOf(s.table);
  if (!r.resolvable) throw new Error('not resolvable');
  return r.changes.filter((c) => c.op === 'stop');
};
// The page's hook, as the strip's button drives it.
const stripOf = (s: GameState, title: string) => {
  let game = s;
  const dispatch = jest.fn((action: GameAction) => {
    game = gameReducer(game, withShuffleOrders(game.table, action, game.log));
  });
  const view = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
  const offer = view.result.current.abilityOffers.find((o) => o.name.startsWith(title))!;
  act(() => view.result.current.takeStripAbility(offer));
  return { view, dispatch, game: () => game };
};

describe('the rows (#3016)', () => {
  it.each([GANNET, GARAK, AAMIN])('%s quotes its game text, a row of its own for the whole attempt', (title) => {
    const row = rowOf(title);
    expect(gametextOf(title)).toBe(row.text.toLowerCase());
    expect(row).toMatchObject({ steps: [{ kind: 'gain', target: 'self', until: 'attempt' }] });
    expect(row.window).toBeUndefined();
    expect(row.source).toBeUndefined();
    expect(attemptAbilityRowValid(row)).toBe(true);
  });

  it('gives Gannet Brooks and Elim Garak one skill of the discarded card, picked once the cost is paid', () => {
    for (const title of [GANNET, GARAK]) {
      expect(deferredGain(gainStepsOf(rowOf(title))[0])).toBe(true);
      expect(rowOf(title).limit).toBeUndefined();
    }
    expect(rowOf(GANNET).cost).toEqual([
      { kind: 'discard', of: expect.objectContaining({ test: [{ types: ['personnel'], affiliations: ['starfleet'] }] }) },
    ]);
  });

  it('limits Aamin Marritza to once each turn', () => {
    expect(rowOf(AAMIN).limit).toEqual(ONCE_EACH_TURN);
  });
});

describe('Gannet Brooks Undercover Operative (#3016)', () => {
  const s = deal({ crew: [GANNET], hand: [CALLAGHAN, SAAVIK] });
  const gannet = inPlay(s, GANNET).id;
  const callaghan = find(s.table.hand, CALLAGHAN).id;
  const saavik = find(s.table.hand, SAAVIK).id;
  const index = rowOf(GANNET).index;

  it('is offered to herself with a [SF] personnel in hand, and not with only a [Fed] one', () => {
    expect(offersOf(s, GANNET).map((o) => o.targetId)).toEqual([gannet]);
    expect(offersOf(deal({ crew: [GANNET], hand: [SAAVIK] }), GANNET)).toEqual([]);
  });

  it('discards the [SF] personnel, and she gains the picked skill of its until the end of the attempt', () => {
    const step = gainStepsOf(rowOf(GANNET))[0];
    expect(gainOptionsOf(s.table, step, gannet, [callaghan], gannet).map((o) => o.key)).toEqual([
      'skill:Engineer',
      'skill:Physics',
      'skill:Programming',
    ]);
    expect(stops(s)).toHaveLength(1);
    const used = run(s, { type: 'useAttemptAbility', id: gannet, index, targetId: gannet, ids: [callaghan], gains: ['skill:Programming'] });
    expect(used.table.discard.map((c) => c.id)).toContain(callaghan);
    expect(skillsGained(used, gannet)).toEqual(['Programming']);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/^Gannet Brooks Undercover Operative: discarded Callaghan.*Programming/);
    // She has 2 Programming now: Bynars' Password stops no one.
    expect(stops(used)).toEqual([]);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
    // The gain ends with the attempt.
    expect(skillsGained(run(used, { type: 'endAttempt' } as GameAction), gannet)).toEqual([]);
  });

  it('refuses a [Fed] personnel, and a skill the discarded personnel lacks', () => {
    expect(run(s, { type: 'useAttemptAbility', id: gannet, index, targetId: gannet, ids: [saavik], gains: ['skill:Law'] })).toBe(s);
    expect(run(s, { type: 'useAttemptAbility', id: gannet, index, targetId: gannet, ids: [callaghan], gains: ['skill:Law'] })).toBe(s);
  });

  it("the strip's button asks for the discard, then for a skill of the discarded personnel", () => {
    const { view, dispatch, game } = stripOf(s, GANNET);
    const cost = view.result.current.abilityCostStep;
    if (cost?.step !== 'orderCost') throw new Error('no cost pick');
    expect(cost.cards.map((c) => c.id)).toEqual([callaghan]);
    act(() => cost.onPay([callaghan]));
    expect(dispatch).not.toHaveBeenCalled();
    const pick = view.result.current.abilityCostStep;
    if (pick?.step !== 'chooseSkill') throw new Error('no skill pick');
    expect(pick.labels).toEqual(['Engineer', 'Physics', 'Programming']);
    act(() => pick.onChoose('skill:Programming'));
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(skillsGained(game(), gannet)).toEqual(['Programming']);
    expect(game().table.discard.map((c) => c.id)).toContain(callaghan);
  });
});

describe('Elim Garak Agent of the Obsidian Order (#3016)', () => {
  const s = deal({ crew: [GARAK], hand: [SAAVIK, DORIAN] });
  const garak = inPlay(s, GARAK).id;
  const saavik = find(s.table.hand, SAAVIK).id;
  const dorian = find(s.table.hand, DORIAN).id;
  const index = rowOf(GARAK).index;

  it('is offered to himself with a personnel of any affiliation in hand, and not with none', () => {
    expect(offersOf(s, GARAK).map((o) => o.targetId)).toEqual([garak]);
    expect(offersOf(deal({ crew: [GARAK] }), GARAK)).toEqual([]);
  });

  it('discards the personnel, and he gains the picked skill of its until the end of the attempt', () => {
    const used = run(s, { type: 'useAttemptAbility', id: garak, index, targetId: garak, ids: [saavik], gains: ['skill:Leadership'] });
    expect(used.table.discard.map((c) => c.id)).toContain(saavik);
    expect(skillsGained(used, garak)).toEqual(['Leadership']);
    // No limit: each use costs a card.
    expect(offersOf(used, GARAK)).toHaveLength(1);
  });

  it('a discarded personnel with no skill gives nothing, and the use ends cleanly from the strip', () => {
    const { view, dispatch, game } = stripOf(s, GARAK);
    const cost = view.result.current.abilityCostStep;
    if (cost?.step !== 'orderCost') throw new Error('no cost pick');
    expect(cost.cards.map((c) => c.id).sort()).toEqual([saavik, dorian].sort());
    act(() => cost.onPay([dorian]));
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(game().table.discard.map((c) => c.id)).toContain(dorian);
    expect(skillsGained(game(), garak)).toEqual([]);
    expect(view.result.current.abilityCostStep).toBeUndefined();
    expect(view.result.current.choosingAbility).toBeNull();
  });
});

describe('Aamin Marritza Honorable Patriot (#3016)', () => {
  const s = deal({ crew: [AAMIN] });
  const aamin = inPlay(s, AAMIN).id;
  const event = s.table.hand.find((c) => c.card?.type === 'event')!.id;
  const index = rowOf(AAMIN).index;

  it('is offered to himself with an event in hand, and not with none', () => {
    expect(offersOf(s, AAMIN).map((o) => o.targetId)).toEqual([aamin]);
    const none = { ...s, table: { ...s.table, hand: s.table.hand.filter((c) => c.card?.type !== 'event') } };
    expect(offersOf(none, AAMIN)).toEqual([]);
  });

  it('offers no skill he has on the table now, a gained one too', () => {
    const [offer] = offersOf(s, AAMIN);
    const options = gainOptionsOfOffer(s.table, offer);
    expect(options).not.toContain('Honor');
    expect(options).not.toContain('Programming');
    expect(options).toContain('Engineer');
    const used = run(s, { type: 'useAttemptAbility', id: aamin, index, targetId: aamin, ids: [event], gains: ['Engineer'] });
    expect(skillsGained(used, aamin)).toEqual(['Engineer']);
    expect(gainOptionsOfOffer(used.table, { ...offer })).not.toContain('Engineer');
    expect(run(s, { type: 'useAttemptAbility', id: aamin, index, targetId: aamin, ids: [event], gains: ['Programming'] })).toBe(s);
  });

  it('discards the event, and is used once each turn', () => {
    const used = run(s, { type: 'useAttemptAbility', id: aamin, index, targetId: aamin, ids: [event], gains: ['Engineer'] });
    expect(used.table.discard.map((c) => c.id)).toContain(event);
    expect(offersOf(used, AAMIN)).toEqual([]);
  });

  it("the strip's button asks for the skill, then for the event", () => {
    const { view, dispatch, game } = stripOf(s, AAMIN);
    const pick = view.result.current.abilityCostStep;
    if (pick?.step !== 'chooseSkill') throw new Error('no skill pick');
    expect(pick.skills).not.toContain('Programming');
    act(() => pick.onChoose('Engineer'));
    const cost = view.result.current.abilityCostStep;
    if (cost?.step !== 'orderCost') throw new Error('no cost pick');
    expect(cost.cards.every((c) => c.card?.type === 'event')).toBe(true);
    act(() => cost.onPay([event]));
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(skillsGained(game(), aamin)).toEqual(['Engineer']);
  });
});
