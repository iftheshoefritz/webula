import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { playPlacesOf } from '../../../app/decks/practice/playPlaces';
import { removesItselfFromGame } from '../../../lib/playCost';
import { runsWithNoInput, stateEffectRowsOf } from '../../../lib/stateEffects';

// Issue #3277: Hijacked Prototype, "Plays on your [AQ] space mission. Cards an opponent owns cannot prevent or destroy
// this event. You may play {U.S.S. Prometheus} at this mission. While your [Rom] U.S.S. Prometheus is at an [AQ]
// mission, you may play [Rom] personnel and equipment aboard that ship. While you command a non- [Rom] personnel,
// remove this event from the game." The event and the U.S.S. Prometheus titles are real; every other card is invented.

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TEXT =
  'Plays on your [AQ] space mission. Cards an opponent owns cannot prevent or destroy this event. You may play {U.S.S. Prometheus} at this mission. While your [Rom] U.S.S. Prometheus is at an [AQ] mission, you may play [Rom] personnel and equipment aboard that ship. While you command a non- [Rom] personnel, remove this event from the game.';

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '2', ...row } as CardInstance['card'],
  face: 'up',
});
const named = (id: string, name: string, type: string, extra: Record<string, unknown> = {}) =>
  card(id, { type, name: name.toLowerCase(), originalName: name, ...extra });

const hijacked = () => named('hp', 'Hijacked Prototype', 'event', { gametext: TEXT });
const mission = (id: string, quadrant: string, placedOn?: CardInstance[]) => ({
  ...named(id, `Invented Mission ${id}`, 'mission', { missiontype: 's', quadrant }),
  ...(placedOn ? { placedOn } : {}),
});
const stolen = (id = 'rom-ship') => named(id, 'U.S.S. Prometheus Stolen Prototype', 'ship', { affiliation: 'Romulan' });
const experimental = (id = 'fed-ship') => named(id, 'U.S.S. Prometheus Experimental Prototype', 'ship', { affiliation: 'Federation' });
const otherShip = named('other-ship', 'Invented Warbird', 'ship', { affiliation: 'Romulan' });
const person = (id: string, affiliation: string) => named(id, `Invented Officer ${id}`, 'personnel', { affiliation });
const equipment = named('rom-eq', 'Invented Disruptor', 'equipment', { icons: '[Rom]' });

/** A table with `missions` in its first slots, the ships of each slot and their crews. */
function table(missions: CardInstance[], ships: CardInstance[][], more: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'playAndDraw',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: (ships[i] ?? []).map((s) => ({ ...s, crew: s.crew ?? [] })),
      awayTeam: [],
      underMission: [],
    })),
    ...more,
  };
}

describe('Hijacked Prototype: the places (#3277)', () => {
  it('lets any U.S.S. Prometheus be played at the mission it is on, and at no other', () => {
    const t = table([mission('m0', 'a', [hijacked()]), mission('m1', 'a')], []);
    expect([...playPlacesOf(stolen().card!, t)!.shipRows]).toEqual([0]);
    expect([...playPlacesOf(experimental().card!, t)!.shipRows]).toEqual([0]);
    expect([...playPlacesOf(otherShip.card!, t)!.shipRows]).toEqual([]);
  });

  it('opens the crew of a [Rom] U.S.S. Prometheus at an [AQ] mission to [Rom] personnel and equipment', () => {
    const t = table([mission('m0', 'a', [hijacked()]), mission('m1', 'a')], [[], [stolen()]]);
    expect([...playPlacesOf(person('rom', 'Romulan').card!, t)!.crews]).toEqual(['rom-ship']);
    expect([...playPlacesOf(equipment.card!, t)!.crews]).toEqual(['rom-ship']);
    expect([...playPlacesOf(person('fed', 'Federation').card!, t)!.crews]).toEqual([]);
  });

  it('does not open the [Fed] U.S.S. Prometheus, a [Rom] one at a mission of another quadrant, or any without the event', () => {
    const rom = person('rom', 'Romulan').card!;
    expect([...playPlacesOf(rom, table([mission('m0', 'a', [hijacked()])], [[experimental()]]))!.crews]).toEqual([]);
    expect([...playPlacesOf(rom, table([mission('m0', 'a', [hijacked()]), mission('m1', 'g')], [[], [stolen()]]))!.crews]).toEqual([]);
    expect([...playPlacesOf(rom, table([mission('m0', 'a')], [[stolen()]]))!.crews]).toEqual([]);
  });
});

describe('Hijacked Prototype: removed while you command a non-[Rom] personnel (#3277)', () => {
  const send = (g: GameState, action: GameAction): GameState => gameReducer(g, withShuffleOrders(g.table, action, g.log));
  const placed = (t: TableState) => t.missions[0].mission?.placedOn?.map((c) => c.id) ?? [];
  const removed = (t: TableState) => t.discard.filter((c) => c.removedFromGame).map((c) => c.id);

  it('its row runs with no input, and the event is not removed when it resolves', () => {
    const rows = stateEffectRowsOf('Hijacked Prototype');
    expect(rows).toHaveLength(1);
    expect(rows[0].steps.every(runsWithNoInput)).toBe(true);
    expect(removesItselfFromGame({ type: 'event', gametext: TEXT.toLowerCase() })).toBe(false);
  });

  it('playing a non-[Rom] personnel removes the event from the game, and undo puts it back', () => {
    const start = initialGameState(table([mission('m0', 'a', [hijacked()])], [[stolen()]], { hand: [person('fed', 'Federation')] }));
    const played = send(start, { type: 'move', id: 'fed', to: { zone: 'crew', shipId: 'rom-ship' } });
    expect(placed(played.table)).toEqual([]);
    expect(removed(played.table)).toEqual(['hp']);
    expect(played.log.map((e) => e.kind)).toEqual(['move', 'stateEffect']);
    expect(logEntryText(played.log[1])).toMatch(/^Hijacked Prototype: while you command a non-\[Rom\] personnel, .*removed/i);
    expect(logEntryText(played.log[1])).not.toMatch(/discard/i);

    const undone = send(played, { type: 'undo' });
    expect(placed(undone.table)).toEqual(['hp']);
    expect(removed(undone.table)).toEqual([]);
    expect(undone.log.map((e) => e.kind)).toEqual(['move']);
  });

  it('a [Rom] personnel leaves it', () => {
    const start = initialGameState(table([mission('m0', 'a', [hijacked()])], [[stolen()]], { hand: [person('rom', 'Romulan')] }));
    const played = send(start, { type: 'move', id: 'rom', to: { zone: 'crew', shipId: 'rom-ship' } });
    expect(placed(played.table)).toEqual(['hp']);
    expect(played.log.map((e) => e.kind)).toEqual(['move']);
  });

  it('is removed at once when it is played while a non-[Rom] personnel is in play', () => {
    const ship = { ...stolen(), crew: [person('fed', 'Federation')] };
    const start = initialGameState(table([mission('m0', 'a')], [[ship]], { hand: [hijacked()] }));
    const played = send(start, { type: 'move', id: 'hp', to: { zone: 'on', targetId: 'm0' } });
    expect(placed(played.table)).toEqual([]);
    expect(removed(played.table)).toEqual(['hp']);
    expect(played.log.at(-1)?.kind).toBe('stateEffect');
  });
});
