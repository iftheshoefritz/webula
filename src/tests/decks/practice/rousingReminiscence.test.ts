// Issue #2524 (part 3 of #2435): Rousing Reminiscence, an event of the core. "Plays in your core. When a dilemma your
// Dissident with 2 Leadership is facing requires an opponent to choose any number of your personnel, you may reveal
// three Dissidents among the eligible personnel to make the selection random instead. You may do this only once each
// turn." A random selection is the Glossary's (selections, p. 19): "When a card is to be chosen by random selection,
// shuffle together all eligible cards …". The use is offered while the bot's choice of the faced dilemma is still to
// make; it takes the reveal's kept roll again before the dispatch (`withShuffleOrders`), so an undo restores the bot's
// choice and a reload rolls nothing.
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { BOT_REVEAL_FIXTURES, botResolveOf, pendingBotChoicesOf, revealedPileAttemptOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import type { TableState } from '../../../app/decks/practice/tableReducer';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { pileRevealPicksOf } from '../../../lib/dilemmaBot/pile/resolve';
import { BOT_ROUSING_CREW, ROUSING_REMINISCENCE_TITLE } from '../../../lib/practiceDeck';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};

// Damar Cardassian Liberator, a Dissident with 2 Leadership; Noram and Talvin, Dissidents with 1 or no Leadership.
const DAMAR = 'Damar Cardassian Liberator';

// `?fixture=bot-rousing`: The Oracle's Punishment ("Your opponent chooses two personnel to be stopped."), revealed at
// Bilana System's crew, with Rousing Reminiscence in the core and `crew` at the end of the crew.
function deal(crew = BOT_ROUSING_CREW): { state: GameState; deck: any } {
  const { table, deck } = dealRevealFixtureWithDeck('bot-rousing', true, {
    core: [rowOf(ROUSING_REMINISCENCE_TITLE)],
    crew: crew.map(rowOf),
  });
  // The extras join the deck the save keys its cards by, as the page's fixture deck holds them.
  const extras = [ROUSING_REMINISCENCE_TITLE, ...crew].map(rowOf).map((row) => [`extra-${row.collectorsinfo}`, { count: 1, row }]);
  return { state: initialGameState(table), deck: { ...deck, ...Object.fromEntries(extras) } };
}

// Each action as the page dispatches it: through `withShuffleOrders`, which rolls before the reducer.
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);
const offersOf = (s: GameState) => facingDilemmaOffersOf(s).filter((o) => o.name === ROUSING_REMINISCENCE_TITLE);
const rousing = (s: GameState): GameAction => {
  const [o] = offersOf(s);
  return { type: 'useAttemptAbility', id: o.id, index: o.ability.index, targetId: o.targetId };
};
const preview = (t: TableState) => {
  const r = botResolveOf(t);
  return r.resolvable ? r.preview : `no Resolve: ${r.reason}`;
};
const crewOf = (t: TableState) => t.missions[2].ships[0].crew!;
const idOf = (t: TableState, name: string) => crewOf(t).find((c) => c.card?.originalName === name)!.id;
const saveAndRestore = (table: TableState, deck: any) => fromSavedGame(JSON.stringify(toSavedGame(table, deck, 'builder')), deck)!.table;
const gametextOf = (title: string) => String(rowOf(title).gametext).replace(/""/g, '"');

describe('the row (#2524)', () => {
  it('quotes its game text, an event of the core, once each turn', () => {
    const [row] = ATTEMPT_ABILITIES.filter((a) => a.title === ROUSING_REMINISCENCE_TITLE);
    expect(gametextOf(ROUSING_REMINISCENCE_TITLE)).toBe(`plays in your core. ${row.text}`.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'core', limit: ONCE_EACH_TURN });
    expect(row.steps).toEqual([
      {
        kind: 'changeSelection',
        to: 'botChoiceIsRandom',
        facedBy: { keyword: 'Dissident', skill: 'Leadership', level: 2 },
        reveal: { count: 3, keyword: 'Dissident' },
        until: 'dilemma',
      },
    ]);
    expect(attemptAbilityRowValid(row)).toBe(true);
  });
});

