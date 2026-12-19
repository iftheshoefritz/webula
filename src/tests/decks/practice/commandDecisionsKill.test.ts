// Issue #2161: on `?fixture=bot-responses`, Command Decisions after Relam's prevented stop and the "if you cannot"
// branch's random kill resolves to its end, whoever the kill selects.
//
// "if the first effect is not performed completely, you must perform the second." (Rulebook v4, "2. Execute Orders"
// › "Facing Dilemmas", p. 12)
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { triggerWindowOf } from '../../../app/decks/practice/triggers';
import { BOT_RESPONSES_CREW, PRACTICE_BOT_RESPONSES_TSV, SECURITY_DRILLS_TITLE } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const RELAM = 'Relam';
const CHAKOTAY = 'Revised Chakotay Imposturous First Officer';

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
const placeOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;

const s = deal();
const relam = named(crewOf(s), RELAM)!.id;
const chosen = run(s, botResolveStepOf(s, [relam])!.press);
const mission = s.table.attempt!.missionIndex;
const dilemma = s.table.dilemmaStack[0].id;

// The prevent, with its cost paid, and the kill's victim carried on the dispatch.
const prevented = (name: string, victim: string): GameState => {
  const offer = triggerWindowOf(chosen)!.offers.find((o) => o.name === name)!;
  const cost =
    name === RELAM ? chosen.table.hand.find((c) => c.card?.type === 'event')!.id : named(chosen.table.hand, 'Chakotay First Officer')!.id;
  const action = withShuffleOrders(chosen.table, { type: 'useTrigger', target: offer.target, ids: [cost] }, chosen.log);
  if (action.type !== 'useTrigger' || action.picks?.length !== 1) throw new Error('the prevent rolled no kill');
  return run(chosen, { ...action, picks: [[victim]] });
};
const pressAll = (g: GameState): GameState => {
  for (let i = 0; i < 10 && !g.table.attempt?.revealSnapshot?.resolved; i++) {
    const step = botResolveStepOf(g)!;
    expect(step.preview).not.toMatch(/cannot be chosen/);
    g = run(g, step.press);
  }
  return g;
};

describe('Command Decisions after a prevented stop, for each victim of the random kill (#2161)', () => {
  const victims = crewOf(chosen)
    .filter((c) => c.card?.type === 'personnel')
    .map((c) => [c.card!.originalName!, c.id] as const);

  describe.each([RELAM, CHAKOTAY])('prevented by %s', (by) => {
    it.each(victims)('kills %s', (_name, victim) => {
      const done = pressAll(prevented(by, victim));
      expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
      expect(placeOf(done, victim)).toBe('discard');
      if (victim !== relam) expect(findInstanceAnywhere(done.table, relam)?.instance.stopped).toBeFalsy();
      const under = done.table.missions[mission].underMission;
      expect(under.map((c) => c.id)).toContain(dilemma);
    });
  });
});
