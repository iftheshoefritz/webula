// Issue #2846 (part 5a-1 of #2764): prevents of a dilemma's pending stop, built on `preventAboutTo` and the existing
// costs and limits.
//
// Kathryn Janeway Mindful Keeper: "When any number of your [Voy] personnel present with a cost of 1 or less are about to
// be stopped by a dilemma, you may stop this personnel to prevent that."
// T'Rul Guarded Attache: "When this personnel is about to be stopped or killed by a dilemma, you may discard a [DS9]
// personnel from hand to prevent that. You may do this only once each turn."
// Chakotay Bridge Between Two Crews: "When your [Fed] personnel present is about to be stopped by a dilemma, you may
// destroy an event in your core to prevent that."
// T'Pol Overbearing Observer: "When your [SF] personnel present is about to be stopped by a dilemma at a [SF] mission, if
// a dilemma beneath this mission has the same cost as that dilemma, you may discard a card from hand to prevent that."
// Williams Starfleet Commander: "When your [SF] personnel present is about to be stopped, if this personnel is facing a
// dilemma, you may stop this personnel to prevent that."
// Gowron Sole Leader of the Empire: "When your Honor Klingon is about to be stopped or killed by a dilemma, you may
// discard a Treachery Klingon from hand to prevent that. You may do this only once each turn."
// Odo Stalwart Ally: "When any number of your Dissidents present are about to be stopped by a dilemma that costs 6 or
// more, you may discard a Decay card from hand to prevent that."
// Agonizer: "When your [AU][Pa] personnel is about to be stopped by a dilemma, you may stop another [AU][Pa] personnel
// present to prevent that. You may do this only once each dilemma."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
// (Rulebook v4, Glossary › actions › Response actions, p. 15)
//
// Telepathic Deception (cost 4) and Distress Call (cost 9), revealed at Bilana System, stop every personnel of the crew.
// The personnel with a changed name, cost or icons are invented from real rows.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { preventableSubjectsOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { ONCE_EACH_TURN, ONCE_PER_DILEMMA } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const JANEWAY = 'Kathryn Janeway Mindful Keeper';
const TRUL = "T'Rul Guarded Attache";
const CHAKOTAY = 'Chakotay Bridge Between Two Crews';
const TPOL = "T'Pol Overbearing Observer";
const WILLIAMS = 'Williams Starfleet Commander';
const GOWRON = 'Gowron Sole Leader of the Empire';
const ODO = 'Odo Stalwart Ally';
const AGONIZER = 'Agonizer';
const CUNNINGHAM = 'Cunningham Assigned to the Galley'; // [SF]
const CURZON_ODO = 'Odo Curzon Odo'; // [DS9]
const WORF = 'Worf Regent of the Alliance'; // a Klingon with Treachery
const LEETA = 'Leeta Rebel Supporter'; // Dissident
const MEDICAL_TEAMS = 'Medical Teams'; // an event, Decay: 3.
const DECEPTION = { title: 'Telepathic Deception', collectorsInfo: '2C024' };
const DISTRESS = { title: 'Distress Call', collectorsInfo: '12R004' };
// Sector 003, an [SF] space mission, in place of Bilana System, with a second Telepathic Deception beneath it.
const AT_SF_MISSION = { ...DECEPTION, mission: '8U052', beneath: true as const };
const BENEATH_OTHER = { ...DECEPTION, mission: '8U052' };

const TEXT = (title: string) => cardDefinitionOf(title)!.abilities[0].clause;

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
const invented = (from: string, name: string, change: object) => ({
  ...rowNamed(from),
  name,
  originalName: name,
  title: name,
  ...change,
});
// [Voy] personnel of a printed cost of 1 and of 2.
const VOY_ONE = invented(JANEWAY, 'Invented Voy One', { cost: '1' });
const VOY_TWO = invented(JANEWAY, 'Invented Voy Two', { cost: '2' });
// [AU][Pa] personnel.
const MIRROR_A = invented(CUNNINGHAM, 'Invented Mirror A', { icons: '[Stf][AU][Pa]' });
const MIRROR_B = invented(CUNNINGHAM, 'Invented Mirror B', { icons: '[Stf][AU][Pa]' });

const withFlip = (table: TableState): GameState => {
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  return { ...initialGameState(table), log: [flip] };
};
type Row = string | object;
const rows = (cards: Row[]) => cards.map((c) => (typeof c === 'string' ? rowNamed(c) : c));
const dealAt = (dilemma: Parameters<typeof dealRevealFixtureWithDeck>[0], crew: Row[], hand: Row[] = [], core: Row[] = []): GameState =>
  withFlip(dealRevealFixtureWithDeck(dilemma, true, { crew: rows(crew), hand: rows(hand), core: rows(core) }).table);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => triggerWindowOf(s)?.offers.find((o) => o.name === name);
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions ?? [];
const resolveAll = (s: GameState): GameState => {
  let r = s;
  for (let i = 0; i < 8 && !r.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(r); i++)
    r = gameReducer(r, botResolveStepOf(r)!.press);
  return r;
};

