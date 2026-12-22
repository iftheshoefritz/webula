import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { resolveStageOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { resolveModelOf, resolveModelOn } from '../../../lib/resolveModels';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2548 (part 2 of #2471): the resolve of two events.
// - Field Studies: "To play this event, you must command acompleted mission and three [Fed] personnel at your space
//   mission. Lose 5 points to reveal the top two cards of an opponent's dilemma pile. Place face up beneath that mission
//   any dilemmas that could be faced there. Replace the remaining cards in any order. Destroy this event."
// - Rescue Captives: "Discard any number of cards from hand to take an equal number of your personnel from your
//   opponents' brigs and place them on your headquarters mission. Destroy this event."
// The events and Earth are the published cards; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'federation',
    icons: '[tng]',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const dilemma = (id: string, name: string, dilemmatype: 's' | 'p' | 'd') =>
  card(id, { type: 'dilemma', name: name.toLowerCase(), originalName: name, dilemmatype }, { face: 'down' });
const mission = (id: string, name: string, missiontype: 'h' | 'p' | 's') =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype });

const FIELD_TEXT =
  "To play this event, you must command acompleted mission and three [Fed] personnel at your space mission. Lose 5 points to reveal the top two cards of an opponent's dilemma pile. Place face up beneath that mission any dilemmas that could be faced there. Replace the remaining cards in any order. Destroy this event.";
const RESCUE_TEXT =
  "Discard any number of cards from hand to take an equal number of your personnel from your opponents' brigs and place them on your headquarters mission. Destroy this event.";
const FIELD = card('ev', { type: 'event', name: 'field studies', originalName: 'Field Studies', cost: '0', gametext: FIELD_TEXT });
const RESCUE = card('ev', { type: 'event', name: 'rescue captives', originalName: 'Rescue Captives', cost: '0', gametext: RESCUE_TEXT });

// Earth admits [TNG] cards (`printedHeadquartersRule`). Missions 1 and 2 are space missions, mission 3 a planet mission.
const EARTH = mission('earth', 'Earth Cradle of the Federation', 'h');
const SPACE_A = mission('spaceA', 'Invented Nebula', 's');
const SPACE_B = mission('spaceB', 'Invented Rift', 's');
const PLANET = mission('planet', 'Invented Colony', 'p');

function table(opts: Partial<TableState> = {}): TableState {
  const slots = [EARTH, SPACE_A, SPACE_B, PLANET];
  return {
    ...initialTableState,
    opponent: 'bot',
    score: 10,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: slots[i] ?? null,
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
    ...opts,
  } as TableState;
}

const step = (game: GameState, action: GameAction) => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const resolving = (t: TableState) => step(initialGameState(t), { type: 'move', id: 'ev', to: 'resolving' });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe('Field Studies (#2548)', () => {
  const pile = () => [
    dilemma('dual', 'Invented Dual Dilemma', 'd'),
    dilemma('ground', 'Invented Planet Dilemma', 'p'),
    dilemma('third', 'Invented Third', 's'),
  ];

  it("has a model in a bot game only, where the dilemma pile is the opponent's", () => {
    expect(resolveModelOf('Field Studies')?.steps.map((s) => s.kind)).toEqual(['score', 'reveal', 'place']);
    expect(resolveModelOn('Field Studies', 'bot')).toBe(resolveModelOf('Field Studies'));
    expect(resolveModelOn('Field Studies', undefined)).toBeUndefined();
  });

  it('loses 5 points, then places the revealed dilemmas that could be faced at the space mission beneath it', () => {
    const start = resolving(table({ hand: [FIELD], dilemmaPile: pile() }));
    expect(resolveStageOf(start)?.lead.kind).toBe('score');
    const lost = step(start, { type: 'effectStep' });
    expect(lost.table.score).toBe(5);
    expect(resolveStageOf(lost)?.lead.kind).toBe('reveal');
    const done = step(lost, { type: 'effectStep' });
    // The first space mission by default: the dual dilemma goes beneath it, face up; the planet dilemma stays on top.
    expect(ids(done.table.missions[1].underMission)).toEqual(['dual']);
    expect(done.table.missions[1].underMission[0].face).toBe('up');
    expect(ids(done.table.dilemmaPile)).toEqual(['ground', 'third']);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['ev']);
    expect(lastText(done)).toMatch(/placed Invented Dual Dilemma beneath Invented Nebula/);
  });

  it('places beneath the space mission the player picks, and refuses a mission of another type', () => {
    const lost = step(resolving(table({ hand: [FIELD], dilemmaPile: pile() })), { type: 'effectStep' });
    expect(step(lost, { type: 'effectStep', missionIndex: 3 })).toBe(lost);
    const done = step(lost, { type: 'effectStep', missionIndex: 2 });
    expect(ids(done.table.missions[2].underMission)).toEqual(['dual']);
    expect(ids(done.table.missions[1].underMission)).toEqual([]);
  });
});

describe('Rescue Captives (#2548)', () => {
  const brig = () => [person('p1', 'Invented Captive'), person('p2', 'Invented Prisoner'), person('p3', 'Invented Hostage')];
  const hand = () => [
    RESCUE,
    card('h1', { type: 'event', name: 'one', originalName: 'One' }),
    card('h2', { type: 'event', name: 'two', originalName: 'Two' }),
  ];

  it('discards from hand, then places as many of the brig, the longest held first, on the headquarters mission', () => {
    expect(resolveModelOf('Rescue Captives')?.steps.map((s) => s.kind)).toEqual(['discard', 'place']);
    const start = resolving(table({ hand: hand(), botBrig: brig() }));
    expect(resolveStageOf(start)?.lead.kind).toBe('discard');
    const done = step(start, { type: 'effectStep', ids: ['h1', 'h2'] });
    expect(ids(done.table.hand)).toEqual([]);
    expect(ids(done.table.missions[0].awayTeam)).toEqual(['p1', 'p2']);
    expect(ids(done.table.botBrig)).toEqual(['p3']);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard).sort()).toEqual(['ev', 'h1', 'h2']);
    expect(lastText(done)).toMatch(/Invented Captive/);
  });

  it('discards no more cards than the brig holds, and may discard none', () => {
    const start = resolving(table({ hand: hand(), botBrig: brig().slice(0, 1) }));
    expect(step(start, { type: 'effectStep', ids: ['h1', 'h2'] })).toBe(start);
    const none = step(start, { type: 'effectStep', ids: [] });
    expect(ids(none.table.hand)).toEqual(['h1', 'h2']);
    expect(ids(none.table.botBrig)).toEqual(['p1']);
    expect(none.table.resolving).toEqual([]);
  });
});
