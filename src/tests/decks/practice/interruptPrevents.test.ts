// Issue #2083 (part B of #2008): Escape and The Central Command, interrupts that prevent a dilemma's pending action from
// the hand, on `?fixture=bot-responses` with Rusot Proud Nationalist in the crew and both interrupts in the hand.
//
// Escape: "When any number of your personnel facing a dilemma are about to be killed or placed in an opponent's brig,
// discard a random card from hand to prevent that. Those personnel are stopped instead."
// The Central Command: "When any number of your [Car] Officer and/or [Car] Treachery personnel are about to be stopped
// by a dilemma, discard the top three cards of your deck to prevent up to three of those personnel from being stopped.
// Remove this interrupt from the game."
// Command Decisions: "Choose a personnel who has Leadership or Officer to be stopped. If you cannot, randomly select a
// personnel to be killed."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. If a
// card, action, or effect is prevented, no further response actions to that card, action, or effect may be taken. …
// All interrupt response actions are optional." (Rulebook v4, Glossary › actions › Response actions, p. 15)
// "Only the word "prevent" will prevent a dilemma effect from occurring in the first place." (Glossary › instead, p. 17)
// "When game text instructs you to remove a card from the game, do not place it in any discard pile." (Glossary ›
// remove from the game, p. 19)
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { handPlayableOf } from '../../../app/decks/practice/handPlayable';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick, triggerUseStepOf, type TriggerUsePick } from '../../../app/decks/practice/triggerUsePick';
import { isPreventedAction } from '../../../lib/dilemmaBot/pile/resolve';
import {
  BOT_INTERRUPTS_CREW,
  BOT_RESPONSES_CREW,
  PRACTICE_BOT_INTERRUPTS_TSV,
  PRACTICE_BOT_RESPONSES_TSV,
  SECURITY_DRILLS_TITLE,
} from '../../../lib/practiceDeck';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ESCAPE = 'Escape';
const TCC = 'The Central Command';
const RUSOT = 'Rusot Proud Nationalist';

// The deal the page makes for `?fixture=bot-responses`, with the cards of #2083 after those of #2093.
const deal = (): GameState => {
  const rows = extractDrawDeck(deckFromTsv(`${PRACTICE_BOT_RESPONSES_TSV}\n${PRACTICE_BOT_INTERRUPTS_TSV}`, cardData));
  const crewNames = [...BOT_RESPONSES_CREW, ...BOT_INTERRUPTS_CREW];
  const crew = rows.filter((r: any) => crewNames.includes(r.originalName));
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
// The page's dispatch: the action with its rolls (`withShuffleOrders`).
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const named = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name);
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const choose = (s: GameState, id: string): GameState => run(s, botResolveStepOf(s, [id])!.press);
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => triggerWindowOf(s)?.offers.find((o) => o.name === name);
const takeOffer = (s: GameState, name: string, extra: Partial<Extract<GameAction, { type: 'useTrigger' }>> = {}) =>
  dispatch(s, { type: 'useTrigger', target: offerOf(s, name)!.target, ...extra });

// Rusot chosen for Command Decisions' stop, The Central Command used (`used`), and the Resolve pressed past the prevented
// stop and the branch's select (`s`): the kill of the "if you cannot" branch pends.
const afterCentralCommand = () => {
  const before = deal();
  const rusot = named(crewOf(before), RUSOT)!.id;
  const used = takeOffer(choose(before, rusot), TCC);
  let s = used;
  for (let i = 0; i < 5 && !offerOf(s, ESCAPE) && !s.table.attempt?.revealSnapshot?.resolved; i++) s = run(s, botResolveStepOf(s)!.press);
  return { rusot, before, used, s };
};

describe('the rows of the interrupts (#2083)', () => {
  it('are optional prevents from the hand', () => {
    const [escape] = triggerRowsOf(ESCAPE);
    expect(escape).toMatchObject({
      source: 'hand',
      may: true,
      useCost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
      instead: 'stop',
    });
    const [tcc] = triggerRowsOf(TCC);
    expect(tcc).toMatchObject({
      source: 'hand',
      may: true,
      useCost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 3 } }],
      preventsUpTo: 3,
      removeFromGame: true,
    });
  });
});

