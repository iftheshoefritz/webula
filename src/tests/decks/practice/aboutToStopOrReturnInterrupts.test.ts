// Issue #2621 (batch 13a of #2361): the interrupts used when your personnel is about to be stopped, or the dilemma it
// faces is about to return to the dilemma pile.
//
// Precautionary Measures: "When your [DS9] personnel is about to be stopped by a dilemma, stop one of your [E] personnel
// present to prevent that."
// Vorta Discipline: "When your Founder or Vorta is about to be stopped, stop your Jem'Hadar present with him or her to
// prevent that. Order - …" (the Order is #2646, vortaDisciplineOrder.test.ts)
// Essential Regrets: "When your personnel with Integrity>6 is facing a dilemma that is about to return to its owner's
// dilemma pile, stop that personnel to overcome that dilemma."
// Analyze: "When an opponent's dilemma that your [Bor] personnel is facing is about to be returned to its owner's
// dilemma pile, overcome that dilemma instead."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
// interrupt response actions are optional." (Rulebook v4, Glossary › actions › Response actions, p. 15) "If you meet all
// the requirements and pay all the costs for taking an action, you may take that action" (Glossary › actions › Effects,
// p. 15). "A dilemma being placed beneath a mission for any reason is being overcome." (Glossary › dilemmas, p. 17)
//
// Telepathic Deception, revealed at Bilana System, stops every personnel of the crew; Ostensible Malfunction returns to
// the dilemma pile. The [DS9] and [E] personnel are real cards; the one with both icons is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { aboutToReturnTriggersOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick, triggerUseStepOf, type TriggerUsePick } from '../../../app/decks/practice/triggerUsePick';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const PRECAUTIONARY = 'Precautionary Measures';
const VORTA_DISCIPLINE = 'Vorta Discipline';
const REGRETS = 'Essential Regrets';
const ANALYZE = 'Analyze';
const ODO = 'Odo Curzon Odo'; // [DS9]
const KIRA = 'Kira Nerys Starfleet Emissary'; // [DS9]
const DATA = 'Data Commanding Officer'; // [E]
const GELNON = 'Gelnon Aloof Tactician'; // Vorta
const IXTANA = "Ixtana'Rax Honored Elder"; // Jem'Hadar
const TASHA = 'Tasha Yar Tactical Officer'; // Integrity 7
const DRONE = 'Annexation Drone'; // [Bor]
const DECEPTION = { title: 'Telepathic Deception', collectorsInfo: '2C024' };
const RETURNING = { title: 'Ostensible Malfunction', collectorsInfo: '65V003' };

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented personnel with both [DS9] and [E].
const BOTH = { ...rowNamed(ODO), name: 'Invented Both', originalName: 'Invented Both', title: 'Invented Both', icons: '[Cmd][DS9][E]' };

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
const dealAt = (dilemma: typeof DECEPTION, hand: string[], crew: (string | object)[]): GameState =>
  withFlip(dealRevealFixtureWithDeck(dilemma, true, { crew: rows(crew), hand: rows(hand) }).table);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => triggerWindowOf(s)?.offers.find((o) => o.name === name);
const returnOffer = (s: GameState, name: string) => aboutToReturnTriggersOf(s).find((o) => o.name === name);
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const withTable = (s: GameState, table: TableState): GameState => ({ ...s, table });

