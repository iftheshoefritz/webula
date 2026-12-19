import { readFileSync } from 'fs';
import { join } from 'path';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { dilemmaPreventionOf, pendingTriggersOf } from '../../../app/decks/practice/triggers';

// Issue #2141 (#1761): Tristan Adams, Deranged Psychiatrist, with his real card: "You may play this personnel at cost +2
// to name a dilemma. Each copy of that dilemma this personnel faces this turn is prevented and overcome." His choice
// keeps the name and its turn on his card, and his prevent is a row of his definition, read through the Resolve's
// preview and press and the trigger offers. The other personnel, the mission and the ship are invented.

const TRISTAN = 'Tristan Adams Deranged Psychiatrist';
// The label of his cost choice, and the card title the preview and the log name him by.
const TRISTAN_ADAMS = 'Tristan Adams';

// His row of the card data, normalised as `parseCardData` does, with the printed card title it names him by.
const tristanRow = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  const r = rows.find((cells) => cells[head.indexOf('Name')] === TRISTAN)!;
  const row: any = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
  row.collectorsinfo = row.collectorsinfo.replace(/(^|[^0-9])0+(\d+)/g, '$1$2');
  row.originalName = TRISTAN;
  row.originalTitle = r[head.indexOf('Title')];
  row.dilemmatype = '';
  return row as CardInstance['card'];
})();

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    skills: 'Physics',
    integrity: 5,
    cunning: 5,
    strength: 5,
    cost: '2',
  });
const tristan = (id: string): CardInstance => ({ id, card: tristanRow, face: 'up' });
const dilemma = (id: string, title: string) =>
  card(id, { type: 'dilemma', name: title.toLowerCase(), originalName: title, cost: '2', gametext: '' }, { face: 'down' });
const MOAB = 'Moab IV';
const mission = card('m0', {
  type: 'mission',
  name: MOAB.toLowerCase(),
  originalName: MOAB,
  missiontype: 'p',
  skills: 'Physics',
  points: 35,
  span: 3,
});
const ship = card('s1', { type: 'ship', name: 'invented ship', originalName: 'Invented Ship', cost: '3', range: 8 });

// Racial Tension: a check of species. Environmental Contaminants: a check of skills.
const NAMED = 'Environmental Contaminants';
const OTHER = 'Racial Tension';

const run = (game: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a)), game);
const awayTeam = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;

// A bot game at Moab IV with an away team of two and a ship, `hand` in the hand.
const start = (hand: CardInstance[]): TableState => ({
  ...initialTableState,
  opponent: 'bot',
  hand,
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? mission : null,
    ships: i === 0 ? [ship] : [],
    awayTeam: i === 0 ? [person('p1', 'Alpha'), person('p2', 'Beta')] : [],
    underMission: [],
  })),
});

// Tristan Adams played to the away team, then his choice: +2, naming `named`.
function played(named = NAMED, hand = [tristan('t1')]): GameState {
  const game = run(initialGameState(start(hand)), { type: 'move', id: 't1', to: awayTeam });
  return gameReducer(game, { type: 'correctCharge', target: { entry: 0, move: 0, card: 0 }, cost: 4, source: TRISTAN_ADAMS, named });
}

// The game, now attempting Moab IV with the away team, the stack of `titles` in place, the turn `turn`.
function attempting(game: GameState, titles: string[], { stop = [] as string[], turn = game.table.turn } = {}): GameState {
  const crew = game.table.missions[0].awayTeam.map((c) => (stop.includes(c.id) ? { ...c, stopped: true } : c));
  const stack = titles.map((t, i) => dilemma(`d${i + 1}`, t));
  const table: TableState = {
    ...game.table,
    turn,
    missions: game.table.missions.map((slot, i) => (i === 0 ? { ...slot, awayTeam: crew } : slot)),
    dilemmaStack: stack,
    attempt: {
      missionIndex: 0,
      personnel: crew.length,
      subtract: 0,
      draw: 9,
      spend: 9,
      phase: 'face',
      drawn: 0,
      botDraw: 9,
      botSpend: 9,
      botStack: stack.map((c) => c.id),
      botRevealed: [],
    },
  };
  return { ...game, table };
}

// The flip of the top card of the stack, logged as the page's.
const flip = (game: GameState): GameState =>
  gameReducer(game, withShuffleOrders(game.table, { type: 'flip', id: game.table.dilemmaStack[0].id }));
const resolve = (game: GameState) => gameReducer(game, botResolveStepOf(game)!.press);
const instance = (game: GameState, id: string) => game.table.missions[0].awayTeam.find((c) => c.id === id);
const tristanOffers = (game: GameState, id: string) =>
  pendingTriggersOf(game).filter((o) => o.row.title === TRISTAN && o.source?.id === id);

