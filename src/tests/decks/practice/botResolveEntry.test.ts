// Issue #2069: one `dilemmaResolved` entry per dilemma across partial Resolves. On `?fixture=bot-drills`, Bynars'
// Password has two actions, a stop and then the overcome; the tests dispatch them one at a time, as #2070's page will,
// with the uses of the attempt abilities between them nested in the dilemma's entry.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { botResolvePressOf } from '../../../app/decks/practice/attempt';
import { attemptAbilitiesOf } from '../../../app/decks/practice/attemptAbilities';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { abilityUsesThisTurn } from '../../../app/decks/practice/game/record/facts';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { type CardInstance, type TableAction, type TableState } from '../../../app/decks/practice/tableReducer';
import { timingOf } from '../../../app/decks/practice/timing';
import { endOfTurnOffered } from '../../../app/decks/practice/triggers';
import { type AttemptAbility } from '../../../lib/attemptAbilities';
import { PRACTICE_BOT_DRILLS_TSV, SECURITY_DRILLS_TITLE } from '../../../lib/practiceDeck';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// An invented core event with a once-per-turn "While attempting a mission" row.
const mockWatch: AttemptAbility = {
  title: 'Invented Watch',
  index: 0,
  text: 'While your personnel are attempting a mission, you may make one of them Integrity +1 until the end of this mission attempt. You may do this only once each turn.',
  label: 'Integrity +1',
  window: 'attempting',
  source: 'core',
  limit: ONCE_EACH_TURN,
  steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: { integrity: 1 } }],
};

jest.mock('../../../lib/attemptAbilities', () => {
  const actual = jest.requireActual('../../../lib/attemptAbilities');
  return {
    ...actual,
    attemptAbilitiesOfTitle: (name: string) => (name === 'Invented Watch' ? [mockWatch] : actual.attemptAbilitiesOfTitle(name)),
  };
});

const watch: CardInstance = {
  id: 'watch',
  card: {
    collectorsinfo: 'watch',
    imagefile: 'watch',
    unique: 'n',
    gametext: '',
    cost: '1',
    type: 'event',
    name: 'invented watch',
    originalName: 'Invented Watch',
  } as CardInstance['card'],
  face: 'up',
};

type Resolve = Extract<TableAction, { type: 'resolveDilemma' }>;

function deal(): { state: GameState; deck: any; first: Resolve; rest: Resolve } {
  const core = extractDrawDeck(deckFromTsv(PRACTICE_BOT_DRILLS_TSV, cardData));
  const { table, deck } = dealRevealFixtureWithDeck('bot-drills', false, { core });
  const withWatch: TableState = { ...table, core: [...table.core, watch] };
  const press = botResolvePressOf(withWatch)!;
  expect(press.actions?.map((a) => a.kind)).toEqual(['stop', 'overcome']);
  // The stop, with the press's end fields, which a partial dispatch must not record; then the overcome, which moves it.
  const first: Resolve = { ...press, actions: press.actions!.slice(0, 1) };
  const rest: Resolve = { ...press, changes: [], actions: press.actions!.slice(1) };
  return { state: initialGameState(withWatch), deck, first, rest };
}

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const drillsOf = (s: GameState) => s.table.core.find((c) => c.card?.originalName === SECURITY_DRILLS_TITLE)!;
const sevenOf = (s: GameState) => attemptAbilitiesOf(s).find((o) => o.id === drillsOf(s).id && o.targetName.startsWith('Seven of Nine'))!;
const fedIds = (s: GameState) => s.table.hand.filter((c) => c.card?.affiliation === 'federation').map((c) => c.id);
const drill = (s: GameState, fed: string): GameAction => ({
  type: 'useAttemptAbility',
  id: drillsOf(s).id,
  index: 0,
  targetId: sevenOf(s).targetId,
  skill: 'Engineer',
  ids: [fed],
});
const watchOf = (s: GameState) => attemptAbilitiesOf(s).find((o) => o.id === 'watch');
const watchUse = (s: GameState): GameAction => ({ type: 'useAttemptAbility', id: 'watch', index: 0, targetId: watchOf(s)!.targetId });
const last = (s: GameState) => s.log[s.log.length - 1];
const resolvedEntries = (s: GameState) => s.log.filter((e) => e.kind === 'dilemmaResolved');

