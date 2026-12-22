import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { resolveStageOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { resolveModelOf } from '../../../lib/resolveModels';

// Issue #2530: the resolve of two events that download a ship.
// - Tacking Into the Wind: "Choose one: download a ship; destroy an event; or shuffle up to ten cards that are
//   personnel or ships from your discard pile into your deck. Remove this event from the game."
// - Christening: "Reveal your hand. Download a ship. Destroy this event."
// The events are the published cards; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const ofType = (id: string, type: string, name: string, extra: Partial<CardInstance> = {}) =>
  card(id, { type, name: name.toLowerCase(), originalName: name }, extra);
const person = (id: string, name: string, extra: Partial<CardInstance> = {}) =>
  card(
    id,
    {
      type: 'personnel',
      name: name.toLowerCase(),
      originalName: name,
      affiliation: 'federation',
      integrity: '5',
      cunning: '5',
      strength: '5',
    },
    extra,
  );

const TACKING_TEXT =
  'This event is cost -2 for each completed mission the opponent on your left commands. Choose one: download a ship; destroy an event; or shuffle up to ten cards that are personnel or ships from your discard pile into your deck. Remove this event from the game.';
const CHRISTENING_TEXT =
  'Reveal your hand. If you do not command a ship and you do not reveal a ship from hand, this event is cost -3. Download a ship. Destroy this event.';
const TACKING = card('ev', {
  type: 'event',
  name: 'tacking into the wind',
  originalName: 'Tacking Into the Wind',
  cost: '4',
  gametext: TACKING_TEXT,
});
const CHRISTENING = card('ev', { type: 'event', name: 'christening', originalName: 'Christening', cost: '3', gametext: CHRISTENING_TEXT });

// The hand holds a personnel; the deck holds a ship among other cards; the core holds an invented event; the discard pile
// holds personnel, ships and other cards, twelve of them personnel or ships.
function table(event: CardInstance, discard: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    hand: [person('h1', 'Hand Invented'), event],
    drawDeck: [ofType('d1', 'event', 'Deck Event'), ofType('ship', 'ship', 'Invented Ship', { face: 'down' }), person('d2', 'Deck Person')],
    core: [ofType('banner', 'event', 'Invented Banner')],
    discard,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p' }) : null,
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const step = (game: GameState, action: GameAction) => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const resolving = (t: TableState) => step(initialGameState(t), { type: 'move', id: 'ev', to: 'resolving' });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const lastLog = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe('Tacking Into the Wind (#2530)', () => {
  it('is a choice of three options', () => {
    const first = resolveModelOf('Tacking Into the Wind')?.steps[0];
    expect(first?.kind === 'chooseOne' && first.options.map((o) => o.text)).toEqual([
      'download a ship',
      'destroy an event',
      'shuffle up to ten cards that are personnel or ships from your discard pile into your deck',
    ]);
    expect(resolveStageOf(resolving(table(TACKING)))?.lead.kind).toBe('chooseOne');
  });

  it('downloads a ship only, into the hand, and the event is removed from the game', () => {
    const chosen = step(resolving(table(TACKING)), { type: 'effectStep', option: 0 });
    expect(resolveStageOf(chosen)?.lead.kind).toBe('download');
    expect(step(chosen, { type: 'effectStep', ids: ['d2'] })).toBe(chosen);
    const done = step(chosen, { type: 'effectStep', ids: ['ship'] });
    expect(ids(done.table.hand)).toEqual(['h1', 'ship']);
    expect(ids(done.table.drawDeck).sort()).toEqual(['d1', 'd2']);
    expect(resolveStageOf(done)).toBeNull();
    expect(done.table.resolving).toEqual([]);
    expect(done.table.discard.find((c) => c.id === 'ev')?.removedFromGame).toBe(true);
  });

  it('destroys an event', () => {
    const chosen = step(resolving(table(TACKING)), { type: 'effectStep', option: 1 });
    expect(resolveStageOf(chosen)?.lead.kind).toBe('destroy');
    const done = step(chosen, { type: 'effectStep', ids: ['banner'] });
    expect(done.table.core).toEqual([]);
    expect(ids(done.table.discard)).toEqual(expect.arrayContaining(['banner', 'ev']));
  });

  it('shuffles up to ten personnel or ships of the discard pile into the deck, and no other card', () => {
    const discard = [
      ...Array.from({ length: 6 }, (_, i) => person(`p${i}`, `Person ${i}`)),
      ...Array.from({ length: 6 }, (_, i) => ofType(`s${i}`, 'ship', `Ship ${i}`)),
      ofType('e1', 'equipment', 'Invented Tool'),
    ];
    const chosen = step(resolving(table(TACKING, discard)), { type: 'effectStep', option: 2 });
    expect(resolveStageOf(chosen)?.lead.kind).toBe('take');
    expect(step(chosen, { type: 'effectStep', ids: ['e1'] })).toBe(chosen);
    const eleven = [...ids(discard).slice(0, 11)];
    expect(step(chosen, { type: 'effectStep', ids: eleven })).toBe(chosen);
    const ten = eleven.slice(0, 10);
    const done = step(chosen, { type: 'effectStep', ids: ten });
    expect(ids(done.table.drawDeck).sort()).toEqual(['d1', 'd2', 'ship', ...ten].sort());
    expect(ids(done.table.discard).sort()).toEqual(['e1', 'ev', 's4', 's5']);
    expect(resolveStageOf(done)).toBeNull();
    expect(done.table.discard.find((c) => c.id === 'ev')?.removedFromGame).toBe(true);
    expect(lastLog(done)).toContain('was removed from the game');
    expect(gameReducer(done, { type: 'undo' }).table).toBe(chosen.table);
  });
});

describe('Christening (#2530)', () => {
  it('reveals the hand, then downloads a ship only, into the hand, and the event is destroyed', () => {
    expect(resolveModelOf('Christening')?.steps.map((s) => s.kind)).toEqual(['reveal', 'download', 'shuffle']);
    const game = resolving(table(CHRISTENING));
    expect(resolveStageOf(game)?.lead.kind).toBe('reveal');
    const revealed = step(game, { type: 'effectStep' });
    expect(resolveStageOf(revealed)?.lead.kind).toBe('download');
    expect(step(revealed, { type: 'effectStep', ids: ['d1'] })).toBe(revealed);
    const done = step(revealed, { type: 'effectStep', ids: ['ship'] });
    expect(ids(done.table.hand)).toEqual(['h1', 'ship']);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['ev']);
    expect(done.table.discard[0].removedFromGame).toBeFalsy();
    expect(lastLog(revealed)).toContain('Hand Invented');
    expect(lastLog(done)).toBe('Downloaded Invented Ship (Christening), shuffled the draw deck, and Christening went to the discard pile');
  });
});
