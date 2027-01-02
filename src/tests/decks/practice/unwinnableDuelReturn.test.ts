// Issue #3290 (part 2 of #3269): Unwinnable Duel in the player's core of a bot game. "When you place a dilemma beneath
// your mission (except during a mission attempt), the dilemma's owner returns another dilemma beneath your mission to
// their dilemma pile." The bot returns it face up to the bottom of its pile: "place such cards face up on the bottom of
// that pile" (Facing Dilemmas, p. 11). The card effect that places is Jupiter Test Experimental Engine's at the start of
// the turn, and Orb of Time's during an attempt. Those cards and Unwinnable Duel are real rows; every other card is
// invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const JUPITER = 'Jupiter Test Experimental Engine';
const DUEL = 'Unwinnable Duel';
const ORB = 'Orb of Time';

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};
const real = (id: string, name: string): CardInstance => ({ id, card: rowOf(name), face: 'up' });
const invented = (id: string, card: Record<string, unknown>, face: 'up' | 'down' = 'up'): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...card } as CardInstance['card'],
  face,
});
const dilemma = (id: string, cost = 1, face: 'up' | 'down' = 'up') =>
  invented(id, { type: 'dilemma', name: `snare ${id}`, originalName: `Snare ${id}`, dilemmatype: 'p', cost: String(cost) }, face);
const mission = (id: string, name: string) =>
  invented(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: 'p', quadrant: 'a', points: '30' });
const filler = (id: string) => invented(id, { type: 'event', name: `filler ${id}`, originalName: `Filler ${id}` }, 'down');

// A bot game on turn 2: Jupiter, completed, at slot 0 with `under` beneath it, and `duels` copies of Unwinnable Duel in
// the core. The dilemma pile is d1–d3, face down.
function duelTable(under: CardInstance[], duels = 1, more: Partial<TableState> = {}): TableState {
  const missions = [real('jupiter', JUPITER), mission('m1', 'Near Rock')];
  return {
    ...initialTableState,
    opponent: 'bot',
    turn: 2,
    dilemmaPile: ['d1', 'd2', 'd3'].map((id) => dilemma(id, 1, 'down')),
    drawDeck: ['k1', 'k2', 'k3'].map(filler),
    core: Array.from({ length: duels }, (_, i) => real(`duel${i}`, DUEL)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: [],
      awayTeam: [],
      underMission: i === 0 ? under : [],
      ...(i === 0 ? { completed: true } : {}),
    })),
    ...more,
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const logText = (game: GameState) => game.log.map(logEntryText).join('\n');
// The start of the turn, then Jupiter's mandatory place of the top of the dilemma pile beneath itself.
const jupiterStarted = (table: TableState) => send(initialGameState(table), { type: 'nextTurn' });
const jupiterPlaced = (game: GameState) => {
  const offer = pendingTriggersOf(game).find((o) => o.target.source === 'jupiter')!;
  return send(game, { type: 'useTrigger', target: offer.target });
};
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe('Unwinnable Duel in the core (#3290)', () => {
  it('returns another dilemma from beneath the mission to the bottom of the pile, face up, with a log line', () => {
    const placed = jupiterPlaced(jupiterStarted(duelTable([dilemma('old')])));
    expect(ids(placed.table.missions[0].underMission)).toEqual(['d1']);
    expect(placed.table.dilemmaPile.map((c) => [c.id, c.face])).toEqual([
      ['d2', 'down'],
      ['d3', 'down'],
      ['old', 'up'],
    ]);
    expect(logText(placed)).toMatch(/Unwinnable Duel returned Snare old from beneath Jupiter.* to the bottom of the dilemma pile/);
  });

  it('with no other dilemma beneath the mission, returns nothing; a card that is no dilemma stays', () => {
    const placed = jupiterPlaced(jupiterStarted(duelTable([filler('rule')])));
    expect(ids(placed.table.missions[0].underMission)).toEqual(['rule', 'd1']);
    expect(ids(placed.table.dilemmaPile)).toEqual(['d2', 'd3']);
    expect(logText(placed)).not.toMatch(/Unwinnable Duel returned/);
  });

  it('with the bot’s choice: the title with the most copies in the pile, over a higher cost', () => {
    // b is a "Snare d2", of which the pile holds one; a, of no copy there, costs more.
    const b: CardInstance = { ...dilemma('b', 1), card: { ...dilemma('b', 1).card, originalName: 'Snare d2' } };
    const placed = jupiterPlaced(jupiterStarted(duelTable([dilemma('a', 5), b])));
    expect(ids(placed.table.missions[0].underMission)).toEqual(['a', 'd1']);
    expect(ids(placed.table.dilemmaPile)).toEqual(['d2', 'd3', 'b']);
  });

  it('two copies each return one dilemma, if there is one', () => {
    const two = jupiterPlaced(jupiterStarted(duelTable([dilemma('a', 3), dilemma('b', 2)], 2)));
    expect(ids(two.table.missions[0].underMission)).toEqual(['d1']);
    expect(ids(two.table.dilemmaPile)).toEqual(['d2', 'd3', 'a', 'b']);
    const one = jupiterPlaced(jupiterStarted(duelTable([dilemma('a', 3)], 2)));
    expect(ids(one.table.dilemmaPile)).toEqual(['d2', 'd3', 'a']);
  });

  it('one undo takes back the placement and the return together', () => {
    const started = jupiterStarted(duelTable([dilemma('old')]));
    const placed = jupiterPlaced(started);
    const undone = send(placed, { type: 'undo' });
    expect(undone.table).toBe(started.table);
    expect(undone.log).toEqual(started.log);
  });

  it('does nothing outside a bot game, or without it in the core', () => {
    const solo = jupiterPlaced(jupiterStarted(duelTable([dilemma('old')], 1, { opponent: undefined })));
    expect(ids(solo.table.missions[0].underMission)).toEqual(['old', 'd1']);
    const none = jupiterPlaced(jupiterStarted(duelTable([dilemma('old')], 0)));
    expect(ids(none.table.missions[0].underMission)).toEqual(['old', 'd1']);
  });
});

