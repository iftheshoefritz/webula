// Issue #2636 (batch 13b-1 of #2361): Delegated Assignment, "When one of your unique [DS9] personnel is about to be
// stopped by a dilemma, stop two of your personnel present to make that [DS9] personnel present attributes +2 until the
// end of the turn instead."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
// interrupt response actions are optional." (Rulebook v4, Glossary › actions › Response actions, p. 15) ""Instead"
// dilemma effects do not prevent the effect they replace … Only the word "prevent" will prevent a dilemma effect from
// occurring in the first place." (Glossary › instead, p. 17) "If you meet all the requirements and pay all the costs for
// taking an action, you may take that action" (Glossary › actions › Effects, p. 15).
//
// Telepathic Deception, revealed at Bilana System, stops every personnel of the crew. Odo and Kira are unique [DS9]
// personnel; the non-unique [DS9] personnel is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { personnelAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick, triggerUseStepOf, type TriggerUsePick } from '../../../app/decks/practice/triggerUsePick';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { BOT_DELEGATED_CREW, PRACTICE_BOT_DELEGATED_TSV } from '../../../lib/practiceDeck';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const DELEGATED = 'Delegated Assignment';
const TEXT =
  'When one of your unique [DS9] personnel is about to be stopped by a dilemma, stop two of your personnel present to make that [DS9] personnel present attributes +2 until the end of the turn instead.';
const ODO = 'Odo Curzon Odo'; // unique [DS9], attributes 6
const KIRA = 'Kira Nerys Starfleet Emissary'; // unique [DS9]
const DATA = 'Data Commanding Officer';
const TESSA = 'Tessa Omond Temporal Conspirator'; // the fixture crew's own personnel
const DECEPTION = { title: 'Telepathic Deception', collectorsInfo: '2C024' };

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented [DS9] personnel that is not unique.
const COMMON = { ...rowNamed(ODO), name: 'Invented Common', originalName: 'Invented Common', title: 'Invented Common', unique: 'n' };

const withFlip = (table: TableState): GameState => {
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  return { ...initialGameState(table), log: [flip] };
};
const rows = (cards: (string | object)[]) => cards.map((c) => (typeof c === 'string' ? rowNamed(c) : c));
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
// The crew of `crew` and Tessa Omond, one of the fixture crew's own; the rest of that crew moved to the away team at the
// first mission, another group.
const deal = (crew: (string | object)[] = [ODO, DATA]): GameState => {
  const s = withFlip(dealRevealFixtureWithDeck(DECEPTION, true, { crew: rows(crew), hand: rows([DELEGATED]) }).table);
  const kept = new Set([...rows(crew).map((r) => r.originalName), TESSA]);
  const table = crewOf(s)
    .filter((c) => !kept.has(c.card?.originalName ?? ''))
    .reduce((t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }), s.table);
  return { ...s, table };
};
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState): TriggerOffer | undefined => triggerWindowOf(s)?.offers.find((o) => o.name === DELEGATED);
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const withTable = (s: GameState, table: TableState): GameState => ({ ...s, table });
const attributesOf = (s: GameState, id: string) => personnelAttributesOnTable(s.table, findInstanceAnywhere(s.table, id)!.instance);
const resolve = (s: GameState): GameState => {
  let r = s;
  for (let i = 0; i < 8 && !r.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(r); i++)
    r = gameReducer(r, botResolveStepOf(r)!.press);
  return r;
};

