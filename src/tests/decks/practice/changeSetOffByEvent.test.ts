// Issue #2799 (batch 9d of #2768): a change of a personnel set off by another event of the attempt, or paid with a card
// in play. "While this personnel is attempting a mission" is the whole attempt, `attempting` (Glossary › attempting
// missions, p. 16). The cost is what comes before "to" (Glossary › actions, p. 15).
//
// Vorik Unflappable (48V013): "While this personnel is attempting a mission, you may destroy your Decay event to make
// him attributes +1 for each card that was on that event until the end of the mission attempt (limit +4)."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { attemptAbilitiesOf, skillsNowOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { findInstanceAnywhere, tableReducer, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf } from '../../../lib/modifiers';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck, type BotFixtureExtras } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const VORIK = 'Vorik Unflappable';
const DECAY = 'Noble Cause';
const NOT_DECAY = 'Martial Law';

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System) with the cards of a test.
const dealTable = (cards: { crew?: string[]; hand?: string[]; core?: string[] }): TableState => {
  const extras: BotFixtureExtras = {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
    ...(cards.core ? { core: rowsOf(...cards.core) } : {}),
  };
  return dealRevealFixtureWithDeck('bot-drills', false, extras).table;
};
const inPlay = (t: TableState, name: string) => {
  const ship = t.missions[t.attempt!.missionIndex].ships.find((sh) => sh.id === t.attempt!.shipId)!;
  return find(ship.crew ?? [], name);
};
const strength = (s: GameState, id: string) =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), 'strength');

describe('Vorik Unflappable (#2799)', () => {
  it('quotes its game text', () => {
    const row = rowOf(VORIK);
    expect(gametextOf(VORIK)).toContain(row.text.toLowerCase());
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(row.window).not.toBe('facingDilemma');
    expect(cardDefinitionOf(VORIK)!.abilities.some((a) => a.clause === row.text)).toBe(true);
  });

  // Vorik in the attempting crew, the Decay event in the core with `onIt` cards of the draw deck placed on it.
  const dealWith = (onIt: number, core = [DECAY]) => {
    let t = dealTable({ crew: [VORIK], core });
    const event = find(t.core, core[0]);
    for (const c of t.drawDeck.slice(0, onIt)) t = tableReducer(t, { type: 'move', id: c.id, to: { zone: 'on', targetId: event.id } });
    expect(find(t.core, core[0]).placedOn?.length ?? 0).toBe(onIt);
    return { s: initialGameState(t), vorik: inPlay(t, VORIK).id, event: event.id };
  };
  const use = (vorik: string, event: string): GameAction => ({
    type: 'useAttemptAbility',
    id: vorik,
    index: rowOf(VORIK).index,
    targetId: vorik,
    ids: [event],
  });

  it.each([
    [0, 0],
    [2, 2],
    [6, 4],
  ])('with %i cards on the event, makes him attributes +%i until the end of the attempt', (onIt, plus) => {
    const { s, vorik, event } = dealWith(onIt);
    expect(
      attemptAbilitiesOf(s)
        .filter((o) => o.name === VORIK)
        .map((o) => o.id),
    ).toEqual([vorik]);
    const before = strength(s, vorik);
    const used = run(s, use(vorik, event));
    expect(used).not.toBe(s);
    expect(findInstanceAnywhere(used.table, event)?.zone).toBe('discard');
    expect(strength(used, vorik)).toBe(before + plus);
    expect(strength(run(used, { type: 'endAttempt' }), vorik)).toBe(before);
  });

  it('refuses an event without Decay, and is not offered outside an attempt', () => {
    const { s, vorik } = dealWith(2, [NOT_DECAY]);
    const event = find(s.table.core, NOT_DECAY).id;
    expect(run(s, use(vorik, event))).toBe(s);
    expect(attemptAbilitiesOf(run(dealWith(2).s, { type: 'endAttempt' })).filter((o) => o.name === VORIK)).toEqual([]);
  });
});

const titled = (title: string) => triggerRowsOf(title)[0];
const offers = (s: GameState, name: string) => pendingTriggersOf(s).filter((o) => o.name === name);
const takeOffer = (s: GameState, name: string): GameState => run(s, { type: 'useTrigger', target: offers(s, name)[0].target });

