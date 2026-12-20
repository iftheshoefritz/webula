import { initialTableState, CardInstance, MissionSlot, MISSION_SLOTS, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { headquartersDestinationsOf } from '../../../app/decks/practice/game/place';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { completionBatch, hqDestinationsFor, hqSlotsFor, placeAtHqActions } from '../../../app/decks/practice/completionEffects';
import { headquartersPlacementsOf } from '../../../lib/modifiers';
import { tableViewOf } from '../../../app/decks/practice/tableView';

// Finding Our Way (#2487): "When a card instructs you to place a personnel on your headquarters mission, that personnel
// may be placed aboard your [Voy] ship instead." It "Plays on your {Caretaker's Array}", so it stands placed on that
// mission card. The personnel and the ships are invented.

const inst = (
  id: string,
  name: string,
  type: string,
  extra: Record<string, string> = {},
  more: Partial<CardInstance> = {},
): CardInstance => ({
  id,
  card: { name: name.toLowerCase(), originalName: name, type, ...extra },
  face: 'up',
  ...more,
});
const findingOurWay = inst('fow', 'Finding Our Way', 'event');
const array = (placed: CardInstance[] = [findingOurWay]) =>
  inst('ca', "Caretaker's Array Protect Ocampa", 'mission', { missiontype: 's' }, { placedOn: placed });
const voyShip = inst('s1', 'An Invented Voyager Ship', 'ship', { icons: '[DQ][Voy]', affiliation: 'federation' });
const otherShip = inst('s2', 'An Invented Other Ship', 'ship', { icons: '[DQ]', affiliation: 'federation' });
const ann = inst('p1', 'Ann Invented', 'personnel', { cost: '1', affiliation: 'federation', unique: 'Y', reportsto: 'Bajor' });
const hq = inst('m1', 'Earth Home of Starfleet Command', 'mission', { missiontype: 'h' });
const starbase = inst('m0', 'Starbase 718 Investigate Cryosatellite', 'mission', { missiontype: 's' });

const slots = (overrides: Partial<MissionSlot>[] = []): MissionSlot[] =>
  Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...overrides[i] }));
const table = (overrides: Partial<MissionSlot>[]): TableState => ({ ...initialTableState, discard: [ann], missions: slots(overrides) });
const play = (state: GameState, ...actions: GameAction[]) =>
  actions.reduce((s, a) => gameReducer(s, withShuffleOrders(s.table, a, s.log)), state);

describe('Finding Our Way', () => {
  it('its row covers a personnel only, while it is placed on a mission card', () => {
    const t = table([{ mission: array(), ships: [voyShip] }]);
    expect(headquartersPlacementsOf(tableViewOf(t), 'personnel').map((r) => r.text)).toEqual(['your [Voy] ship']);
    expect(headquartersPlacementsOf(tableViewOf(t), 'ship')).toEqual([]);
    // In the core it is not where it plays, so it allows nothing.
    const inCore = { ...table([{ mission: array([]), ships: [voyShip] }]), core: [findingOurWay] };
    expect(headquartersPlacementsOf(tableViewOf(inCore), 'personnel')).toEqual([]);
  });

  it('adds each [Voy] ship of the player as a destination of a personnel, never another ship', () => {
    const t = table([{ mission: array(), ships: [voyShip, otherShip] }]);
    expect(headquartersDestinationsOf(t, [ann])).toEqual([{ kind: 'aboard', shipId: 's1' }]);
  });

  it('adds no ship without Finding Our Way in play', () => {
    const t = table([{ mission: array([]), ships: [voyShip] }]);
    expect(headquartersDestinationsOf(t, [ann])).toEqual([]);
  });

  it('is a "may": a headquarters the player commands stays in the list beside the ship', () => {
    const t = table([{ mission: array(), ships: [voyShip] }, { mission: hq }]);
    expect(headquartersDestinationsOf(t, [ann])).toEqual([
      { kind: 'headquarters', missionIndex: 1 },
      { kind: 'aboard', shipId: 's1' },
    ]);
  });

  it('tests "where they could be played" at a headquarters only: the ship takes any personnel', () => {
    // Ann reports to Bajor, so Earth cannot take her; the [Voy] ship still can.
    const t = table([{ mission: array(), ships: [voyShip] }, { mission: hq }]);
    expect(hqSlotsFor(t, [ann])).toEqual([]);
    expect(hqDestinationsFor(t, [ann])).toEqual([{ kind: 'aboard', shipId: 's1' }]);
  });

  it("Starbase 718's completion places the picked personnel from the discard pile aboard the [Voy] ship", () => {
    const t = table([{ mission: starbase }, { mission: array(), ships: [voyShip] }]);
    const [ship] = hqDestinationsFor(t, [ann]);
    const done = play(initialGameState(t), completionBatch(0, placeAtHqActions(['p1'], ship)));
    expect(done.table.missions[1].ships[0].crew?.map((c) => c.id)).toEqual(['p1']);
    expect(done.table.discard).toEqual([]);
    expect(done.log).toHaveLength(1);
    expect(logEntryText(done.log[0])).toMatch(
      /^Marked Starbase 718 Investigate Cryosatellite complete, and moved Ann Invented from the discard pile/,
    );
    expect(logEntryText(done.log[0])).toMatch(/An Invented Voyager Ship/);
  });
});
