// Issue #2847 (part 5a-2 of #2764): prevents of a dilemma's pending stop, built on `preventAboutTo` and the existing
// costs and limits.
//
// Dukat Prefect of Bajor: "When this personnel or a [Car] personnel present is about to be stopped by a dilemma, you may
// discard a non-[Car] personnel from hand to prevent that. You may do this only once each turn."
// Ira Graves Noted Molecular Cyberneticist: "When this personnel or your Android present is about to be stopped or
// killed by a dilemma, you may discard an Android from hand to prevent that. You may do this only once each turn."
// Mareth: "When this personnel is about to be stopped by a dilemma, you may discard an event from hand to prevent that."
// Orb of Contemplation: "When your personnel present is about to be stopped or killed by a dilemma, if you have a copy of
// him or her in your discard pile, you may return this equipment to its owner's hand to prevent that."
// Rayna Kapec Developing Android: "When your non-Android personnel present is about to be stopped or killed by a
// dilemma, you may discard two Android personnel from hand to prevent that."
// Tekeny Ghemor Prominent Official: "When this personnel is about to be stopped by a dilemma, you may stop your
// Dissident present instead."
// Worf Chief of Security: "When your [TNG] personnel present is about to be stopped by a dilemma, you may stop this
// personnel instead."
// Worf Governor of H'atoria: "When your Honor personnel present is about to be killed or stopped by a dilemma that costs
// 3 or more, you may discard an event from hand to prevent that."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
// (Rulebook v4, Glossary › actions › Response actions, p. 15)
//
// Distress Call (cost 9), revealed at Bilana System, stops every personnel of the crew. The personnel with a
// changed affiliation, species, icons or skills are invented from a real row.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { tableViewOf, viewCardOf } from '../../../app/decks/practice/tableView';
import { preventableSubjectsOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const DUKAT = 'Dukat Prefect of Bajor';
const GRAVES = 'Ira Graves Noted Molecular Cyberneticist';
const MARETH = 'Mareth';
const RELAM = 'Relam';
const ORB = 'Orb of Contemplation';
const RAYNA = 'Rayna Kapec Developing Android';
const TEKENY = 'Tekeny Ghemor Prominent Official';
const WORF_COS = 'Worf Chief of Security';
const WORF_GOV = "Worf Governor of H'atoria";
const CUNNINGHAM = 'Cunningham Assigned to the Galley'; // [SF], Human
const LEETA = 'Leeta Rebel Supporter'; // Dissident, [Baj]
const MEDICAL_TEAMS = 'Medical Teams'; // an event
const DISTRESS = { title: 'Distress Call', collectorsInfo: '12R004' };

// The prevent of `title` (Tekeny Ghemor and Worf Governor of H'atoria have an ability before it).
const preventOf = (title: string) => cardDefinitionOf(title)!.abilities.find((a) => a.response === 'prevent')!;
const preventRowOf = (title: string) => triggerRowsOf(title).find((r) => r.event.kind === 'aboutTo')!;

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
const CARDASSIAN = invented(CUNNINGHAM, 'Invented Cardassian', { affiliation: 'cardassian' });
const ANDROID = invented(CUNNINGHAM, 'Invented Android', { species: 'android' });
const ANDROID_B = invented(CUNNINGHAM, 'Invented Android B', { species: 'android' });
const TNG = invented(CUNNINGHAM, 'Invented TNG', { icons: '[stf][tng]' });
const HONOR = invented(CUNNINGHAM, 'Invented Honor', { skills: 'honor' });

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
const dealAt = (crew: Row[], hand: Row[] = [], discard: Row[] = []): GameState =>
  withFlip(dealRevealFixtureWithDeck(DISTRESS, true, { crew: rows(crew), hand: rows(hand), discard: rows(discard) }).table);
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

describe('the definitions (#2847)', () => {
  it.each([
    [DUKAT, 'table', ['stop'], { preventsOne: true, limit: ONCE_EACH_TURN }],
    [GRAVES, 'table', ['stop', 'kill'], { preventsOne: true, limit: ONCE_EACH_TURN }],
    [MARETH, 'self', ['stop'], { useCost: [{ kind: 'discard', of: { kind: 'fromHand', test: [{ types: ['event'] }] } }] }],
    [ORB, 'table', ['stop', 'kill'], { preventsOne: true, useCost: [{ kind: 'return', of: { kind: 'thisCard' } }] }],
    [RAYNA, 'table', ['stop', 'kill'], { preventsOne: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 2 } }] }],
    [TEKENY, 'self', ['stop'], { preventsOne: true, useCost: [{ kind: 'stop', of: { kind: 'yourPersonnel', presentWithSubject: true } }] }],
    [WORF_COS, 'table', ['stop'], { preventsOne: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] }],
    [WORF_GOV, 'table', ['stop', 'kill'], { preventsOne: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand' } }] }],
  ])("%s: an optional prevent of a dilemma's pending stop, quoting the card text", (title, source, _ops, fields) => {
    const card = cardData.find((r) => r.originalName === title)!;
    expect(card.gametext).toContain(preventOf(title).clause.toLowerCase());
    expect(preventOf(title)).toMatchObject({ opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(preventRowOf(title)).toMatchObject({ source, may: true, steps: [], event: { kind: 'aboutTo', byDilemma: true }, ...fields });
  });

  it("Mareth's row is Relam's", () => {
    expect(preventOf(MARETH).clause).toBe(preventOf(RELAM).clause);
    expect({ ...preventRowOf(MARETH), title: undefined, event: undefined }).toEqual({
      ...preventRowOf(RELAM),
      title: undefined,
      event: undefined,
    });
  });
});

describe('Dukat Prefect of Bajor (#2847)', () => {
  it('discards a non-[Car] personnel to prevent the stop of himself or a [Car] personnel present, once each turn', () => {
    const s = dealAt([DUKAT, CARDASSIAN, CUNNINGHAM], [LEETA, TEKENY]);
    const [dukat, car, cunningham] = [DUKAT, CARDASSIAN.originalName, CUNNINGHAM].map((n) => idOf(crewOf(s), n));
    const offer = offerOf(s, DUKAT)!;
    const subjects = preventableSubjectsOf(offer, s.table);
    expect(subjects).toEqual(expect.arrayContaining([dukat, car]));
    expect(subjects).not.toContain(cunningham);
    // Not a [Car] personnel of the hand.
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [idOf(s.table.hand, TEKENY)], subject: car })).toBe(s);
    const leeta = idOf(s.table.hand, LEETA);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [leeta], subject: car });
    expect(zoneOf(used, leeta)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [car] })]);
    expect(offerOf(used, DUKAT)).toBeUndefined();
    const r = resolveAll(used);
    expect(stoppedOf(r, car)).toBe(false);
    expect(stoppedOf(r, dukat)).toBe(true);
  });

  it('is not offered with no non-[Car] personnel in hand', () => {
    expect(offerOf(dealAt([DUKAT], [TEKENY]), DUKAT)).toBeUndefined();
  });
});

