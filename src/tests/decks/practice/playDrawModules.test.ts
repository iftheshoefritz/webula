import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { eventModuleOf } from '../../../app/decks/practice/game/events';
import { drawModule } from '../../../app/decks/practice/game/events/draw';
import { playModule } from '../../../app/decks/practice/game/events/play';
import type { EntryEventsContext } from '../../../app/decks/practice/game/events/shared';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { preventableSubjectsOf } from '../../../app/decks/practice/triggers';
import { triggerRow, type GameEvent, type TriggerRow } from '../../../lib/triggers/model';

// Issue #3296 (batch 3 of #3184): the game halves of the play family (`played`, `aboutToPlay`) and of the draw family
// (`drew`, `aboutToDrawCard`). The cards are invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const CREWMAN = card('p1', { type: 'personnel', name: 'invented crewman', originalName: 'Invented Crewman', cost: '2' });
const TRICK = card('i1', { type: 'interrupt', name: 'invented trick', originalName: 'Invented Trick' });

// The crewman has landed in the away team of Near Rock; the trick is in the resolving zone.
const table: TableState = {
  ...initialTableState,
  resolving: [TRICK],
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission:
      i === 0
        ? card('near', { type: 'mission', name: 'near rock', originalName: 'Near Rock', missiontype: 's', quadrant: 'a', span: '2' })
        : null,
    ships: [],
    awayTeam: i === 0 ? [CREWMAN] : [],
    underMission: [],
  })),
};

const moveEntry = (extra: Partial<Extract<RecordEntry, { kind: 'move' }>> = {}): RecordEntry =>
  ({
    kind: 'move',
    turn: 1,
    segment: 'playAndDraw',
    moves: [{ cards: ['Invented Crewman'], from: { kind: 'hand' }, to: { kind: 'awayTeam', mission: 'Near Rock' }, costs: [2] }],
    ...extra,
  }) as RecordEntry;

const context: EntryEventsContext = { recordEvents: () => [] };
const PLAYED = { kind: 'played', card: { id: 'p1', name: 'Invented Crewman' }, type: 'personnel', place: 'awayTeam', missionIndex: 0 };

describe('the game half of the play family (#3296)', () => {
  it("reads a move's charged play as played", () => {
    expect(playModule.fromEntry(moveEntry(), table, context)).toEqual([PLAYED]);
  });

  it('reads a held move as aboutToPlay, and no played', () => {
    const held: TableState = { ...table, heldPlay: { moves: [] } };
    expect(playModule.fromEntry(moveEntry({ held: true }), held, context)).toEqual([{ ...PLAYED, kind: 'aboutToPlay' }]);
    expect(gameEventsOf(moveEntry({ held: true }), held).some((e) => e.kind === 'played')).toBe(false);
  });

  it("reads an order's interrupt played from the hand in the resolving zone", () => {
    const entry = {
      kind: 'orderUsed',
      turn: 1,
      id: 'i1',
      card: 'Invented Trick',
      order: 0,
      played: 'discarded',
      effect: { steps: [] },
    } as RecordEntry;
    expect(playModule.fromEntry(entry, table, context)).toEqual([
      expect.objectContaining({ kind: 'played', card: { id: 'i1', name: 'Invented Trick' }, type: 'interrupt', place: 'resolving' }),
    ]);
  });

  it('gives nothing for an entry of another kind', () => {
    expect(playModule.fromEntry({ kind: 'nextTurn', turn: 2 } as RecordEntry, table, context)).toEqual([]);
  });

  it('is the module of its two kinds', () => {
    expect(eventModuleOf('played')).toBe(playModule);
    expect(eventModuleOf('aboutToPlay')).toBe(playModule);
  });

  it('stamps the attempt in progress on a played, through the loop', () => {
    const attempting = { ...table, attempt: { missionIndex: 0 } } as TableState;
    expect(gameEventsOf(moveEntry(), attempting).find((e) => e.kind === 'played')).toMatchObject({ attempt: { missionIndex: 0 } });
  });
});

describe('the game half of the draw family (#3296)', () => {
  const draw = (extra: Record<string, unknown>): RecordEntry => ({ kind: 'draw', turn: 1, ...extra }) as RecordEntry;

  it('reads a draw to the hand as drew, a held draw as aboutToDrawCard, and a draw of the dilemma pile as nothing', () => {
    expect(drawModule.fromEntry(draw({ from: 'drawDeck', to: 'hand' }), table, context)).toEqual([{ kind: 'drew', count: 1 }]);
    expect(drawModule.fromEntry(draw({ from: 'drawDeck', to: 'hand', held: true }), table, context)).toEqual([
      { kind: 'aboutToDrawCard', count: 1 },
    ]);
    expect(drawModule.fromEntry(draw({ from: 'dilemmaPile', to: 'hand' }), table, context)).toEqual([]);
  });

  it('reads Draw 7 as drew with opening', () => {
    const entry = { kind: 'openingHand', turn: 1, count: 7 } as RecordEntry;
    expect(drawModule.fromEntry(entry, table, context)).toEqual([{ kind: 'drew', count: 7, opening: true }]);
  });

  it("reads an effect's draw record as drew, through the loop's records", () => {
    expect(drawModule.fromRecord?.(table, { steps: [{ step: 'draw', count: 2 }] } as never)).toEqual([{ kind: 'drew', count: 2 }]);
    const entry = { kind: 'playEffect', card: 'Invented Trick', effect: { steps: [{ step: 'draw', count: 2 }] } } as unknown as RecordEntry;
    expect(gameEventsOf(entry, table).filter((e) => e.kind === 'drew')).toEqual([{ kind: 'drew', count: 2, step: 'cards.drawn' }]);
  });

  it('gives nothing for an entry of another kind', () => {
    expect(drawModule.fromEntry(moveEntry(), table, context)).toEqual([]);
  });
});

describe("the played card as the subject of a row that names it (#3296, the spec's perSubject)", () => {
  const rowWith = (where: (event: GameEvent) => boolean): TriggerRow =>
    ({
      ...triggerRow('Invented: when you play a card, stop it.', 'table', { kind: 'played', where }, []),
      steps: [{ kind: 'stop', of: { kind: 'eventSubject' } }],
    }) as unknown as TriggerRow;
  const event = PLAYED as GameEvent;

  it("gives the played card when the row's filter takes it", () => {
    expect(preventableSubjectsOf({ row: rowWith(() => true), event, source: null }, table)).toEqual(['p1']);
  });

  it("gives nothing when the row's filter rejects it", () => {
    expect(preventableSubjectsOf({ row: rowWith(() => false), event, source: null }, table)).toEqual([]);
  });
});