describe('the definition (#2636)', () => {
  it('is an optional prevent from the hand, with a cost of two stops present and a change of the personnel it is for', () => {
    const [ability] = cardDefinitionOf(DELEGATED)!.abilities;
    expect(ability).toMatchObject({ clause: TEXT, is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(DELEGATED)[0]).toMatchObject({
      source: 'hand',
      may: true,
      preventsOne: true,
      useCost: [{ kind: 'stop', of: { kind: 'yourPersonnel', count: 2, presentWithSubject: true } }],
      steps: [{ kind: 'modify', of: { kind: 'eventSubject' }, changes: { integrity: 2, cunning: 2, strength: 2 } }],
    });
  });
});

describe('Delegated Assignment (#2636)', () => {
  it('is offered on the pending stop of a unique [DS9] personnel with two other unstopped personnel present', () => {
    const s = deal();
    const offer = offerOf(s)!;
    expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'stop' });
    const step = triggerUseStepOf(offer, s.table, { target: offer.target }, jest.fn(), jest.fn())!;
    expect(new Set(step.cards.map((c) => c.card?.originalName))).toEqual(new Set([DATA, TESSA]));
  });

  it('is not offered for a non-unique [DS9] personnel, nor with one other personnel present', () => {
    expect(offerOf(deal([COMMON, DATA]))).toBeUndefined();
    const s = deal();
    const data = idOf(crewOf(s), DATA);
    // Data stopped, or in another group: only Tessa is present.
    expect(offerOf(withTable(s, tableReducer(s.table, { type: 'setStopped', ids: [data], stopped: true })))).toBeUndefined();
    const elsewhere = tableReducer(s.table, { type: 'move', id: data, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } });
    expect(offerOf(withTable(s, elsewhere))).toBeUndefined();
  });

  it('stops the two, leaves the [DS9] personnel unstopped and attributes +2 until the end of the turn', () => {
    const s = deal();
    const [odo, data, tessa, da] = [idOf(crewOf(s), ODO), idOf(crewOf(s), DATA), idOf(crewOf(s), TESSA), idOf(s.table.hand, DELEGATED)];
    const offer = offerOf(s)!;
    const before = attributesOf(s, odo);
    // One payment is not enough, and the [DS9] personnel himself is none.
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [data] })).toBe(s);
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [odo, data] })).toBe(s);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [data, tessa] });
    expect(stoppedOf(used, data)).toBe(true);
    expect(stoppedOf(used, tessa)).toBe(true);
    expect(stoppedOf(used, odo)).toBe(false);
    expect(zoneOf(used, da)).toBe('discard');
    expect(used.table.attempt?.revealSnapshot?.preventedActions?.[0]).toMatchObject({ op: 'stop', ids: [odo] });
    expect(used.table.turnTimed).toEqual([expect.objectContaining({ targetId: odo, changes: { integrity: 2, cunning: 2, strength: 2 } })]);
    expect(attributesOf(used, odo)).toMatchObject({
      integrity: before.integrity + 2,
      cunning: before.cunning + 2,
      strength: before.strength + 2,
    });
    expect(used.log.map(logEntryText).join('\n')).toMatch(/\+2/);
    // The Resolve goes on: Odo is not stopped, and keeps the +2 for the turn.
    const r = resolve(used);
    expect(stoppedOf(r, odo)).toBe(false);
    expect(attributesOf(r, odo)).toMatchObject({ integrity: before.integrity + 2 });
    const next = withTable(r, tableReducer(tableReducer(r.table, { type: 'endAttempt' }), { type: 'nextTurn' }));
    expect(next.table.turnTimed ?? []).toEqual([]);
    expect(attributesOf(next, odo)).toMatchObject({ integrity: before.integrity });
  });

  it('with two unique [DS9] personnel, names the one first, and the cost follows from him', () => {
    const s = deal([ODO, KIRA, DATA]);
    const [odo, kira, data, tessa] = [ODO, KIRA, DATA, TESSA].map((n) => idOf(crewOf(s), n));
    const offer = offerOf(s)!;
    expect(triggerUseNeedsPick(offer, s.table)).toBe(true);
    const onPick = jest.fn();
    const onUse = jest.fn();
    const first = triggerUseStepOf(offer, s.table, { target: offer.target }, onPick, onUse)!;
    expect(new Set(first.cards.map((c) => c.id))).toEqual(new Set([odo, kira]));
    first.onPay([kira]);
    const pick: TriggerUsePick = onPick.mock.calls[0][0];
    expect(pick.subject).toBe(kira);
    const second = triggerUseStepOf(offer, s.table, pick, onPick, onUse)!;
    expect(new Set(second.cards.map((c) => c.id))).toEqual(new Set([odo, data, tessa]));
    second.onPay([odo, data]);
    const action = onUse.mock.calls[0][0];
    expect(action).toMatchObject({ type: 'useTrigger', ids: [odo, data], subject: kira });
    const used = dispatch(s, action);
    expect(used.table.attempt?.revealSnapshot?.preventedActions?.[0]).toMatchObject({ op: 'stop', ids: [kira] });
    expect(used.table.turnTimed).toEqual([expect.objectContaining({ targetId: kira })]);
    expect(stoppedOf(used, kira)).toBe(false);
  });
});

describe('?fixture=bot-resolve-choice (#2636)', () => {
  // The page's fixture, with the cards it adds: Weyoun at the end of the crew, Delegated Assignment at the end of the hand.
  const dealChoice = (): GameState => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_BOT_DELEGATED_TSV, cardData));
    const crew = rows.filter((r: any) => BOT_DELEGATED_CREW.includes(r.originalName));
    const hand = rows.filter((r: any) => !crew.includes(r));
    return withFlip(dealRevealFixtureWithDeck('bot-resolve-choice', true, { crew, hand }).table);
  };

  it('offers the interrupt once the player chooses the unique [DS9] personnel for Covert Extraction, and the use keeps him unstopped', () => {
    const s = dealChoice();
    const weyoun = idOf(crewOf(s), BOT_DELEGATED_CREW[0]);
    expect(s.table.hand.at(-1)?.card?.originalName).toBe(DELEGATED);
    const chosen = dispatch(s, botResolveStepOf(s, [weyoun])!.press);
    const offer = offerOf(chosen)!;
    expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'stop', cards: [expect.objectContaining({ id: weyoun })] });
    const others = crewOf(chosen)
      .filter((c) => c.id !== weyoun && c.card?.type === 'personnel' && !c.stopped)
      .slice(0, 2)
      .map((c) => c.id);
    const before = attributesOf(chosen, weyoun);
    const used = dispatch(chosen, { type: 'useTrigger', target: offer.target, ids: others });
    expect(others.every((id) => stoppedOf(used, id))).toBe(true);
    const r = resolve(used);
    expect(stoppedOf(r, weyoun)).toBe(false);
    expect(attributesOf(r, weyoun)).toMatchObject({ cunning: before.cunning + 2 });
  });
});