describe('the definitions (#2621)', () => {
  it.each([
    [
      PRECAUTIONARY,
      'When your [DS9] personnel is about to be stopped by a dilemma, stop one of your [E] personnel present to prevent that.',
    ],
    [VORTA_DISCIPLINE, "When your Founder or Vorta is about to be stopped, stop your Jem'Hadar present with him or her to prevent that."],
  ])('%s: an optional prevent from the hand, its stop cost present with the personnel it prevents for', (title, text) => {
    const [ability] = cardDefinitionOf(title)!.abilities;
    expect(ability).toMatchObject({ clause: text, is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(title)[0]).toMatchObject({
      source: 'hand',
      may: true,
      preventsOne: true,
      useCost: [{ kind: 'stop', of: { kind: 'yourPersonnel', presentWithSubject: true } }],
    });
  });

  it.each([
    [
      REGRETS,
      "When your personnel with Integrity>6 is facing a dilemma that is about to return to its owner's dilemma pile, stop that personnel to overcome that dilemma.",
    ],
    [
      ANALYZE,
      "When an opponent's dilemma that your [Bor] personnel is facing is about to be returned to its owner's dilemma pile, overcome that dilemma instead.",
    ],
  ])('%s: an optional response from the hand to the return, which places the dilemma beneath the attempted mission', (title, text) => {
    const [ability] = cardDefinitionOf(title)!.abilities;
    expect(ability).toMatchObject({ clause: text, opens: { when: 'dilemma.aboutToReturn' } });
    expect(triggerRowsOf(title)[0]).toMatchObject({
      source: 'hand',
      may: true,
      steps: [{ kind: 'place', of: { kind: 'overcomeDilemma' }, to: { kind: 'beneathMission', attempted: true } }],
    });
  });
});

describe('Precautionary Measures (#2621)', () => {
  // The fixture crew's own [E] personnel, Tessa Omond, moved to the away team at the first mission, another group.
  const deal = (crew: (string | object)[] = [ODO, DATA]): GameState => {
    const s = dealAt(DECEPTION, [PRECAUTIONARY], crew);
    const tessa = idOf(crewOf(s), 'Tessa Omond Temporal Conspirator');
    return withTable(s, tableReducer(s.table, { type: 'move', id: tessa, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }));
  };

  it('is offered on the pending stop of a [DS9] personnel with an unstopped [E] personnel in the same crew', () => {
    const s = deal();
    const offer = offerOf(s, PRECAUTIONARY)!;
    expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'stop' });
    // One [DS9] personnel: no personnel to name, only the [E] one to stop.
    const step = triggerUseStepOf(offer, s.table, { target: offer.target }, jest.fn(), jest.fn())!;
    expect(step.cards.map((c) => c.card?.originalName)).toEqual([DATA]);
  });

  it('is not offered with no [E] personnel, a stopped one, one in another group, or the [DS9] personnel himself', () => {
    expect(offerOf(deal([ODO]), PRECAUTIONARY)).toBeUndefined();
    const s = deal();
    const data = idOf(crewOf(s), DATA);
    expect(offerOf(withTable(s, tableReducer(s.table, { type: 'setStopped', ids: [data], stopped: true })), PRECAUTIONARY)).toBeUndefined();
    const elsewhere = tableReducer(s.table, { type: 'move', id: data, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } });
    expect(zoneOf(withTable(s, elsewhere), data)).not.toBe(zoneOf(s, data));
    expect(offerOf(withTable(s, elsewhere), PRECAUTIONARY)).toBeUndefined();
    expect(offerOf(deal([BOTH]), PRECAUTIONARY)).toBeUndefined();
    // Nor for a dilemma's stop with no [DS9] personnel.
    expect(offerOf(deal([DATA]), PRECAUTIONARY)).toBeUndefined();
  });

  it('stops the [E] personnel, prevents the stop of the [DS9] one only, and discards the interrupt', () => {
    const s = deal();
    const [odo, data, pm] = [idOf(crewOf(s), ODO), idOf(crewOf(s), DATA), idOf(s.table.hand, PRECAUTIONARY)];
    const offer = offerOf(s, PRECAUTIONARY)!;
    // The [DS9] personnel himself is no payment.
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [odo] })).toBe(s);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [data] });
    expect(stoppedOf(used, data)).toBe(true);
    expect(stoppedOf(used, odo)).toBe(false);
    expect(zoneOf(used, pm)).toBe('discard');
    const prevented = used.table.attempt?.revealSnapshot?.preventedActions ?? [];
    expect(prevented).toHaveLength(1);
    expect(prevented[0]).toMatchObject({ op: 'stop', ids: [odo] });
    // The Resolve goes on: the others are stopped, Odo is not.
    let r = used;
    for (let i = 0; i < 6 && !r.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(r); i++)
      r = gameReducer(r, botResolveStepOf(r)!.press);
    expect(stoppedOf(r, odo)).toBe(false);
  });

  it('with two [DS9] personnel, names the one first, and the cost follows from him', () => {
    const s = deal([ODO, KIRA, DATA]);
    const [odo, kira, data] = [ODO, KIRA, DATA].map((n) => idOf(crewOf(s), n));
    const offer = offerOf(s, PRECAUTIONARY)!;
    expect(triggerUseNeedsPick(offer, s.table)).toBe(true);
    const onPick = jest.fn();
    const onUse = jest.fn();
    const first = triggerUseStepOf(offer, s.table, { target: offer.target }, onPick, onUse)!;
    expect(first.action).toBe('Prevent');
    expect(new Set(first.cards.map((c) => c.id))).toEqual(new Set([odo, kira]));
    first.onPay([kira]);
    const pick: TriggerUsePick = onPick.mock.calls[0][0];
    expect(pick.subject).toBe(kira);
    const second = triggerUseStepOf(offer, s.table, pick, onPick, onUse)!;
    expect(second.action).toBe('Stop');
    expect(second.cards.map((c) => c.id)).toEqual([data]);
    second.onPay([data]);
    const action = onUse.mock.calls[0][0];
    expect(action).toMatchObject({ type: 'useTrigger', ids: [data], subject: kira });
    const used = dispatch(s, action);
    expect(used.table.attempt?.revealSnapshot?.preventedActions?.[0]).toMatchObject({ op: 'stop', ids: [kira] });
    expect(stoppedOf(used, data)).toBe(true);
  });
});

