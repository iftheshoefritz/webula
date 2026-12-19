import { CardInstance, initialTableState, MISSION_SLOTS, MissionSlot, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { endOfTurnOffered, pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { botResolveOf, resolveMoveOf } from '../../../app/decks/practice/attempt';
import { PLACED_DILEMMA_ROWS, triggerRowsOf } from '../../../lib/triggers';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { pileResolveOf, pileRevealPicksOf } from '../../../lib/dilemmaBot/pile/resolve';
import { PileCardRow, pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { seededRandom } from '../../../lib/dilemmaBot/simulator';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';
import { placedTurnEndActs, placedTurnEndDilemmasOf } from '../../../app/decks/practice/placedTurnEnd';

// Issue #2191: the bot's dilemmas at the end of the player's turn. Nanite Attack, Programmed Compulsion and Instigate
// Dissension each have a pile model of their reveal and a `turn.end` hook, which the practice table offers for each copy
// placed on the player's table in a bot game. The dilemmas, missions, ships and personnel are real rows of the card
// data; the fillers of the hand and the deck are invented.

const NANITE = 'Nanite Attack';
const COMPULSION = 'Programmed Compulsion';
const DISSENSION = 'Instigate Dissension';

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
const filler = (id: string): CardInstance => ({
  id,
  card: { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' },
  face: 'down',
});

const EARTH = 'Earth Cradle of the Federation';
const MOAB = 'Moab IV Avert Danger';
const ENVOY = 'U.S.S. Enterprise-E Federation Envoy';
const DATA = 'Data Commanding Officer';
const PICARD = 'Jean-Luc Picard Starship Captain';
const CRUSHER = 'Beverly Crusher Chief Physician';
// A [NA] personnel, which Instigate Dissension's reveal does not take.
const SISKO = 'Benjamin Sisko Outlaw';

interface Options {
  bot?: boolean;
  crew?: CardInstance[];
  onShip?: CardInstance[];
  onEarth?: CardInstance[];
  onMoab?: CardInstance[];
  moabShip?: CardInstance[];
  hand?: CardInstance[];
}

// Earth (0), a headquarters, with the Envoy on its ship row; Moab IV (1), no headquarters.
function table(options: Options = {}): TableState {
  const slots: Partial<MissionSlot>[] = [
    {
      mission: instance('m0', EARTH, options.onEarth ? { placedOn: options.onEarth } : {}),
      ships: [instance('envoy', ENVOY, { crew: options.crew ?? [], ...(options.onShip ? { placedOn: options.onShip } : {}) })],
    },
    { mission: instance('m1', MOAB, options.onMoab ? { placedOn: options.onMoab } : {}), ships: options.moabShip ?? [] },
  ];
  return {
    ...initialTableState,
    segment: 'orders',
    turn: 2,
    hand: options.hand ?? [filler('h0')],
    drawDeck: Array.from({ length: 5 }, (_, i) => filler(`d${i}`)),
    dilemmaPile: [{ ...instance('pile', 'Aggressive Behavior'), face: 'down' }],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...(options.bot === false ? {} : { opponent: 'bot' as const }),
  };
}

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const toDiscard = (t: TableState): GameState => dispatch(initialGameState(t), { type: 'advanceSegment' });
const offersOf = (game: GameState): [string, string][] => pendingTriggersOf(game).map((o) => [o.name, o.target.source]);
const offerFor = (game: GameState, source: string): TriggerOffer => {
  const found = pendingTriggersOf(game).find((o) => o.target.source === source);
  if (!found) throw new Error(`no offer for ${source}`);
  return found;
};
const use = (game: GameState, source: string): GameState => dispatch(game, { type: 'useTrigger', target: offerFor(game, source).target });
const lastText = (game: GameState): string => logEntryText(game.log[game.log.length - 1]);
const discarded = (game: GameState, id: string) => game.table.discard.find((c) => c.id === id);

describe("the bot's dilemmas at the end of the turn (#2191)", () => {
  it('derives one rule row per pile model with a turn.end hook, by the dilemma', () => {
    const hooked = [...REGISTRY.values()].filter((m) => m.placed?.['turn.end']).map((m) => m.title);
    expect(PLACED_DILEMMA_ROWS.map((r) => r.title)).toEqual(hooked);
    expect(hooked).toEqual(expect.arrayContaining([NANITE, COMPULSION, DISSENSION]));
    expect(triggerRowsOf(NANITE)).toEqual([
      expect.objectContaining({ source: 'placedBotDilemma', event: { kind: 'turnEnding' }, may: false }),
    ]);
    expect(triggerRowsOf(COMPULSION)[0].may).toBe(true);
    expect(triggerRowsOf(DISSENSION)[0].may).toBe(true);
  });

  describe('Nanite Attack', () => {
    // "Damage - At the end of each of your turns, randomly select a personnel aboard this ship to be killed."
    const crew = () => [instance('data', DATA), instance('picard', PICARD)];
    // At Moab IV, no headquarters, so the removal of damage (#2188) offers nothing beside it.
    const atMoab = (placedOn: CardInstance[], ship: CardInstance[] = crew(), bot = true) =>
      table({ bot, moabShip: [instance('ship', ENVOY, { crew: ship, placedOn })] });

    it('takes the turn through the discard segment and kills one personnel aboard its ship, at random', () => {
      const start = atMoab([instance('nanite', NANITE)]);
      expect(endOfTurnOffered(initialGameState(start))).toBe(true);
      const discard = toDiscard(start);
      expect(offersOf(discard)).toEqual([[NANITE, 'nanite']]);
      const after = use(discard, 'nanite');
      const killed = after.table.discard.filter((c) => c.id === 'data' || c.id === 'picard');
      expect(killed).toHaveLength(1);
      expect(after.table.missions[1].ships[0].crew).toHaveLength(1);
      // It stays on the ship: the kill does not remove it.
      expect(after.table.missions[1].ships[0].placedOn?.map((c) => c.id)).toEqual(['nanite']);
      expect(lastText(after)).toBe(`Nanite Attack: killed ${killed[0].card.originalName}`);
      // Once per turn: "Each of these actions may be performed only once per turn." (Discard Excess Cards, p. 13)
      expect(offersOf(after)).toEqual([]);
    });

    it('kills the personnel the use rolled, so an undo and a redo kill the same one', () => {
      const discard = toDiscard(atMoab([instance('nanite', NANITE)]));
      const after = gameReducer(discard, { type: 'useTrigger', target: offerFor(discard, 'nanite').target, picks: [['picard']] });
      expect(discarded(after, 'picard')).toBeDefined();
      expect(discarded(after, 'data')).toBeUndefined();
    });

    it('is offered nothing with no personnel aboard, or in a game of one player', () => {
      expect(endOfTurnOffered(initialGameState(atMoab([instance('nanite', NANITE)], [])))).toBe(false);
      expect(endOfTurnOffered(initialGameState(atMoab([instance('nanite', NANITE)], crew(), false)))).toBe(false);
    });

    it('is a Damage card, which the removal of damage at a headquarters returns to the bottom of the dilemma pile', () => {
      const discard = toDiscard(table({ crew: crew(), onShip: [instance('nanite', NANITE)] }));
      expect(offersOf(discard)).toEqual([
        [ENVOY, 'envoy'],
        [NANITE, 'nanite'],
      ]);
      // The response window offers the mandatory kill before the optional removal (#2006).
      const killed = use(discard, 'nanite');
      const removed = dispatch(dispatch(killed, { type: 'useTrigger', target: offerFor(killed, 'envoy').target }), {
        type: 'effectStep',
        ids: ['nanite'],
      });
      expect(removed.table.dilemmaPile.map((c) => c.id)).toEqual(['pile', 'nanite']);
      expect(offersOf(removed)).toEqual([]);
    });

    it('offers each copy on its own', () => {
      const discard = toDiscard(atMoab([instance('n1', NANITE), instance('n2', NANITE)]));
      expect(offersOf(discard)).toEqual([
        [NANITE, 'n1'],
        [NANITE, 'n2'],
      ]);
    });
  });

  describe('Programmed Compulsion', () => {
    // "At the end of each of your turns, if you have a staffed ship at this mission, you may remove this dilemma from
    // the game."
    it('may be removed from the game with a staffed ship at its mission', () => {
      const discard = toDiscard(table({ crew: [instance('data', DATA)], onEarth: [instance('pc', COMPULSION)] }));
      expect(offersOf(discard)).toEqual([[COMPULSION, 'pc']]);
      const after = use(discard, 'pc');
      expect(discarded(after, 'pc')?.removedFromGame).toBe(true);
      expect(after.table.missions[0].mission?.placedOn ?? []).toEqual([]);
      expect(lastText(after)).toBe('Programmed Compulsion: removed it from the game');
    });

    it('may be skipped, and stays', () => {
      const discard = toDiscard(table({ crew: [instance('data', DATA)], onEarth: [instance('pc', COMPULSION)] }));
      const skipped = dispatch(discard, { type: 'skipTrigger', target: offerFor(discard, 'pc').target });
      expect(offersOf(skipped)).toEqual([]);
      expect(skipped.table.missions[0].mission?.placedOn?.map((c) => c.id)).toEqual(['pc']);
    });

    it('is offered nothing with no staffed ship at its mission', () => {
      // The Envoy at Earth has no crew; Moab IV has no ship.
      expect(endOfTurnOffered(initialGameState(table({ onEarth: [instance('pc', COMPULSION)] })))).toBe(false);
      expect(endOfTurnOffered(initialGameState(table({ crew: [instance('data', DATA)], onMoab: [instance('pc', COMPULSION)] })))).toBe(
        false,
      );
    });
  });

  describe('Instigate Dissension', () => {
    // "At the end of each of your turns, you may reveal three different non-[NA] personnel from hand who could be
    // played at this headquarters to remove this dilemma from the game."
    const fed = () => [instance('h-data', DATA), instance('h-picard', PICARD), instance('h-crusher', CRUSHER)];

    it('reveals three different non-[NA] personnel who could be played at its headquarters, and is removed from the game', () => {
      const discard = toDiscard(table({ hand: [instance('h-sisko', SISKO), ...fed()], onEarth: [instance('id', DISSENSION)] }));
      expect(offersOf(discard)).toEqual([[DISSENSION, 'id']]);
      const after = use(discard, 'id');
      expect(discarded(after, 'id')?.removedFromGame).toBe(true);
      // The revealed personnel stay in the hand.
      expect(after.table.hand.map((c) => c.id)).toEqual(['h-sisko', 'h-data', 'h-picard', 'h-crusher']);
      expect(lastText(after)).toBe(
        `Instigate Dissension: revealed ${DATA}, ${PICARD} and ${CRUSHER} from the hand, then removed it from the game`,
      );
    });

    it('is offered nothing with two such personnel, a second copy of one, or a [NA] one', () => {
      const [data, picard] = fed();
      const hands = [
        [data, picard],
        [data, picard, instance('h-data2', DATA)],
        [data, picard, instance('h-sisko', SISKO)],
      ];
      for (const hand of hands)
        expect(endOfTurnOffered(initialGameState(table({ hand, onEarth: [instance('id', DISSENSION)] })))).toBe(false);
    });
  });
});

describe('the reveals of Nanite Attack, Programmed Compulsion and Instigate Dissension (#2191)', () => {
  const NAMES = ['Alpha', 'Beta', 'Gamma', 'Delta'];
  const IDS = NAMES.map((_, i) => `card-${i + 1}`);
  const hq = (n: number): PileCardRow => ({
    type: 'mission',
    name: `hq ${n}`,
    originalName: `HQ ${n}`,
    missiontype: 'h',
    points: 0,
    span: 2,
  });

  function resolve(title: string, skills = 'Physics', headquarters = 0) {
    const mission: PileCardRow = {
      type: 'mission',
      name: 'mission s',
      originalName: 'Mission s',
      missiontype: 's',
      skills: 'Physics',
      points: 35,
      span: 3,
    };
    const { attempt, personnelIds } = pileAttemptOf({
      cards: NAMES.map((name, i) => ({
        card: { type: 'personnel', name: name.toLowerCase(), originalName: name, skills, integrity: 5, cunning: 5, strength: 5, cost: 2 },
        id: IDS[i],
      })),
      mission,
      placedOn: [],
      underMission: [],
      missions: [{ mission }, ...Array.from({ length: headquarters }, (_, i) => ({ mission: hq(i) }))],
      hand: [],
      discard: [],
      turn: 3,
    });
    const input = { personnelIds, snapshotIds: IDS, where: () => ({ at: 'row' as const, stopped: false }) };
    const revealPicks = pileRevealPicksOf({ originalName: title }, attempt, { personnelIds, rand: seededRandom(3) });
    const resolved = pileResolveOf({ originalName: title }, attempt, { ...input, ...(revealPicks ? { revealPicks } : {}) });
    if (!resolved.resolvable) throw new Error(resolved.reason);
    return resolved;
  }

  it('places Nanite Attack on the ship unless its requirements are met', () => {
    expect(resolve(NANITE).destination).toBe('placedOnShip');
    expect(resolve(NANITE).preview).toMatch(/is placed on your ship$/);
    expect(resolve(NANITE, '2 Diplomacy, 2 Engineer').destination).toBe('under');
  });

  it('places Programmed Compulsion on the mission, its personnel attributes -1, unless its requirements are met', () => {
    const placed = resolve(COMPULSION);
    expect(placed.destination).toBe('placedOn');
    expect(placed.modifiers).toEqual({ attrBonus: -1 });
    expect(resolve(COMPULSION, '2 Navigation, Programming').destination).toBe('under');
  });

  it('stops two with Instigate Dissension, and places it on a headquarters unless the player commands one or less', () => {
    const placed = resolve(DISSENSION, 'Physics', 2);
    expect(placed.changes).toEqual([{ op: 'stop', ids: expect.arrayContaining([]) }]);
    expect(placed.changes[0].ids).toHaveLength(2);
    expect(placed.destination).toBe('placedOnHeadquarters');
    expect(resolve(DISSENSION, 'Physics', 1).destination).toBe('under');
  });

  it("moves a placement on the ship or a headquarters to the attempting ship or the player's first headquarters", () => {
    const t = table();
    const attempting = { ...t, attempt: { missionIndex: 1, shipId: 'envoy' } as TableState['attempt'] };
    expect(resolveMoveOf(attempting, 'placedOnShip')).toEqual({ to: { zone: 'on', targetId: 'envoy' } });
    expect(resolveMoveOf(attempting, 'placedOnHeadquarters')).toEqual({ to: { zone: 'on', targetId: 'm0' } });
  });
});

describe('?fixture=bot-compulsion (#2191)', () => {
  const table = dealRevealFixtureWithDeck('bot-compulsion', true).table;

  it('deals Programmed Compulsion on the attempted mission, whose end-of-turn removal the staffed ship there meets', () => {
    const mission = table.missions[table.attempt!.missionIndex].mission!;
    const compulsion = mission.placedOn?.find((c) => c.card.originalName === COMPULSION);
    expect(compulsion).toBeDefined();
    const placed = placedTurnEndDilemmasOf(table).find((p) => p.instance.id === compulsion!.id);
    expect(placed).toBeDefined();
    expect(placedTurnEndActs(table, placed!)).toBe(true);
  });

  it('reveals Dead Weight, which has no effect', () => {
    expect(table.dilemmaStack[0].card.originalName).toBe('Dead Weight');
    const r = botResolveOf(table);
    if (!r.resolvable) throw new Error(r.reason);
    expect(r.preview).toBe('No effect');
  });
});