describe('Tristan Adams (#1761, #2141)', () => {
  it('keeps the name and its turn on his card, and one undo takes back both', () => {
    const game = played();
    expect(game.log).toHaveLength(2);
    expect(logEntryText(game.log[0])).toBe(`Played ${TRISTAN} at ${MOAB} (cost 2, Tristan Adams: you may name a dilemma)`);
    expect(logEntryText(game.log[1])).toBe(`Charged ${TRISTAN} 4 counters (was 2) (Tristan Adams, named ${NAMED})`);
    expect(instance(game, 't1')).toMatchObject({ named: NAMED, namedTurn: game.table.turn });
    const undone = gameReducer(game, { type: 'undo' });
    expect(undone.log).toHaveLength(1);
    expect(instance(undone, 't1')?.named).toBeUndefined();
    expect(dilemmaPreventionOf(flip(attempting(undone, [NAMED])))).toBeNull();
  });

  it('makes no entry and names nothing for the choice without a title', () => {
    const game = run(initialGameState(start([tristan('t1')])), { type: 'move', id: 't1', to: awayTeam });
    expect(gameReducer(game, { type: 'correctCharge', target: { entry: 0, move: 0, card: 0 }, cost: 4, source: TRISTAN_ADAMS })).toBe(game);
  });

  it('keeps the name while he moves in play, and loses it when he leaves play', () => {
    const boarded = run(played(), { type: 'move', id: 't1', to: { zone: 'crew', shipId: 's1' } });
    expect(boarded.table.missions[0].ships[0].crew?.find((c) => c.id === 't1')?.named).toBe(NAMED);
    const beamed = run(boarded, { type: 'move', id: 't1', to: awayTeam });
    expect(instance(beamed, 't1')).toMatchObject({ named: NAMED });
    const discarded = run(beamed, { type: 'move', id: 't1', to: 'discard' });
    expect(discarded.table.discard.find((c) => c.id === 't1')?.named).toBeUndefined();
  });

  it('prevents and overcomes each copy of the named dilemma he faces this turn, after a move', () => {
    const moved = run(played(), { type: 'move', id: 't1', to: { zone: 'crew', shipId: 's1' } }, { type: 'move', id: 't1', to: awayTeam });
    const game = flip(attempting(moved, [NAMED, NAMED]));
    expect(dilemmaPreventionOf(game)).toBe(TRISTAN_ADAMS);
    expect(botResolveStepOf(game)?.preview).toBe(`Prevented and overcome (${TRISTAN_ADAMS})`);
    // His mandatory offer stands as a chip, and the Resolve takes it.
    expect(tristanOffers(game, 't1')).toHaveLength(1);
    expect(tristanOffers(game, 't1')[0].row.may).toBe(false);
    const resolved = resolve(game);
    expect(resolved.table.missions[0].underMission.map((c) => c.id)).toEqual(['d1']);
    expect(logEntryText(resolved.log[resolved.log.length - 1])).toBe(
      `Resolved ${NAMED}: prevented and overcome (Tristan Adams); it goes under ${MOAB}`,
    );
    // The second copy too.
    expect(dilemmaPreventionOf(flip(resolved))).toBe(TRISTAN_ADAMS);
  });

  it('does nothing when he was stopped before the reveal, for another title, or the next turn', () => {
    expect(dilemmaPreventionOf(flip(attempting(played(), [NAMED], { stop: ['t1'] })))).toBeNull();
    expect(dilemmaPreventionOf(flip(attempting(played(), [OTHER])))).toBeNull();
    const game = played();
    expect(dilemmaPreventionOf(flip(attempting(game, [NAMED], { turn: game.table.turn + 1 })))).toBeNull();
  });

  it('keeps the prevention when he is stopped by hand after the reveal', () => {
    const game = flip(attempting(played(), [NAMED]));
    const stopped = run(game, { type: 'setStopped', ids: ['t1'], stopped: true });
    expect(instance(stopped, 't1')?.stopped).toBe(true);
    expect(dilemmaPreventionOf(stopped)).toBe(TRISTAN_ADAMS);
  });

  it('prevents nothing by a second copy who named nothing', () => {
    const two = played(NAMED, [tristan('t1'), tristan('t2')]);
    const both = run(two, { type: 'move', id: 't2', to: awayTeam });
    expect(instance(both, 't2')?.named).toBeUndefined();
    // The copy that named is stopped before the reveal; the other faces the dilemma unstopped.
    const game = flip(attempting(both, [NAMED], { stop: ['t1'] }));
    expect(dilemmaPreventionOf(game)).toBeNull();
    expect(tristanOffers(game, 't2')).toEqual([]);
  });
});
