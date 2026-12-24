// Issue #2970 (batch 10a-3 of #2842, of #2758): a personnel's use that changes others present, and a prevented stop that
// changes the personnel it was for.
//
// The Sirah The Storyteller (2U110): "While this personnel is facing a dilemma, you may stop him to make each of your
// other [Baj] personnel present attributes +3 until the end of that dilemma."
//
// Fiona McKenzie Experienced Corporal (18V043): "While this personnel is facing a dilemma, if three MACO personnel are
// present with her, you may discard a card from hand to make a [SF] personnel present attributes +2 until the end of that
// dilemma."
//
// Burrows Diagnostic Tech (8C093): "When your [SF] personnel present is about to be stopped by a dilemma, you may kill
// this personnel to prevent that and make that personnel attributes +3 until the end of this turn."
//
// [Baj] and [SF] are affiliations (#2739). Bynars' Password, of `?fixture=bot-drills`, and Telepathic Deception, which
// stops every personnel of the crew, are revealed at Bilana System.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { personnelAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, tableReducer, type TableState } from '../../../app/decks/practice/tableReducer';
import { preventableSubjectsOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const SIRAH = 'The Sirah The Storyteller';
const FIONA = 'Fiona McKenzie Experienced Corporal';
const BURROWS = 'Burrows Diagnostic Tech';
const BAJORANS = ['Kulan Militia Soldier', 'Orta Resistance Leader'];
const STARFLEET = 'Cunningham Assigned to the Galley';
const OTHER = 'Annexation Drone'; // [Bor]
const HAND = 'Martial Law';
const DECEPTION = { title: 'Telepathic Deception', collectorsInfo: '2C024' };

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
// Invented MACO personnel: [Bor], so that a change for a [SF] personnel does not name them.
const maco = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    ...rowsOf(OTHER)[0],
    name: `invented maco ${i}`,
    originalName: `Invented Maco ${i}`,
    title: `Invented Maco ${i}`,
    collectorsinfo: `INV${i}`,
    keywords: 'maco.',
  }));

const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const idOf = (s: GameState, name: string) => [...crewOf(s), ...s.table.hand].find((c) => c.card?.originalName === name)!.id;
const attributesOf = (s: GameState, id: string) => personnelAttributesOnTable(s.table, findInstanceAnywhere(s.table, id)!.instance);
const plus = (a: ReturnType<typeof attributesOf>, n: number) => ({
  integrity: a.integrity + n,
  cunning: a.cunning + n,
  strength: a.strength + n,
});
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
const resolveAll = (s: GameState): GameState => {
  let r = s;
  for (let i = 0; i < 8 && !r.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(r); i++)
    r = gameReducer(r, botResolveStepOf(r)!.press);
  return r;
};
const facing = (crew: object[], hand: string[] = []): GameState =>
  initialGameState(dealRevealFixtureWithDeck('bot-drills', false, { crew: crew as never, hand: rowsOf(...hand) }).table);
const facingOffersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));

describe('the definitions (#2970)', () => {
  it.each([SIRAH, FIONA])('%s: an attempt ability that quotes its game text, with no limit', (title) => {
    const row = rowOf(title);
    expect(gametextOf(title)).toBe(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma' });
    expect(row.limit).toBeUndefined();
    expect(attemptAbilityRowValid(row)).toBe(true);
  });

  it('Burrows: an optional prevent that kills him and changes the personnel it is for', () => {
    const [ability] = cardDefinitionOf(BURROWS)!.abilities;
    expect(gametextOf(BURROWS)).toBe(ability.clause.toLowerCase());
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(BURROWS)[0]).toMatchObject({
      source: 'table',
      may: true,
      preventsOne: true,
      useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }],
      steps: [{ kind: 'modify', of: { kind: 'eventSubject' }, changes: { integrity: 3, cunning: 3, strength: 3 } }],
    });
  });
});

describe('The Sirah The Storyteller (#2970)', () => {
  const s = facing(rowsOf(SIRAH, ...BAJORANS, OTHER));
  const sirah = idOf(s, SIRAH);
  const use: GameAction = { type: 'useAttemptAbility', id: sirah, index: rowOf(SIRAH).index, targetId: sirah };

  it('stops him, and each other [Baj] personnel present is attributes +3 until the end of that dilemma', () => {
    const bajorans = BAJORANS.map((n) => idOf(s, n));
    const other = idOf(s, OTHER);
    expect(facingOffersOf(s, SIRAH).map((o) => o.targetId)).toEqual([sirah]);
    const used = dispatch(s, use);
    expect(stoppedOf(used, sirah)).toBe(true);
    for (const id of bajorans) expect(attributesOf(used, id)).toEqual(plus(attributesOf(s, id), 3));
    // "Other": not himself, whom the cost stops; nor a personnel of another affiliation.
    expect(used.table.attempt!.timed!.map((t) => t.targetId)).not.toContain(sirah);
    expect(attributesOf(used, sirah)).toEqual(attributesOf(s, sirah));
    expect(attributesOf(used, other)).toEqual(attributesOf(s, other));
    // Stopped, he uses his text no more (Glossary › stopped, p. 20).
    expect(facingOffersOf(used, SIRAH)).toEqual([]);
    for (const id of bajorans) expect(attributesOf(resolveAll(used), id)).toEqual(attributesOf(s, id));
    expect(dispatch(used, { type: 'undo' }).table).toEqual(s.table);
  });

  it('is not offered with no other unstopped [Baj] personnel present', () => {
    expect(facingOffersOf(facing(rowsOf(SIRAH, OTHER)), SIRAH)).toEqual([]);
    const table = tableReducer(s.table, { type: 'setStopped', ids: BAJORANS.map((n) => idOf(s, n)), stopped: true });
    expect(facingOffersOf({ ...s, table }, SIRAH)).toEqual([]);
  });
});

