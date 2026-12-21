import { readFileSync } from 'fs';
import { join } from 'path';
import { cardTitleOf } from '../../../lib/cardTitle';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameCompletionsOf } from '../../../app/decks/practice/game/record/facts';
import {
  drawFromDilemmaPile,
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { botDrawWaiting, botStartSplits, pendingTriggersOf } from '../../../app/decks/practice/triggers';

// Issue #2561 (of #2475): Running a Tight Ship and Disinterested Visitant, two cards of step 2.a, "about to draw
// dilemmas", read from the card data. Every other card is invented. "2. Draw Dilemmas a. "When . . . about to draw
// dilemmas" triggers process. b. Opponent draws dilemmas from his or her dilemma pile equal to the number announced
// (plus or minus any modifiers, minimum 0)." (Rulebook v4, Glossary › attempting missions, p. 16).

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const data = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: Record<string, string> = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.originalName = r[head.indexOf('Name')];
    return row;
  });
})();
const rowOf = (title: string) => {
  const row = data.find((r) => cardTitleOf(r.originalName) === title);
  if (!row) throw new Error(`no card ${title}`);
  return row;
};
const real = (id: string, title: string): CardInstance => ({ id, card: rowOf(title) as unknown as CardInstance['card'], face: 'up' });
const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, extra: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: `crewman ${id}`, originalName: `Crewman ${id}`, affiliation: 'federation', ...extra });
const commander = (id: string) => person(id, { keywords: 'commander: u.s.s. lantree' });
const starfleet = (id: string) => person(id, { affiliation: 'starfleet' });
const ship = (crew: CardInstance[]): CardInstance => ({
  ...card('ship', { type: 'ship', name: 'u.s.s. lantree', originalName: 'U.S.S. Lantree', affiliation: 'federation' }),
  crew,
});
const mission = (id: string, name: string, type: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: type, quadrant: 'a', points: '30' });
const PLANET = mission('m-planet', 'Far Rock', 'p');
const SPACE = mission('m-space', 'Deep Void', 's');
const OTHER_PLANET = mission('m-planet2', 'Near Rock', 'p');
const dilemma = (id: string) =>
  card(id, { type: 'dilemma', name: `snare ${id}`, originalName: `Snare ${id}`, dilemmatype: 'p', gametext: 'Stop.' });
const PILE = ['d1', 'd2', 'd3', 'd4', 'd5'].map(dilemma);
const filler = (id: string) => card(id, { type: 'event', name: `filler ${id}`, originalName: `Filler ${id}` });

