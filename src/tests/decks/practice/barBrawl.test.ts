import {
  createCardInstances,
  initialTableState,
  CardInstance,
  TableState,
  MISSION_SLOTS,
  tableReducer,
} from '../../../app/decks/practice/tableReducer';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import { extractDilemmas, extractDrawDeck, extractMissions } from '../../../app/decks/deckBuilderUtils';
import { cardData } from '../../fixtures/botFixtureTables';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { combatEventsOf } from '../../../app/decks/practice/game/events/combat';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { stagesOf } from '../../../lib/effectSteps';
import { orderModelOf } from '../../../lib/orderModels';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #2736: Bar Brawl, an interrupt on the verb begin combat (#2649, Rulebook › Other Important Rules › Combat,
// pp. 13–14): "The combat involves all of your unstopped personnel there" (p. 13), so "your three [Pa] Klingon
// personnel" is a group with at least three, and the total counts every personnel involved. The interrupt is the real
// card; the personnel and the missions are invented.

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TEXT =
  "Begin combat involving your three [Pa] Klingon personnel, comparing total cost instead of Strength. When you are about to win, your opponent may prevent this combat and return each personnel involved to their owners' hands. If you win, score 10 points.";
const PREVENT = "Your opponent may prevent this combat and return each personnel involved to their owners' hands.";

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, cost: number, opts: { icons?: string; species?: string; stopped?: boolean } = {}): CardInstance =>
  card(
    id,
    {
      type: 'personnel',
      name: `invented ${id}`,
      originalName: `Invented ${id}`,
      affiliation: 'klingon',
      species: opts.species ?? 'Klingon',
      icons: opts.icons ?? '[Pa]',
      skills: 'Security',
      cost: String(cost),
      integrity: '5',
      cunning: '5',
      strength: '9',
    },
    opts.stopped ? { stopped: true } : {},
  );
const mission = (id: string, missiontype: string) =>
  card(id, { type: 'mission', name: `invented mission ${id}`, originalName: `Invented Mission ${id}`, missiontype, quadrant: 'a' });
const BAR_BRAWL = card('bb', {
  type: 'interrupt',
  name: 'bar brawl',
  originalName: 'Bar Brawl',
  keywords: 'Assault.',
  gametext: `Order - ${TEXT}`,
});

// Mission 0 a planet mission with `awayTeam`; mission 1 a headquarters with `hqTeam`.
const table = (awayTeam: CardInstance[], hqTeam: CardInstance[] = []): TableState => ({
  ...initialTableState,
  segment: 'orders',
  hand: [BAR_BRAWL],
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? mission('m0', 'p') : i === 1 ? mission('hq', 'h') : null,
    ships: [],
    awayTeam: i === 0 ? awayTeam : i === 1 ? hqTeam : [],
    underMission: [],
  })),
});

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const use: GameAction = { type: 'useOrder', id: 'bb', order: 0 };
const begin: GameAction = { type: 'effectStep', missionIndex: 0 };
const result = (opponentTotal: number, opponentPrevents?: boolean): GameAction => ({
  type: 'effectStep',
  opponentTotal,
  ...(opponentPrevents === undefined ? {} : { opponentPrevents }),
});
const next: GameAction = { type: 'effectStep' };
const offered = (t: TableState) => availableOrdersOf(initialGameState(t)).some((o) => o.instance.id === 'bb');
const finish = (state: GameState) => {
  let done = state;
  for (let i = 0; i < 3 && pendingOrderOf(done); i++) done = run(done, next);
  return done;
};

// Three [Pa] Klingons, costs 2, 3 and 4, and a fourth personnel of no [Pa], cost 1: a total of 10.
const BRAWLERS = () => [person('k1', 2), person('k2', 3), person('k3', 4), person('x', 1, { icons: '[Cmd]' })];