describe('The Central Command (#2083)', () => {
  it('is offered from the hand before the stop of a [Car] Officer, and Escape is not', () => {
    const s = deal();
    const chosen = choose(s, named(crewOf(s), RUSOT)!.id);
    const offer = offerOf(chosen, TCC)!;
    expect(offer.source?.id).toBe(named(chosen.table.hand, TCC)!.id);
    expect(offerOf(chosen, ESCAPE)).toBeUndefined();
    // Rusot alone is stopped: no pick.
    expect(triggerUseNeedsPick(offer, chosen.table)).toBe(false);
  });

  it('is not offered for the stop of a personnel who is not [Car]', () => {
    const s = deal();
    const chosen = choose(s, named(crewOf(s), 'Relam')!.id);
    expect(offerOf(chosen, TCC)).toBeUndefined();
  });

  it('is not offered with fewer than three cards in the draw deck', () => {
    const s = deal();
    const short = { ...s, table: { ...s.table, drawDeck: s.table.drawDeck.slice(0, 2) } };
    expect(offerOf(choose(short, named(crewOf(short), RUSOT)!.id), TCC)).toBeUndefined();
  });

  it('discards the top three cards of the draw deck, prevents the stop, and is removed from the game', () => {
    const { used: s, before, rusot } = afterCentralCommand();
    const top = before.table.drawDeck.slice(0, 3).map((c) => c.id);
    for (const id of top) expect(findInstanceAnywhere(s.table, id)?.zone).toBe('discard');
    const tcc = findInstanceAnywhere(s.table, named(before.table.hand, TCC)!.id)!;
    expect(tcc.zone).toBe('discard');
    expect(tcc.instance.removedFromGame).toBe(true);
    expect(s.table.attempt?.revealSnapshot?.preventedActions).toEqual([{ index: 0, op: 'stop', ids: [rusot] }]);
    expect(findInstanceAnywhere(s.table, rusot)?.instance.stopped).toBeFalsy();
    expect(logEntryText(s.log.at(-1)!)).toMatch(
      /^The Central Command: discarded .+ from the top of the draw deck, then prevented Rusot .* from being stopped, then removed The Central Command from the game$/,
    );
  });

  it('prevents for at most three of the matching personnel, chosen by the player; the others stay stopped', () => {
    const s = deal();
    const chosen = choose(s, named(crewOf(s), RUSOT)!.id);
    const offer = offerOf(chosen, TCC)!;
    // The same offer on a stop of five personnel, four of them [Car] Officers (Rusot standing in for each).
    const rusot = named(crewOf(chosen), RUSOT)!;
    const others = crewOf(chosen)
      .filter((c) => c.id !== rusot.id)
      .slice(0, 4);
    const asCar = (c: CardInstance): CardInstance => ({ ...c, card: { ...rusot.card } });
    const crewIds = new Set(others.slice(0, 3).map((c) => c.id));
    const table = {
      ...chosen.table,
      missions: chosen.table.missions.map((m) => ({
        ...m,
        ships: m.ships.map((sh) => ({ ...sh, crew: sh.crew?.map((c) => (crewIds.has(c.id) ? asCar(c) : c)) })),
      })),
    };
    const ids = [rusot.id, ...others.map((c) => c.id)];
    const five: TriggerOffer = { ...offer, event: { ...offer.event, cards: ids.map((id) => ({ id, name: id })) } as TriggerOffer['event'] };
    let pick: TriggerUsePick = { target: offer.target };
    const used: GameAction[] = [];
    expect(triggerUseNeedsPick(five, table)).toBe(true);
    const step = triggerUseStepOf(
      five,
      table,
      pick,
      (p) => (pick = p),
      (a) => used.push(a),
    )!;
    expect(step).toMatchObject({ action: 'Prevent', count: 3, upTo: true });
    // The fifth, not [Car], is no candidate.
    expect(step.cards.map((c) => c.id)).toEqual(ids.slice(0, 4));
    step.onPay(ids.slice(0, 3));
    expect(used).toEqual([{ type: 'useTrigger', target: offer.target, subjects: ids.slice(0, 3) }]);
  });

  it('refuses a use that names four personnel, or one who is not a candidate', () => {
    const s = deal();
    const rusot = named(crewOf(s), RUSOT)!.id;
    const chosen = choose(s, rusot);
    const target = offerOf(chosen, TCC)!.target;
    const relam = named(crewOf(chosen), 'Relam')!.id;
    expect(run(chosen, { type: 'useTrigger', target, subjects: [relam] })).toBe(chosen);
    expect(run(chosen, { type: 'useTrigger', target, subjects: [rusot, rusot] })).toBe(chosen);
  });
});

