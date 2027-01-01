// Issue #2998: the hand cards the player can play now (`handPlayableOf`), on the deal of `?fixture=piles` with a hand
// set by the test. A card is playable when the offer or the charge the drop would use stands: in play and draw a
// personnel, ship, equipment or event whose cost fits the counters left; in the orders segment an interrupt whose
// order the table offers; in an attempt or a response window an interrupt the window offers from the hand.
import { deckFromTsv, extractDilemmas, extractDrawDeck, extractMissions } from '../../../app/decks/deckBuilderUtils';
import type { AttemptAbilityOffer } from '../../../app/decks/practice/attemptAbilities';
import { handPlayableOf } from '../../../app/decks/practice/handPlayable';
import { playPlacesOf } from '../../../app/decks/practice/playPlaces';
import type { ResponseWindow } from '../../../app/decks/practice/responseWindow';
import {
  createCardInstances,
  initialTableState,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import type { TriggerOffer } from '../../../app/decks/practice/triggers';
import { PRACTICE_DECK_TSV } from '../../../lib/practiceDeck';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const deck = deckFromTsv(PRACTICE_DECK_TSV, cardData);
const rowNamed = (name: string): any => {
  const row = cardData.find((r: any) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return row;
};

// The piles deal, with `hand` in place of the dealt hand.
function tableWithHand(hand: CardInstance[], extra: Partial<TableState> = {}): TableState {
  const dealt = tableReducer(initialTableState, {
    type: 'resetWithPiles',
    cards: createCardInstances(extractDrawDeck(deck)),
    missions: createCardInstances(extractMissions(deck), 'up'),
    dilemmas: createCardInstances(extractDilemmas(deck)),
  });
  return { ...dealt, hand, ...extra };
}

const instance = (id: string, row: any): CardInstance => ({ id, card: row, face: 'up' });

const SIMMONS = instance('h-simmons', rowNamed('Simmons'));
const TRICORDER = instance('h-tricorder', rowNamed('Tricorder'));
const RELATIVITY = instance('h-relativity', rowNamed('U.S.S. Relativity Federation Timeship'));
const HORSES = instance('h-horses', rowNamed('If Wishes Were Horses'));
// An invented copy of Simmons that costs more than a turn's counters.
const DEAR = instance('h-dear', { ...rowNamed('Simmons'), cost: '9' });

const none = { orderPlayableIds: new Set<string>(), abilityOffers: [], triggerWindow: null };
const of = (table: TableState, extra: Partial<Parameters<typeof handPlayableOf>[0]> = {}) =>
  handPlayableOf({ table, log: [], resolveEvents: true, checkRules: false, ...none, ...extra });

describe('the playable cards of the hand (#2998)', () => {
  it('in play and draw: the personnel, ship and equipment that fit the counters left; not an order interrupt', () => {
    const table = tableWithHand([SIMMONS, TRICORDER, RELATIVITY, HORSES, DEAR]);
    const playable = of(table);
    expect(playable.get(SIMMONS.id)).toEqual({ playable: true });
    expect(playable.get(TRICORDER.id)).toEqual({ playable: true });
    expect(playable.get(RELATIVITY.id)).toEqual({ playable: true });
    expect(playable.get(HORSES.id)).toEqual({ playable: false, reason: 'Orders only' });
    expect(playable.get(DEAR.id)).toEqual({ playable: false, reason: 'Not enough counters (cost 9, 7 left)' });
  });

  it('in the orders segment: the interrupts whose order the table offers, and no personnel', () => {
    const table = tableWithHand([SIMMONS, HORSES], { segment: 'orders' });
    const playable = of(table, { orderPlayableIds: new Set([HORSES.id]) });
    expect(playable.get(HORSES.id)).toEqual({ playable: true });
    expect(playable.get(SIMMONS.id)).toEqual({ playable: false, reason: 'Play and draw only' });
    expect(of(table).get(HORSES.id)).toEqual({ playable: false, reason: 'Its order cannot be used now' });
  });

  it('with "Check uniqueness and limits" on, a second copy of a unique personnel in play is not playable', () => {
    const data = instance('h-data', rowNamed('Data Lucasian Chair'));
    const inPlay = instance('p-data', rowNamed('Data Lucasian Chair'));
    const base = tableWithHand([data]);
    const table = { ...base, core: [...base.core, inPlay] };
    const on = of(table, { checkRules: true }).get(data.id);
    expect(on?.playable).toBe(false);
    expect(on && !on.playable && on.reason).toMatch(/^Unique: Data.* is already in play$/);
    expect(of(table, { checkRules: false }).get(data.id)).toEqual({ playable: true });
  });

  it('in an attempt: every hand copy of an interrupt that an attempt ability offers from the hand', () => {
    const other = instance('h-horses-2', HORSES.card);
    const table = tableWithHand([SIMMONS, HORSES, other], { attempt: { missionIndex: 0 } as TableState['attempt'] });
    const offer = { id: HORSES.id, ability: { source: 'hand' } } as unknown as AttemptAbilityOffer;
    const playable = of(table, { abilityOffers: [offer] });
    expect(playable.get(HORSES.id)).toEqual({ playable: true });
    expect(playable.get(other.id)).toEqual({ playable: true });
    expect(playable.get(SIMMONS.id)).toEqual({ playable: false, reason: 'Not during an attempt' });
    expect(of(table).get(HORSES.id)?.playable).toBe(false);
  });

  it('in a response window: the source of an offer from the hand, and not once the window closes', () => {
    const table = tableWithHand([HORSES]);
    const offer = { row: { source: 'hand' }, source: HORSES } as unknown as TriggerOffer;
    const window: ResponseWindow = { stage: 'response' as ResponseWindow['stage'], offers: [offer], pass: [offer] };
    expect(of(table, { triggerWindow: window }).get(HORSES.id)).toEqual({ playable: true });
    expect(of(table).get(HORSES.id)?.playable).toBe(false);
  });

  it('while a card resolves, no play-and-draw card is playable', () => {
    const table = tableWithHand([SIMMONS], { resolving: [instance('r-1', rowNamed('Tricorder'))] });
    expect(of(table).get(SIMMONS.id)).toEqual({ playable: false, reason: 'Something is resolving' });
  });

  it('while a play waits for its prevents, neither the held card nor another is playable', () => {
    const heldPlay = { moves: [{ type: 'move' as const, id: SIMMONS.id, from: 'hand' as const, to: 'core' as const }] };
    const table = tableWithHand([SIMMONS, TRICORDER], { heldPlay });
    for (const c of [SIMMONS, TRICORDER]) expect(of(table).get(c.id)).toEqual({ playable: false, reason: 'A play waits for a response' });
  });

  it('at the start of the turn: only the source in the hand of a start-of-turn offer rings (#3259)', () => {
    const table = tableWithHand([SIMMONS, TRICORDER, HORSES]);
    const reason = { playable: false, reason: 'Start of turn: use or pass its actions first' };
    const fromTable = { row: { source: 'core' }, source: instance('c-1', rowNamed('Tricorder')), event: { kind: 'turnStarted' } };
    const window = (offers: unknown[]): ResponseWindow => ({
      stage: 'response' as ResponseWindow['stage'],
      offers: offers as TriggerOffer[],
      pass: offers as TriggerOffer[],
    });
    const starting = of(table, { triggerWindow: window([fromTable]) });
    for (const c of [SIMMONS, TRICORDER, HORSES]) expect(starting.get(c.id)).toEqual(reason);
    const fromHand = { row: { source: 'hand' }, source: SIMMONS, event: { kind: 'turnStarted' } };
    const withHand = of(table, { triggerWindow: window([fromTable, fromHand]) });
    expect(withHand.get(SIMMONS.id)).toEqual({ playable: true });
    expect(withHand.get(TRICORDER.id)).toEqual(reason);
    expect(of(table).get(TRICORDER.id)).toEqual({ playable: true });
  });

  it('a card placed on a mission adds its "at this mission" place: To Rule in Hell on Ceti Alpha V (#3259)', () => {
    const kati = instance('h-kati', rowNamed('Kati'));
    const enterprise = instance('h-ent', rowNamed('U.S.S. Enterprise Superior Starship'));
    const hell = instance('p-hell', rowNamed('To Rule in Hell'));
    const withEvent = (placedOn: CardInstance[] | undefined): TableState => {
      const base = tableWithHand([kati, enterprise]);
      const ceti = { ...instance('m-ceti', rowNamed('Ceti Alpha V Forge Settlement')), ...(placedOn ? { placedOn } : {}) };
      return { ...base, missions: [{ mission: ceti, ships: [], awayTeam: [], underMission: [] }] };
    };
    const placed = of(withEvent([hell]));
    expect(placed.get(kati.id)).toEqual({ playable: true });
    expect([...(playPlacesOf(kati.card, withEvent([hell]))?.awayTeams ?? [])]).toEqual([0]);
    expect(placed.get(enterprise.id)).toEqual({ playable: false, reason: 'No place to play it' });
    expect(of(withEvent(undefined)).get(kati.id)).toEqual({ playable: false, reason: 'No place to play it' });
  });
});
