// Issue #2166 (part A of #2084): Shran In Archer's Debt, on `?fixture=bot-responses`.
//
// Shran In Archer's Debt: "When this personnel is stopped by a dilemma, you may discard a card from hand to take your
// overcome dilemma and place it on the bottom of your dilemma pile."
// Command Decisions: "Choose a personnel who has Leadership or Officer to be stopped. If you cannot, randomly select a
// personnel to be killed."
// "Each dilemma beneath a mission is an overcome dilemma" (Rulebook v4, Glossary › dilemma); a dilemma is overcome
// once its gametext is processed (Glossary › attempting missions, 3.i before 4.a).
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { BOT_RESPONSES_CREW, PRACTICE_BOT_RESPONSES_TSV, SECURITY_DRILLS_TITLE } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const SHRAN = "Shran In Archer's Debt";
const RELAM = 'Relam';

// The deal the page makes, as in `botResponses.test.ts`.
const deal = (): GameState => {
  const rows = extractDrawDeck(deckFromTsv(PRACTICE_BOT_RESPONSES_TSV, cardData));
  const crew = rows.filter((r: any) => BOT_RESPONSES_CREW.includes(r.originalName));
  const core = rows.filter((r: any) => r.originalName === SECURITY_DRILLS_TITLE);
  const hand = rows.filter((r: any) => !crew.includes(r) && !core.includes(r));
  const { table } = dealRevealFixtureWithDeck('bot-responses', true, { crew, core, hand });
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  return { ...initialGameState(table), log: [flip] };
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const named = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name);
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const shranOffer = (s: GameState): TriggerOffer | undefined => pendingTriggersOf(s).find((o) => o.name === SHRAN);

// The page's press, one step at a time: the choice of `chosen`, a Pass of each window of optional prevents, then each
// press to the end of the dilemma.
const resolve = (s: GameState, chosen: string): GameState => {
  s = run(s, botResolveStepOf(s, [chosen])!.press);
  for (let i = 0; i < 10 && !s.table.attempt?.revealSnapshot?.resolved; i++) {
    if (triggerWindowOf(s)?.stage === 'prevent') s = run(s, { type: 'passTriggers' });
    s = run(s, botResolveStepOf(s)!.press);
  }
  expect(s.table.attempt?.revealSnapshot?.resolved).toBe(true);
  return s;
};

const s = deal();
const shran = named(crewOf(s), SHRAN)!.id;
const mission = s.table.attempt!.missionIndex;
const dilemma = s.table.dilemmaStack[0].id;
const under = (g: GameState) => g.table.missions[mission].underMission.map((c) => c.id);

describe("Shran In Archer's Debt, stopped by Command Decisions (#2166)", () => {
  it('offers his response on the stop once the dilemma is overcome, naming the dilemma', () => {
    const done = resolve(s, shran);
    expect(under(done)).toContain(dilemma);
    const offer = shranOffer(done)!;
    expect(offer.event).toMatchObject({
      kind: 'stopped',
      byDilemma: true,
      cards: [{ id: shran }],
      dilemma: { id: dilemma, name: 'Command Decisions' },
    });
    expect(offer.row.may).toBe(true);
  });

  it('gives no offer while the dilemma that stopped him still has actions left: it is not yet overcome', () => {
    let g = run(s, botResolveStepOf(s, [shran])!.press);
    if (triggerWindowOf(g)?.stage === 'prevent') g = run(g, { type: 'passTriggers' });
    g = run(g, botResolveStepOf(g)!.press);
    expect(findStopped(g)).toBe(true);
    expect(g.table.dilemmaStack.some((c) => c.id === dilemma)).toBe(true);
    expect(shranOffer(g)).toBeUndefined();
  });

  it('takes it: discards the card and puts Command Decisions from beneath the mission on the bottom of the dilemma pile, face up', () => {
    const done = resolve(s, shran);
    const card = done.table.hand[0].id;
    const used = run(done, { type: 'useTrigger', target: shranOffer(done)!.target, ids: [card] });
    expect(used.table.discard.map((c) => c.id)).toContain(card);
    expect(used.table.hand.some((c) => c.id === card)).toBe(false);
    expect(under(used)).not.toContain(dilemma);
    expect(used.table.dilemmaPile.at(-1)).toMatchObject({ id: dilemma, face: 'up' });
    expect(shranOffer(used)).toBeUndefined();
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /discarded .*, then placed Command Decisions from beneath Bilana System Evaluate Soliton Wave on the bottom of the dilemma pile, face up$/,
    );
    // One undo takes back the use, the discard and the move together.
    const undone = run(used, { type: 'undo' });
    expect(undone.table.hand.map((c) => c.id)).toEqual(done.table.hand.map((c) => c.id));
    expect(under(undone)).toEqual(under(done));
    expect(undone.table.dilemmaPile.map((c) => c.id)).toEqual(done.table.dilemmaPile.map((c) => c.id));
    expect(shranOffer(undone)).toBeDefined();
  });

  it('refuses a use with no card from hand', () => {
    const done = resolve(s, shran);
    expect(run(done, { type: 'useTrigger', target: shranOffer(done)!.target, ids: [] })).toBe(done);
  });

  it('skipping it leaves the dilemma beneath the mission', () => {
    const done = resolve(s, shran);
    const skipped = run(done, { type: 'skipTrigger', target: shranOffer(done)!.target });
    expect(under(skipped)).toContain(dilemma);
    expect(shranOffer(skipped)).toBeUndefined();
  });

  it('gives no offer with an empty hand', () => {
    const empty = run(s, ...s.table.hand.map((c): GameAction => ({ type: 'move', id: c.id, to: 'discard' })));
    expect(empty.table.hand).toEqual([]);
    expect(shranOffer(resolve(empty, shran))).toBeUndefined();
  });

  it('gives no offer when another personnel is stopped', () => {
    const relam = named(crewOf(s), RELAM)!.id;
    const done = resolve(s, relam);
    expect(under(done)).toContain(dilemma);
    expect(shranOffer(done)).toBeUndefined();
  });

  it('gives no offer for a stop by the player', () => {
    const done = run(resolve(s, named(crewOf(s), RELAM)!.id), { type: 'passTriggers' });
    const stopped = run(done, { type: 'setStopped', ids: [shran], stopped: true });
    expect(stopped.log.at(-1)?.kind).toBe('stopped');
    expect(shranOffer(stopped)).toBeUndefined();
  });
});

function findStopped(g: GameState): boolean {
  return !!named(crewOf(g), SHRAN)?.stopped;
}