// Slot 0 a planet mission with an away team, slot 1 a space mission with the ship, slot 2 another planet mission.
function table(crew: CardInstance[], awayTeam: CardInstance[], more: Partial<TableState> = {}): TableState {
  const missions = [PLANET, SPACE, OTHER_PLANET];
  return {
    ...initialTableState,
    dilemmaPile: PILE.map((c) => ({ ...c, face: 'down' as const })),
    drawDeck: ['k1', 'k2'].map(filler),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: i === 1 ? [ship(crew)] : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...more,
  };
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const spaceStart = (game: GameState, personnel: number) =>
  send(game, { type: 'startAttempt', missionIndex: 1, shipId: 'ship', personnel, subtract: 0 });
const planetStart = (game: GameState, personnel: number) => send(game, { type: 'startAttempt', missionIndex: 0, personnel, subtract: 0 });
const complete = (game: GameState, missionIndex: number) => send(game, { type: 'setMissionCompleted', missionIndex, completed: true });
const offerNamed = (game: GameState, name: string) => pendingTriggersOf(game).find((o) => o.name.startsWith(name));
const use = (game: GameState, name: string) => send(game, { type: 'useTrigger', target: offerNamed(game, name)!.target });
const at2a = (missionIndex: number) => ({ kind: 'aboutToDrawDilemmas', step: 'attempt.aboutToDrawDilemmas', missionIndex });

describe('Running a Tight Ship (#2561)', () => {
  // "When you attempt a space mission using a ship with its Commander aboard, subtract one from the number of dilemmas
  // your opponent may draw and one from the total cost he or she may spend on dilemmas."
  const tight = () => real('tight', 'Running a Tight Ship');

  it('is a mandatory offer at 2.a of a space attempt with the Commander aboard; its use lowers the draw and the spend', () => {
    const started = spaceStart(initialGameState(table([commander('cmd'), person('a')], [], { core: [tight()] })), 2);
    const offer = offerNamed(started, 'Running a Tight Ship');
    expect(offer?.event).toMatchObject(at2a(1));
    expect(offer?.row.may).toBeFalsy();
    const used = use(started, 'Running a Tight Ship');
    expect(used.table.attempt).toMatchObject({ draw: 1, spend: 1 });
    expect(used.table.core.map((c) => c.id)).toEqual(['tight']);
    expect(send(used, { type: 'undo' } as GameAction).table.attempt).toMatchObject({ draw: 2, spend: 2 });
  });

  it('never takes the draw or the spend below 0', () => {
    const game = initialGameState(table([commander('cmd')], [], { core: [tight()] }));
    const started = send(game, { type: 'startAttempt', missionIndex: 1, shipId: 'ship', personnel: 1, subtract: 1 });
    expect(started.table.attempt).toMatchObject({ draw: 0, spend: 0 });
    expect(use(started, 'Running a Tight Ship').table.attempt).toMatchObject({ draw: 0, spend: 0 });
  });

  it('is not offered without the Commander aboard, at a planet mission, or with the card out of the core', () => {
    const noCommander = spaceStart(initialGameState(table([person('a'), person('b')], [], { core: [tight()] })), 2);
    expect(offerNamed(noCommander, 'Running a Tight Ship')).toBeUndefined();
    const planet = planetStart(initialGameState(table([commander('cmd')], [person('a')], { core: [tight()] })), 1);
    expect(offerNamed(planet, 'Running a Tight Ship')).toBeUndefined();
    const inHand = spaceStart(initialGameState(table([commander('cmd'), person('a')], [], { hand: [tight()] })), 2);
    expect(offerNamed(inHand, 'Running a Tight Ship')).toBeUndefined();
  });

  it('in a bot game, the Start waits for it, and the bot draws one fewer', () => {
    const game = initialGameState(table([commander('cmd'), person('a'), person('b')], [], { core: [tight()], opponent: 'bot' }));
    const begin = { type: 'startAttempt' as const, missionIndex: 1, shipId: 'ship', personnel: 3, subtract: 0, botDraw: 3, botSpend: 3 };
    expect(botStartSplits(game, begin)).toBe(true);
    const used = use(send(game, { ...begin, botSplit: true }), 'Running a Tight Ship');
    expect(botDrawWaiting(used)).toBe(true);
    const { drawn, pile } = drawFromDilemmaPile(used.table.dilemmaPile, used.table.attempt!.draw);
    const drew = send(used, { type: 'botDrawDilemmas', pile, drawn: drawn.map((c) => c.id), stack: drawn.map((c) => c.id), random: false });
    expect(drew.log.at(-1)).toMatchObject({ kind: 'botDrew', draw: 2, spend: 2, drew: 2 });
  });
});

describe('Disinterested Visitant (#2561)', () => {
  // "To play this interrupt, you must command three [SF] personnel. When you attempt a planet mission, if the first
  // mission you completed this game was a space mission, subtract one from the total cost of your opponent may spend
  // on dilemmas for that mission attempt."
  const visitant = () => real('visitant', 'Disinterested Visitant');
  const team = () => [starfleet('s1'), starfleet('s2'), starfleet('s3')];

  it('is an optional offer from the hand after a first completion at a space mission; its use lowers the spend only', () => {
    const done = complete(initialGameState(table([person('a')], team(), { hand: [visitant()] })), 1);
    const started = planetStart(done, 3);
    const offer = offerNamed(started, 'Disinterested Visitant');
    expect(offer?.event).toMatchObject(at2a(0));
    expect(offer?.row.may).toBe(true);
    const used = use(started, 'Disinterested Visitant');
    expect(used.table.attempt).toMatchObject({ draw: 3, spend: 2 });
    expect(used.table.discard.map((c) => c.id)).toEqual(['visitant']);
  });

  it('is not offered when the first completion was at a planet mission, even after a later space completion', () => {
    const done = complete(complete(initialGameState(table([person('a')], team(), { hand: [visitant()] })), 2), 1);
    expect(offerNamed(planetStart(done, 3), 'Disinterested Visitant')).toBeUndefined();
  });

  it('is not offered with no completion, after the completion is undone, or at a space mission', () => {
    const fresh = initialGameState(table([person('a')], team(), { hand: [visitant()] }));
    expect(offerNamed(planetStart(fresh, 3), 'Disinterested Visitant')).toBeUndefined();
    const undone = send(complete(fresh, 1), { type: 'undo' } as GameAction);
    expect(offerNamed(planetStart(undone, 3), 'Disinterested Visitant')).toBeUndefined();
    const space = complete(initialGameState(table([starfleet('s1'), starfleet('s2'), starfleet('s3')], [], { hand: [visitant()] })), 2);
    expect(offerNamed(spaceStart(complete(space, 1), 3), 'Disinterested Visitant')).toBeUndefined();
  });

  it('is not offered while its play requirement, three [SF] personnel, is unmet', () => {
    const done = complete(initialGameState(table([person('a')], [starfleet('s1'), starfleet('s2')], { hand: [visitant()] })), 1);
    expect(offerNamed(planetStart(done, 2), 'Disinterested Visitant')).toBeUndefined();
  });
});

describe('gameCompletionsOf (#2561)', () => {
  it('lists the completed slots in the order of their completions, without the undone or the uncompleted', () => {
    let game = initialGameState(table([person('a')], [person('b')]));
    game = complete(game, 2);
    game = complete(game, 0);
    expect(gameCompletionsOf(game.log, game.table)).toEqual([2, 0]);
    game = send(game, { type: 'undo' } as GameAction);
    expect(gameCompletionsOf(game.log, game.table)).toEqual([2]);
    expect(gameCompletionsOf([], game.table)).toEqual([]);
  });
});
