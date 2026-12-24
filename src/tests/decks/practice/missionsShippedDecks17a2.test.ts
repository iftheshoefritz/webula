import { CardInstance, initialTableState, MISSION_SLOTS, MissionSlot, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameState, initialGameState, type GameAction } from '../../../app/decks/practice/game/state';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

// Issue #2857, part 2 of #2800: three missions of the shipped decks. The missions are real rows of the card data; the
// ships, the personnel, the hand and the deck are invented.

const row = (name: string) => {
  const found = cardData.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};
const instance = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: row(name),
  face: 'up',
  ...extra,
});
const invented = (id: string, card: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { name: id, originalName: id, collectorsinfo: id, imagefile: id, ...card } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const filler = (id: string): CardInstance => invented(id, { type: 'event', name: `card ${id}`, cost: '1' }, { face: 'down' });
// A [Fed] ship staffed by one [Cmd] personnel of its affiliation.
const officer = (id: string, extra: Partial<CardInstance> = {}) =>
  invented(id, { type: 'personnel', affiliation: 'Federation', icons: '[Cmd]', cost: '2' }, extra);
const ship = (id: string, crew: CardInstance[]) =>
  invented(id, { type: 'ship', affiliation: 'Federation', staff: '[Cmd]', cost: '3' }, { crew });

const SHERMAN = "Sherman's Planet Agricultural Assessment";
const EARTH = 'Earth Cradle of the Federation';

function table(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    turn: 2,
    score: 10,
    hand: [],
    drawDeck: Array.from({ length: 6 }, (_, i) => filler(`d${i}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const nextTurn = (game: GameState) => send(game, { type: 'nextTurn' });
const offerOf = (game: GameState, source: string) => pendingTriggersOf(game).find((o) => o.target.source === source);
const take = (game: GameState, source: string) => send(game, { type: 'useTrigger', target: offerOf(game, source)!.target });

describe("Sherman's Planet Agricultural Assessment (#2857)", () => {
  it('quotes its clause, a "may" of the mission at the start of the turn', () => {
    const [r] = triggerRowsOf(SHERMAN);
    expect(r.text).toBe("At the start of each player's turn, that player may draw a card for each staffed ship they command here.");
    expect([r.source, r.event.kind, r.may]).toEqual(['mission', 'turnStarted', true]);
  });

  // Two staffed ships here, one ship here whose only personnel has no [Cmd] icon, and a staffed ship at another mission.
  const shermanTable = () =>
    table([
      { mission: instance('earth', EARTH), ships: [ship('far', [officer('p-far')])] },
      {
        mission: instance('sherman', SHERMAN),
        ships: [
          ship('s1', [officer('p1')]),
          ship('s2', [officer('p2')]),
          ship('s3', [invented('p3', { type: 'personnel', affiliation: 'Federation', icons: '', cost: '1' })]),
        ],
      },
    ]);

  it('draws a card for each staffed ship the player commands here', () => {
    const game = nextTurn(initialGameState(shermanTable()));
    expect(offerOf(game, 'sherman')).toBeDefined();
    const hand = game.table.hand.length;
    const drawn = send(take(game, 'sherman'), { type: 'effectStep' });
    expect(drawn.table.hand.length).toBe(hand + 2);
    expect(offerOf(drawn, 'sherman')).toBeUndefined();
  });

  it('draws none with no staffed ship here', () => {
    const empty = table([
      { mission: instance('earth', EARTH), ships: [ship('far', [officer('p-far')])] },
      { mission: instance('sherman', SHERMAN) },
    ]);
    const game = nextTurn(initialGameState(empty));
    const hand = game.table.hand.length;
    const drawn = send(take(game, 'sherman'), { type: 'effectStep' });
    expect(drawn.table.hand.length).toBe(hand);
  });
});
