// Issue #2077: the "if you cannot" branch after a prevented dilemma action, with Command Decisions.
//
// "if the first effect is not performed completely, you must perform the second. … If you choose Relam to be stopped
// by Command Decisions, then use his text to prevent that, you have not completely performed the first effect, and
// must then randomly select a personnel to be killed." (Rulebook v4, "2. Execute Orders" › "Facing Dilemmas", p. 12)
//
// No card definition models an "about to" prevent yet, so the card is invented: Lucky Ensign, a personnel of the
// attempting group with Leadership or Officer ("When this personnel is about to be stopped by a dilemma, you may
// discard a card from hand to prevent that.").
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf } from '../../../app/decks/practice/triggers';
import { cardDisplayName } from '../../../lib/cardCount';
import type { TimingEvent } from '../../../lib/cards';
import type { GameEventKind, RowResponse, TriggerRow } from '../../../lib/triggers';
import { dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

const ENSIGN = 'Lucky Ensign';
const isStop = (e: { op: string }) => e.op === 'stop';
const ENSIGN_ROW: TriggerRow = {
  title: ENSIGN,
  text: 'When this personnel is about to be stopped by a dilemma, you may discard a card from hand to prevent that.',
  source: 'self',
  event: { kind: 'aboutTo', self: true, byDilemma: true, where: isStop as never },
  may: true,
  useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
  steps: [],
};
jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  return {
    ...actual,
    triggerRowsAtStep: (step: TimingEvent, kind: GameEventKind) =>
      step === 'dilemma.action' && kind === 'aboutTo' ? [ENSIGN_ROW] : actual.triggerRowsAtStep(step, kind),
    triggerRowsOf: (name: string) => (name.startsWith(ENSIGN) ? [ENSIGN_ROW] : actual.triggerRowsOf(name)),
    responseOfRow: (row: TriggerRow): RowResponse =>
      row === ENSIGN_ROW ? { kind: 'prevent', mandatory: false } : actual.responseOfRow(row),
  };
});
jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);

// Command Decisions revealed and its first candidate renamed Lucky Ensign; the first card of the hand pays the use cost.
// The log holds the flip that revealed it.
let ensign = '';
let spare = '';
let deck: ReturnType<typeof dealRevealFixtureWithDeck>['deck'];
const deal = (): GameState => {
  const dealt = dealRevealFixtureWithDeck({ title: 'Command Decisions', collectorsInfo: '1S017' }, true);
  deck = dealt.deck;
  const resolve = botResolveOf(dealt.table);
  if (!resolve.resolvable || !resolve.pending) throw new Error('Command Decisions waits for no choice');
  const attempt = dealt.table.attempt!;
  const row = attemptingCards(dealt.table, attempt.missionIndex, attempt.shipId) ?? [];
  ensign = row.find((c) => c.card?.type === 'personnel' && /leadership|officer/i.test(String(c.card.skills)))!.id;
  const rename = (c: CardInstance): CardInstance =>
    c.id === ensign ? { ...c, card: { ...c.card!, name: ENSIGN.toLowerCase(), originalName: ENSIGN } as CardInstance['card'] } : c;
  const table: TableState = {
    ...dealt.table,
    missions: dealt.table.missions.map((m) => ({
      ...m,
      awayTeam: m.awayTeam.map(rename),
      ships: m.ships.map((sh) => ({ ...sh, crew: sh.crew?.map(rename) })),
    })),
  };
  spare = table.hand[0].id;
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  return { ...initialGameState(table), log: [flip] };
};
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const placeOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) game = run(game, botResolveStepOf(game)!.press);
  return game;
};
const cardName = (s: GameState, id: string) => cardDisplayName(findInstanceAnywhere(s.table, id)!.instance.card);
const dilemmaEntries = (s: GameState) => s.log.filter((e) => e.kind === 'dilemmaResolved');
// The press of the player's choice, which stops before the stop.
const choose = (s: GameState): GameState => {
  const step = botResolveStepOf(s, [ensign])!;
  expect(step.stops).toBe(true);
  expect(step.press).toMatchObject({ type: 'resolveDilemma', actions: [], chosen: [ensign] });
  expect(step.preview).toBe(`Next: chooses ${ENSIGN}`);
  return run(s, step.press);
};
// The prevent, as the page dispatches it: `withShuffleOrders` rolls the branch's select.
const prevent = (s: GameState) => {
  const offer = aboutToTriggersOf(s).find((o) => o.name === ENSIGN)!;
  const action = withShuffleOrders(s.table, { type: 'useTrigger', target: offer.target, ids: [spare] }, s.log);
  return { action, used: run(s, action) };
};

