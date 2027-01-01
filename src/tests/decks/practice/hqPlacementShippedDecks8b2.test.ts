// Issue #2959, part 2 of #2829 (batch 8b of #2767): four cards of the shipped decks that change where a place "at your
// headquarters mission" goes. U.S.S. Relativity, U.S.S. Wells, To Rule in Hell, Medical Teams and Enduring Love are real
// rows of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { headquartersDestinationsOf } from '../../../app/decks/practice/game/placeTo';
import { pendingOrderOf } from '../../../app/decks/practice/game/pending';
import type { EffectStepRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { runDestroy } from '../../../app/decks/practice/game/instructions/destroy';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { destroyEventCandidates, placeShipMissionsOf } from '../../../app/decks/practice/orders';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { destroyEvent, type ShipRowTo } from '../../../lib/effectSteps';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const published = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((c) => c.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return { id, card: row, face: 'up', ...extra };
};
const invented = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: {
    name: id,
    originalName: id,
    collectorsinfo: id,
    imagefile: id,
    cost: '1',
    gametext: '',
    keywords: '',
    icons: '',
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const mission = (id: string, missiontype: string, affiliation = '') =>
  invented(id, { type: 'mission', missiontype, quadrant: 'a', span: '2', affiliation });
const person = (id: string) => invented(id, { type: 'personnel', affiliation: 'federation', icons: '[TOS]', cost: '4' });

function table(slots: Partial<TableState['missions'][number]>[], over: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...over,
  };
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);
const quoted = (title: string) => cardDefinitionOf(title)!.abilities.map((a) => a.clause);
const AT_HQ: ShipRowTo = { kind: 'shipRow', atText: '', at: { missionType: 'headquarters' } };

const TIMESHIP = 'When a card instructs you to place this ship at your headquarters mission, you may place it at your [Fed] space mission.';

describe.each([
  ['U.S.S. Relativity Federation Timeship', 'U.S.S. Relativity Federation Timeship'],
  ['U.S.S. Wells', 'U.S.S. Wells'],
])('%s', (title, name) => {
  // Mission 0 the headquarters, 1 a [Fed] space mission, 2 a space mission of no affiliation where the ship is, 3 a
  // [Fed] planet mission, 4 another [Fed] space mission.
  const slots = (ship: CardInstance) => [
    { mission: mission('hq', 'h'), awayTeam: ['a', 'b', 'c'].map(person) },
    { mission: mission('fed', 's', '[Fed]') },
    { mission: mission('other', 's'), ships: [ship] },
    { mission: mission('planet', 'p', '[Fed]') },
    { mission: mission('fed2', 's', '[Fed]') },
  ];
  // Not staffed and not stopped, which Enduring Love takes too.
  const ship = published('ship', name, { crew: [] });

  it('quotes the clause', () => {
    expect(quoted(title)).toContain(TIMESHIP);
  });

  it('may go to each [Fed] space mission of the player beside the headquarters, never a planet or another mission', () => {
    expect(placeShipMissionsOf(table(slots(ship)), AT_HQ, 'ship')).toEqual([0, 1, 4]);
    // Another ship of the table takes the headquarters only.
    const plain = invented('ship', { type: 'ship', affiliation: 'federation', range: '7' }, { stopped: true, crew: [] });
    expect(placeShipMissionsOf(table(slots(plain)), AT_HQ, 'ship')).toEqual([0]);
    // A place at a mission of another kind is not a place at the headquarters.
    expect(placeShipMissionsOf(table(slots(ship)), { kind: 'shipRow', atText: '', at: { missionType: 'planet' } }, 'ship')).toEqual([3]);
  });

  it('takes the headquarters only while it is stopped, when its text cannot be used', () => {
    // "You cannot use the game text, attributes, icons, or any other characteristic of any of your personnel or ships that
    // are stopped." (Glossary › stopped, p. 20)
    expect(placeShipMissionsOf(table(slots({ ...ship, stopped: true })), AT_HQ, 'ship')).toEqual([0]);
  });

  it('goes to the [Fed] space mission the player picks when Enduring Love places it at the headquarters mission', () => {
    const start = initialGameState(table(slots(ship), { hand: [published('el', 'Enduring Love')], segment: 'orders' }));
    const used = send(start, { type: 'useOrder', id: 'el', order: 0 });
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('place');
    const done = send(used, { type: 'effectStep', shipId: 'ship', missionIndex: 1 });
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.missions[1].ships)).toEqual(['ship']);
    // A "may": the headquarters stays a destination.
    expect(ids(send(used, { type: 'effectStep', shipId: 'ship', missionIndex: 0 }).table.missions[0].ships)).toEqual(['ship']);
  });
});

