// Issue #2528 (part 1 of #2523, #2435): Overrun, an event of the core. "Plays in your core. While ten or more of your
// [Bor] personnel are facing a dilemma, you may make each random selection made by that dilemma your choice. This effect
// lasts until the end of the mission attempt." A random selection is the Glossary's (selections, p. 19): "When a card is
// to be chosen by random selection, shuffle together all eligible cards …". The use is offered on the revealed dilemma
// before its first action; it takes the reveal's kept roll again under the new mode before the dispatch
// (`withShuffleOrders`), so an undo restores the old picks and a reload rolls nothing.
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { BOT_REVEAL_FIXTURES, botResolveOf } from '../../../app/decks/practice/attempt';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import type { TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { BOT_OVERRUN_CREW, BOT_OVERRUN_HAND, OVERRUN_TITLE } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};

// Ten different [Bor] personnel of the card data.
const BORG = [...new Set(cardData.filter((r) => r.type === 'personnel' && r.affiliation === 'borg').map((r) => r.originalName as string))]
  .slice(0, 10)
  .map(rowOf);

// `?fixture=bot-resolve-becalmed` (Becalmed, "Randomly select three personnel. Each of those personnel with an
// attribute>6 is stopped.", revealed at Bilana System's crew with its roll kept), with Overrun in the core and `borg`
// [Bor] personnel at the end of the crew.
function deal(borg = 10): { state: GameState; deck: any } {
  const { table, deck } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, {
    core: [rowOf('Overrun')],
    crew: BORG.slice(0, borg),
  });
  // The extras join the deck the save keys its cards by, as the page's fixture deck holds them.
  const extras = [rowOf('Overrun'), ...BORG].map((row) => [`extra-${row.collectorsinfo}`, { count: 1, row }]);
  return { state: initialGameState(table), deck: { ...deck, ...Object.fromEntries(extras) } };
}

// Each action as the page dispatches it: through `withShuffleOrders`, which rolls before the reducer.
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);
const offersOf = (s: GameState) => facingDilemmaOffersOf(s).filter((o) => o.name === 'Overrun');
const overrun = (s: GameState): GameAction => {
  const [o] = offersOf(s);
  return { type: 'useAttemptAbility', id: o.id, index: o.ability.index, targetId: o.targetId };
};
const preview = (t: TableState) => {
  const r = botResolveOf(t);
  return r.resolvable ? r.preview : `no Resolve: ${r.reason}`;
};
const saveAndRestore = (table: TableState, deck: any) => fromSavedGame(JSON.stringify(toSavedGame(table, deck, 'builder')), deck)!.table;
const gametextOf = (title: string) => String(rowOf(title).gametext).replace(/""/g, '"');

describe('the row (#2528)', () => {
  it('quotes its game text, an event of the core while facing a dilemma', () => {
    const [row] = ATTEMPT_ABILITIES.filter((a) => a.title === 'Overrun');
    expect(gametextOf('Overrun')).toBe(`plays in your core. ${row.text}`.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'core' });
    expect(row.steps).toEqual([{ kind: 'changeSelection', to: 'randomIsPlayerChoice' }]);
    expect(attemptAbilityRowValid(row)).toBe(true);
  });
});

describe('Overrun (#2528)', () => {
  it('is offered once, on the faced dilemma, with ten [Bor] personnel facing it, and not with nine', () => {
    const { state } = deal();
    const offers = offersOf(state);
    expect(offers).toHaveLength(1);
    expect(offers[0].targetId).toBe(state.table.dilemmaStack[0].id);
    expect(offersOf(deal(9).state)).toEqual([]);
  });

  it('does not count a stopped [Bor] personnel', () => {
    const { state } = deal();
    const drone = state.table.missions[2].ships[0].crew!.find((c) => c.card?.originalName === BORG[0].originalName)!;
    const stopped = run(state, { type: 'setStopped', ids: [drone.id], stopped: true });
    expect(stopped.table.missions[2].ships[0].crew!.find((c) => c.id === drone.id)!.stopped).toBe(true);
    expect(offersOf(stopped)).toEqual([]);
  });

  it("makes the random selection the player's choice: the preview, the kept picks, an undo and a reload", () => {
    const { state, deck } = deal();
    const before = state.table.attempt!.revealSnapshot!.picks;
    expect(before).toHaveLength(1);
    expect(before![0]).toHaveLength(3);
    // Before: the kept roll of three, and their check.
    expect(preview(state.table)).toMatch(/of 3 ha(s|ve) /);
    expect(botResolveOf(state.table)).toMatchObject({ resolvable: true });
    expect(botResolveOf(state.table)).not.toMatchObject({ pending: true });

    const used = run(state, overrun(state));
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({ title: 'Overrun', targetId: top.id, selection: 'randomIsPlayerChoice' }),
    ]);
    // To the end of the attempt: no `untilDilemma`.
    expect(used.table.attempt!.timed![0].untilDilemma).toBeUndefined();
    expect(logEntryText(used.log.at(-1)!)).toBe(
      'Overrun: made each random selection of Becalmed your choice until the end of this mission attempt',
    );
    // After: no select of Becalmed stays random, so the kept roll is gone, and the Resolve waits for the player's
    // selection of three among the personnel facing it.
    expect(used.table.attempt!.revealSnapshot!.picks).toBeUndefined();
    const pending = botResolveOf(used.table);
    expect(pending).toMatchObject({ resolvable: true, pending: true, changes: [] });
    expect(preview(used.table)).toBe('Choose 3 personnel to be stopped');
    const facing = used.table.missions[2].ships[0].crew!.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => c.id);
    expect([...((pending.resolvable && pending.candidates) || [])].sort()).toEqual([...facing].sort());
    // The player's selection of three gives the Resolve.
    const chosen = facing.slice(0, 3);
    const resolved = botResolveOf(used.table, undefined, chosen);
    expect(resolved).toMatchObject({ resolvable: true });
    expect(resolved.resolvable && resolved.pending).toBeFalsy();
    // Used once: no second offer on the same dilemma.
    expect(offersOf(used)).toEqual([]);

    // An undo restores the old picks with the table.
    const undone = gameReducer(used, { type: 'undo' });
    expect(undone.table.attempt!.revealSnapshot!.picks).toEqual(before);
    expect(undone.table.attempt!.timed).toBeUndefined();
    expect(preview(undone.table)).toBe(preview(state.table));

    // A reload keeps the change and rolls nothing.
    const random = jest.spyOn(Math, 'random');
    random.mockClear();
    const restored = saveAndRestore(used.table, deck);
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
    expect(restored.attempt!.timed).toEqual(used.table.attempt!.timed);
    expect(restored.attempt!.revealSnapshot!.picks).toBeUndefined();
    expect(preview(restored)).toBe(preview(used.table));
  });
});