describe('Fiona McKenzie Experienced Corporal (#2970)', () => {
  const s = facing([...rowsOf(FIONA, STARFLEET), ...maco(3)], [HAND]);
  const [fiona, starfleet, card] = [FIONA, STARFLEET, HAND].map((n) => idOf(s, n));

  it('discards a card, and a [SF] personnel present is attributes +2 until the end of that dilemma', () => {
    const targets = facingOffersOf(s, FIONA).map((o) => o.targetId);
    // "A [SF] personnel present": herself too, and no MACO personnel of another affiliation.
    expect(targets).toEqual(expect.arrayContaining([fiona, starfleet]));
    expect(targets).not.toContain(idOf(s, 'Invented Maco 0'));
    const use: GameAction = { type: 'useAttemptAbility', id: fiona, index: rowOf(FIONA).index, targetId: starfleet, ids: [card] };
    expect(dispatch(s, { ...use, ids: [] })).toBe(s);
    const used = dispatch(s, use);
    expect(zoneOf(used, card)).toBe('discard');
    expect(attributesOf(used, starfleet)).toEqual(plus(attributesOf(s, starfleet), 2));
    expect(attributesOf(used, fiona)).toEqual(attributesOf(s, fiona));
    expect(attributesOf(resolveAll(used), starfleet)).toEqual(attributesOf(s, starfleet));
    expect(dispatch(used, { type: 'undo' }).table).toEqual(s.table);
  });

  it('needs three MACO personnel with her, not counting herself, and a card to discard', () => {
    expect(facingOffersOf(facing([...rowsOf(FIONA, STARFLEET), ...maco(2)], [HAND]), FIONA)).toEqual([]);
    expect(facingOffersOf({ ...s, table: { ...s.table, hand: [] } }, FIONA)).toEqual([]);
  });
});

describe('Burrows Diagnostic Tech (#2970)', () => {
  const withFlip = (table: TableState): GameState => {
    const flip = {
      kind: 'flip',
      cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
      turn: table.turn,
      segment: table.segment,
    } as never;
    return { ...initialGameState(table), log: [flip] };
  };
  const deal = (...crew: string[]) => withFlip(dealRevealFixtureWithDeck(DECEPTION, true, { crew: rowsOf(...crew), hand: [] }).table);
  const offerOf = (s: GameState): TriggerOffer | undefined => triggerWindowOf(s)?.offers.find((o) => o.name === BURROWS);

  it('is killed to prevent the stop of another [SF] personnel present, who is attributes +3 until the end of the turn', () => {
    const s = deal(BURROWS, STARFLEET, OTHER);
    const [burrows, starfleet, other] = [BURROWS, STARFLEET, OTHER].map((n) => idOf(s, n));
    const offer = offerOf(s)!;
    const subjects = preventableSubjectsOf(offer, s.table);
    expect(subjects).toContain(starfleet);
    expect(subjects).not.toContain(burrows);
    expect(subjects).not.toContain(other);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, subject: starfleet });
    expect(zoneOf(used, burrows)).toBe('discard');
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([expect.objectContaining({ op: 'stop', ids: [starfleet] })]);
    expect(attributesOf(used, starfleet)).toEqual(plus(attributesOf(s, starfleet), 3));
    const r = resolveAll(used);
    expect(stoppedOf(r, starfleet)).toBe(false);
    expect(stoppedOf(r, other)).toBe(true);
    expect(attributesOf(r, starfleet)).toEqual(plus(attributesOf(s, starfleet), 3));
    const next = tableReducer(tableReducer(r.table, { type: 'endAttempt' }), { type: 'nextTurn' });
    expect(attributesOf({ ...r, table: next }, starfleet)).toEqual(attributesOf(s, starfleet));
  });

  it('is not offered for his own stop, nor while he is stopped', () => {
    const alone = deal(BURROWS, OTHER);
    const subjects = offerOf(alone) ? preventableSubjectsOf(offerOf(alone)!, alone.table) : [];
    expect(subjects).not.toContain(idOf(alone, BURROWS));
    const s = deal(BURROWS, STARFLEET);
    const table = tableReducer(s.table, { type: 'setStopped', ids: [idOf(s, BURROWS)], stopped: true });
    expect(offerOf({ ...s, table })).toBeUndefined();
  });
});