describe('the definitions (#2846)', () => {
  it.each([
    [JANEWAY, 'table', { preventsEach: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] }],
    [TRUL, 'self', { limit: ONCE_EACH_TURN, useCost: [{ kind: 'discard', of: { kind: 'fromHand' } }] }],
    [CHAKOTAY, 'table', { preventsOne: true, useCost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'] }] } }] }],
    [TPOL, 'table', { preventsOne: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1 } }] }],
    [WILLIAMS, 'table', { preventsOne: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] }],
    [GOWRON, 'table', { preventsOne: true, limit: ONCE_EACH_TURN }],
    [ODO, 'table', { preventsEach: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', test: [{ keywords: ['decay'] }] } }] }],
    [
      AGONIZER,
      'table',
      { preventsOne: true, limit: ONCE_PER_DILEMMA, useCost: [{ kind: 'stop', of: { kind: 'yourPersonnel', presentWithSubject: true } }] },
    ],
  ])("%s: an optional prevent of a dilemma's pending stop, quoting the card text", (title, source, fields) => {
    const card = cardData.find((r) => r.originalName === title)!;
    expect(card.gametext).toContain(TEXT(title).toLowerCase());
    expect(cardDefinitionOf(title)!.abilities[0]).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(title)[0]).toMatchObject({ source, may: true, steps: [], event: { kind: 'aboutTo', byDilemma: true }, ...fields });
  });
});

describe('Kathryn Janeway Mindful Keeper (#2846)', () => {
  it('stops herself to prevent the stop of each [Voy] personnel of cost 1 or less present, and of no other', () => {
    const s = dealAt(DECEPTION, [JANEWAY, VOY_ONE, VOY_TWO]);
    const [janeway, one, two] = [JANEWAY, VOY_ONE.originalName, VOY_TWO.originalName].map((n) => idOf(crewOf(s), n));
    const offer = offerOf(s, JANEWAY)!;
    expect(preventableSubjectsOf(offer, s.table)).toEqual([one]);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target });
    expect(stoppedOf(used, janeway)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [one] })]);
    const r = resolveAll(used);
    expect(stoppedOf(r, one)).toBe(false);
    expect(stoppedOf(r, two)).toBe(true);
  });

  it('is not offered with no [Voy] personnel of cost 1 or less present', () => {
    expect(offerOf(dealAt(DECEPTION, [JANEWAY, VOY_TWO]), JANEWAY)).toBeUndefined();
  });
});

describe("T'Rul Guarded Attache (#2846)", () => {
  it('discards a [DS9] personnel to prevent her own stop, once each turn', () => {
    const s = dealAt(DECEPTION, [TRUL], [CURZON_ODO, LEETA]);
    const [trul, odo] = [idOf(crewOf(s), TRUL), idOf(s.table.hand, CURZON_ODO)];
    const offer = offerOf(s, TRUL)!;
    // Not a non-[DS9] card of the hand.
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [idOf(s.table.hand, LEETA)] })).toBe(s);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [odo] });
    expect(zoneOf(used, odo)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [trul] })]);
    expect(stoppedOf(resolveAll(used), trul)).toBe(false);
  });

  it('is not offered with no [DS9] personnel in hand', () => {
    expect(offerOf(dealAt(DECEPTION, [TRUL], [LEETA]), TRUL)).toBeUndefined();
  });
});

describe('Chakotay Bridge Between Two Crews (#2846)', () => {
  it('destroys an event of the core to prevent the stop of one [Fed] personnel present', () => {
    const s = dealAt(DECEPTION, [CHAKOTAY, JANEWAY], [], [MEDICAL_TEAMS]);
    const [chakotay, janeway] = [idOf(crewOf(s), CHAKOTAY), idOf(crewOf(s), JANEWAY)];
    const event = idOf(s.table.core, MEDICAL_TEAMS);
    const offer = offerOf(s, CHAKOTAY)!;
    // The fixture crew holds more [Fed] personnel.
    expect(preventableSubjectsOf(offer, s.table)).toEqual(expect.arrayContaining([chakotay, janeway]));
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [event], subject: janeway });
    expect(zoneOf(used, event)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [janeway] })]);
    const r = resolveAll(used);
    expect(stoppedOf(r, janeway)).toBe(false);
    expect(stoppedOf(r, chakotay)).toBe(true);
  });

  it('is not offered with no event in the core', () => {
    const s = dealAt(DECEPTION, [CHAKOTAY]);
    const core = s.table.core.filter((c) => c.card?.type !== 'event');
    expect(offerOf({ ...s, table: { ...s.table, core } }, CHAKOTAY)).toBeUndefined();
  });
});