describe('Rousing Reminiscence (#2524)', () => {
  it("is offered once, on the faced dilemma, while the bot's choice of two is pending over a pool with three Dissidents", () => {
    const { state } = deal();
    const [choice] = pendingBotChoicesOf(state.table);
    expect(choice.count).toBe(2);
    expect(BOT_ROUSING_CREW.every((name) => choice.pool.includes(idOf(state.table, name)))).toBe(true);
    const offers = offersOf(state);
    expect(offers).toHaveLength(1);
    expect(offers[0].targetId).toBe(state.table.dilemmaStack[0].id);
  });

  it('is not offered without a Dissident with 2 Leadership facing the dilemma, nor with two Dissidents', () => {
    // Delvok, a Dissident with no Leadership, in Damar's place: three Dissidents, none with 2 Leadership.
    expect(offersOf(deal(['Delvok', 'Noram', 'Talvin']).state)).toEqual([]);
    expect(offersOf(deal([DAMAR, 'Noram']).state)).toEqual([]);
    // Damar stopped faces no dilemma, and is no eligible personnel.
    const { state } = deal();
    const stopped = run(state, { type: 'setStopped', ids: [idOf(state.table, DAMAR)], stopped: true });
    expect(offersOf(stopped)).toEqual([]);
  });

  it("makes the bot's choice a random selection: the log, the kept roll, the Resolve, an undo and a reload", () => {
    const { state, deck } = deal();
    const before = preview(state.table);
    // The Consume of The Oracle's Punishment first, then the bot's choice of two.
    expect(before).toMatch(/^Consume 1: .*; stops /);
    expect(state.table.attempt!.revealSnapshot!.picks).toBeUndefined();

    const used = run(state, rousing(state));
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({
        title: ROUSING_REMINISCENCE_TITLE,
        targetId: top.id,
        selection: 'botChoiceIsRandom',
        untilDilemma: top.id,
      }),
    ]);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      "Rousing Reminiscence: revealed Damar Cardassian Liberator, Noram and Talvin, made the opponent's selection of The Oracle's Punishment random",
    );
    // The roll of two among the pool of the bot's choice, kept on the snapshot.
    const picks = used.table.attempt!.revealSnapshot!.picks!;
    expect(picks).toHaveLength(1);
    expect(picks[0]).toHaveLength(2);
    const [choice] = pendingBotChoicesOf(state.table);
    expect(picks[0].every((id) => choice.pool.includes(id))).toBe(true);
    // No bot choice is left to make, so no second offer on this dilemma.
    expect(pendingBotChoicesOf(used.table)).toEqual([]);
    expect(offersOf(used)).toEqual([]);
    // The Resolve stops the kept roll.
    const resolve = botResolveOf(used.table);
    expect(resolve).toMatchObject({ resolvable: true });
    expect(resolve.resolvable && resolve.changes).toEqual([{ op: 'stop', ids: picks[0] }]);
    // A kept roll previews in counts (#1632): the row's marks show who.
    expect(preview(used.table)).toMatch(/; stops 2$/);

    // An undo restores the bot's choice with the table.
    const undone = gameReducer(used, { type: 'undo' });
    expect(undone.table.attempt!.revealSnapshot!.picks).toBeUndefined();
    expect(undone.table.attempt!.timed).toBeUndefined();
    expect(preview(undone.table)).toBe(before);

    // A reload keeps the change and its roll, and rolls nothing.
    const random = jest.spyOn(Math, 'random');
    random.mockClear();
    const restored = saveAndRestore(used.table, deck);
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
    expect(restored.attempt!.timed).toEqual(used.table.attempt!.timed);
    expect(restored.attempt!.revealSnapshot!.picks).toEqual(picks);
    expect(preview(restored)).toBe(preview(used.table));
  });

  it('may be used only once each turn', () => {
    const { state } = deal();
    const used = run(state, rousing(state));
    // The same table, with the use in the log of this turn: the limit holds, whatever the dilemma.
    expect(offersOf({ ...state, log: used.log })).toEqual([]);
    expect(offersOf({ ...state, log: used.log.map((e) => ({ ...e, turn: e.turn - 1 })) })).toHaveLength(1);
  });
});

describe("the kept roll under the opponent's choice made random (#2524)", () => {
  it("keeps the old pick of each select of the dilemma's own text, and rolls nothing for it", () => {
    // Alice in Wonderland, "Randomly select three personnel …": its one select takes the old pick, so `rand` is unused.
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const { state } = deal();
    const attempt = { ...revealedPileAttemptOf(state.table)!, faceSelectionChanges: ['botChoiceIsRandom' as const] };
    const rand = jest.fn(() => 0.5);
    const picks = pileRevealPicksOf({ originalName: 'Alice in Wonderland' }, attempt, {
      personnelIds: ids.slice(0, attempt.personnel.length),
      rand,
      keep: [['a', 'c', 'e']],
    });
    expect(picks).toEqual([['a', 'c', 'e']]);
    expect(rand).not.toHaveBeenCalled();
  });
});

describe('?fixture=bot-rousing (#2524)', () => {
  // The page's fixture: its extras and its deck, which the save keys its cards by.
  const fixture = practiceFixtureOf('bot-rousing')!;
  const pageDeck = fixture.deck(cardData);
  const extras = fixture.extras(cardData)!;
  const dealFixture = () => initialGameState(dealRevealFixtureWithDeck('bot-rousing', true, extras).table);

  it("is a bot fixture that reveals The Oracle's Punishment, with Rousing Reminiscence in the core and three Dissidents", () => {
    expect(fixture).toMatchObject({ bot: true, botReveal: BOT_REVEAL_FIXTURES['bot-rousing'] });
    expect(extras.core.map((r: any) => r.originalName)).toEqual([ROUSING_REMINISCENCE_TITLE]);
    expect(extras.crew.map((r: any) => r.originalName)).toEqual(BOT_ROUSING_CREW);
    expect(extras.lateHand).toEqual([]);
  });

  it('deals that table, with Rousing Reminiscence offered, and reloads with the page deck', () => {
    const state = dealFixture();
    expect(state.table.dilemmaStack[0].card?.originalName).toBe("The Oracle's Punishment");
    expect(
      crewOf(state.table)
        .slice(-3)
        .map((c) => c.card?.originalName),
    ).toEqual(BOT_ROUSING_CREW);
    expect(offersOf(state)).toHaveLength(1);
    const used = run(state, rousing(state));
    expect(preview(saveAndRestore(used.table, pageDeck))).toBe(preview(used.table));
  });
});
