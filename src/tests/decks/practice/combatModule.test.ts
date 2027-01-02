// Loaded first, so that the check of the steps below reads `model.ts` loaded before the data half of the combat family,
// which imports `effectSteps` (#3295, the trap of a load cycle).
import { STEP_OF_EVENT } from '../../../lib/triggers/model';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { eventModuleOf, eventModules } from '../../../app/decks/practice/game/events';
import { combatModule, inCombatEventOf } from '../../../app/decks/practice/game/events/combat';
import type { PlayEffectRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { triggerCostGroupOf } from '../../../app/decks/practice/triggers';

// Issue #3295 (batch 2 of #3184): the game half of the combat family, its reader of the records, its window and its
// cost group, through the registry. The cards are invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, extra: Partial<CardInstance> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2' }, extra);
const mission = (id: string, name: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: 's', quadrant: 'a', span: '2' });

// Two fighters, stopped by the end of their combat, and the source beside them; a crewman aboard a skiff at the next mission.
const A = personnel('p1', 'Invented Brawler', { stopped: true });
const B = personnel('p2', 'Invented Bruiser', { stopped: true });
const SOURCE = personnel('p3', 'Invented Onlooker');
const CREW = personnel('c1', 'Invented Crewman', { stopped: true });
const SHIP = card(
  's1',
  { type: 'ship', name: 'invented skiff', originalName: 'Invented Skiff', cost: '3' },
  { crew: [CREW], stopped: true },
);

const table: TableState = {
  ...initialTableState,
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: [mission('m0', 'Near Rock'), mission('m1', 'Far Rock')][i] ?? null,
    ships: i === 1 ? [SHIP] : [],
    awayTeam: i === 0 ? [A, B, SOURCE] : [],
    underMission: [],
  })),
};

const combatSteps: PlayEffectRecord['steps'] = [
  { step: 'combat', missionIndex: 0, mission: 'Near Rock', involved: ['p1', 'p2'], cards: ['Invented Brawler', 'Invented Bruiser'] },
  { step: 'combatResult', missionIndex: 0, total: 10, opponent: 5, result: 'won' },
  { step: 'combatEnd', missionIndex: 0, cards: ['Invented Brawler', 'Invented Bruiser'] },
];
const engagementSteps: PlayEffectRecord['steps'] = [
  {
    step: 'combat',
    missionIndex: 1,
    mission: 'Far Rock',
    ship: 'Invented Skiff',
    ships: ['s1'],
    involved: ['c1'],
    cards: ['Invented Crewman'],
  },
  { step: 'combatResult', engagement: true, missionIndex: 1, total: 8, opponent: 9, result: 'lost' },
  { step: 'combatEnd', engagement: true, missionIndex: 1, cards: ['Invented Skiff', 'Invented Crewman'] },
];

const kinds = (events: { kind: string }[]) => events.map((e) => e.kind);

describe('the data half of the combat family (#3295)', () => {
  it('gives each kind its step with model.ts loaded first', () => {
    expect(STEP_OF_EVENT.combatBegan).toBe('combat.begins');
    expect(STEP_OF_EVENT.inCombat).toBe('combat.inProgress');
    expect(STEP_OF_EVENT.combatResult).toBe('combat.result');
    expect(STEP_OF_EVENT.combatEnded).toBe('combat.ends');
    expect(STEP_OF_EVENT.engagementBegan).toBe('engagement.begins');
    expect(STEP_OF_EVENT.engagementResult).toBe('engagement.result');
    expect(STEP_OF_EVENT.engagementEnded).toBe('engagement.ends');
  });
});

describe('the game half of the combat family (#3295)', () => {
  it("reads a combat's records: its begin, its result, its end and the stop of the end", () => {
    const events = combatModule.fromRecord!(table, { steps: combatSteps });
    expect(kinds(events)).toEqual(['combatBegan', 'combatResult', 'combatEnded', 'stopped']);
    expect(events[1]).toMatchObject({ result: 'won', personnel: [{ id: 'p1' }, { id: 'p2' }] });
    expect(events[3]).toEqual({
      kind: 'stopped',
      cards: [
        { id: 'p1', name: 'Invented Brawler' },
        { id: 'p2', name: 'Invented Bruiser' },
      ],
      byDilemma: false,
    });
  });

  it("reads an engagement's records the same way, with its ships", () => {
    const events = combatModule.fromRecord!(table, { steps: engagementSteps });
    expect(kinds(events)).toEqual(['engagementBegan', 'engagementResult', 'engagementEnded', 'stopped']);
    expect(events[0]).toMatchObject({ ships: [{ id: 's1', name: 'Invented Skiff' }], personnel: [{ id: 'c1' }] });
  });

  it('gives nothing of an entry of its own', () => {
    const entry = { kind: 'triggerEffect', target: {}, card: 'Invented Brawler', effect: { steps: combatSteps } } as unknown as RecordEntry;
    expect(combatModule.fromEntry(entry, table, { recordEvents: () => [] })).toEqual([]);
  });

  it("joins a trigger effect's events with each kind once, and the stop as the first stopped", () => {
    const entry = { kind: 'triggerEffect', target: {}, card: 'Invented Brawler', effect: { steps: combatSteps } } as unknown as RecordEntry;
    const events = gameEventsOf(entry, table);
    expect(kinds(events)).toEqual(['combatBegan', 'combatResult', 'combatEnded', 'stopped']);
    expect(events.map((e) => e.step)).toEqual(['combat.begins', 'combat.result', 'combat.ends', 'stopped']);
  });

  it("joins an order's cost stop before the engagement's, so each keeps its count among the stops", () => {
    const entry = {
      kind: 'orderUsed',
      id: 'p3',
      card: 'Invented Onlooker',
      order: 0,
      cost: { stopped: ['Invented Onlooker'] },
      effect: { steps: engagementSteps },
    } as unknown as RecordEntry;
    const events = gameEventsOf(entry, table);
    expect(kinds(events)).toEqual(['stopped', 'engagementBegan', 'engagementResult', 'engagementEnded', 'stopped']);
    expect(events[4]).toMatchObject({ cards: [{ id: 's1' }, { id: 'c1' }] });
  });

  it("answers the cost group of a result through the registry: the source's group, the involved counted unstopped", () => {
    const [combat] = combatModule.fromRecord!(table, { steps: combatSteps }).filter((e) => e.kind === 'combatResult');
    expect(eventModuleOf('combatResult')).toBe(combatModule);
    expect(eventModuleOf('engagementResult')).toBe(combatModule);
    expect(triggerCostGroupOf(table, combat, 'p3')).toEqual([{ ...A, stopped: false }, { ...B, stopped: false }, SOURCE]);
    // A source outside every group has none.
    expect(triggerCostGroupOf(table, combat, 'nobody')).toBeUndefined();
  });

  it('is listed once in the registry, so its reader runs once', () => {
    expect(eventModules().filter((m) => m === combatModule)).toHaveLength(1);
  });

  it('derives the window of a combat in progress, with its step', () => {
    const inProgress = { ...table, effect: { order: { steps: combatSteps.slice(0, 1) } } } as unknown as TableState;
    expect(inCombatEventOf(inProgress)).toEqual({
      kind: 'inCombat',
      missionIndex: 0,
      personnel: [
        { id: 'p1', name: 'Invented Brawler' },
        { id: 'p2', name: 'Invented Bruiser' },
      ],
      step: 'combat.inProgress',
    });
    // The result closes it.
    const resulted = { ...table, effect: { order: { steps: combatSteps.slice(0, 2) } } } as unknown as TableState;
    expect(inCombatEventOf(resulted)).toBeNull();
  });
});
