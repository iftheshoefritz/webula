// Issue #2093 (part A2 of #2008): `?fixture=bot-responses`, where the "about to" prevents of #2082 can be seen in the
// browser, and the page's pick of a trigger's use cost (`triggerUseStepOf`), which a `discardFromHand` cost needs.
//
// Relam: "When this personnel is about to be stopped by a dilemma, you may discard an event from hand to prevent that."
// Command Decisions: "Choose a personnel who has Leadership or Officer to be stopped. If you cannot, randomly select a
// personnel to be killed."
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
// (Rulebook v4, Glossary › actions › Response actions, p. 15)
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { BOT_REVEAL_FIXTURES, botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick, triggerUseStepOf, type TriggerUsePick } from '../../../app/decks/practice/triggerUsePick';
import { BOT_RESPONSES_CREW, PRACTICE_BOT_RESPONSES_TSV, SECURITY_DRILLS_TITLE } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const RELAM = 'Relam';
const CHAKOTAY = 'Revised Chakotay Imposturous First Officer';

// The deal the page makes: the TSV's crew to the crew, Security Drills to the core, the rest to the end of the hand
// (`botCostsFixtureExtras` in `PracticeTable`).
const deal = (): GameState => {
  const rows = extractDrawDeck(deckFromTsv(PRACTICE_BOT_RESPONSES_TSV, cardData));
  const crew = rows.filter((r: any) => BOT_RESPONSES_CREW.includes(r.originalName));
  const core = rows.filter((r: any) => r.originalName === SECURITY_DRILLS_TITLE);
  const hand = rows.filter((r: any) => !crew.includes(r) && !core.includes(r));
  const { table } = dealRevealFixtureWithDeck('bot-responses', true, { crew, core, hand });
  // The log holds the flip, as the page's does.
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
const choose = (s: GameState, id: string): GameState => {
  const step = botResolveStepOf(s, [id])!;
  expect(step.stops).toBe(true);
  return run(s, step.press);
};
const offerOf = (s: GameState, name: string): TriggerOffer => triggerWindowOf(s)!.offers.find((o) => o.name === name)!;

describe('?fixture=bot-responses (#2093)', () => {
  it('reveals Command Decisions at Bilana System', () => {
    expect(BOT_REVEAL_FIXTURES['bot-responses']).toEqual({ title: 'Command Decisions', collectorsInfo: '1S017', beneath: true });
    const s = deal();
    expect(s.table.dilemmaStack[0].card?.collectorsinfo).toBe('1s17');
    expect(s.table.attempt?.missionIndex).toBe(2);
  });

  it('deals Relam, Revised Chakotay, Shran (#2166) and Lore (#2167) at the end of the crew, Security Drills in the core, Chakotay at the end of the hand', () => {
    const s = deal();
    expect(
      crewOf(s)
        .slice(-BOT_RESPONSES_CREW.length)
        .map((c) => c.card?.originalName),
    ).toEqual(BOT_RESPONSES_CREW);
    expect(s.table.core.at(-1)?.card?.originalName).toBe(SECURITY_DRILLS_TITLE);
    expect(s.table.hand.at(-1)?.card?.originalName).toBe('Chakotay First Officer');
    // Relam's cost: the events of the bot table's hand.
    expect(s.table.hand.filter((c) => c.card?.type === 'event').length).toBeGreaterThan(0);
  });

  it('stops the Resolve before the stop once Relam is chosen, with both prevents in the window, Relam first', () => {
    const s = deal();
    const chosen = choose(s, named(crewOf(s), RELAM)!.id);
    const window = triggerWindowOf(chosen)!;
    expect(window.stage).toBe('prevent');
    expect(window.offers.map((o) => o.name)).toEqual([RELAM, CHAKOTAY]);
    expect(botResolveStepOf(chosen)?.stops).toBe(true);
  });

  // Lore The One (#2167): "While this personnel is facing a dilemma, he cannot be stopped." "When a card has a player
  // choose a card to perform an action, if that card cannot perform that action, that card cannot be chosen."
  // (Rulebook v4, "2. Execute Orders" › "Facing Dilemmas", p. 11)
  it('refuses Lore The One as the choice of Command Decisions, and the Resolve waits for another', () => {
    const s = deal();
    const lore = named(crewOf(s), 'Lore The One')!.id;
    expect(botResolveOf(s.table, undefined, [lore])).toMatchObject({
      pending: true,
      preview: 'Choose 1 personnel to be stopped; A selected personnel cannot be chosen',
    });
    expect(botResolveStepOf(s, [lore])).toBeNull();
  });
});

describe("the page's pick of a trigger's use cost (#2093)", () => {
  // The page's state and dispatch, without React.
  const drive = (s: GameState, offer: TriggerOffer) => {
    let pick: TriggerUsePick = { target: offer.target };
    const used: GameAction[] = [];
    const step = () =>
      triggerUseStepOf(
        offer,
        s.table,
        pick,
        (p) => (pick = p),
        (a) => used.push(a),
      );
    return { step, used };
  };

  it("Relam's offer lists only the events of the hand, and dispatches `useTrigger` with the picked ids", () => {
    const s = deal();
    const relam = named(crewOf(s), RELAM)!.id;
    const chosen = choose(s, relam);
    const offer = offerOf(chosen, RELAM);
    expect(triggerUseNeedsPick(offer, chosen.table)).toBe(true);
    const { step, used } = drive(chosen, offer);
    const first = step()!;
    const events = chosen.table.hand.filter((c) => c.card?.type === 'event').map((c) => c.id);
    // A card that fails the test cannot be picked: Chakotay First Officer, a personnel, is not listed.
    expect(first.cards.map((c) => c.id)).toEqual(events);
    expect(first.count).toBe(1);
    first.onPay([events[0]]);
    expect(used).toEqual([{ type: 'useTrigger', target: offer.target, ids: [events[0]] }]);
    // The page's dispatch rolls the "if you cannot" branch's kill; the event goes to the discard pile and Relam stays.
    const after = run(chosen, withShuffleOrders(chosen.table, used[0], chosen.log));
    expect(findInstanceAnywhere(after.table, events[0])?.zone).toBe('discard');
    expect(after.table.attempt?.revealSnapshot?.preventedActions).toEqual([{ index: 0, op: 'stop', ids: [relam] }]);
  });

  it("Revised Chakotay's offer lists only a card titled Chakotay, and needs no subject for a one-personnel stop", () => {
    const s = deal();
    const chosen = choose(s, named(crewOf(s), RELAM)!.id);
    const offer = offerOf(chosen, CHAKOTAY);
    const { step, used } = drive(chosen, offer);
    const first = step()!;
    const titled = named(chosen.table.hand, 'Chakotay First Officer')!.id;
    expect(first.cards.map((c) => c.id)).toEqual([titled]);
    first.onPay([titled]);
    expect(used).toEqual([{ type: 'useTrigger', target: offer.target, ids: [titled] }]);
  });

  it('asks for the personnel after the cost when a one-subject prevent has several to choose from', () => {
    const s = deal();
    const chosen = choose(s, named(crewOf(s), RELAM)!.id);
    const offer = offerOf(chosen, CHAKOTAY);
    const [a, b] = crewOf(chosen)
      .slice(0, 2)
      .map((c) => c.id);
    // The same offer on an action of two personnel present with him.
    const two: TriggerOffer = {
      ...offer,
      event: { ...offer.event, cards: [a, b].map((id) => ({ id, name: id })) } as TriggerOffer['event'],
    };
    const { step, used } = drive(chosen, two);
    const titled = named(chosen.table.hand, 'Chakotay First Officer')!.id;
    step()!.onPay([titled]);
    expect(used).toEqual([]);
    const subject = step()!;
    expect(subject.action).toBe('Prevent');
    expect(subject.cards.map((c) => c.id)).toEqual([a, b]);
    subject.onPay([b]);
    expect(used).toEqual([{ type: 'useTrigger', target: offer.target, ids: [titled], subject: b }]);
  });
});
