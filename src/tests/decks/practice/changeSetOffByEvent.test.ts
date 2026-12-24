// Issue #2799 (batch 9d of #2768): a change of a personnel set off by another event of the attempt, or paid with a card
// in play. "While this personnel is attempting a mission" is the whole attempt, `attempting` (Glossary › attempting
// missions, p. 16). The cost is what comes before "to" (Glossary › actions, p. 15).
//
// Vorik Unflappable (48V013): "While this personnel is attempting a mission, you may destroy your Decay event to make
// him attributes +1 for each card that was on that event until the end of the mission attempt (limit +4)."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { attemptAbilitiesOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { findInstanceAnywhere, tableReducer, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf } from '../../../lib/modifiers';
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
