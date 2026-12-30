import { readFileSync } from 'fs';
import { join } from 'path';
import { cardTitleOf } from '../../../lib/cardTitle';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  createCardInstances,
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import { extractDilemmas, extractDrawDeck, extractMissions } from '../../../app/decks/deckBuilderUtils';
import { cardData } from '../../fixtures/botFixtureTables';
import { runsWithNoInput, STATE_EFFECT_ROWS, stateEffectRowsOf } from '../../../lib/stateEffects';

// Issue #3099: a state effect, Kes Curious Ocampa's "While you command a completed planet mission, place this personnel
// in her owner's discard pile." A continuous effect with a condition (Glossary › abilities, p. 15), "simply in effect"
// (Glossary › attempting missions, 3.i, p. 16): it runs after the action that makes its condition hold, in an entry of
// its own. Kes is read from the card data; every other card is invented.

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
const KES = 'Kes Curious Ocampa';
const kes = (): CardInstance => ({
  id: 'kes',
  card: data.find((r) => cardTitleOf(r.originalName) === KES) as unknown as CardInstance['card'],
  face: 'up',
});
const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string) =>
  card(id, { type: 'personnel', name: `crewman ${id}`, originalName: `Crewman ${id}`, affiliation: 'federation' });
const mission = (id: string, name: string, type: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: type, quadrant: 'a', points: '30' });
const ship = (crew: CardInstance[]): CardInstance => ({
  ...card('ship', { type: 'ship', name: 'u.s.s. lantree', originalName: 'U.S.S. Lantree', affiliation: 'federation' }),
  crew,
});

// Slot 0 a planet mission with the away team, slot 1 a space mission with a ship and its crew.
function table(awayTeam: CardInstance[], crew: CardInstance[], more: Partial<TableState> = {}): TableState {
  const missions = [mission('m-planet', 'Far Rock', 'p'), mission('m-space', 'Deep Void', 's')];
  return {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: i === 1 ? [ship(crew)] : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...more,
  };
}
const game = (t: TableState): GameState => initialGameState(t);
const send = (g: GameState, action: GameAction): GameState => gameReducer(g, withShuffleOrders(g.table, action, g.log));
const complete = (missionIndex: number): GameAction => ({ type: 'setMissionCompleted', missionIndex, completed: true });
const inPlay = (t: TableState) => t.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew ?? [])]).map((c) => c.id);
const inDiscard = (t: TableState) => t.discard.map((c) => c.id);

describe('the state effects (#3099)', () => {
  it('every row runs with no input of the player', () => {
    expect(STATE_EFFECT_ROWS.length).toBeGreaterThan(0);
    for (const row of STATE_EFFECT_ROWS) {
      expect(row.steps.length).toBeGreaterThan(0);
      for (const step of row.steps) expect([row.title, runsWithNoInput(step)]).toEqual([row.title, true]);
    }
    expect(stateEffectRowsOf('Kes Curious Ocampa (FOW)').map((r) => r.title)).toEqual([KES]);
  });

  it('completing a planet mission places Kes in the discard pile, in an entry of its own after the completion', () => {
    const done = send(game(table([kes(), person('p1')], [])), complete(0));
    expect(inPlay(done.table)).toEqual(['p1']);
    expect(inDiscard(done.table)).toEqual(['kes']);
    expect(done.log.map((e) => e.kind)).toEqual(['missionCompleted', 'stateEffect']);
    expect(logEntryText(done.log[1])).toBe(`${KES}: while you command a completed planet mission, placed ${KES} in the discard pile`);
    expect(done.undo.length).toBe(2);
  });

  it('works aboard a ship too, and completing a space mission leaves her in play', () => {
    const space = send(game(table([person('p1')], [kes()])), complete(1));
    expect(inPlay(space.table)).toContain('kes');
    expect(space.log.map((e) => e.kind)).toEqual(['missionCompleted']);
    const planet = send(space, complete(0));
    expect(inDiscard(planet.table)).toEqual(['kes']);
  });

  it('places her at once when she enters play while a planet mission is complete', () => {
    const start = send(game(table([person('p1')], [], { hand: [kes()] })), complete(0));
    expect(start.log.map((e) => e.kind)).toEqual(['missionCompleted']);
    const played = send(start, { type: 'move', id: 'kes', to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } });
    expect(inPlay(played.table)).toEqual(['p1']);
    expect(inDiscard(played.table)).toEqual(['kes']);
    expect(played.log.map((e) => e.kind)).toEqual(['missionCompleted', 'move', 'stateEffect']);
  });

  it('undo puts her back with the mission still complete; a later change that keeps the condition leaves her; redo places her again', () => {
    const done = send(game(table([kes(), person('p1')], [])), complete(0));
    const undone = send(done, { type: 'undo' });
    expect(inPlay(undone.table)).toEqual(['kes', 'p1']);
    expect(undone.table.missions[0].completed).toBe(true);
    expect(undone.log.map((e) => e.kind)).toEqual(['missionCompleted']);

    const later = send(undone, { type: 'setStopped', ids: ['p1'], stopped: true });
    expect(inPlay(later.table)).toContain('kes');
    expect(later.log.map((e) => e.kind)).toEqual(['missionCompleted', 'stopped']);

    const redone = send(undone, { type: 'redo' });
    expect(inDiscard(redone.table)).toEqual(['kes']);
    expect(redone.log.map((e) => e.kind)).toEqual(['missionCompleted', 'stateEffect']);

    const both = send(undone, { type: 'undo' });
    expect(both.table.missions[0].completed).not.toBe(true);
    expect(inPlay(both.table)).toEqual(['kes', 'p1']);
  });
});

// `?fixture=state-effect`, dealt as `useDeckLoad` deals a piles fixture: Kes at the end of the crew at Bilana System, and
// Moab IV, a planet mission, at slot 0.
describe('`?fixture=state-effect` (#3099)', () => {
  const fixture = practiceFixtureOf('state-effect')!;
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

  it('marking Moab IV complete places Kes in the discard pile', () => {
    const s = initialGameState(dealt);
    expect(s.table.missions[0].mission?.card.missiontype).toMatch(/^p/i);
    const kes = s.table.missions.flatMap((m) => m.ships.flatMap((sh) => sh.crew ?? [])).find((c) => c.card.originalName === KES)!;
    expect(kes).toBeDefined();
    const done = send(s, complete(0));
    expect(done.table.discard.map((c) => c.id)).toContain(kes.id);
    expect(done.log.at(-1)?.kind).toBe('stateEffect');
  });
});