describe('Command Decisions and a prevented stop (#2077)', () => {
  it('stops the Resolve before the stop, once the player chose', () => {
    const s = deal();
    expect(aboutToTriggersOf(s)).toEqual([]);
    const chosen = choose(s);
    expect(chosen.table.attempt?.revealSnapshot?.chosen).toEqual([ensign]);
    expect(stoppedOf(chosen, ensign)).toBe(false);
    expect(aboutToTriggersOf(chosen).map((o) => o.name)).toEqual([ENSIGN]);
    expect(logEntryText(chosen.log[chosen.log.length - 1])).toBe(`Resolved Command Decisions: chose ${ENSIGN}`);
    expect(botResolveStepOf(chosen)!.preview).toMatch(new RegExp(`^Next: stops ${ENSIGN}`));
  });

  it('after the prevent, the chosen personnel stays unstopped and a randomly selected personnel is killed', () => {
    const chosen = choose(deal());
    expect(chosen.table.attempt?.revealSnapshot?.picks).toBeUndefined();
    const { action, used } = prevent(chosen);
    // The roll is carried on the dispatch, and the snapshot keeps it.
    if (action.type !== 'useTrigger') throw new Error('not a useTrigger');
    expect(action.picks).toHaveLength(1);
    expect(action.picks![0]).toHaveLength(1);
    expect(used.table.attempt?.revealSnapshot?.picks).toEqual(action.picks);
    const victim = action.picks![0][0];
    const done = pressAll(used);
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    if (victim !== ensign) expect(stoppedOf(done, ensign)).toBe(false);
    expect(placeOf(done, victim)).toBe('discard');
    expect(placeOf(done, spare)).toBe('discard');
    expect(dilemmaEntries(done)).toHaveLength(1);
    expect(done.log.map(logEntryText)).toContain(
      `${ENSIGN}: discarded ${cardName(chosen, spare)}, then prevented ${ENSIGN} from being stopped`,
    );
  });

  it('is taken back by one undo: the table, the picks and the log', () => {
    const chosen = choose(deal());
    const { used } = prevent(chosen);
    const undone = run(used, { type: 'undo' });
    expect(undone.table).toEqual(chosen.table);
    expect(undone.table.attempt?.revealSnapshot?.picks).toBeUndefined();
    expect(undone.log).toEqual(chosen.log);
  });

  it('gives back the same picks and progress after a reload in the middle of the branch', () => {
    const { used } = prevent(choose(deal()));
    // The save keys each card by its row in the deck, which holds the renamed ensign too.
    const full = { ...deck, ensign: { count: 1, row: findInstanceAnywhere(used.table, ensign)!.instance.card } };
    const table = fromSavedGame(JSON.stringify(toSavedGame(used.table, full, 'builder')), full)!.table;
    const snapshot = table.attempt?.revealSnapshot;
    expect(snapshot?.picks).toEqual(used.table.attempt?.revealSnapshot?.picks);
    expect(snapshot?.preventedActions).toEqual(used.table.attempt?.revealSnapshot?.preventedActions);
    expect(snapshot?.chosen).toEqual([ensign]);
    expect(botResolveStepOf({ ...used, table })).toEqual(botResolveStepOf(used));
  });

  it('without the prevent, stops the chosen personnel and kills no one', () => {
    const chosen = choose(deal());
    const before = chosen.table.discard.length;
    const done = pressAll(chosen);
    expect(stoppedOf(done, ensign)).toBe(true);
    expect(done.table.discard).toHaveLength(before);
    expect(done.table.attempt?.revealSnapshot?.picks).toBeUndefined();
    expect(dilemmaEntries(done)).toHaveLength(1);
    expect(logEntryText(dilemmaEntries(done)[0])).toMatch(new RegExp(`chose ${ENSIGN}`));
    // The press declines the ensign's optional prevent (#3138), so the stop is an entry of its own, which records it.
    expect(logEntryText(done.log.at(-1)!)).toMatch(new RegExp(`^Passed: ${ENSIGN}; .*stopped ${ENSIGN}`));
  });
});