describe('To Rule in Hell', () => {
  const CLAUSE =
    'When a card instructs you to place a personnel on your headquarters mission, that personnel may be placed at this mission.';
  const ruleInHell = published('trih', 'To Rule in Hell');
  const ceti = (placedOn: CardInstance[] = [ruleInHell]) => ({ ...mission('ceti', 'p', '[NA]'), placedOn });
  const ann = person('ann');

  it('quotes the clause', () => {
    expect(quoted('To Rule in Hell')).toContain(CLAUSE);
  });

  it('adds the mission it is placed on as the destination of a personnel, and none without it', () => {
    expect(headquartersDestinationsOf(table([{ mission: mission('m0', 's') }, { mission: ceti() }]), [ann])).toEqual([
      { kind: 'headquarters', missionIndex: 1 },
    ]);
    expect(headquartersDestinationsOf(table([{ mission: mission('m0', 's') }, { mission: ceti([]) }]), [ann])).toEqual([]);
  });

  it('covers a personnel only, and is a "may" beside a headquarters', () => {
    const equipment = invented('eq', { type: 'equipment' });
    const t = table([{ mission: mission('hq', 'h') }, { mission: ceti() }]);
    expect(headquartersDestinationsOf(t, [ann])).toEqual([
      { kind: 'headquarters', missionIndex: 0 },
      { kind: 'headquarters', missionIndex: 1 },
    ]);
    expect(headquartersDestinationsOf(t, [equipment])).toEqual([{ kind: 'headquarters', missionIndex: 0 }]);
    expect(headquartersDestinationsOf(t, [ann, equipment])).toEqual([{ kind: 'headquarters', missionIndex: 0 }]);
  });
});

describe('Medical Teams', () => {
  const CLAUSE = 'When this event is destroyed, you may place each personnel here at your headquarters mission.';
  // Medical Teams in the core with two personnel and an equipment placed on it by its first clause; mission 1 the
  // headquarters.
  const teams = () => published('mt', 'Medical Teams', { placedOn: [person('p1'), person('p2'), invented('eq', { type: 'equipment' })] });
  const start = (over: Partial<TableState> = {}) =>
    table([{ mission: mission('m0', 'p') }, { mission: mission('hq', 'h') }], {
      core: [teams(), invented('ev2', { type: 'event' })],
      segment: 'orders',
      ...over,
    });
  // The table and the log after a destroy of `picked`, as an order's effect records it.
  const destroyed = (t: TableState, picked: string): GameState => {
    const ran = runDestroy(t, destroyEvent(), undefined, { ids: [picked], candidates: destroyEventCandidates(t) })!;
    const entry: RecordEntry = {
      kind: 'orderUsed',
      id: 'x',
      card: 'An Invented Order',
      order: 0,
      effect: { steps: [ran.record as EffectStepRecord] },
      turn: 1,
      segment: 'orders',
    } as RecordEntry;
    return { ...initialGameState(ran.table), log: [entry] };
  };
  const offer = (game: GameState) => pendingTriggersOf(game).find((o) => o.name.startsWith('Medical Teams'));

  it('quotes the clause', () => {
    expect(quoted('Medical Teams')).toContain(CLAUSE);
  });

  it('a destroy records the cards that were on the event, and its event names them in the discard pile', () => {
    const t = start();
    const ran = runDestroy(t, destroyEvent(), undefined, { ids: ['mt'], candidates: destroyEventCandidates(t) })!;
    expect(ran.record).toEqual({ step: 'destroy', cards: ['Medical Teams'], placedOn: [['p1', 'p2', 'eq']] });
    const used: RecordEntry = {
      kind: 'triggerUsed',
      turn: 1,
      target: { entry: 0, source: 'x', row: 0, event: { kind: 'played', n: 0 } },
      card: 'x',
      effect: { steps: [ran.record] },
    };
    expect(gameEventsOf(used, ran.table).filter((e) => e.kind === 'destroyed')).toEqual([
      {
        kind: 'destroyed',
        cards: [{ id: 'mt', name: 'Medical Teams' }],
        placedOn: [
          [
            { id: 'p1', name: 'p1' },
            { id: 'p2', name: 'p2' },
            { id: 'eq', name: 'eq' },
          ],
        ],
        step: 'cards.destroyed',
      },
    ]);
  });

  it('is offered on its own destroy, and places each personnel that was on it at the headquarters mission', () => {
    const game = destroyed(start(), 'mt');
    const o = offer(game);
    expect(o?.row.text).toBe(CLAUSE);
    expect(o?.row.may).toBe(true);
    const done = send(game, { type: 'useTrigger', target: o!.target });
    expect(ids(done.table.missions[1].awayTeam)).toEqual(['p1', 'p2']);
    // The equipment is no personnel, so it stays in the discard pile with the event.
    expect(ids(done.table.discard)).toEqual(expect.arrayContaining(['mt', 'eq']));
    expect(ids(done.table.discard)).not.toEqual(expect.arrayContaining(['p1']));
    expect(logEntryText(done.log.at(-1)!)).toContain('placed p1 and p2 from the discard pile at hq');
  });

  it('is not offered on the destroy of another event', () => {
    expect(offer(destroyed(start(), 'ev2'))).toBeUndefined();
  });

  it('places no one with no headquarters to go to', () => {
    const game = destroyed(table([{ mission: mission('m0', 'p') }], { core: [teams()], segment: 'orders' }), 'mt');
    const done = send(game, { type: 'useTrigger', target: offer(game)!.target });
    expect(done.table.missions[0].awayTeam).toEqual([]);
    expect(ids(done.table.discard)).toEqual(expect.arrayContaining(['p1', 'p2']));
  });
});
