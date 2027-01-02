// Issue #3275: Central Plexus, "To play this event you must command three Borg. Plays in your core. Order - Take up to
// three personnel and/or an equipment you command aboard your ship and place them aboard another ship you command. You
// may do this only once each turn." A place is no move (Glossary › play and place, p. 18), so neither ship uses Range.
// The event is the published card; every other card is invented.
import { renderHook } from '@testing-library/react';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { ruleWarningsOf } from '../../../app/decks/practice/playRules';
import { shipRangeOnTable } from '../../../app/decks/practice/shipRange';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { placeNeedsNoPick } from '../../../lib/effectSteps';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    cost: '1',
    gametext: '',
    keywords: '',
    icons: '',
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const PLEXUS = card('cp', {
  type: 'event',
  name: 'central plexus',
  originalName: 'Central Plexus',
  title: 'central plexus',
  gametext: cardData.find((r) => r.originalName === 'Central Plexus')!.gametext,
});
const person = (id: string, row: Record<string, unknown> = {}, extra: Partial<CardInstance> = {}) =>
  card(
    id,
    { type: 'personnel', name: `invented ${id}`, originalName: `Invented ${id}`, integrity: '5', cunning: '5', strength: '5', ...row },
    extra,
  );
const borg = (id: string, extra: Partial<CardInstance> = {}) => person(id, { species: 'Borg', affiliation: 'borg' }, extra);
const gear = (id: string) => card(id, { type: 'equipment', name: `invented gear ${id}`, originalName: `Invented Gear ${id}` });
const ship = (id: string, crew: CardInstance[] = []): CardInstance =>
  card(
    id,
    { type: 'ship', name: `invented ship ${id}`, originalName: `Invented Ship ${id}`, range: '7', weapons: '6', shields: '6' },
    { crew },
  );

function table(over: Partial<TableState>, ships: CardInstance[][]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'S', span: '2' }),
      ships: ships[i] ?? [],
      awayTeam: [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (s: GameState) => availableOrdersOf(s).some((o) => o.instance.id === 'cp');
const crewOf = (s: GameState, id: string) =>
  (s.table.missions.flatMap((m) => m.ships).find((c) => c.id === id)?.crew ?? []).map((c) => c.id);
const panelOf = (game: GameState) =>
  renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  ).result.current.orderStep;

// Ship a at mission 0 with four Borg and two equipment; ship b at mission 2 with one Borg.
const start = () =>
  initialGameState(
    table({ core: [PLEXUS] }, [
      [ship('a', [borg('p1'), borg('p2'), borg('p3'), borg('p4'), gear('e1'), gear('e2')])],
      [],
      [ship('b', [borg('p5')])],
    ]),
  );
const use = { type: 'useOrder', id: 'cp', order: 0 } as GameAction;

it('quotes the whole text', () => {
  const quoted = cardDefinitionOf('Central Plexus')!
    .abilities.map((a) => a.clause)
    .join(' ');
  expect(quoted.toLowerCase().replace(/[^a-z{}[\]]+/g, ' ')).toBe(
    String(PLEXUS.card!.gametext)
      .toLowerCase()
      .replace(/[^a-z{}[\]]+/g, ' '),
  );
});

it('needs a pick', () => {
  expect(placeNeedsNoPick({ kind: 'place', of: { kind: 'shipToShip', limits: [], text: '' }, to: { kind: 'aboardOtherShip' } })).toBe(
    false,
  );
});

describe('the play requirement (#3275)', () => {
  const warns = (crew: CardInstance[]) => {
    const t = table({ hand: [PLEXUS] }, [[ship('a', crew)]]);
    return ruleWarningsOf(t, t.hand[0], 'core', true).filter((w) => w.rule === 'playRequirement');
  };

  it('warns with fewer than three unstopped Borg', () => {
    expect(warns([borg('p1'), borg('p2'), person('p3')])).toHaveLength(1);
    // A stopped Borg does not count (Glossary › stopped, p. 20).
    expect(warns([borg('p1', { stopped: true }), borg('p2', { stopped: true }), borg('p3', { stopped: true })])).toHaveLength(1);
    expect(warns([borg('p1'), borg('p2'), borg('p3')])).toEqual([]);
  });
});

