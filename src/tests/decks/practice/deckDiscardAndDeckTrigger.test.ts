// Issue #2958 (8b-1 of #2767): a discard from the top of the draw deck that names its cards, and a row of a card in the
// draw deck. The real cards beside invented ones.
// - Four of Twelve Standardization Drone: "When you discard the top card of your deck, if it is a non-Artifact equipment
//   card, you may stop this personnel to place that card on your headquarters mission."
// - Tajor: "When you discard this personnel from the top of your deck, you may place him on your {Cardassia Prime}."
// - Tuvok Coldly Logical Soldier: "When you download a card, if you command an [AU] personnel and you have not
//   downloaded a card titled Tuvok this turn, you may also download this personnel. (This ability may be used while this
//   personnel is in your deck.)"
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const FOUR = 'Four of Twelve Standardization Drone';
const TAJOR = 'Tajor';
const TUVOK = 'Tuvok Coldly Logical Soldier';
const OCETT = 'Ocett Dogged Rival';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    gametext: '',
    keywords: '',
    icons: '',
    cost: '1',
    name: id,
    originalName: id,
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', affiliation: 'Romulan', species: 'Romulan', ...row });
const deckCard = (id: string, row: Record<string, unknown> = {}) => card(id, { type: 'event', ...row }, { face: 'down' });
const equipment = (id: string, row: Record<string, unknown> = {}) => deckCard(id, { type: 'equipment', ...row });
const real = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up', ...extra };
};
const headquarters = () => card('hq', { type: 'mission', missiontype: 'h', mission: 'h', quadrant: 'a' });

function table(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offered = (game: GameState) => pendingTriggersOf(game).map((o) => o.name);
const targetOf = (game: GameState, name: string) => pendingTriggersOf(game).find((o) => o.name === name)!.target;
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);
const playAt = (game: GameState, id: string, missionIndex: number) =>
  send(game, { type: 'move', id, to: { zone: 'missionPile', missionIndex, pile: 'awayTeam' } });

// Ocett's play: "you may discard the top card of your deck to place any other card from your discard pile on top of your
// deck". The discard, then the place of an invented card.
const discardByOcett = (top: CardInstance, awayTeam: CardInstance[], mission = headquarters()): GameState => {
  const start = initialGameState(
    table([{ mission, awayTeam }], {
      hand: [real('ocett', OCETT)],
      drawDeck: [top, deckCard('d1'), deckCard('d2')],
      discard: [card('old', { type: 'event' })],
    }),
  );
  const discarded = send(playAt(start, 'ocett', 0), { type: 'effectStep' });
  return send(discarded, { type: 'effectStep', ids: ['old'] });
};

describe(`${FOUR} (#2958)`, () => {
  it('is offered for a non-Artifact equipment card, whose place on the headquarters mission stops him', () => {
    const game = discardByOcett(equipment('tool'), [real('four', FOUR)]);
    expect(ids(game.table.discard)).toEqual(['tool']);
    expect(offered(game)).toEqual([FOUR]);
    const used = send(game, { type: 'useTrigger', target: targetOf(game, FOUR), ids: [], subject: 'tool' });
    expect(used.table.discard).toEqual([]);
    const { awayTeam } = used.table.missions[0];
    expect(ids(awayTeam)).toContain('tool');
    expect(awayTeam.find((c) => c.id === 'four')?.stopped).toBe(true);
    expect(offered(used)).toEqual([]);
  });

  it('is not offered for an Artifact, for another type, or while he is stopped', () => {
    expect(offered(discardByOcett(equipment('relic', { keywords: 'Artifact.' }), [real('four', FOUR)]))).toEqual([]);
    expect(offered(discardByOcett(deckCard('event'), [real('four', FOUR)]))).toEqual([]);
    expect(offered(discardByOcett(equipment('tool'), [real('four', FOUR, { stopped: true })]))).toEqual([]);
  });

  it('is not offered for a discard from the hand', () => {
    const game = initialGameState(table([{ mission: headquarters(), awayTeam: [real('four', FOUR)] }], { hand: [equipment('tool')] }));
    expect(offered(send(game, { type: 'move', id: 'tool', to: 'discard' }))).toEqual([]);
  });

  it("hears the discard of an order's cost", () => {
    const start = initialGameState(
      table([{ mission: headquarters(), awayTeam: [real('four', FOUR)] }], {
        segment: 'orders',
        hand: [real('sp', 'Superior Position')],
        drawDeck: [equipment('tool'), deckCard('d1')],
        discard: [person('car', { affiliation: 'Cardassian' })],
      }),
    );
    const used = send(start, { type: 'useOrder', id: 'sp', order: 0 });
    const done = send(used, { type: 'effectStep', ids: ['car'] });
    expect(ids(done.table.discard)).toContain('tool');
    expect(offered(done)).toEqual([FOUR]);
  });

  it("hears the discard of a play's cost choice (Type III Galor), and takes one of the equipment", () => {
    const start = initialGameState(
      table([{ mission: headquarters(), awayTeam: [real('four', FOUR)] }], {
        hand: [real('galor', 'Type III Galor')],
        drawDeck: [equipment('a'), deckCard('b'), equipment('c'), deckCard('d')],
      }),
    );
    const played = send(start, { type: 'move', id: 'galor', to: { zone: 'shipRow', missionIndex: 0 } });
    const paid = send(played, { type: 'discardForCharge', target: { entry: 0, move: 0, card: 0 }, source: 'Type III Galor' });
    expect(ids(paid.table.discard)).toEqual(['a', 'b', 'c']);
    expect(offered(paid)).toEqual([FOUR]);
    const used = send(paid, { type: 'useTrigger', target: targetOf(paid, FOUR), ids: [], subject: 'c' });
    expect(ids(used.table.discard)).toEqual(['a', 'b']);
    expect(ids(used.table.missions[0].awayTeam)).toContain('c');
  });

  it("the cost of an attempt ability (Interlink Module's) gives the event with its cards", () => {
    const entry = { kind: 'attemptAbilityUsed', id: 'x', card: 'Interlink Module', target: '', cost: { discardedTop: ['tool'] } };
    const t = table([], { discard: [equipment('tool')] });
    expect(gameEventsOf(entry as unknown as RecordEntry, t)).toEqual([
      expect.objectContaining({ kind: 'discarded', from: 'drawDeckTop', count: 1, cards: [{ id: 'tool', name: 'tool' }] }),
    ]);
  });
});