describe('Escape (#2083)', () => {
  it('is offered from the hand on the random kill that The Central Command reaches', () => {
    const { s } = afterCentralCommand();
    const offer = offerOf(s, ESCAPE)!;
    expect(offer).toBeDefined();
    expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'kill' });
    expect(offer.source?.id).toBe(named(s.table.hand, ESCAPE)!.id);
    expect(triggerUseNeedsPick(offer, s.table)).toBe(false);
  });

  it('stops the personnel instead of the kill, discards one random other card, and goes to the discard pile', () => {
    const { s } = afterCentralCommand();
    const offer = offerOf(s, ESCAPE)!;
    const killed = offer.event.kind === 'aboutTo' ? offer.event.cards.map((c) => c.id!) : [];
    expect(killed).toHaveLength(1);
    const escape = named(s.table.hand, ESCAPE)!.id;
    const action = withShuffleOrders(s.table, { type: 'useTrigger', target: offer.target }, s.log) as Extract<
      GameAction,
      { type: 'useTrigger' }
    >;
    // The page rolls the card; it is never Escape itself.
    expect(action.ids).toHaveLength(1);
    expect(action.ids![0]).not.toBe(escape);
    const after = run(s, action);
    expect(findInstanceAnywhere(after.table, action.ids![0])?.zone).toBe('discard');
    expect(after.table.hand).toHaveLength(s.table.hand.length - 2);
    expect(findInstanceAnywhere(after.table, escape)?.zone).toBe('discard');
    expect(findInstanceAnywhere(after.table, escape)?.instance.removedFromGame).toBeFalsy();
    const found = findInstanceAnywhere(after.table, killed[0])!;
    expect(found.zone).not.toBe('discard');
    expect(found.instance.stopped).toBe(true);
    const prevented = after.table.attempt?.revealSnapshot?.preventedActions?.at(-1);
    expect(prevented).toMatchObject({ op: 'kill', ids: killed, instead: 'stop' });
    expect(isPreventedAction(JSON.parse(JSON.stringify(prevented)))).toBe(true);
    // No more response to the prevented kill.
    expect(offerOf(after, ESCAPE)).toBeUndefined();
  });

  it('pays the same card twice running from the rolled id, with the record of before the cost steps (#2341)', () => {
    const { s } = afterCentralCommand();
    const target = offerOf(s, ESCAPE)!.target;
    const escape = named(s.table.hand, ESCAPE)!.id;
    const rolled = s.table.hand.find((c) => c.id !== escape)!;
    // The reducer rolls nothing: the action carries the id, as a replay of the log does.
    const first = run(s, { type: 'useTrigger', target, ids: [rolled.id] });
    const second = run(s, { type: 'useTrigger', target, ids: [rolled.id] });
    expect(second.table).toEqual(first.table);
    expect(findInstanceAnywhere(first.table, rolled.id)?.zone).toBe('discard');
    // The use is nested in the dilemma's entry; its cost record keeps the flat shape of before the steps.
    expect(rolled.card?.originalName).toBe('Tricorder');
    expect(JSON.stringify(first.log)).toContain('"cost":{"discarded":["Tricorder"],"played":"discarded"}');
    // The interrupt itself is no candidate of its random discard.
    expect(run(s, { type: 'useTrigger', target, ids: [escape] })).toBe(s);
  });

  it('discards the same card after an undo and a redo, and the save keeps it', () => {
    const { s } = afterCentralCommand();
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, ESCAPE)!.target });
    const redone = run(used, { type: 'undo' }, { type: 'redo' });
    expect(redone.table).toEqual(used.table);
    const reloaded = JSON.parse(JSON.stringify(used)) as GameState;
    expect(reloaded.table.discard.map((c) => c.id)).toEqual(used.table.discard.map((c) => c.id));
    expect(reloaded.log.at(-1)).toEqual(used.log.at(-1));
  });

  it('is not offered on a stop, nor with no other card in the hand', () => {
    const s = deal();
    const chosen = choose(s, named(crewOf(s), RUSOT)!.id);
    expect(offerOf(chosen, ESCAPE)).toBeUndefined();
    const { s: after } = afterCentralCommand();
    const escape = named(after.table.hand, ESCAPE)!;
    expect(offerOf({ ...after, table: { ...after.table, hand: [escape] } }, ESCAPE)).toBeUndefined();
  });
});

describe('the playable cards of the hand in a response window (#2998)', () => {
  const playableNames = (s: GameState) => {
    const playable = handPlayableOf({
      table: s.table,
      log: s.log,
      resolveEvents: true,
      checkRules: false,
      orderPlayableIds: new Set(),
      abilityOffers: [],
      triggerWindow: triggerWindowOf(s),
    });
    return s.table.hand.filter((c) => playable.get(c.id)?.playable).map((c) => c.card?.originalName);
  };

  it('are the interrupts the window offers from the hand, and none before the window opens', () => {
    const before = deal();
    expect(playableNames(before)).toEqual([]);
    expect(playableNames(choose(before, named(crewOf(before), RUSOT)!.id))).toEqual([TCC]);
  });
});