describe("Central Plexus' order (#3275)", () => {
  it('is not offered with one ship, and is with two', () => {
    expect(offered(initialGameState(table({ core: [PLEXUS] }, [[ship('a', [borg('p1')])]])))).toBe(false);
    expect(offered(start())).toBe(true);
  });

  it('places three personnel and an equipment from one ship aboard another at a different mission, with no Range used', () => {
    const s = start();
    const range = (g: GameState, id: string) =>
      shipRangeOnTable(
        g.table,
        g.table.missions.flatMap((m) => m.ships).find((c) => c.id === id)!,
      );
    const used = run(s, use);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('place');
    const done = run(used, { type: 'effectStep', ids: ['p1', 'p2', 'p3', 'e1'], shipId: 'b' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(crewOf(done, 'b')).toEqual(['p5', 'p1', 'p2', 'p3', 'e1']);
    expect(crewOf(done, 'a')).toEqual(['p4', 'e2']);
    expect(range(done, 'a')).toEqual(range(s, 'a'));
    expect(range(done, 'b')).toEqual(range(s, 'b'));
    expect(logEntryText(done.log.at(-1)!)).toContain('aboard Invented Ship b at Mission 2');
    expect(run(done, { type: 'undo' }).table).toEqual(s.table);
  });

  it('refuses a fourth personnel, a second equipment, cards of two ships, and the destination’s own crew', () => {
    const used = run(start(), use);
    const step = panelOf(used);
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    // The first ship with a candidate aboard another is a; its chip and b's are offered.
    expect(step.options?.map((o) => o.text)).toEqual(['Aboard Invented Ship a at Mission 0', 'Aboard Invented Ship b at Mission 2']);
    expect(step.cards.map((c) => c.id)).toEqual(['p5']);
    for (const ids of [['p1', 'p2', 'p3', 'p4'], ['e1', 'e2'], ['p1', 'p5'], ['p5']])
      expect(run(used, { type: 'effectStep', ids, shipId: 'b' })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: ['p1', 'p1'], shipId: 'b' })).toBe(used);
  });

  it("holds the prompt's pick to each type's limit", () => {
    const s = initialGameState(
      table({ core: [PLEXUS] }, [[ship('a', [borg('p1'), borg('p2'), borg('p3'), borg('p4'), gear('e1'), gear('e2')])], [ship('b')]]),
    );
    const step = panelOf(run(s, use));
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.task).toBe('Place up to three personnel and an equipment from one ship of yours aboard Invented Ship b at Mission 1');
    expect(step.accepts?.(['p1', 'p2', 'p3', 'e1'])).toBe(true);
    expect(step.accepts?.(['p1', 'p2', 'p3', 'p4'])).toBe(false);
    expect(step.accepts?.(['e1', 'e2'])).toBe(false);
    expect(step.accepts?.([])).toBe(true);
  });

  // "You cannot use another card's text to affect one of your stopped personnel" (Glossary › stopped, p. 20).
  it('takes no stopped personnel, and the equipment beside one', () => {
    const s = initialGameState(
      table({ core: [PLEXUS] }, [[ship('a', [borg('p1', { stopped: true }), borg('p2'), gear('e1')])], [], [ship('b')]]),
    );
    const used = run(s, use);
    const step = panelOf(used);
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.cards.map((c) => c.id)).toEqual(['p2', 'e1']);
    expect(run(used, { type: 'effectStep', ids: ['p1'], shipId: 'b' })).toBe(used);
    expect(crewOf(run(used, { type: 'effectStep', ids: ['p2', 'e1'], shipId: 'b' }), 'a')).toEqual(['p1']);
  });

  it('places none on an empty pick', () => {
    const s = start();
    const done = run(s, use, { type: 'effectStep', ids: [], shipId: 'b' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.missions).toEqual(s.table.missions);
  });

  it('is used once each turn', () => {
    const done = run(start(), use, { type: 'effectStep', ids: ['p1'], shipId: 'b' });
    expect(offered(done)).toBe(false);
    expect(offered({ ...done, table: { ...tableReducer(done.table, { type: 'nextTurn' }), segment: 'orders' } })).toBe(true);
  });
});
