// Issue #2186: step 3.b of a bot attempt, "When . . . dilemma . . . about to (be) reveal(ed)", as a pending reveal.
//
// "b. "When . . . dilemma . . . about to (be) reveal(ed)" triggers process. c. Opponent reveals the top card of the
// dilemma stack to Active Player. d. "When . . . reveal" triggers process." (Rulebook v4, Glossary › attempting
// missions, p. 16)
//
// So a 3.b response comes before the reveal, and a dilemma it prevents, overcomes or moves is never revealed: no flip,
// no reveal snapshot. The cards of the acceptance, each with its real card data: James T. Kirk Original Thinker,
// Benjamin Sisko Corporeal Intercessor and Jean-Luc Picard Bearer of Ill Tidings, in the crew of the bot attempt at
// Bilana System of `?fixture=bot-resolve-becalmed`, with its top card turned face down again.
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { aboutToRevealEventOf } from '../../../app/decks/practice/game/events/dilemmaRevealed';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { findInstanceAnywhere, tableReducer, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToRevealTriggersOf, pendingTriggersOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { cardData, dealRevealFixtureWithDeck, type BotFixtureExtras } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const KIRK = 'James T. Kirk Original Thinker';
const SISKO = 'Benjamin Sisko Corporeal Intercessor';
const PICARD = 'Jean-Luc Picard Bearer of Ill Tidings';

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};
// A Prophet card for Sisko's discard, and one that is not.
const PROPHET = rowOf("The Prophets' Guidance");
const NOT_PROPHET = cardData.find((r) => r.type === 'interrupt' && !/prophet/.test(r.keywords));
// A Dissident personnel other than Picard, for "your Dissident present".
const DISSIDENT = cardData.find((r) => r.type === 'personnel' && /(^|\W)dissident\./.test(r.keywords) && r.originalName !== PICARD);

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);

// The Becalmed attempt at Bilana System, before its reveal: the stack face down, nothing revealed, no snapshot.
function beforeReveal(extras: BotFixtureExtras = {}, edit: (t: TableState) => TableState = (t) => t): GameState {
  const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, extras);
  return initialGameState(
    edit({
      ...table,
      dilemmaStack: table.dilemmaStack.map((c) => ({ ...c, face: 'down' as const })),
      attempt: { ...table.attempt!, botRevealed: [], revealSnapshot: undefined },
    }),
  );
}

const idOf = (s: GameState, name: string) => {
  const ship = s.table.missions.flatMap((m) => m.ships).find((sh) => (sh.crew ?? []).some((c) => c.card?.originalName === name));
  const card = ship?.crew?.find((c) => c.card?.originalName === name);
  if (!card) throw new Error(`no ${name} in the crew`);
  return card.id;
};
const offersOf = (s: GameState, name: string) => aboutToRevealTriggersOf(s).filter((o) => o.source?.card?.originalName === name);