describe('Unwinnable Duel during a mission attempt (#3290)', () => {
  // The bot attempt of the reveal fixture at Bilana System, with Small Problems revealed, Orb of Time in the crew,
  // Unwinnable Duel in the core and an older dilemma beneath the attempted mission.
  const dealt = (): GameState => {
    const { table } = dealRevealFixtureWithDeck({ title: 'Small Problems', collectorsInfo: '7U013', spend: 6 }, false, {
      crew: [rowOf(ORB)],
    });
    const slot = table.attempt!.missionIndex;
    const withDuel: TableState = {
      ...table,
      core: [...table.core, real('duel', DUEL)],
      missions: table.missions.map((m, i) => (i === slot ? { ...m, underMission: [...m.underMission, dilemma('old')] } : m)),
    };
    const flip = { kind: 'flip', cards: [{ name: 'Small Problems', face: 'up' }], turn: table.turn, segment: table.segment } as never;
    return { ...initialGameState(withDuel), log: [flip] };
  };

  it('a card effect that places a dilemma beneath the attempted mission returns nothing', () => {
    const s = dealt();
    const slot = s.table.attempt!.missionIndex;
    const offer = triggerWindowOf(s)!.offers.find((o) => o.name === ORB)!;
    const used = send(s, { type: 'useTrigger', target: offer.target });
    expect(ids(used.table.missions[slot].underMission)).toContain('old');
    expect(used.table.missions[slot].underMission).toHaveLength(s.table.missions[slot].underMission.length + 1);
    expect(logText(used)).not.toMatch(/Unwinnable Duel returned/);
  });

  it('a dilemma overcome in the attempt returns nothing', () => {
    const s = dealt();
    const slot = s.table.attempt!.missionIndex;
    const top = s.table.dilemmaStack[0];
    const resolved = send(s, {
      type: 'resolveDilemma',
      dilemmaId: top.id,
      dilemma: 'Small Problems',
      changes: [],
      move: { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } },
    });
    expect(ids(resolved.table.missions[slot].underMission)).toEqual(expect.arrayContaining(['old', top.id]));
    expect(logText(resolved)).not.toMatch(/Unwinnable Duel returned/);
  });
});