describe('Ira Graves Noted Molecular Cyberneticist (#2847)', () => {
  it('discards an Android to prevent the stop of himself or an Android present, once each turn', () => {
    const s = dealAt([GRAVES, ANDROID, CUNNINGHAM], [ANDROID_B, LEETA]);
    const [graves, android, cunningham] = [GRAVES, ANDROID.originalName, CUNNINGHAM].map((n) => idOf(crewOf(s), n));
    const offer = offerOf(s, GRAVES)!;
    const subjects = preventableSubjectsOf(offer, s.table);
    expect(subjects).toEqual(expect.arrayContaining([graves, android]));
    expect(subjects).not.toContain(cunningham);
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [idOf(s.table.hand, LEETA)], subject: graves })).toBe(s);
    const discarded = idOf(s.table.hand, ANDROID_B.originalName);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [discarded], subject: graves });
    expect(zoneOf(used, discarded)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [graves] })]);
    expect(offerOf(used, GRAVES)).toBeUndefined();
    expect(stoppedOf(resolveAll(used), graves)).toBe(false);
  });

  it('is not offered with no Android in hand', () => {
    expect(offerOf(dealAt([GRAVES, ANDROID], [LEETA]), GRAVES)).toBeUndefined();
  });
});

describe('Mareth (#2847)', () => {
  it('discards an event to prevent his own stop', () => {
    const s = dealAt([MARETH], [MEDICAL_TEAMS]);
    const mareth = idOf(crewOf(s), MARETH);
    const event = idOf(s.table.hand, MEDICAL_TEAMS);
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, MARETH)!.target, ids: [event] });
    expect(zoneOf(used, event)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [mareth] })]);
    expect(stoppedOf(resolveAll(used), mareth)).toBe(false);
  });
});

describe('Orb of Contemplation (#2847)', () => {
  it('returns to the hand to prevent the stop of a personnel present with a copy in the discard pile', () => {
    const s = dealAt([ORB, CUNNINGHAM, LEETA], [], [CUNNINGHAM]);
    const [orb, cunningham, leeta] = [ORB, CUNNINGHAM, LEETA].map((n) => idOf(crewOf(s), n));
    const offer = offerOf(s, ORB)!;
    const subjects = preventableSubjectsOf(offer, s.table);
    expect(subjects).toContain(cunningham);
    expect(subjects).not.toContain(leeta);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, subject: cunningham });
    expect(zoneOf(used, orb)).toBe('hand');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [cunningham] })]);
    const r = resolveAll(used);
    expect(stoppedOf(r, cunningham)).toBe(false);
    expect(stoppedOf(r, leeta)).toBe(true);
  });

  it('is not offered with no copy in the discard pile', () => {
    expect(offerOf(dealAt([ORB, CUNNINGHAM], [], [LEETA]), ORB)).toBeUndefined();
  });
});

