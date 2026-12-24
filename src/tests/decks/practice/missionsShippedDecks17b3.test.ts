import { CardInstance, initialTableState, MISSION_SLOTS, tableReducer, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameState, initialGameState, type GameAction } from '../../../app/decks/practice/game/state';
import { pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { placeBeneathMissionsOf, placeShipMissionsOf } from '../../../app/decks/practice/orders';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { headquartersPlacementsOf } from '../../../lib/modifiers';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

// Issue #2863, part 3 of #2802: three missions of the shipped decks. The missions, Enduring Love and Quark's Advice are
// real rows of the card data; every other card is invented.

const published = (id: string, name: string): CardInstance => {
  const row = cardData.find((c) => c.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return { id, card: row, face: 'up' };
};
const invented = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: {
    name: id,
    originalName: id,
    collectorsinfo: id,
    imagefile: id,
    cost: '1',
    gametext: '',
    keywords: '',
    icons: '',
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const hq = (id: string) => invented(id, { type: 'mission', missiontype: 'h', quadrant: 'a', span: '2' });
const space = (id: string) => invented(id, { type: 'mission', missiontype: 's', quadrant: 'a', span: '2' });
const ARRAY = "Caretaker's Array Protect Ocampa";
const RHOMBOID = 'Rhomboid Dronegar Sector Evade Samaritan Snare';
const FERENGINAR = 'Ferenginar Financial Hub';

function table(slots: Partial<TableState['missions'][number]>[], over: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...over,
  };
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);

it('each card quotes its whole clause from the card data', () => {
  for (const [title, clause] of [
    [ARRAY, 'When a card instructs you to place a ship at your [H] mission, that ship may be placed here instead.'],
    [RHOMBOID, 'When a player download an event or interrupt, they must discard a card from hand for each [H] mission they command.'],
    [
      FERENGINAR,
      'When you place a card beneath this mission, place it face down. Dilemmas cannot be placed beneath this mission. Cards beneath this mission are not in play.',
    ],
  ]) {
    expect(String(published('x', title).card.gametext).toLowerCase()).toContain(clause.toLowerCase());
    expect(cardDefinitionOf(title)!.abilities.map((a) => a.clause)).toContain(clause);
  }
});

describe("Caretaker's Array Protect Ocampa", () => {
  const person = (id: string) => invented(id, { type: 'personnel', affiliation: 'federation', icons: '[TOS]', cost: '4' });
  const ship = invented('ship', { type: 'ship', affiliation: 'federation', range: '7' }, { stopped: true, crew: [] });
  // Enduring Love: "Your ship … is placed at your [HQ] mission."
  const start = (at0: CardInstance) =>
    initialGameState(
      table(
        [
          { mission: at0, awayTeam: ['a', 'b', 'c'].map(person) },
          { mission: space('m1'), ships: [ship] },
          { mission: published('array', ARRAY) },
        ],
        { hand: [published('el', 'Enduring Love')], segment: 'orders' },
      ),
    );

  it('takes a ship that a card places at the headquarters mission, beside each headquarters mission', () => {
    const used = send(start(hq('hq')), { type: 'useOrder', id: 'el', order: 0 });
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('place');
    const done = send(used, { type: 'effectStep', shipId: 'ship', missionIndex: 2 });
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.missions[2].ships)).toEqual(['ship']);
    expect(ids(send(used, { type: 'effectStep', shipId: 'ship', missionIndex: 0 }).table.missions[0].ships)).toEqual(['ship']);
  });

  it('is no destination of a place at another kind of mission, and covers no personnel', () => {
    const { table: t } = start(hq('hq'));
    expect(placeShipMissionsOf(t, { kind: 'shipRow', atText: '', at: { missionType: 'headquarters' } }, 'ship')).toEqual([0, 2]);
    expect(placeShipMissionsOf(t, { kind: 'shipRow', atText: '', at: { missionType: 'planet' } }, 'ship')).toEqual([]);
    expect(headquartersPlacementsOf(tableViewOf(t), 'personnel')).toEqual([]);
  });
});