// "While this personnel is attempting a mission, if you discard a ship from hand, you may reveal him to make him
// attributes +1 until the end of the turn (limit +4)." A real cost pays the discard: Elim Garak Crafty Underling's "you
// may discard an [AU] card from hand to make him gain a skill of your choice", as often as the hand allows.
describe('Tugat (#2799)', () => {
  const TUGAT = 'Tugat';
  const GARAK = 'Elim Garak Crafty Underling';
  const SHIP = "B'tanay";
  const PERSONNEL = 'Kira Nerys The Intendant';
  const deal = (crew: string[], hand: string[]) => initialGameState(dealTable({ crew, hand }));
  const discard = (s: GameState, name: string): GameState => {
    const garak = inPlay(s.table, GARAK).id;
    const paid = run(s, {
      type: 'useAttemptAbility',
      id: garak,
      index: rowOf(GARAK).index,
      targetId: garak,
      ids: [find(s.table.hand, name).id],
      skill: 'Medical',
    });
    expect(paid).not.toBe(s);
    return paid;
  };

  it('quotes its game text', () => {
    expect(gametextOf(TUGAT)).toContain(titled(TUGAT).text.toLowerCase());
    expect(titled(TUGAT).may).toBe(true);
  });

  it('makes him attributes +1 for each ship discarded as a cost, at most +4, until the end of the turn', () => {
    let s = deal([TUGAT, GARAK], Array(5).fill(SHIP));
    const tugat = inPlay(s.table, TUGAT).id;
    const before = strength(s, tugat);
    expect(offers(s, TUGAT)).toEqual([]);
    for (const plus of [1, 2, 3, 4]) {
      s = discard(s, SHIP);
      expect(offers(s, TUGAT)).toHaveLength(1);
      s = takeOffer(s, TUGAT);
      expect(strength(s, tugat)).toBe(before + plus);
    }
    expect(offers(discard(s, SHIP), TUGAT)).toEqual([]);
    // "until the end of the turn", which outlasts the attempt.
    const ended = run(s, { type: 'endAttempt' });
    expect(strength(ended, tugat)).toBe(before + 4);
    expect(strength(run(ended, { type: 'nextTurn' }), tugat)).toBe(before);
  });

  it('hears no discard of another card, and none while he is stopped or not in the attempt', () => {
    expect(offers(discard(deal([TUGAT, GARAK], [PERSONNEL]), PERSONNEL), TUGAT)).toEqual([]);
    expect(offers(discard(deal([GARAK], [SHIP, TUGAT]), SHIP), TUGAT)).toEqual([]);
    const s = deal([TUGAT, GARAK], [SHIP]);
    const stopped = { ...s, table: tableReducer(s.table, { type: 'setStopped', ids: [inPlay(s.table, TUGAT).id], stopped: true }) };
    expect(offers(discard(stopped, SHIP), TUGAT)).toEqual([]);
  });
});

// "When your corresponding Commander present aboard his or her ship is killed by a dilemma, you may make this personnel
// attributes +5 and gain two skills of your choice until the end of that mission attempt." The kill is an invented
// model's under a real dilemma's title; the attempting ship takes the printed row of the ship of a case.
describe('Richard Castillo Assuming Command (#2799)', () => {
  const CASTILLO = 'Richard Castillo Assuming Command';
  const GARRETT = 'Rachel Garrett Displaced Captain';
  const ENTERPRISE_C = "U.S.S. Enterprise-C Yesterday's Enterprise";
  const TITLE = 'Emergency Surgery';
  const real = REGISTRY.get(TITLE)!;
  const killLast = dilemmaList();
  killLast.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
    s.kill(s.unstopped().slice(-1));
  });
  beforeEach(() => (REGISTRY as Map<string, unknown>).set(TITLE, killLast.models[0]));
  afterEach(() => (REGISTRY as Map<string, unknown>).set(TITLE, real));

  // The dilemma resolved, which killed the last personnel of `crew`, aboard `ship` (none: the fixture's own).
  const killed = (crew: string[], ship?: string): GameState => {
    const { table } = dealRevealFixtureWithDeck({ title: TITLE, collectorsInfo: '67V005' }, true, { crew: rowsOf(...crew) });
    const card = ship ? rowsOf(ship)[0] : undefined;
    const missions = table.missions.map((m) => ({
      ...m,
      ships: m.ships.map((sh) => (card && sh.id === table.attempt!.shipId ? { ...sh, card } : sh)),
    }));
    let s = initialGameState({ ...table, missions });
    const last = inPlay(s.table, crew[crew.length - 1]).id;
    for (let i = 0; i < 10 && !s.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(s); i++)
      s = gameReducer(s, botResolveStepOf(s)!.press);
    expect(findInstanceAnywhere(s.table, last)?.zone).toBe('discard');
    return s;
  };

  it('quotes its game text', () => {
    expect(gametextOf(CASTILLO)).toContain(titled(CASTILLO).text.toLowerCase());
    expect(titled(CASTILLO).may).toBe(true);
  });

  it('gives him attributes +5 and two skills of the choice of the player until the end of the attempt', () => {
    const s = killed([CASTILLO, GARRETT], ENTERPRISE_C);
    const castillo = inPlay(s.table, CASTILLO).id;
    const before = strength(s, castillo);
    expect(offers(s, CASTILLO)).toHaveLength(1);
    const used = takeOffer(s, CASTILLO);
    expect(strength(used, castillo)).toBe(before + 5);
    expect(run(used, { type: 'effectStep' })).toBe(used);
    const done = run(used, { type: 'effectStep', skill: 'Medical' }, { type: 'effectStep', skill: 'Archaeology' });
    const skills = (g: GameState) => skillsNowOf(g.table, castillo);
    expect(skills(s)).not.toEqual(expect.arrayContaining(['Medical']));
    expect(skills(done)).toEqual(expect.arrayContaining(['Medical', 'Archaeology']));
    const ended = run(done, { type: 'endAttempt' });
    expect(strength(ended, castillo)).toBe(before);
    expect(skills(ended)).toEqual(skills(s));
  });

  it('hears no kill aboard another ship, and none of a personnel who is not its Commander', () => {
    expect(offers(killed([CASTILLO, GARRETT]), CASTILLO)).toEqual([]);
    expect(offers(killed([GARRETT, CASTILLO, 'Tugat'], ENTERPRISE_C), CASTILLO)).toEqual([]);
  });

  it('is his own response to the kill of another, not to his own', () => {
    expect(offers(killed([GARRETT, CASTILLO], ENTERPRISE_C), CASTILLO)).toEqual([]);
  });
});