describe('one dilemmaResolved entry per dilemma (#2069)', () => {
  it('logs two partial dispatches as one entry and one undo', () => {
    const { state, first, rest } = deal();
    const stopped = run(state, first);
    expect(stopped.log).toHaveLength(1);
    // In progress: the stop, and no end field, though the dispatch carries the press's move.
    expect(last(stopped)).toMatchObject({ kind: 'dilemmaResolved', dilemmaId: first.dilemmaId, progress: { applied: 1, total: 2 } });
    expect(last(stopped)).not.toHaveProperty('went');
    expect(logEntryText(last(stopped))).toBe("Resolved Bynars' Password: stopped Data Lucasian Chair");

    const done = run(stopped, rest);
    expect(done.log).toHaveLength(1);
    expect(done.undo).toHaveLength(1);
    expect(last(done)).not.toHaveProperty('progress');
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    // The same text as one press of the whole list.
    const whole = run(state, botResolvePressOf(state.table)!);
    expect(logEntryText(last(done))).toBe(logEntryText(last(whole)));
    expect(run(done, { type: 'undo' }).table).toEqual(state.table);
  });

  it('nests the uses between the dispatches in the entry, in order, and one undo takes them back', () => {
    const { state, first, rest } = deal();
    const stopped = run(state, first);
    const [fed1, fed2] = fedIds(stopped);
    const once = run(stopped, drill(stopped, fed1));
    const twice = run(once, drill(once, fed2));
    expect(twice.log).toHaveLength(1);
    expect(twice.undo).toHaveLength(1);
    expect(twice.table.hand.map((c) => c.id)).not.toEqual(expect.arrayContaining([fed1, fed2]));
    const done = run(twice, rest);
    expect(done.log).toHaveLength(1);
    const entry = last(done);
    expect(entry.kind === 'dilemmaResolved' && entry.uses?.map((u) => u.at)).toEqual([
      { ops: [1], selected: 0, checks: 0 },
      { ops: [1], selected: 0, checks: 0 },
    ]);
    expect(logEntryText(entry)).toMatch(
      /^Resolved Bynars' Password: stopped Data Lucasian Chair; Security Drills: placed U\.S\.S\. Relativity .* on it, made Seven of Nine .* gain Engineer until the end of Bynars' Password; Security Drills: placed U\.S\.S\. Relativity .* on it, made Seven of Nine .* gain Engineer until the end of Bynars' Password; it goes under Bilana System/,
    );
    expect(run(done, { type: 'undo' }).table).toEqual(state.table);
  });

  it('keeps its own entry for a use before the first action', () => {
    const { state, first } = deal();
    const [fed] = fedIds(state);
    const used = run(state, drill(state, fed));
    expect(last(used).kind).toBe('attemptAbilityUsed');
    const stopped = run(used, first);
    expect(stopped.log.map((e) => e.kind)).toEqual(['attemptAbilityUsed', 'dilemmaResolved']);
    expect(stopped.undo).toHaveLength(2);
  });

  it('writes a continuation after a move by hand, and its undo takes back only the later part', () => {
    const { state, first, rest } = deal();
    const stopped = run(state, first);
    const event = stopped.table.hand.find((c) => c.card?.type === 'event')!;
    const moved = run(stopped, { type: 'move', id: event.id, to: 'discard' });
    expect(moved.log).toHaveLength(2);
    const [fed] = fedIds(moved);
    const used = run(moved, drill(moved, fed));
    expect(last(used)).toMatchObject({ kind: 'dilemmaContinued', target: 0, dilemma: "Bynars' Password" });
    const done = run(used, rest);
    expect(done.log).toHaveLength(3);
    expect(done.undo).toHaveLength(3);
    expect(resolvedEntries(done)).toHaveLength(1);
    expect(logEntryText(last(done))).toMatch(
      /^Resolved Bynars' Password, continued: Security Drills: placed .*; it goes under Bilana System/,
    );
    // The undo takes back the use and the overcome; the stop and the move stay.
    expect(run(done, { type: 'undo' }).table).toEqual(moved.table);
    expect(run(done, { type: 'undo' }).log).toEqual(moved.log);
  });

  it('counts a nested use against a once-per-turn limit', () => {
    const { state, first } = deal();
    const stopped = run(state, first);
    expect(watchOf(stopped)).toBeDefined();
    const used = run(stopped, watchUse(stopped));
    expect(used.log).toHaveLength(1);
    expect(abilityUsesThisTurn(used.log, used.table.turn, { kind: 'attemptAbility', id: 'watch', index: 0 })).toBe(1);
    expect(watchOf(used)).toBeUndefined();
  });

  it('finds a nested delayed kill', () => {
    const { state, first } = deal();
    const storilRow = cardData.find((r) => r.originalName === 'Storil Courageous Captain')!;
    const storil: CardInstance = { id: 'storil', card: storilRow, face: 'up' };
    const slot = state.table.missions.findIndex((m) => m.ships.length);
    const missions = state.table.missions.map((m, i) =>
      i === slot ? { ...m, ships: m.ships.map((ship, k) => (k === 0 ? { ...ship, crew: [...(ship.crew ?? []), storil] } : ship)) } : m,
    );
    const withStoril = { ...state, table: { ...state.table, missions } };
    const stopped = run(withStoril, first);
    expect(endOfTurnOffered(stopped)).toBe(false);
    const used = run(stopped, { type: 'useAttemptAbility', id: 'storil', index: 0 });
    expect(used.log).toHaveLength(1);
    expect(endOfTurnOffered(used)).toBe(true);
  });

  it('gives the dilemmaResolved event only once the last action applies', () => {
    const { state, first, rest } = deal();
    const stopped = run(state, first);
    const events = (s: GameState) => gameEventsOf(last(s), s.table, s.log[s.log.length - 2]).map((e) => e.kind);
    expect(events(stopped)).toContain('stopped');
    expect(events(stopped)).not.toContain('dilemmaResolved');
    expect(timingOf(stopped.log, stopped.table).step).not.toBe('dilemma.resolved');
    const done = run(stopped, rest);
    expect(events(done)).toEqual(expect.arrayContaining(['dilemmaResolved', 'stopped']));
  });

  it('restores a save in the middle with the same entry and continuation', () => {
    const { state, deck, first, rest } = deal();
    const stopped = run(state, first);
    const [fed] = fedIds(stopped);
    const event = stopped.table.hand.find((c) => c.card?.type === 'event')!;
    const middle = run(stopped, drill(stopped, fed), { type: 'move', id: event.id, to: 'discard' }, watchUse(stopped));
    expect(middle.log.map((e) => e.kind)).toEqual(['dilemmaResolved', 'move', 'dilemmaContinued']);
    const log = JSON.parse(JSON.stringify(middle.log)) as unknown[];
    // The dealt deck with the cards the deal added to the core, so the save restores them.
    const added = (c: CardInstance) => [c.card!.collectorsinfo, { count: 1, row: { ...c.card } }];
    const dealt = {
      ...deck,
      ...Object.fromEntries(middle.table.core.map(added)),
      ...Object.fromEntries(middle.table.core.flatMap((c) => c.placedOn ?? []).map(added)),
    };
    const saved = fromSavedGame(JSON.stringify(toSavedGame(middle.table, dealt, 'builder', undefined, undefined, middle.log)), dealt)!;
    expect(saved).not.toBeNull();
    expect(log.every(isRecordEntry)).toBe(true);
    const restored: GameState = { table: saved.table, log: saved.log, undo: [], redo: [] };
    expect(restored.log).toEqual(middle.log);
    const done = run(restored, rest);
    expect(done.log.map((e) => e.kind)).toEqual(['dilemmaResolved', 'move', 'dilemmaContinued']);
    expect(logEntryText(last(done))).toMatch(
      /^Resolved Bynars' Password, continued: Invented Watch: made .* Integrity \+1 until the end of this mission attempt; it goes under Bilana System/,
    );
  });
});
