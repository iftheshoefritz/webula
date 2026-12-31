import {
  initialTableState,
  CardInstance,
  createCardInstances,
  MissionSlot,
  MISSION_SLOTS,
  TableState,
  tableReducer,
} from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { headquartersDestinationsOf } from '../../../app/decks/practice/game/placeTo';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { completionBatch, hqDestinationsFor, hqSlotsFor, placeAtHqActions } from '../../../app/decks/practice/completionEffects';
import { headquartersPlacementsOf } from '../../../lib/modifiers';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { discardCandidates } from '../../../app/decks/practice/completionEffects';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import { extractDilemmas, extractDrawDeck, extractMissions } from '../../../app/decks/deckBuilderUtils';
import { cardData } from '../../fixtures/botFixtureTables';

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

// `?fixture=voyager` (#2488), dealt as `useDeckLoad` deals a piles fixture: its extras leave the piles deal and go to
// their places, the cards placed on a mission card last.
describe('`?fixture=voyager`', () => {
  const fixture = practiceFixtureOf('voyager')!;
  const deck = fixture.deck(cardData);
  const extras = fixture.extras(cardData)!;
  const extraKeys = new Set(
    [...extras.discard!, ...extras.ships!.map((s) => s.row), ...extras.placedOnMission!.flatMap((p) => p.rows)].map(
      (r: any) => r.collectorsinfo,
    ),
  );
  const cards = extractDrawDeck(deck).filter((r: any) => !extraKeys.has(r.collectorsinfo));
  const dealt = tableReducer(initialTableState, {
    type: 'resetWithPiles',
    cards: createCardInstances([...cards, ...cards.filter((r: any) => r.type === 'personnel')]),
    missions: createCardInstances(extractMissions(deck), 'up'),
    dilemmas: createCardInstances(extractDilemmas(deck)),
    extraDiscard: createCardInstances(extras.discard!),
    extraShips: extras.ships!.map(({ slot, row }) => ({ slot, ship: createCardInstances([row])[0] })),
    extraPlacedOnMission: extras.placedOnMission!.map(({ slot, rows }) => ({ slot, cards: createCardInstances(rows, 'up') })),
  });

  it("deals Caretaker's Array with Finding Our Way on it, U.S.S. Voyager on its row, and no headquarters", () => {
    expect(dealt.missions.map((m) => m.mission?.card.originalName)).toEqual([
      'Aldea Aid Legendary Civilization',
      'Starbase 718 Investigate Cryosatellite',
      'Bassen Rift Interdict Genocidal Praetor',
      "Caretaker's Array Protect Ocampa",
      'Gateway Flee in Terror',
    ]);
    expect(dealt.missions.some((m) => m.mission?.card.missiontype === 'h')).toBe(false);
    expect(dealt.missions[3].mission?.placedOn?.map((c) => [c.card.originalName, c.face])).toEqual([['Finding Our Way', 'up']]);
    expect(dealt.missions[3].ships.map((c) => c.card.originalName)).toEqual(['U.S.S. Voyager Home Away From Home']);
    expect(dealt.missions[2].ships).toHaveLength(1);
  });

  it("offers the discard pile's two personnel to Starbase 718, and the two [Voy] ships as their destinations", () => {
    const picks = discardCandidates(dealt);
    expect(picks.map((c) => c.card.originalName)).toEqual(['Kes Curious Ocampa', 'Joe Carey Next In Line']);
    const voyager = dealt.missions[3].ships[0];
    // The crewed ship of the piles deal at Bassen Rift, U.S.S. Relativity, is a [Voy] ship too.
    expect(hqDestinationsFor(dealt, picks)).toEqual([
      { kind: 'aboard', shipId: dealt.missions[2].ships[0].id },
      { kind: 'aboard', shipId: voyager.id },
    ]);
    const done = play(
      initialGameState(dealt),
      completionBatch(
        1,
        placeAtHqActions(
          picks.map((c) => c.id),
          { kind: 'aboard', shipId: voyager.id },
        ),
      ),
    );
    expect(done.table.missions[3].ships[0].crew?.map((c) => c.card.originalName)).toEqual(['Kes Curious Ocampa', 'Joe Carey Next In Line']);
  });
});