describe("T'Pol Overbearing Observer (#2846)", () => {
  it('at an [SF] mission with a dilemma of the same cost beneath it, discards a card to prevent the stop of an [SF] personnel', () => {
    const s = dealAt(AT_SF_MISSION, [TPOL, CUNNINGHAM], [LEETA]);
    const cunningham = idOf(crewOf(s), CUNNINGHAM);
    const offer = offerOf(s, TPOL)!;
    expect(preventableSubjectsOf(offer, s.table)).toContain(cunningham);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [idOf(s.table.hand, LEETA)], subject: cunningham });
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [cunningham] })]);
    expect(stoppedOf(resolveAll(used), cunningham)).toBe(false);
  });

  it('is not offered with no dilemma beneath the mission, nor at a mission that is not [SF]', () => {
    expect(offerOf(dealAt(BENEATH_OTHER, [TPOL, CUNNINGHAM], [LEETA]), TPOL)).toBeUndefined();
    expect(offerOf(dealAt({ ...DECEPTION, beneath: true }, [TPOL, CUNNINGHAM], [LEETA]), TPOL)).toBeUndefined();
  });
});

describe('Williams Starfleet Commander (#2846)', () => {
  it('stops himself to prevent the stop of another [SF] personnel present', () => {
    const s = dealAt(DECEPTION, [WILLIAMS, CUNNINGHAM]);
    const [williams, cunningham] = [idOf(crewOf(s), WILLIAMS), idOf(crewOf(s), CUNNINGHAM)];
    const offer = offerOf(s, WILLIAMS)!;
    const subjects = preventableSubjectsOf(offer, s.table);
    expect(subjects).toContain(cunningham);
    expect(subjects).not.toContain(williams);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, subject: cunningham });
    expect(stoppedOf(used, williams)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [cunningham] })]);
    expect(stoppedOf(resolveAll(used), cunningham)).toBe(false);
  });
});

describe('Gowron Sole Leader of the Empire (#2846)', () => {
  it('discards a Treachery Klingon to prevent the stop of an Honor Klingon, once each turn', () => {
    const s = dealAt(DECEPTION, [GOWRON], [WORF, LEETA]);
    const gowron = idOf(crewOf(s), GOWRON);
    const offer = offerOf(s, GOWRON)!;
    expect(preventableSubjectsOf(offer, s.table)).toEqual([gowron]);
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [idOf(s.table.hand, LEETA)], subject: gowron })).toBe(s);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [idOf(s.table.hand, WORF)], subject: gowron });
    expect(zoneOf(used, idOf(s.table.hand, WORF))).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [gowron] })]);
    expect(stoppedOf(resolveAll(used), gowron)).toBe(false);
  });

  it('is not offered with no Treachery Klingon in hand', () => {
    expect(offerOf(dealAt(DECEPTION, [GOWRON], [LEETA]), GOWRON)).toBeUndefined();
  });
});

describe('Odo Stalwart Ally (#2846)', () => {
  it('discards a Decay card to prevent the stop of each Dissident present, by a dilemma that costs 6 or more', () => {
    const s = dealAt(DISTRESS, [ODO, LEETA], [MEDICAL_TEAMS]);
    const [odo, leeta] = [idOf(crewOf(s), ODO), idOf(crewOf(s), LEETA)];
    const offer = offerOf(s, ODO)!;
    expect(preventableSubjectsOf(offer, s.table)).toEqual([leeta]);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [idOf(s.table.hand, MEDICAL_TEAMS)] });
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [leeta] })]);
    const r = resolveAll(used);
    expect(stoppedOf(r, leeta)).toBe(false);
    expect(stoppedOf(r, odo)).toBe(true);
  });

  it('is not offered on a dilemma that costs less than 6', () => {
    expect(offerOf(dealAt(DECEPTION, [ODO, LEETA], [MEDICAL_TEAMS]), ODO)).toBeUndefined();
  });
});

describe('Agonizer (#2846)', () => {
  it('stops another [AU][Pa] personnel present to prevent the stop of one, once each dilemma', () => {
    const s = dealAt(DECEPTION, [AGONIZER, MIRROR_A, MIRROR_B]);
    const [a, b] = [MIRROR_A, MIRROR_B].map((m) => idOf(crewOf(s), m.originalName));
    const offer = offerOf(s, AGONIZER)!;
    expect(new Set(preventableSubjectsOf(offer, s.table))).toEqual(new Set([a, b]));
    // Not the personnel the use is for.
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [a], subject: a })).toBe(s);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [b], subject: a });
    expect(stoppedOf(used, b)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [a] })]);
    expect(offerOf(used, AGONIZER)).toBeUndefined();
    expect(stoppedOf(resolveAll(used), a)).toBe(false);
  });

  it('is not offered with one [AU][Pa] personnel alone', () => {
    expect(offerOf(dealAt(DECEPTION, [AGONIZER, MIRROR_A]), AGONIZER)).toBeUndefined();
  });
});
