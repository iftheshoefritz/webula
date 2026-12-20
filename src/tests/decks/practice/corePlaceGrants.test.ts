import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { turnCharges } from '../../../app/decks/practice/game/record/facts';
import { playPlacesOf } from '../../../app/decks/practice/playPlaces';

// Issue #2481: the places a card of the core adds for another card's play. The two events are real; every other card
// is invented.
//
// Captain on the Bridge: "Plays in your core. You may play a Commander that corresponds with your ship aboard that
// ship. When you do, he or she is cost -1."
// Regeneration Alcoves: "Plays in your core. When you are about to play a [Bor] personnel at your Unicomplex, you may
// discard the top card of your deck to play that personnel aboard your [Bor] ship instead."

const card = (id: string, row: Record<string, unknown>, face: 'up' | 'down' = 'up'): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '2', ...row } as CardInstance['card'],
  face,
});
const named = (id: string, name: string, type: string, extra: Record<string, unknown> = {}) =>
  card(id, { type, name: name.toLowerCase(), originalName: name, ...extra });

const captain = named('cotb', 'Captain on the Bridge', 'event');
const alcoves = named('alc', 'Regeneration Alcoves', 'event');
const planet = (id: string) => named(id, `Invented Planet ${id}`, 'mission', { missiontype: 'p' });
const unicomplex = named('uni', 'Unicomplex Root of the Hive Mind', 'mission', {
  missiontype: 'h',
  title: 'Unicomplex',
  affiliation: '[Bor]',
});

/** A table with `missions` in its first slots, the ships of each slot, `core` and three cards in the draw deck. */
function table(missions: CardInstance[], ships: CardInstance[][], core: CardInstance[], hand: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'playAndDraw',
    core,
    hand,
    drawDeck: ['d1', 'd2', 'd3'].map((id) => named(id, `Deck Card ${id}`, 'event', {})).map((c) => ({ ...c, face: 'down' as const })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: (ships[i] ?? []).map((s) => ({ ...s, crew: [] })),
      awayTeam: [],
      underMission: [],
    })),
  };
}

describe('Captain on the Bridge: a Commander aboard his ship (#2481)', () => {
  const invented = named('s1', 'U.S.S. Invented Prototype Ship', 'ship', { title: 'U.S.S. Invented', affiliation: 'Federation' });
  const other = named('s2', 'Another Ship', 'ship', { title: 'Another Ship', affiliation: 'Federation' });
  const commander = named('p1', 'An Invented Commander', 'personnel', { keywords: 'Admiral. Commander: U.S.S. Invented.' });
  const plain = named('p2', 'An Invented Ensign', 'personnel', { keywords: 'Commander: Another Vessel.' });

  it('opens the crew of the ship his Commander keyword names, at a non-headquarters mission', () => {
    const t = table([planet('m0'), planet('m1')], [[], [invented, other]], [captain]);
    expect([...playPlacesOf(commander.card!, t)!.crews]).toEqual(['s1']);
  });

  it('opens nothing without the event, for a Commander of another ship, or for a ship', () => {
    expect([...playPlacesOf(commander.card!, table([planet('m0')], [[invented]], []))!.crews]).toEqual([]);
    expect([...playPlacesOf(plain.card!, table([planet('m0')], [[invented]], [captain]))!.crews]).toEqual([]);
    const shipCard = named('s3', 'A Third Ship', 'ship', { keywords: 'Commander: U.S.S. Invented.' });
    expect([...playPlacesOf(shipCard.card!, table([planet('m0')], [[invented]], [captain]))!.crews]).toEqual([]);
  });

  it('reads a dotless Commander keyword as the dotted ship title', () => {
    const dotless = named('p3', 'A Dotless Commander', 'personnel', { keywords: 'Commander: uss Invented.' });
    expect([...playPlacesOf(dotless.card!, table([planet('m0')], [[invented]], [captain]))!.crews]).toEqual(['s1']);
  });
});

describe('Regeneration Alcoves: a [Bor] personnel aboard a [Bor] ship (#2481)', () => {
  const cube = named('s1', 'Invented Cube', 'ship', { title: 'Invented Cube', affiliation: 'Borg' });
  const freighter = named('s2', 'Invented Freighter', 'ship', { title: 'Invented Freighter', affiliation: 'Non-Aligned' });
  const drone = named('p1', 'Invented Drone', 'personnel', { affiliation: 'Borg', cost: '3' });
  const human = named('p2', 'Invented Human', 'personnel', { affiliation: 'Federation', cost: '3' });

  it('opens the crew of each [Bor] ship elsewhere for a [Bor] personnel, while the player commands Unicomplex', () => {
    const t = table([unicomplex, planet('m1')], [[], [cube, freighter]], [alcoves]);
    const places = playPlacesOf(drone.card!, t)!;
    expect([...places.crews]).toEqual(['s1']);
    expect([...places.awayTeams]).toEqual([0]);
  });

  it('opens nothing for a non-[Bor] personnel, without Unicomplex, or without the event', () => {
    expect([...playPlacesOf(human.card!, table([unicomplex, planet('m1')], [[], [cube]], [alcoves]))!.crews]).toEqual([]);
    expect([...playPlacesOf(drone.card!, table([planet('m0'), planet('m1')], [[], [cube]], [alcoves]))!.crews]).toEqual([]);
    expect([...playPlacesOf(drone.card!, table([unicomplex, planet('m1')], [[], [cube]], []))!.crews]).toEqual([]);
  });

  const target = { entry: 0, move: 0, card: 0 };
  const discard: GameAction = { type: 'discardForCharge', target, source: 'Regeneration Alcoves' };
  const play = (start: TableState, id: string, shipId: string): GameState =>
    gameReducer(initialGameState(start), withShuffleOrders(start, { type: 'move', id, to: { zone: 'crew', shipId } }, []));

  it('offers to discard the top card at the printed cost, and taking it discards one card', () => {
    const start = table([unicomplex, planet('m1')], [[], [cube]], [alcoves], [drone]);
    const state = play(start, 'p1', 's1');
    expect(turnCharges(state.log, 1)[0]).toMatchObject({
      cost: 3,
      source: { title: 'Regeneration Alcoves', choice: { label: 'Discard the top card: aboard a [Bor] ship', cost: 3, discardTop: 1 } },
    });
    const after = gameReducer(state, discard);
    expect(after.table.drawDeck.map((c) => c.id)).toEqual(['d2', 'd3']);
    expect(after.table.discard.map((c) => c.id)).toEqual(['d1']);
  });

  it('offers nothing with an empty deck, at Unicomplex itself, or for a non-[Bor] personnel', () => {
    const empty = { ...table([unicomplex, planet('m1')], [[], [cube]], [alcoves], [drone]), drawDeck: [] };
    expect(turnCharges(play(empty, 'p1', 's1').log, 1)[0].source).toBeUndefined();
    const atHome = table([unicomplex], [[cube]], [alcoves], [drone]);
    expect(turnCharges(play(atHome, 'p1', 's1').log, 1)[0].source).toBeUndefined();
    const notBorg = table([unicomplex, planet('m1')], [[], [cube]], [alcoves], [human]);
    expect(turnCharges(play(notBorg, 'p2', 's1').log, 1)[0].source).toBeUndefined();
  });
});
