// The expected cost of a drag (#1839): `dropMovesOf` routes the drop as `handleDragEnd` does and `dropCharges`
// prices its moves as the page's dispatch does, so the preview equals the cost `withShuffleOrders` stamps on the
// batch the drop dispatches. Invented cards; Ari's cost model reads the mission of the play (#1702).
import {
  initialTableState,
  CardInstance,
  MissionSlot,
  MISSION_SLOTS,
  TableAction,
  TableState,
} from '../../../app/decks/practice/tableReducer';
import { dropCharges, withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { dropMovesOf } from '../../../app/decks/practice/usePracticeDrag';
import { PLAY_TARGET_ID } from '../../../app/decks/practice/playTargetRules';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';

const card = (name: string, type: string, cost: number, extra: Record<string, string> = {}) => ({
  name: name.toLowerCase(),
  originalName: name,
  type,
  cost: String(cost),
  gametext: '',
  ...extra,
});
const inst = (id: string, c: ReturnType<typeof card>): CardInstance => ({ id, card: c, face: 'up' });

const person = inst('p1', card('An Invented Ensign', 'personnel', 2));
const ari = inst('ari', card('Ari', 'personnel', 2));
const ship = inst('s1', card('Invented Runabout', 'ship', 3));
const coreEvent = inst(
  'e1',
  card('An Invented Order', 'event', 2, { gametext: 'plays in your core. each of your personnel is stronger.' }),
);
const event = inst('e2', card('An Invented Event', 'event', 1, { gametext: 'draw two cards.' }));
const gul = inst('g1', card('An Invented Gul', 'personnel', 2, { keywords: 'Gul.' }));
const docked = inst('s0', card('Invented Shuttle', 'ship', 2));

const slots = (): MissionSlot[] =>
  Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: inst(`m${i}`, card(`Invented Mission ${i}`, 'mission', 0)),
    ships: i === 1 ? [docked] : [],
    awayTeam: i === 0 ? [gul] : [],
    underMission: [],
  }));

const tableWith = (hand: CardInstance[], segment: TableState['segment'] = 'playAndDraw'): TableState => ({
  ...initialTableState,
  segment,
  missions: slots(),
  hand,
  drawDeck: [inst('d1', card('Invented Draw', 'personnel', 1))],
});

type Over = string;
const preview = (table: TableState, over: Over, group: CardInstance[], log: RecordEntry[] = [], playEligible = true) => {
  const { actions } = dropMovesOf({ over: { id: over }, id: group[0].id, group, table, armedTargetId: null, playEligible });
  return dropCharges(table, actions, log);
};
// The costs the page's dispatch stamps on the batch the drop dispatches.
const dispatched = (table: TableState, over: Over, group: CardInstance[], log: RecordEntry[] = [], playEligible = true) => {
  const { actions, reorders } = dropMovesOf({ over: { id: over }, id: group[0].id, group, table, armedTargetId: null, playEligible });
  const batch = withShuffleOrders(table, { type: 'batch', actions: [...actions, ...reorders] }, log);
  if (batch.type !== 'batch') throw new Error('not a batch');
  return batch.actions.flatMap((a: TableAction) =>
    a.type === 'move' && typeof a.cost === 'number' ? [{ id: a.id, cost: a.cost, source: a.costSource }] : [],
  );
};

describe('the expected cost of a drag (#1839)', () => {
  it.each([
    ['a personnel to an away team', 'mission-on-2', person],
    ['a personnel to a crew', 'crew-s0', person],
    ['a ship to a ship row', 'mission-on-2', ship],
    ['a core event to the core', 'core', coreEvent],
    ['an event to the Play target', PLAY_TARGET_ID, event],
  ])('prices %s as the drop', (_, over, card) => {
    const table = tableWith([card]);
    const charges = preview(table, over, [card]);
    expect(charges).toHaveLength(1);
    expect(charges[0].cost).toBe(Number(card.card.cost));
    expect(charges).toEqual(dispatched(table, over, [card]));
  });

  it('prices a card whose cost reads the place at two places with two costs, as the drop', () => {
    const table = tableWith([ari]);
    const atGul = preview(table, 'mission-on-0', [ari]);
    const elsewhere = preview(table, 'mission-on-2', [ari]);
    expect(atGul[0].cost).toBe(1);
    expect(atGul[0].source?.title).toBe('Ari');
    expect(elsewhere[0].cost).toBe(2);
    expect(atGul).toEqual(dispatched(table, 'mission-on-0', [ari]));
    expect(elsewhere).toEqual(dispatched(table, 'mission-on-2', [ari]));
  });

  it.each([
    ['the discard pile', 'discard'],
    ['the draw deck', 'draw-pile-top'],
    ['the hand', 'hand'],
    ['a ship row that refuses a personnel', 'ship-row-2'],
    ['no zone', 'nowhere'],
  ])('gives no charge for a drop on %s', (_, over) => {
    expect(preview(tableWith([person]), over, [person])).toEqual([]);
  });

  it('gives no charge for a draw', () => {
    const table = tableWith([]);
    expect(preview(table, 'hand', [table.drawDeck[0]])).toEqual([]);
  });

  it('gives no charge outside the play and draw segment', () => {
    expect(preview(tableWith([person], 'orders'), 'mission-on-2', [person])).toEqual([]);
  });

  it('sums a group of two plays, the second priced after the first', () => {
    const table = tableWith([person, ari]);
    const charges = preview(table, 'mission-on-0', [person, ari]);
    expect(charges.map((c) => c.cost)).toEqual([2, 1]);
    expect(charges).toEqual(dispatched(table, 'mission-on-0', [person, ari]));
  });

  it('routes a core event with a "When you play this event" clause to the resolving zone while the Play target may show', () => {
    const peak = inst(
      'e3',
      card('An Invented Peak', 'event', 2, { gametext: 'plays in your core. when you play this event, draw a card.' }),
    );
    const table = tableWith([peak]);
    expect(dropMovesOf({ over: { id: 'core' }, id: 'e3', group: [peak], table, armedTargetId: null, playEligible: true }).actions).toEqual([
      { type: 'move', id: 'e3', to: 'resolving', position: undefined },
    ]);
    expect(dropMovesOf({ over: { id: 'core' }, id: 'e3', group: [peak], table, armedTargetId: null, playEligible: false }).actions).toEqual(
      [{ type: 'move', id: 'e3', to: 'core', position: undefined }],
    );
  });
});