describe(`${TAJOR} (#2958)`, () => {
  const prime = (name = 'Cardassia Prime Hardscrabble World') => real('prime', name);

  it.each(['Cardassia Prime Hardscrabble World', 'Cardassia Prime Secure Homeworld'])('is placed on %s from the discard pile', (name) => {
    const game = discardByOcett(real('taj', TAJOR, { face: 'down' }), [], prime(name));
    expect(offered(game)).toEqual([TAJOR]);
    const used = send(game, { type: 'useTrigger', target: targetOf(game, TAJOR), ids: [] });
    expect(ids(used.table.missions[0].awayTeam)).toContain('taj');
    expect(used.table.discard).toEqual([]);
  });

  it('is not placed on another mission, and is not offered for the discard of another card', () => {
    const game = discardByOcett(real('taj', TAJOR), []);
    const used = offered(game).length ? send(game, { type: 'useTrigger', target: targetOf(game, TAJOR), ids: [] }) : game;
    expect(ids(used.table.discard)).toEqual(['taj']);
    expect(offered(discardByOcett(deckCard('event'), [], prime()))).toEqual([]);
  });
});

describe(`${TUVOK} (#2958)`, () => {
  // Quark's Advice: "Download a card and place it beneath your Ferenginar."
  const downloaded = (awayTeam: CardInstance[], first = deckCard('first'), rest = [real('tuv', TUVOK, { face: 'down' })]): GameState => {
    const start = initialGameState(
      table([{ mission: real('fer', 'Ferenginar Financial Hub'), awayTeam }], {
        hand: [real('advice', "Quark's Advice")],
        drawDeck: [first, ...rest, deckCard('d1')],
      }),
    );
    return send(send(start, { type: 'move', id: 'advice', to: 'resolving' }), { type: 'effectStep', ids: [first.id] });
  };
  const settled = (game: GameState): GameState =>
    game.table.resolving.length ? send(game, { type: 'move', id: 'advice', to: 'discard' }) : game;
  const au = (extra: Partial<CardInstance> = {}) => ({ ...person('au', { icons: '[AU]' }), ...extra });

  it('is offered from the draw deck after a download, comes to the hand, and is not offered again', () => {
    const game = settled(downloaded([au()]));
    expect(offered(game)).toEqual([TUVOK]);
    const asked = send(game, { type: 'useTrigger', target: targetOf(game, TUVOK), ids: [] });
    const done = ids(asked.table.hand).includes('tuv') ? asked : send(asked, { type: 'effectStep', ids: ['tuv'] });
    expect(ids(done.table.hand)).toEqual(['tuv']);
    expect(ids(done.table.drawDeck)).toEqual(['d1']);
    expect(offered(done)).toEqual([]);
  });

  it('is offered once for two copies in the deck, and his own download ends it for the turn', () => {
    const two = [real('tuv', TUVOK, { face: 'down' }), real('tuv2', TUVOK, { face: 'down' })];
    const game = settled(downloaded([au()], undefined, two));
    expect(offered(game)).toEqual([TUVOK]);
    const asked = send(game, { type: 'useTrigger', target: targetOf(game, TUVOK), ids: [] });
    expect(offered(send(asked, { type: 'effectStep', ids: ['tuv2'] }))).toEqual([]);
  });

  it('is not offered without an [AU] personnel, with a stopped one, or once a card titled Tuvok was downloaded', () => {
    expect(offered(settled(downloaded([person('p')])))).toEqual([]);
    expect(offered(settled(downloaded([au({ stopped: true })])))).toEqual([]);
    expect(offered(settled(downloaded([au()], real('other', 'Tuvok Chief of Security'))))).toEqual([]);
  });

  it('is not offered from the hand', () => {
    const start = downloaded([au()], undefined, []);
    const game = settled({ ...start, table: { ...start.table, hand: [...start.table.hand, real('tuv', TUVOK)] } });
    expect(offered(game)).toEqual([]);
  });
});
