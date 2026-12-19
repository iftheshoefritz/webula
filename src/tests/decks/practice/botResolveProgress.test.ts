// Issue #2059: the progress of a bot Resolve on the table. One press applies every action from the
// snapshot's progress to the end, logs as before, and the snapshot is resolved only after the last action.
import { BOT_REVEAL_FIXTURES, botResolveOf, botResolvePressOf } from '../../../app/decks/practice/attempt';
import { TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { dilemmaPreventionOf } from '../../../app/decks/practice/triggers';
import { dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const saveAndRestore = (table: TableState, deck: any) => fromSavedGame(JSON.stringify(toSavedGame(table, deck, 'builder')), deck)!.table;

const RESOLVE_FIXTURES = Object.keys(BOT_REVEAL_FIXTURES).filter((f) => f.startsWith('bot-resolve-'));

describe('one press of Resolve applies the whole list of actions (#2059)', () => {
  it.each(RESOLVE_FIXTURES)('%s resolves in one press, logs as before, and keeps a full progress', (fixture) => {
    const { table } = dealRevealFixtureWithDeck(fixture, true);
    const press = botResolvePressOf(table, [], dilemmaPreventionOf(initialGameState(table)));
    if (!press) {
      // A Resolve that waits for the player's choice has no press.
      expect(botResolveOf(table)).toMatchObject({ pending: true });
      return;
    }
    expect(press.actions?.length).toBe(press.total);
    expect(press.actions?.[press.actions.length - 1].kind).toMatch(/^(overcome|return|place)$/);

    const game = gameReducer(initialGameState(table), press);
    const snapshot = game.table.attempt?.revealSnapshot;
    expect(snapshot?.resolved).toBe(true);
    expect(snapshot?.applied).toEqual(press.actions);
    // The log reads as a press with no list of actions, as before #2059.
    const { actions: _actions, total: _total, ...plain } = press;
    const before = gameReducer(initialGameState(table), plain);
    expect(logEntryText(game.log[game.log.length - 1])).toBe(logEntryText(before.log[before.log.length - 1]));
    const { attempt: withProgress, ...zones } = game.table;
    const { attempt: without, ...zonesBefore } = before.table;
    expect(zones).toEqual(zonesBefore);
    expect({ ...withProgress, revealSnapshot: undefined }).toEqual({ ...without, revealSnapshot: undefined });
    // One undo restores the dilemma.
    expect(gameReducer(game, { type: 'undo' }).table).toEqual(table);
  });

  it('applies part of the list without resolving the dilemma, and the next press applies the rest', () => {
    const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true);
    const press = botResolvePressOf(table)!;
    expect(press.total).toBeGreaterThan(1);
    const first = gameReducer(initialGameState(table), {
      ...press,
      changes: [],
      move: undefined,
      actions: press.actions!.slice(0, 1),
    }).table;
    expect(first.attempt?.revealSnapshot?.resolved).toBeUndefined();
    expect(first.attempt?.revealSnapshot?.applied).toEqual(press.actions!.slice(0, 1));
    expect(first.dilemmaStack[0].id).toBe(table.dilemmaStack[0].id);

    const rest = botResolvePressOf(first)!;
    expect(rest.actions).toEqual(press.actions!.slice(1));
    expect(rest.total).toBe(press.total);
    const done = gameReducer(initialGameState(first), rest).table;
    expect(done.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(done.attempt?.revealSnapshot?.applied).toEqual(press.actions);
  });
});

describe('the progress in a save (#2059)', () => {
  it('reloads a progress as it was, and a save with none as nothing applied', () => {
    const { table, deck } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true);
    const press = botResolvePressOf(table)!;
    const applied = press.actions!.slice(0, 2);
    const progressed: TableState = {
      ...table,
      attempt: { ...table.attempt!, revealSnapshot: { ...table.attempt!.revealSnapshot!, applied } },
    };
    expect(saveAndRestore(progressed, deck).attempt?.revealSnapshot?.applied).toEqual(applied);

    const plain = saveAndRestore(table, deck);
    expect(plain.attempt?.revealSnapshot?.applied).toBeUndefined();
    expect(botResolvePressOf(plain)?.actions).toEqual(press.actions);
  });

  it('drops a malformed progress alone: the snapshot and its kept roll stay', () => {
    const { table, deck } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true);
    const snapshot = table.attempt!.revealSnapshot!;
    expect(snapshot.picks).toBeDefined();
    const broken = {
      ...table,
      attempt: { ...table.attempt!, revealSnapshot: { ...snapshot, applied: [{ kind: 'dance', ids: [] }] } },
    } as unknown as TableState;
    const restored = saveAndRestore(broken, deck).attempt?.revealSnapshot;
    expect(restored?.applied).toBeUndefined();
    expect(restored?.dilemmaId).toBe(snapshot.dilemmaId);
    expect(restored?.picks).toEqual(snapshot.picks);
  });
});