describe('?fixture=bot-overrun (#2529)', () => {
  // The page's fixture: its extras and its deck, which the save keys its cards by.
  const fixture = practiceFixtureOf('bot-overrun')!;
  const pageDeck = fixture.deck(cardData);
  const extras = fixture.extras(cardData)!;
  const dealFixture = () => initialGameState(dealRevealFixtureWithDeck('bot-overrun', true, extras).table);

  it('is a bot fixture that reveals Becalmed, with Overrun in the core and ten [Bor] personnel in the crew', () => {
    expect(BOT_REVEAL_FIXTURES['bot-overrun']).toEqual(BOT_REVEAL_FIXTURES['bot-resolve-becalmed']);
    expect(fixture).toMatchObject({ bot: true, botReveal: BOT_REVEAL_FIXTURES['bot-overrun'] });
    expect(extras.core.map((r: any) => r.originalName)).toEqual([OVERRUN_TITLE]);
    expect(extras.crew.map((r: any) => r.originalName)).toEqual(BOT_OVERRUN_CREW);
    expect(extras.crew.every((r: any) => r.type === 'personnel' && r.affiliation === 'borg')).toBe(true);
    // The interrupts of #2643 at the end of the hand.
    expect(extras.lateHand.map((r: any) => r.originalName)).toEqual(BOT_OVERRUN_HAND);
  });

  it('deals that table: Becalmed revealed with its roll kept, and Overrun offered on it', () => {
    const state = dealFixture();
    expect(state.table.dilemmaStack[0].card?.originalName).toBe('Becalmed');
    expect(state.table.core.at(-1)?.card?.originalName).toBe(OVERRUN_TITLE);
    const crew = state.table.missions[2].ships[0].crew!.map((c) => c.card?.originalName);
    expect(crew.slice(-10)).toEqual(BOT_OVERRUN_CREW);
    expect(state.table.attempt!.revealSnapshot!.picks![0]).toHaveLength(3);
    expect(offersOf(state)).toHaveLength(1);
    expect(preview(run(state, overrun(state)).table)).toBe('Choose 3 personnel to be stopped');
  });

  it('offers Data Laughing (#2643) at the fail of its attempt, which began with ten or more personnel', () => {
    // The page deals `lateHand` at the end of the hand; the helper takes it as `hand`.
    const state = initialGameState(dealRevealFixtureWithDeck('bot-overrun', true, { ...extras, hand: extras.lateHand }).table);
    expect(state.table.hand.slice(-2).map((c) => c.card?.originalName)).toEqual(BOT_OVERRUN_HAND);
    expect(state.table.attempt!.began).toBeGreaterThanOrEqual(10);
    expect(pendingTriggersOf(state).some((o) => o.name === 'Data Laughing')).toBe(false);
    const failed = run(state, { type: 'endAttempt' });
    expect(pendingTriggersOf(failed).some((o) => o.name === 'Data Laughing')).toBe(true);
  });

  it("reloads with the page's deck: the table, the kept roll, and after Overrun's use the player's choice", () => {
    const state = dealFixture();
    const restored = saveAndRestore(state.table, pageDeck);
    const names = (t: TableState) => [...t.core, ...t.missions[2].ships[0].crew!].map((c) => [c.id, c.card?.originalName]);
    expect(names(restored)).toEqual(names(state.table));
    expect(restored.attempt!.revealSnapshot!.picks).toEqual(state.table.attempt!.revealSnapshot!.picks);
    expect(offersOf(initialGameState(restored))).toHaveLength(1);
    const used = run(state, overrun(state));
    expect(preview(saveAndRestore(used.table, pageDeck))).toBe('Choose 3 personnel to be stopped');
  });
});
