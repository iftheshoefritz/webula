import { initialTableState, CardInstance, tableReducer, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { playPlacesOf } from '../../../app/decks/practice/playPlaces';
import { personnelAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { hasCommanderAboard, shipWithAboard } from '../../../lib/tableView';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #3091 (part 3 of #2781): Morik, Rinnak Pire and U.S.S. Enterprise-C Temporal Linchpin. Their titles and texts are
// real; every other card is invented.

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, row: Record<string, unknown> = {}, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    originalName: `Invented ${id}`,
    name: `invented ${id}`,
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const titled = (id: string, title: string, type: string, row: Record<string, unknown> = {}) =>
  card(id, type, { originalName: title, name: title.toLowerCase(), ...row });

const table = (
  extra: Partial<TableState>,
  slot0: { awayTeam?: CardInstance[]; ships?: CardInstance[]; type?: string } = {},
): TableState => ({
  ...initialTableState,
  segment: 'playAndDraw',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? card('m0', 'mission', { missiontype: slot0.type ?? 's' }) : null,
    ships: i === 0 ? (slot0.ships ?? []) : [],
    awayTeam: i === 0 ? (slot0.awayTeam ?? []) : [],
    underMission: [],
  })),
  ...extra,
});

describe('Morik (#3091)', () => {
  const printed = { integrity: '4', cunning: '5', strength: '5' };
  const attributes = (core: CardInstance[], title = 'Morik') => {
    const morik = titled('morik', title, 'personnel', printed);
    return personnelAttributesOnTable(table({ core }, { awayTeam: [morik] }), morik);
  };

  it.each(['Morik', 'Morik (Promo)'])('%s adds the cost of the costliest event of the core to each attribute', (title) => {
    expect(attributes([], title)).toMatchObject({ integrity: 4, cunning: 5, strength: 5 });
    const core = [card('e1', 'event', { cost: '2' }), card('e2', 'event', { cost: '4' }), card('d', 'dilemma', { cost: '6' })];
    expect(attributes(core, title)).toMatchObject({ integrity: 8, cunning: 9, strength: 9 });
  });
});

describe('Rinnak Pire (#3091)', () => {
  const pire = (extra: Partial<CardInstance> = {}) => ({
    ...titled('pire', 'Rinnak Pire', 'personnel', { keywords: 'Bajoran Resistance.', affiliation: 'Bajoran' }),
    ...extra,
  });
  const shipWith = (row: Record<string, unknown>, crew: CardInstance[]) =>
    table({}, { ships: [{ ...card('s', 'ship', { affiliation: 'Bajoran', ...row }), crew }] });
  const commanded = (t: TableState) => hasCommanderAboard(tableViewOf(t).missions[0].ships[0]);

  it('is the Commander of the non-unique [Baj] ship he is aboard', () => {
    expect(commanded(shipWith({}, [pire()]))).toBe(true);
    expect(shipWithAboard({ commander: true }, 'x').holds(tableViewOf(shipWith({}, [pire()])))).toBe(true);
    // His printed row does not change.
    expect(pire().card!.keywords).toBe('Bajoran Resistance.');
  });

  it('is not the Commander of a unique ship or one of another affiliation, nor while he is stopped', () => {
    expect(commanded(shipWith({ unique: 'y' }, [pire()]))).toBe(false);
    expect(commanded(shipWith({ affiliation: 'Klingon' }, [pire()]))).toBe(false);
    expect(commanded(shipWith({}, [pire({ stopped: true })]))).toBe(false);
    expect(commanded(shipWith({}, [card('other', 'personnel')]))).toBe(false);
  });
});

describe('U.S.S. Enterprise-C Temporal Linchpin (#3091)', () => {
  const TITLE = 'U.S.S. Enterprise-C Temporal Linchpin';
  const TEXT =
    'While this ship is at a space mission, you may play [Pa][TNG] or [AU][TNG] personnel aboard this ship. You may do this only once each turn.';
  const ship = () => ({ ...titled('ec', TITLE, 'ship', { gametext: TEXT, unique: 'y' }), crew: [] });
  const past = (id: string) => card(id, 'personnel', { icons: '[Pa][TNG]' });
  const start = (type = 's') =>
    table({ hand: [past('a'), past('b'), card('now', 'personnel', { icons: '[TNG]' })] }, { ships: [ship()], type });
  const crews = (game: GameState, id: string) => [
    ...playPlacesOf(game.table.hand.find((c) => c.id === id)!.card as never, game.table)!.crews,
  ];
  const play = (game: GameState, id: string) =>
    gameReducer(game, withShuffleOrders(game.table, { type: 'move', id, to: { zone: 'crew', shipId: 'ec' } }, game.log));

  it('quotes both sentences of the clause', () => {
    expect(cardDefinitionOf(TITLE)?.abilities.map((a) => a.clause)).toEqual([TEXT]);
  });

  it('takes a [Pa][TNG] personnel at a space mission, and no other', () => {
    const game = initialGameState(start());
    expect(crews(game, 'a')).toEqual(['ec']);
    expect(crews(game, 'now')).toEqual([]);
    expect(crews(initialGameState(start('p')), 'a')).toEqual([]);
  });

  it('takes only one each turn, and undo gives it back', () => {
    const once = play(initialGameState(start()), 'a');
    expect(once.table.missions[0].ships[0].crew!.map((c) => c.id)).toEqual(['a']);
    expect(crews(once, 'b')).toEqual([]);
    const undone = gameReducer(once, { type: 'undo' });
    expect(crews(undone, 'b')).toEqual(['ec']);
  });

  it('takes one again the next turn', () => {
    const once = play(initialGameState(start()), 'a');
    const next = tableReducer({ ...once.table, segment: 'discard' }, { type: 'nextTurn' } as never);
    expect(next.turnTimed ?? []).toEqual([]);
    expect(crews({ ...once, table: next }, 'b')).toEqual(['ec']);
  });

  it('is not used up by a play its clause does not take', () => {
    const other = play(initialGameState(start()), 'now');
    expect(crews(other, 'a')).toEqual(['ec']);
  });
});
