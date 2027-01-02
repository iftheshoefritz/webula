import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { eventModuleOf, eventModules } from '../../../app/decks/practice/game/events';
import { attemptEndModule } from '../../../app/decks/practice/game/events/attemptEnd';
import { attemptStartModule } from '../../../app/decks/practice/game/events/attemptStart';
import { cardVerbsModule } from '../../../app/decks/practice/game/events/cardVerbs';
import { combatModule } from '../../../app/decks/practice/game/events/combat';
import { dilemmaFacingModule } from '../../../app/decks/practice/game/events/dilemmaFacing';
import { dilemmaOvercomeModule } from '../../../app/decks/practice/game/events/dilemmaOvercome';
import { dilemmaRevealedModule } from '../../../app/decks/practice/game/events/dilemmaRevealed';
import { drawModule } from '../../../app/decks/practice/game/events/draw';
import { missionCompletedModule } from '../../../app/decks/practice/game/events/missionCompleted';
import { personnelRemovedModule } from '../../../app/decks/practice/game/events/personnelRemoved';
import { playModule } from '../../../app/decks/practice/game/events/play';
import { shipMovedModule } from '../../../app/decks/practice/game/events/shipMoved';
import { turnModule } from '../../../app/decks/practice/game/events/turn';
import { unmovedEvents } from '../../../app/decks/practice/game/events/unmoved';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { triggerCostGroupOf } from '../../../app/decks/practice/triggers';

// Issue #3257 (batch 1 of #3184): the game half of `shipMoved` and the registry that `entryEvents` loops over. The
// cards are invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const mission = (id: string, name: string, missiontype: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a', span: '2' });
const CREW = card('p1', { type: 'personnel', name: 'invented crewman', originalName: 'Invented Crewman', cost: '2' });
const SHIP = card('s1', { type: 'ship', name: 'invented skiff', originalName: 'Invented Skiff', cost: '3', range: '9' }, { crew: [CREW] });

// The ship has reached Near Rock from Home Base.
const table: TableState = {
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: [mission('hq', 'Home Base', 'h'), mission('near', 'Near Rock', 's')][i] ?? null,
    ships: i === 1 ? [SHIP] : [],
    awayTeam: [],
    underMission: [],
  })),
};

const moveEntry = (extra: Partial<Extract<RecordEntry, { kind: 'move' }>> = {}): RecordEntry => ({
  kind: 'move',
  turn: 1,
  segment: 'orders',
  moves: [
    {
      cards: ['Invented Skiff'],
      from: { kind: 'shipRow', mission: 'Home Base' },
      to: { kind: 'shipRow', mission: 'Near Rock' },
      range: [{ used: 2, left: 7 }],
    },
  ],
  ...extra,
});

const context = { recordEvents: () => [] };

describe('the game half of shipMoved (#3257)', () => {
  it("reads a move entry's ship moved by the order", () => {
    expect(shipMovedModule.fromEntry(moveEntry(), table, context)).toEqual([
      {
        kind: 'shipMoved',
        ship: { id: 's1', name: 'Invented Skiff' },
        from: { missionIndex: 0, quadrant: 'a', headquarters: true },
        to: { missionIndex: 1, quadrant: 'a', headquarters: false },
      },
    ]);
  });

  it('gives nothing for a held play, whose cards have not landed', () => {
    expect(shipMovedModule.fromEntry(moveEntry({ held: true }), table, context)).toEqual([]);
    expect(gameEventsOf(moveEntry({ held: true }), table).filter((e) => e.kind === 'shipMoved')).toEqual([]);
  });

  it('gives nothing for an entry of another kind', () => {
    expect(shipMovedModule.fromEntry({ kind: 'nextTurn', turn: 2 } as RecordEntry, table, context)).toEqual([]);
  });

  it('answers the cost group of its event through the registry: the crew of the moved ship', () => {
    const [event] = gameEventsOf(moveEntry(), table).filter((e) => e.kind === 'shipMoved');
    expect(eventModuleOf('shipMoved')).toBe(shipMovedModule);
    expect(triggerCostGroupOf(table, event)).toEqual([CREW]);
  });
});

describe('the registry of the game halves of the event kinds (#3257)', () => {
  it('holds the completion first, then unmoved, then the moved kinds', () => {
    expect(eventModules()).toEqual([
      missionCompletedModule,
      unmovedEvents,
      dilemmaFacingModule,
      dilemmaRevealedModule,
      dilemmaOvercomeModule,
      attemptStartModule,
      attemptEndModule,
      personnelRemovedModule,
      playModule,
      drawModule,
      turnModule,
      shipMovedModule,
      combatModule,
      cardVerbsModule,
    ]);
  });

  // No kind is left unmoved since #3300, so only a name that is no kind has no module.
  it('gives no module for a name that is no kind', () => {
    expect(eventModuleOf('toString' as 'shipMoved')).toBeUndefined();
  });

  // Before #3257 the ship's move came before the change of segment; its address, the first `shipMoved`, is the same.
  it("joins a move's events with the ship moved after the change of segment", () => {
    expect(gameEventsOf(moveEntry(), table).map((e) => e.kind)).toEqual(['segmentEnded', 'segmentStarted', 'shipMoved']);
  });
});