describe('Bar Brawl (#2736): "Order - ' + TEXT + '"', () => {
  it('models the order with its card text: a combat of cost, preventable, that scores 10 on a win', () => {
    expect(cardDefinitionOf('Bar Brawl')?.abilities.map((a) => a.clause)).toEqual([`Order - ${TEXT}`]);
    const row = orderModelOf('Bar Brawl', 0);
    expect(row?.text).toBe(TEXT);
    expect(row?.cost).toEqual([]);
    expect(row?.steps).toEqual([
      {
        kind: 'combat',
        involving: {
          testText: '[Pa] Klingon personnel',
          test: [{ types: ['personnel'], icons: ['[pa]'], species: ['klingon'] }],
          count: 3,
        },
        ifWin: [{ kind: 'score', points: 10 }],
        compare: 'cost',
        preventable: { text: PREVENT },
      },
    ]);
    // A prevent (2) runs neither the win's stages nor any other.
    const kinds = (choices: number[]) =>
      stagesOf(row!.steps, choices).map((s) => (s.lead.kind === 'combat' ? (s.lead.stage ?? 'begin') : s.lead.kind));
    expect(kinds([1])).toEqual(['begin', 'result', 'score', 'end']);
    expect(kinds([2])).toEqual(['begin', 'result', 'end']);
  });

  it('is offered only with three unstopped [Pa] Klingon personnel together, at a mission that is no headquarters', () => {
    expect(offered(table(BRAWLERS()))).toBe(true);
    expect(offered(table([person('k1', 2), person('k2', 3)]))).toBe(false);
    expect(offered(table([person('k1', 2), person('k2', 3), person('k3', 4, { stopped: true })]))).toBe(false);
    expect(offered(table([person('k1', 2), person('k2', 3), person('k3', 4, { species: 'Human' })]))).toBe(false);
    expect(offered(table([person('k1', 2), person('k2', 3), person('k3', 4, { icons: '[Cmd]' })]))).toBe(false);
    // "You cannot begin combat at a headquarters mission." (Combat, p. 14)
    expect(offered(table([], BRAWLERS()))).toBe(false);
  });

  it('totals the printed cost of every personnel involved, and scores 10 on a win only', () => {
    const begun = run(initialGameState(table(BRAWLERS())), use, begin);
    expect(begun.table.effect?.order?.steps.at(-1)).toMatchObject({ step: 'combat', involved: ['k1', 'k2', 'k3', 'x'], compare: 'cost' });
    for (const [opponent, outcome, score] of [
      [9, 'won', 10],
      [11, 'lost', 0],
      [10, 'tied', 0],
    ] as const) {
      const after = run(begun, result(opponent));
      expect(after.table.effect?.order?.steps.at(-1)).toMatchObject({ step: 'combatResult', total: 10, result: outcome });
      const done = finish(after);
      expect(pendingOrderOf(done)).toBeNull();
      expect(done.table.score).toBe(score);
      expect(done.table.missions[0].awayTeam.every((c) => c.stopped)).toBe(true);
    }
  });

  it('asks for the prevent only when the player is about to win', () => {
    const begun = run(initialGameState(table(BRAWLERS())), use, begin);
    expect(run(begun, result(11, true))).toBe(begun);
    expect(run(begun, result(10, true))).toBe(begun);
    expect(run(begun, result(9, false)).table.effect?.order?.steps.at(-1)).toMatchObject({ result: 'won' });
  });

  it('on a prevent, returns every personnel involved to the hand, scores nothing and stops no one', () => {
    const begun = run(initialGameState(table([...BRAWLERS(), person('st', 5, { stopped: true })])), use, begin);
    const prevented = run(begun, result(3, true));
    const record = prevented.table.effect?.order?.steps.at(-1);
    expect(record).toMatchObject({ step: 'combatResult', total: 10, opponent: 3, result: 'prevented' });
    expect(record && 'byHand' in record ? record.byHand : undefined).toBeUndefined();
    expect(prevented.table.hand.map((c) => c.id)).toEqual(['k1', 'k2', 'k3', 'x']);
    // The stopped personnel was not involved, and stays.
    expect(prevented.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['st']);
    expect(logEntryText(prevented.log.at(-1)!)).toContain(
      'the opponent prevented the combat, 10 to 3: no winner; returned Invented k1, Invented k2, Invented k3 and Invented x to hand',
    );
    expect(combatEventsOf(prevented.table, prevented.table.effect?.order)).toContainEqual(
      expect.objectContaining({ kind: 'combatResult', result: 'prevented' }),
    );
    const done = finish(prevented);
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.score).toBe(0);
    expect(done.table.discard.map((c) => c.id)).toEqual(['bb']);
    expect(done.log.at(-1) && logEntryText(done.log.at(-1)!)).toContain('combat ended: stopped no one');
    expect(JSON.parse(JSON.stringify(done)).log.every(isRecordEntry)).toBe(true);
  });

  it('undoes the prevent', () => {
    const begun = run(initialGameState(table(BRAWLERS())), use, begin);
    const undone = run(begun, result(3, true), { type: 'undo' } as GameAction);
    expect(undone.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['k1', 'k2', 'k3', 'x']);
    expect(undone.table.hand).toEqual([]);
  });
});

// `?fixture=bar-brawl`, dealt as `useDeckLoad` deals a piles fixture: the three [Pa] Klingons at the end of the crew at
// Bilana System, Bar Brawl at the end of the hand.
describe('`?fixture=bar-brawl`', () => {
  const fixture = practiceFixtureOf('bar-brawl')!;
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

  it('offers Bar Brawl in the orders segment, and begins combat with the crew of the three [Pa] Klingons', () => {
    const s = initialGameState({ ...dealt, segment: 'orders' });
    const brawl = s.table.hand.find((c) => c.card.originalName === 'Bar Brawl')!;
    expect(availableOrdersOf(s).some((o) => o.instance.id === brawl.id)).toBe(true);
    const slot = s.table.missions.findIndex((m) => m.ships.some((sh) => (sh.crew ?? []).some((c) => c.card.originalName === "Ro'suv")));
    const ship = s.table.missions[slot].ships.find((sh) => (sh.crew ?? []).some((c) => c.card.originalName === "Ro'suv"))!;
    const begun = run(s, { type: 'useOrder', id: brawl.id, order: 0 }, { type: 'effectStep', missionIndex: slot, shipId: ship.id });
    const record = begun.table.effect?.order?.steps.at(-1);
    expect(record).toMatchObject({ step: 'combat', compare: 'cost' });
    expect(record && 'involved' in record ? (record.involved?.length ?? 0) : 0).toBe(
      (ship.crew ?? []).filter((c) => !c.stopped && c.card.type === 'personnel').length,
    );
  });
});
