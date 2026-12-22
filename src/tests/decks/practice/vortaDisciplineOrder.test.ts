// Issue #2646 (batch 13c of #2361): the Order of Vorta Discipline, "Order - Kill your Jem'Hadar present with a Treachery
// Vorta to destroy an event that has a cost equal to or less than that Jem'Hadar's cost." An interrupt's order, used
// from the hand (#2402). "Destroy and Kill mean that the card comes from in play." (Rulebook v4, Play and Draw Cards ›
// Important Game Terms, p. 9) Its first clause is #2621's (aboutToStopOrReturnInterrupts.test.ts).
// Vorta Discipline is the published card; every other card is invented.
import { availableOrdersOf, costRecordBound, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { costCandidates } from '../../../app/decks/practice/orders';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import {
  createCardInstances,
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { extractDilemmas, extractDrawDeck, extractMissions } from '../../../app/decks/deckBuilderUtils';
import { orderModelsOf } from '../../../lib/orderModels';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ORDER_TEXT =
  "Kill your Jem'Hadar present with a Treachery Vorta to destroy an event that has a cost equal to or less than that Jem'Hadar's cost.";

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const DISCIPLINE = card('vd', {
  type: 'interrupt',
  name: 'vorta discipline',
  originalName: 'Vorta Discipline',
  cost: '1',
  gametext: `When your Founder or Vorta is about to be stopped, stop your Jem'Hadar present with him or her to prevent that. Order - ${ORDER_TEXT}`,
});
const event = (id: string, cost: string) =>
  card(id, { type: 'event', name: `invented event ${id}`, originalName: `Invented Event ${id}`, cost });
const person = (id: string, cost: string, species: string, skills = '', keywords = '') =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    cost,
    species,
    skills,
    keywords,
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const jemHadar = (id = 'jh', cost = '3') => person(id, cost, "Jem'Hadar");
const vorta = (id = 'vo', skills = 'Diplomacy Treachery') => person(id, '2', 'Vorta', skills);
const SHIP = card('ship', { type: 'ship', name: 'invented ship', originalName: 'Invented Ship' });
const EVENTS = () => [event('e2', '2'), event('e3', '3'), event('e4', '4')];

function table(awayTeam: CardInstance[], over: Partial<TableState> = {}, crew?: CardInstance[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: [DISCIPLINE],
    core: EVENTS(),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'P' }),
      ships: i === 1 && crew ? [{ ...SHIP, crew }] : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (s: GameState) => availableOrdersOf(s).some((o) => o.instance.id === 'vd');
const killStep = () => orderModelsOf('Vorta Discipline')[0].cost[0];

describe("Vorta Discipline's Order (#2646)", () => {
  it('quotes the Order', () => {
    expect(orderModelsOf('Vorta Discipline').map((m) => m.text)).toEqual([ORDER_TEXT]);
  });

  it("is offered with a Jem'Hadar and a Treachery Vorta in one away team or one crew", () => {
    expect(offered(initialGameState(table([jemHadar(), vorta()])))).toBe(true);
    expect(offered(initialGameState(table([], {}, [jemHadar(), vorta()])))).toBe(true);
    // A Vorta by keyword counts too.
    expect(offered(initialGameState(table([jemHadar(), person('kw', '2', 'Invented', 'Treachery', 'Vorta')])))).toBe(true);
  });

  it("is not offered with the Vorta or the Jem'Hadar stopped, a Vorta with no Treachery, the two apart, or no Jem'Hadar", () => {
    expect(offered(initialGameState(table([jemHadar(), { ...vorta(), stopped: true }])))).toBe(false);
    expect(offered(initialGameState(table([{ ...jemHadar(), stopped: true }, vorta()])))).toBe(false);
    expect(offered(initialGameState(table([jemHadar(), vorta('vo', 'Diplomacy Leadership')])))).toBe(false);
    expect(offered(initialGameState(table([jemHadar()], {}, [vorta()])))).toBe(false);
    expect(offered(initialGameState(table([vorta(), vorta('vo2')])))).toBe(false);
    // An opponent's Vorta is not "a Treachery Vorta" of the player's own.
    expect(offered(initialGameState(table([jemHadar(), { ...vorta(), commander: 'bot' }])))).toBe(false);
  });

  it("never offers the Vorta for the kill, and a Jem'Hadar is not his own partner", () => {
    const t = table([jemHadar(), vorta(), jemHadar('jh2', '1')]);
    expect(costCandidates(t, killStep(), 'vd').map((c) => c.id)).toEqual(['jh', 'jh2']);
    // A Jem'Hadar who is also a Treachery Vorta, alone: no partner.
    const both = person('both', '3', "Jem'Hadar", 'Treachery', 'Vorta');
    expect(costCandidates(table([both]), killStep(), 'vd')).toEqual([]);
  });

  it("kills the Jem'Hadar, records his cost, and destroys an event of a cost equal to or less than it", () => {
    const s = initialGameState(table([jemHadar(), vorta()]));
    // The Vorta pays nothing.
    expect(run(s, { type: 'useOrder', id: 'vd', order: 0, ids: ['vo'] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'vd', order: 0, ids: ['jh'] });
    expect(used.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['vo']);
    expect(used.table.hand).toEqual([]);
    expect(used.table.discard.map((c) => c.id)).toContain('jh');
    const entry = used.log[used.log.length - 1];
    expect(entry.kind === 'orderUsed' ? entry.cost : undefined).toMatchObject({ killedPersonnel: ['Invented jh'], killedCost: 3 });
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('destroy');
    // His cost is 3: an event of cost 4 is not equal to or less.
    expect(run(used, { type: 'effectStep', ids: ['e4'] })).toBe(used);
    const equal = run(used, { type: 'effectStep', ids: ['e3'] });
    expect(pendingOrderOf(equal)).toBeNull();
    expect(equal.table.core.map((c) => c.id)).toEqual(['e2', 'e4']);
    expect(equal.table.discard.map((c) => c.id).sort()).toEqual(['e3', 'jh', 'vd']);
    expect(isRecordEntry(JSON.parse(JSON.stringify(equal.log[equal.log.length - 1])))).toBe(true);
    const text = logEntryText(equal.log[equal.log.length - 1]);
    expect(text).toContain('Invented jh');
    expect(text).toContain('destroyed Invented Event e3');
    // One below qualifies too.
    expect(pendingOrderOf(run(used, { type: 'effectStep', ids: ['e2'] }))).toBeNull();
  });

  it('has no event to destroy when every event costs more', () => {
    const s = initialGameState(table([jemHadar('jh', '1'), vorta()]));
    const used = run(s, { type: 'useOrder', id: 'vd', order: 0, ids: ['jh'] });
    expect(run(used, { type: 'effectStep', ids: ['e2'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.core.map((c) => c.id)).toEqual(['e2', 'e3', 'e4']);
  });

  it('reads the bounds of a record: an old stopped cost the same, a killed cost under parts', () => {
    expect(costRecordBound({ stopped: ['X'], stoppedCost: 3 }, 'stoppedCost')).toBe(3);
    expect(costRecordBound({ parts: [{ discarded: [] }, { killedPersonnel: ['X'], killedCost: 2 }] }, 'killedCost')).toBe(2);
    expect(costRecordBound({ stopped: ['X'], stoppedCost: 3 }, 'killedCost')).toBe(0);
  });
});

// `?fixture=vorta-discipline`, dealt as `useDeckLoad` deals a piles fixture: its extras leave the piles deal and go to
// their places, Vorta Discipline at the end of the hand.
describe('`?fixture=vorta-discipline`', () => {
  const fixture = practiceFixtureOf('vorta-discipline')!;
  const deck = fixture.deck(cardData);
  const extras = fixture.extras(cardData)!;
  const extraKeys = new Set([...extras.crew, ...extras.core, ...extras.lateHand].map((r: any) => r.collectorsinfo));
  const cards = extractDrawDeck(deck).filter((r: any) => !extraKeys.has(r.collectorsinfo));
  const dealt = tableReducer(initialTableState, {
    type: 'resetWithPiles',
    cards: createCardInstances([...cards, ...cards.filter((r: any) => r.type === 'personnel')]),
    missions: createCardInstances(extractMissions(deck), 'up'),
    dilemmas: createCardInstances(extractDilemmas(deck)),
    extraCrew: createCardInstances(extras.crew),
    extraCore: createCardInstances(extras.core),
    extraHand: createCardInstances(extras.lateHand),
  });
  const named = (cs: CardInstance[], name: string) => cs.find((c) => c.card.originalName === name)!;

  it("kills Ixtana'Rax and destroys Brutal Struggle, never Tapestry", () => {
    const s = initialGameState({ ...dealt, segment: 'orders' });
    const discipline = named(s.table.hand, 'Vorta Discipline');
    expect(availableOrdersOf(s).some((o) => o.instance.id === discipline.id)).toBe(true);
    const crew = s.table.missions.flatMap((m) => m.ships.flatMap((sh) => sh.crew ?? []));
    const ixtana = named(crew, "Ixtana'Rax Honored Elder");
    const used = run(s, { type: 'useOrder', id: discipline.id, order: 0, ids: [ixtana.id] });
    expect(used).not.toBe(s);
    expect(run(used, { type: 'effectStep', ids: [named(s.table.core, 'Tapestry').id] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: [named(s.table.core, 'Brutal Struggle').id] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.discard.map((c) => c.card.originalName).sort()).toEqual(
      ['Brutal Struggle', "Ixtana'Rax Honored Elder", 'Vorta Discipline'].sort(),
    );
  });
});