describe('Rhomboid Dronegar Sector Evade Samaritan Snare', () => {
  // Quark's Advice: "Download a card and place it beneath your Ferenginar."
  const downloaded = (card: CardInstance, missions: CardInstance[], hand: CardInstance[]) => {
    const start = initialGameState(
      table([{ mission: published('fer', FERENGINAR) }, ...missions.map((mission) => ({ mission }))], {
        hand: [published('advice', "Quark's Advice"), ...hand],
        drawDeck: [card],
      }),
    );
    const resolving = send(start, { type: 'move', id: 'advice', to: 'resolving' });
    return send(resolving, { type: 'effectStep', ids: [card.id] });
  };
  const offerOf = (game: GameState) => pendingTriggersOf(game).find((o) => o.row.title === RHOMBOID);
  const hand = () => ['h1', 'h2', 'h3'].map((id) => invented(id, { type: 'personnel' }));
  const event = invented('ev', { type: 'event' });

  it('is mandatory: no "may"', () => {
    const [row] = triggerRowsOf(RHOMBOID);
    expect([row.source, row.event.kind, row.may]).toEqual(['mission', 'downloaded', false]);
  });

  it('discards a card from hand for each headquarters mission after a download of an event or an interrupt', () => {
    for (const card of [event, invented('in', { type: 'interrupt' })]) {
      const game = downloaded(card, [published('rh', RHOMBOID), hq('hq2')], hand());
      const used = send(game, { type: 'useTrigger', target: offerOf(game)!.target });
      // Two headquarters missions: Ferenginar and an invented one.
      expect(send(used, { type: 'effectStep', ids: ['h1'] })).toBe(used);
      const done = send(used, { type: 'effectStep', ids: ['h1', 'h3'] });
      expect(ids(done.table.hand)).toEqual(['h2']);
      expect(ids(done.table.discard)).toEqual(expect.arrayContaining(['h1', 'h3']));
      expect(offerOf(done)).toBeUndefined();
    }
  });

  it('discards the whole hand when it holds fewer cards', () => {
    const game = downloaded(event, [published('rh', RHOMBOID), hq('hq2')], hand().slice(0, 1));
    const used = send(game, { type: 'useTrigger', target: offerOf(game)!.target });
    expect(send(used, { type: 'effectStep', ids: ['h1'] }).table.hand).toEqual([]);
  });

  it('answers a download of a "When you play" ability, into the hand', () => {
    // Ah-Kel: "When you play this personnel, you may download {Smuggling Run}."
    const start = initialGameState(
      table([{ mission: hq('hq1') }, { mission: published('rh', RHOMBOID) }], {
        hand: [published('ahkel', 'Ah-Kel')],
        drawDeck: [published('run', 'Smuggling Run')],
      }),
    );
    const played = send(start, { type: 'move', id: 'ahkel', to: { zone: 'missionPile', pile: 'awayTeam', missionIndex: 0 } });
    const game = send(played, { type: 'effectStep', ids: ['run'] });
    expect(ids(game.table.hand)).toEqual(['run']);
    const used = send(game, { type: 'useTrigger', target: offerOf(game)!.target });
    // The downloaded card is the one to discard.
    expect(ids(send(used, { type: 'effectStep', ids: ['run'] }).table.discard)).toEqual(['run']);
  });

  it('answers no download of another type, and none while the mission is not on the table', () => {
    expect(offerOf(downloaded(invented('p', { type: 'personnel' }), [published('rh', RHOMBOID)], hand()))).toBeUndefined();
    expect(offerOf(downloaded(event, [], hand()))).toBeUndefined();
    expect(offerOf(downloaded(event, [published('rh', RHOMBOID)], hand()))).toBeDefined();
  });
});

describe('Ferenginar Financial Hub', () => {
  const slots = [{ mission: published('fer', FERENGINAR) }, { mission: space('m1') }];
  const card = invented('c', { type: 'event' });

  it('puts a card placed beneath it face down, and beneath another mission as before', () => {
    const at = (missionIndex: number) =>
      tableReducer(table(slots, { hand: [card] }), {
        type: 'move',
        id: 'c',
        to: { zone: 'missionPile', pile: 'underMission', missionIndex },
      }).missions[missionIndex].underMission;
    expect(at(0).map((c) => c.face)).toEqual(['down']);
    expect(at(1).map((c) => c.face)).toEqual(['up']);
  });

  it('is no mission a card may place a dilemma beneath', () => {
    expect(placeBeneathMissionsOf(table(slots), { kind: 'beneathMission', atText: '', pick: 'ship' } as never)).toEqual([1]);
  });
});