describe('step 3.b before the reveal (#2186)', () => {
  it('offers Kirk while the top card is face down and unrevealed, before any flip', () => {
    const s = beforeReveal({ crew: [rowOf(KIRK)] });
    const top = s.table.dilemmaStack[0];
    const event = aboutToRevealEventOf(s.table);
    expect(event).toMatchObject({ kind: 'aboutToRevealDilemma', dilemma: { id: top.id }, missionIndex: s.table.attempt!.missionIndex });
    // The player has not seen it, so the event does not name it.
    expect(event!.dilemma.name).not.toContain('Becalmed');
    expect(event!.personnel.map((p) => p.id)).toContain(idOf(s, KIRK));
    expect(offersOf(s, KIRK)).toHaveLength(1);
    expect(pendingTriggersOf(s).some((o) => o.source?.card?.originalName === KIRK)).toBe(true);
    expect(triggerWindowOf(s)?.offers.some((o) => o.source?.card?.originalName === KIRK)).toBe(true);
    expect(s.table.attempt!.revealSnapshot).toBeUndefined();
  });

  it('Kirk: removed from the game, the dilemma prevented and overcome beneath the mission, never revealed', () => {
    const s = beforeReveal({ crew: [rowOf(KIRK)] });
    const kirk = idOf(s, KIRK);
    const top = s.table.dilemmaStack[0];
    const second = s.table.dilemmaStack[1];
    const used = run(s, { type: 'useTrigger', target: offersOf(s, KIRK)[0].target });
    expect(findInstanceAnywhere(used.table, kirk)?.instance.removedFromGame).toBe(true);
    const slot = used.table.missions[used.table.attempt!.missionIndex];
    const under = slot.underMission.find((c) => c.id === top.id);
    expect(under?.face).toBe('up');
    // No reveal: no snapshot, not in `botRevealed`, no flip entry.
    expect(used.table.attempt!.revealSnapshot).toBeUndefined();
    expect(used.table.attempt!.botRevealed ?? []).not.toContain(top.id);
    expect(used.log.some((e) => e.kind === 'flip')).toBe(false);
    const entry = used.log[used.log.length - 1];
    expect(logEntryText(entry)).toMatch(
      /removed it from the game.*prevented and overcame Becalmed before it was revealed; it goes under Bilana System/,
    );
    // It is overcome, prevented by Kirk, as a 3.d prevent's Resolve gives it.
    const overcome = gameEventsOf(entry, used.table).find((e) => e.kind === 'dilemmaOvercome');
    expect(overcome).toMatchObject({ dilemma: { id: top.id }, prevented: expect.stringContaining('James T. Kirk') });
    // The next dilemma is the one about to be revealed now.
    expect(used.table.dilemmaStack[0].id).toBe(second.id);
    expect(aboutToRevealEventOf(used.table)?.dilemma.id).toBe(second.id);
    expect(offersOf(used, KIRK)).toEqual([]);
    // One undo takes it all back.
    const undone = run(used, { type: 'undo' });
    expect(undone.table.dilemmaStack[0].id).toBe(top.id);
    expect(findInstanceAnywhere(undone.table, kirk)?.instance.removedFromGame).toBeFalsy();
    expect(offersOf(undone, KIRK)).toHaveLength(1);
  });

  it('a press of Reveal declines the 3.b offers', () => {
    const s = beforeReveal({ crew: [rowOf(KIRK)] });
    const top = s.table.dilemmaStack[0];
    const revealed = run(s, { type: 'flip', id: top.id });
    expect(revealed.table.dilemmaStack[0].face).toBe('up');
    expect(revealed.table.attempt!.revealSnapshot?.dilemmaId).toBe(top.id);
    expect(aboutToRevealTriggersOf(revealed)).toEqual([]);
    expect(pendingTriggersOf(revealed).some((o) => o.event.kind === 'aboutToRevealDilemma')).toBe(false);
  });

  it('Sisko: stopped, a Prophet card discarded, and that dilemma on the bottom of the stack, still face down', () => {
    const s = beforeReveal({ crew: [rowOf(SISKO)], hand: [PROPHET, NOT_PROPHET] });
    const sisko = idOf(s, SISKO);
    const stack = s.table.dilemmaStack.map((c) => c.id);
    const offers = offersOf(s, SISKO);
    expect(offers).toHaveLength(1);
    const prophet = s.table.hand.find((c) => c.card?.originalName === PROPHET.originalName)!;
    const other = s.table.hand.find((c) => c.card?.originalName === NOT_PROPHET.originalName)!;
    // A card with no Prophet keyword does not pay.
    expect(run(s, { type: 'useTrigger', target: offers[0].target, ids: [other.id] })).toBe(s);
    const used = run(s, { type: 'useTrigger', target: offers[0].target, ids: [prophet.id] });
    expect(findInstanceAnywhere(used.table, sisko)?.instance.stopped).toBe(true);
    expect(used.table.discard.map((c) => c.id)).toContain(prophet.id);
    expect(used.table.dilemmaStack.map((c) => c.id)).toEqual([...stack.slice(1), stack[0]]);
    expect(used.table.dilemmaStack.every((c) => c.face === 'down')).toBe(true);
    expect(used.table.attempt!.revealSnapshot).toBeUndefined();
    expect(logEntryText(used.log[used.log.length - 1])).toMatch(
      /stopped it, then discarded The Prophets' Guidance, then placed the dilemma about to be revealed on the bottom of the dilemma stack/,
    );
    // The new top card is the dilemma about to be revealed; Sisko, stopped, is offered nothing.
    expect(aboutToRevealEventOf(used.table)?.dilemma.id).toBe(stack[1]);
    expect(offersOf(used, SISKO)).toEqual([]);
  });

  it('Sisko once per dilemma: with one card in the stack, the moved dilemma is not moved again', () => {
    const s = beforeReveal({ crew: [rowOf(SISKO)], hand: [PROPHET, PROPHET] }, (t) => ({ ...t, dilemmaStack: t.dilemmaStack.slice(0, 1) }));
    const sisko = idOf(s, SISKO);
    const [prophet] = s.table.hand.filter((c) => c.card?.originalName === PROPHET.originalName);
    const used = run(s, { type: 'useTrigger', target: offersOf(s, SISKO)[0].target, ids: [prophet.id] });
    expect(used.table.dilemmaStack.map((c) => c.id)).toEqual(s.table.dilemmaStack.map((c) => c.id));
    const unstopped = { ...used, table: tableReducer(used.table, { type: 'setStopped', ids: [sisko], stopped: false }) };
    expect(offersOf(unstopped, SISKO)).toEqual([]);
  });

  it('Picard with a Dissident present: 5 points lost, and the stack shuffled in the rolled order', () => {
    expect(DISSIDENT).toBeDefined();
    const s = beforeReveal({ crew: [rowOf(PICARD), DISSIDENT] }, (t) => ({ ...t, score: 10 }));
    const offers = offersOf(s, PICARD);
    expect(offers).toHaveLength(1);
    const action = withShuffleOrders(s.table, { type: 'useTrigger', target: offers[0].target }, s.log);
    expect(action.type === 'useTrigger' && action.order).toHaveLength(s.table.dilemmaStack.length);
    const used = gameReducer(s, action);
    expect(used.table.score).toBe(5);
    expect(used.table.dilemmaStack.map((c) => c.id)).toEqual(action.type === 'useTrigger' ? action.order : []);
    expect([...used.table.dilemmaStack.map((c) => c.id)].sort()).toEqual([...s.table.dilemmaStack.map((c) => c.id)].sort());
    expect(used.table.attempt!.revealSnapshot).toBeUndefined();
    expect(logEntryText(used.log[used.log.length - 1])).toMatch(/lost 5 points.*shuffled and replaced the dilemma stack/);
    // A replay gives the same stack.
    expect(gameReducer(s, action).table.dilemmaStack.map((c) => c.id)).toEqual(used.table.dilemmaStack.map((c) => c.id));
  });

  it('Picard with no other Dissident present is offered nothing', () => {
    const s = beforeReveal({ crew: [rowOf(PICARD)] });
    expect(offersOf(s, PICARD)).toEqual([]);
  });

  it('a skip of one dilemma leaves the offer for the next one after a move', () => {
    const s = beforeReveal({ crew: [rowOf(KIRK), rowOf(SISKO)], hand: [PROPHET] });
    const skipped = run(s, { type: 'skipTrigger', target: offersOf(s, KIRK)[0].target });
    expect(offersOf(skipped, KIRK)).toEqual([]);
    const prophet = skipped.table.hand.find((c) => c.card?.originalName === PROPHET.originalName)!;
    const moved = run(skipped, { type: 'useTrigger', target: offersOf(skipped, SISKO)[0].target, ids: [prophet.id] });
    expect(offersOf(moved, KIRK)).toHaveLength(1);
    expect(offersOf(moved, KIRK)[0].event).toMatchObject({ dilemma: { id: moved.table.dilemmaStack[0].id } });
  });
});

describe('with no 3.b row on the table (#2186)', () => {
  it('Reveal and Resolve dispatch and log as before', () => {
    const s = beforeReveal();
    expect(aboutToRevealTriggersOf(s)).toEqual([]);
    expect(pendingTriggersOf(s)).toEqual([]);
    const top = s.table.dilemmaStack[0];
    const revealed = run(s, { type: 'flip', id: top.id });
    expect(logEntryText(revealed.log[revealed.log.length - 1])).toBe('Turned Becalmed face up');
    const step = botResolveStepOf(revealed)!;
    const done = run(revealed, step.press);
    expect(logEntryText(done.log[done.log.length - 1])).toMatch(/^Resolved Becalmed/);
  });
});