describe('Vorta Discipline (#2621)', () => {
  const deal = (crew: string[] = [GELNON, IXTANA]) => dealAt(DECEPTION, [VORTA_DISCIPLINE], crew);

  it("is offered on the pending stop of a Vorta with a Jem'Hadar present, and not without one", () => {
    expect(offerOf(deal(), VORTA_DISCIPLINE)).toBeDefined();
    expect(offerOf(deal([GELNON]), VORTA_DISCIPLINE)).toBeUndefined();
    expect(offerOf(deal([IXTANA]), VORTA_DISCIPLINE)).toBeUndefined();
  });

  it("stops the Jem'Hadar and prevents the Vorta's stop", () => {
    const s = deal();
    const [gelnon, ixtana] = [idOf(crewOf(s), GELNON), idOf(crewOf(s), IXTANA)];
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, VORTA_DISCIPLINE)!.target, ids: [ixtana] });
    expect(stoppedOf(used, ixtana)).toBe(true);
    expect(used.table.attempt?.revealSnapshot?.preventedActions?.[0]).toMatchObject({ op: 'stop', ids: [gelnon] });
    expect(zoneOf(used, idOf(s.table.hand, VORTA_DISCIPLINE))).toBe('discard');
  });

  it('is not offered for a stop that is not pending from a dilemma', () => {
    // With no dilemma's action pending (before the flip of Telepathic Deception is in the log), no offer.
    const s = deal();
    expect(offerOf({ ...s, log: [] }, VORTA_DISCIPLINE)).toBeUndefined();
  });
});

describe('Essential Regrets (#2621)', () => {
  const deal = (crew: string[] = [TASHA]) => dealAt(RETURNING, [REGRETS], crew);
  // A change of the attempt (#1835) to the integrity of the personnel `id`.
  const timed = (s: GameState, id: string, integrity: number): GameState =>
    withTable(s, {
      ...s.table,
      attempt: { ...s.table.attempt!, timed: [{ title: 'Invented', sourceId: 'invented', targetId: id, changes: { integrity } }] },
    });

  it('the return event lists the unstopped personnel facing the dilemma', () => {
    const s = deal();
    const offer = returnOffer(s, REGRETS)!;
    expect(offer.event.kind === 'aboutToReturn' && offer.event.personnel.map((p) => p.id)).toEqual(
      crewOf(s)
        .filter((c) => c.card?.type === 'personnel' && !c.stopped)
        .map((c) => c.id),
    );
  });

  it('is offered while a facing personnel has a current Integrity above 6, and not otherwise', () => {
    const s = deal();
    expect(returnOffer(s, REGRETS)).toBeDefined();
    expect(returnOffer(deal([]), REGRETS)).toBeUndefined();
    // Printed 7, lowered to 6 for the attempt: no offer.
    expect(returnOffer(timed(s, idOf(crewOf(s), TASHA), -1), REGRETS)).toBeUndefined();
    // Printed 6, raised to 7 for the attempt: offered, and that personnel is the cost.
    const plain = deal([]);
    const simmons = idOf(crewOf(plain), 'Simmons');
    const raised = timed(plain, simmons, 1);
    const offer = returnOffer(raised, REGRETS)!;
    expect(offer).toBeDefined();
    const step = triggerUseStepOf(offer, raised.table, { target: offer.target }, jest.fn(), jest.fn())!;
    expect(step.cards.map((c) => c.id)).toEqual([simmons]);
  });

  it('stops the chosen personnel and places the dilemma beneath the attempted mission, with no pick and no return', () => {
    const s = deal();
    const tasha = idOf(crewOf(s), TASHA);
    const top = s.table.dilemmaStack[0];
    const attempted = s.table.attempt!.missionIndex;
    const used = dispatch(s, { type: 'useTrigger', target: returnOffer(s, REGRETS)!.target, ids: [tasha] });
    expect(stoppedOf(used, tasha)).toBe(true);
    expect(used.table.missions[attempted].underMission.map((c) => c.id)).toContain(top.id);
    expect(used.table.dilemmaPile.some((c) => c.id === top.id)).toBe(false);
    expect(used.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(zoneOf(used, idOf(s.table.hand, REGRETS))).toBe('discard');
    expect(gameEventsOf(used.log.at(-1)!, used.table, used.log.at(-2)).some((e) => e.kind === 'dilemmaOvercome')).toBe(false);
  });
});

describe('Analyze (#2621)', () => {
  const deal = (crew: string[] = [DRONE]) => dealAt(RETURNING, [ANALYZE], crew);

  it('is offered only while a [Bor] personnel faces the returning dilemma', () => {
    expect(returnOffer(deal(), ANALYZE)).toBeDefined();
    expect(returnOffer(deal([]), ANALYZE)).toBeUndefined();
  });

  it('has no cost, and places the dilemma beneath the attempted mission instead of its return', () => {
    const s = deal();
    const top = s.table.dilemmaStack[0];
    const attempted = s.table.attempt!.missionIndex;
    const offer = returnOffer(s, ANALYZE)!;
    expect(triggerUseNeedsPick(offer, s.table)).toBe(false);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target });
    expect(used.table.missions[attempted].underMission.map((c) => c.id)).toContain(top.id);
    expect(used.table.dilemmaPile.some((c) => c.id === top.id)).toBe(false);
    expect(zoneOf(used, idOf(s.table.hand, ANALYZE))).toBe('discard');
  });
});