describe('Rayna Kapec Developing Android (#2847)', () => {
  it('discards two Android personnel to prevent the stop of a non-Android personnel present', () => {
    const s = dealAt([RAYNA, CUNNINGHAM], [ANDROID, ANDROID_B, LEETA]);
    const [rayna, cunningham] = [RAYNA, CUNNINGHAM].map((n) => idOf(crewOf(s), n));
    const offer = offerOf(s, RAYNA)!;
    const subjects = preventableSubjectsOf(offer, s.table);
    expect(subjects).toContain(cunningham);
    expect(subjects).not.toContain(rayna);
    const androids = [ANDROID, ANDROID_B].map((a) => idOf(s.table.hand, a.originalName));
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [androids[0]], subject: cunningham })).toBe(s);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: androids, subject: cunningham });
    expect(androids.map((id) => zoneOf(used, id))).toEqual(['discard', 'discard']);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [cunningham] })]);
    expect(stoppedOf(resolveAll(used), cunningham)).toBe(false);
  });

  it('is not offered with one Android in hand', () => {
    expect(offerOf(dealAt([RAYNA, CUNNINGHAM], [ANDROID, LEETA]), RAYNA)).toBeUndefined();
  });
});

describe('Tekeny Ghemor Prominent Official (#2847)', () => {
  it('stops a Dissident present to prevent his own stop', () => {
    const s = dealAt([TEKENY, LEETA]);
    const [tekeny, leeta] = [TEKENY, LEETA].map((n) => idOf(crewOf(s), n));
    const offer = offerOf(s, TEKENY)!;
    // Not himself, a Dissident too.
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [tekeny], subject: tekeny })).toBe(s);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [leeta], subject: tekeny });
    expect(stoppedOf(used, leeta)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [tekeny] })]);
    expect(stoppedOf(resolveAll(used), tekeny)).toBe(false);
  });
  it('is not offered with no Dissident present', () => {
    expect(offerOf(dealAt([TEKENY]), TEKENY)).toBeUndefined();
  });
});

describe('Worf Chief of Security (#2847)', () => {
  it('stops himself to prevent the stop of another [TNG] personnel present', () => {
    const s = dealAt([WORF_COS, TNG]);
    const [worf, tng] = [WORF_COS, TNG.originalName].map((n) => idOf(crewOf(s), n));
    const offer = offerOf(s, WORF_COS)!;
    const subjects = preventableSubjectsOf(offer, s.table);
    expect(subjects).toContain(tng);
    expect(subjects).not.toContain(worf);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, subject: tng });
    expect(stoppedOf(used, worf)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [tng] })]);
    expect(stoppedOf(resolveAll(used), tng)).toBe(false);
  });
});

describe("Worf Governor of H'atoria (#2847)", () => {
  it('discards an event to prevent the stop of an Honor personnel present, by a dilemma that costs 3 or more', () => {
    const s = dealAt([WORF_GOV, HONOR, CUNNINGHAM], [MEDICAL_TEAMS]);
    const [worf, honor, cunningham] = [WORF_GOV, HONOR.originalName, CUNNINGHAM].map((n) => idOf(crewOf(s), n));
    const offer = offerOf(s, WORF_GOV)!;
    const subjects = preventableSubjectsOf(offer, s.table);
    expect(subjects).toEqual(expect.arrayContaining([worf, honor]));
    expect(subjects).not.toContain(cunningham);
    const event = idOf(s.table.hand, MEDICAL_TEAMS);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [event], subject: honor });
    expect(zoneOf(used, event)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [honor] })]);
    expect(stoppedOf(resolveAll(used), honor)).toBe(false);
  });

  it('does not hear a dilemma that costs less than 3', () => {
    const s = dealAt([WORF_GOV, HONOR], [MEDICAL_TEAMS]);
    const offer = offerOf(s, WORF_GOV)!;
    const where = preventRowOf(WORF_GOV).event.where!;
    const context = { view: tableViewOf(s.table), source: viewCardOf(offer.source!) };
    expect(where({ ...offer.event, dilemmaCost: 3 } as never, context)).toBe(true);
    expect(where({ ...offer.event, dilemmaCost: 2 } as never, context)).toBe(false);
  });
});
