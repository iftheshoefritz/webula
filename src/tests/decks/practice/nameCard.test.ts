import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry, isPlayEffectRecord } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { nameCardTitles } from '../../../app/decks/practice/orders';
import { orderModelsOf } from '../../../lib/orderModels';

// Issue #2024: the step "name a card", kept on the order's card until the order is executed again. With invented
// cards under the titles of the registry, its keys.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string, row: Record<string, unknown> = {}, extra: Partial<CardInstance> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2', affiliation: 'non-aligned', ...row }, extra);

const DATA = person('data', 'Data From the City of Rateg', { title: 'data', originalTitle: 'Data', unique: 'Y', species: 'Android' });
const KORBY = person('korby', 'Roger Korby A Shadow of His Former Self', {
  title: 'roger korby',
  originalTitle: 'Roger Korby',
  unique: 'Y',
  species: 'Android',
});
const ARDRA = person('ardra', 'Ardra Invented Fraud', { title: 'ardra', originalTitle: 'Ardra', unique: 'Y', species: 'Human' });
const VIC = person('vic', 'Vic Invented Crooner', { title: 'vic', originalTitle: 'Vic', unique: 'Y', species: 'Hologram' });
const EXTRA = person('extra', 'Invented Crewman', { unique: '', species: 'Human' });
const STOPPED = person(
  'stopped',
  'Bela Invented Scout',
  { title: 'bela', originalTitle: 'Bela', unique: 'Y', species: 'Bajoran' },
  { stopped: true },
);

function table(awayTeam: CardInstance[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p' }) : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
  };
}

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const namedOf = (game: GameState, id: string) => game.table.missions[0].awayTeam.find((c) => c.id === id)?.named;

describe('a name kept on the card (#2024): Data From the City of Rateg', () => {
  it('has one order, with no cost, whose step names a dilemma', () => {
    expect(orderModelsOf('Data From the City of Rateg *VP').map((m) => [m.text, m.cost, m.steps])).toEqual([
      ['Name a dilemma.', [], [{ kind: 'nameCard', of: { kind: 'dilemma' } }]],
    ]);
  });

  it('keeps the name on Data, logs it, and one undo takes it back', () => {
    const start = initialGameState(table([DATA]));
    expect(availableOrdersOf(start).map((o) => o.name)).toEqual(['Data From the City of Rateg']);
    const used = dispatch(start, { type: 'useOrder', id: 'data', order: 0 });
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('nameCard');
    // A blank name changes nothing.
    expect(dispatch(used, { type: 'effectStep', name: '  ' })).toBe(used);
    expect(dispatch(used, { type: 'effectStep' })).toBe(used);
    const named = dispatch(used, { type: 'effectStep', name: 'Wavefront' });
    expect(namedOf(named, 'data')).toBe('Wavefront');
    expect(pendingOrderOf(named)).toBeNull();
    expect(named.log).toHaveLength(1);
    expect(lastText(named)).toBe("Used Data From the City of Rateg's order: named Wavefront");
    const undone = dispatch(named, { type: 'undo' });
    expect(undone.table).toBe(start.table);
    expect(undone.log).toEqual([]);
    // A restored log with the new record validates.
    const restored = JSON.parse(JSON.stringify(named.log[0]));
    expect(isRecordEntry(restored)).toBe(true);
    expect(logEntryText(restored)).toBe(lastText(named));
    expect(isPlayEffectRecord(restored.effect)).toBe(true);
    expect(isPlayEffectRecord({ ...restored.effect, steps: [{ step: 'name', named: '' }] })).toBe(false);
  });

  it('replaces the name on a second execution, and a move clears it', () => {
    const once = dispatch(dispatch(initialGameState(table([DATA])), { type: 'useOrder', id: 'data', order: 0 }), {
      type: 'effectStep',
      name: 'Wavefront',
    });
    const twice = dispatch(dispatch(once, { type: 'useOrder', id: 'data', order: 0 }), { type: 'effectStep', name: 'Limited Welcome' });
    expect(namedOf(twice, 'data')).toBe('Limited Welcome');
    expect(lastText(twice)).toBe("Used Data From the City of Rateg's order: named Limited Welcome");
    const moved = dispatch(twice, { type: 'move', id: 'data', to: 'hand' });
    expect(moved.table.hand.find((c) => c.id === 'data')?.named).toBeUndefined();
  });
});

describe('a name kept on the card (#2024): Roger Korby A Shadow of His Former Self', () => {
  const korbyOf = (t: TableState) => {
    const step = orderModelsOf('Roger Korby A Shadow of His Former Self')[0].steps[0];
    if (step.kind !== 'nameCard' || step.of.kind !== 'commandedPersonnel') throw new Error('not a commanded personnel');
    return nameCardTitles(t, step.of);
  };

  it('offers the card title of each unique personnel the player commands, stopped too, never a Hologram', () => {
    expect(korbyOf(table([KORBY, ARDRA, VIC, EXTRA, STOPPED]))).toEqual(['Ardra', 'Bela', 'Roger Korby']);
  });

  it('keeps the name on Korby, refuses a name he may not name, and one undo takes it back', () => {
    const start = initialGameState(table([KORBY, ARDRA, VIC]));
    const used = dispatch(start, { type: 'useOrder', id: 'korby', order: 0 });
    for (const name of ['Vic', 'Wavefront', 'Ardra Invented Fraud']) expect(dispatch(used, { type: 'effectStep', name })).toBe(used);
    const named = dispatch(used, { type: 'effectStep', name: 'Ardra' });
    expect(namedOf(named, 'korby')).toBe('Ardra');
    expect(lastText(named)).toBe("Used Roger Korby A Shadow of His Former Self's order: named Ardra");
    expect(dispatch(named, { type: 'undo' }).table).toBe(start.table);
  });
});
