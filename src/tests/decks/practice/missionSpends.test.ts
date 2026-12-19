import { initialTableState, CardInstance, TableState, MISSION_SLOTS, MoveTarget } from '../../../app/decks/practice/tableReducer';
import { readFileSync } from 'fs';
import { join } from 'path';
import { deckFromTsv, extractDilemmas, extractDrawDeck, extractMissions } from '../../../app/decks/deckBuilderUtils';
import { createCardInstances, tableReducer } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { missionSpendOffersOf } from '../../../app/decks/practice/game/effectSteps';
import { GameState, initialGameState, GameAction } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { abilityUsable, missionSpendLabel, turnCounters, entryCharges } from '../../../app/decks/practice/game/record/facts';
import { logEntryText, segmentCounters } from '../../../app/decks/practice/gameLogText';
import { spendLabelOf, spendShortOf } from '../../../app/decks/practice/missionSpends';
import { fromSavedGame, toSavedGame, toSavedHistory } from '../../../app/decks/practice/savedGame';
import { MISSION_MODELS, type MissionModel } from '../../../lib/missionModels';
import { PRACTICE_MISSIONS_HAND, PRACTICE_MISSIONS_TSV } from '../../../lib/practiceDeck';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import type { DeckList } from '../../../types';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #1754: Earth, Lush and Beautiful Home and Nimbus III, Staff Backwater Embassy, missions whose
// text lets the player spend counters. With invented cards beside the titles the table reads. Since #2098 both are
// rows of one primitive, `missionSpendOffersOf` and the one `missionSpend` action and entry.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
// A Unicomplex names its card title, "Unicomplex" (#1985).
const mission = (id: string, name: string, missiontype = 'p') =>
  card(id, {
    type: 'mission',
    name: name.toLowerCase(),
    originalName: name,
    missiontype,
    ...(name.startsWith('Unicomplex ') ? { title: 'Unicomplex' } : {}),
  });
// A personnel names its card title, the name less its subtitle (#1971): "Korrd" for Korrd Obsolete Consul.
const TITLES: Record<string, string> = { 'Korrd Obsolete Consul': 'korrd', 'St. John Talbot Embittered Consul': 'st. john talbot' };
const person = (id: string, name: string, icons = '', cost = 1) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    cost: String(cost),
    icons,
    affiliation: 'federation',
    ...(TITLES[name] ? { title: TITLES[name] } : {}),
  });
const deckCard = (id: string) => card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' }, { face: 'down' });
const ship = (id: string) => card(id, { type: 'ship', name: 'an invented ship', originalName: 'An Invented Ship', cost: '3' });

const EARTH = 'Earth Lush and Beautiful Home';
const NIMBUS = 'Nimbus III Staff Backwater Embassy';

function table(missions: (CardInstance | null)[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    hand: [
      person('tos', 'Invented Ensign', '[stf][tos][pa]'),
      person('tos2', 'Another Invented Ensign', '[tos]'),
      person('plain', 'Invented Officer', '[tng]'),
      card('tosEvent', { type: 'event', name: 'an invented event', originalName: 'An Invented Event', cost: '1', icons: '[tos]' }),
      card('tosShip', { type: 'ship', name: 'an invented tos ship', originalName: 'An Invented TOS Ship', cost: '2', icons: '[tos]' }),
    ],
    drawDeck: Array.from({ length: 6 }, (_, i) => deckCard(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: i === 0 ? [{ ...ship('ship0'), crew: [] }] : [],
      awayTeam: [],
      underMission: [],
    })),
    ...extra,
  } as TableState;
}

const earthTable = (extra: Partial<TableState> = {}) => table([mission('earth', EARTH, 'h'), mission('other', 'Invented Planet')], extra);

const act = (state: GameState, action: GameAction): GameState => gameReducer(state, withShuffleOrders(state.table, action, state.log));
const play = (state: GameState, id: string, to: MoveTarget): GameState => act(state, { type: 'move', id, to });
const awayTeam = (missionIndex: number): MoveTarget => ({ zone: 'missionPile', missionIndex, pile: 'awayTeam' });
const spent = (state: GameState) => turnCounters(state.log, state.table.turn).spent;
const offerAt = (state: GameState, slot: number) => missionSpendOffersOf(state.table, state.log).find((o) => o.slot === slot) ?? null;
// Earth's offer as the readers before #2098 gave it: its slot and the plays that enabled it.
const earthSpendOf = (state: GameState) => {
  const offer = missionSpendOffersOf(state.table, state.log).find((o) => o.spend.condition.kind === 'playedHereThisTurn');
  return offer ? { slot: offer.slot, entries: offer.entries } : null;
};
// Nimbus III's offer as the readers before #2098 gave it: its slot and its candidates.
const nimbusSpendOf = (table: TableState) => {
  const offer = missionSpendOffersOf(table, []).find((o) => o.spend.condition.kind === 'notCommanding');
  return offer?.candidates ? { slot: offer.slot, candidates: offer.candidates } : null;
};

describe("Earth's spend (#1754)", () => {
  it('offers nothing before a [TOS] card is played there', () => {
    expect(earthSpendOf(initialGameState(earthTable()))).toBeNull();
  });

  it('offers it after a [TOS] personnel played into its away team, or a [TOS] card placed on its mission card', () => {
    const intoAwayTeam = play(initialGameState(earthTable()), 'tos', awayTeam(0));
    expect(earthSpendOf(intoAwayTeam)).toEqual({ slot: 0, entries: [0] });
    const onEarth = play(initialGameState(earthTable()), 'tosEvent', { zone: 'on', targetId: 'earth' });
    expect(earthSpendOf(onEarth)).toMatchObject({ slot: 0 });
  });

  it('offers nothing for a [TOS] card into a crew at Earth, a [TOS] ship to its ship row, another card, or another mission', () => {
    const fresh = () => initialGameState(earthTable());
    expect(earthSpendOf(play(fresh(), 'tos', { zone: 'crew', shipId: 'ship0' }))).toBeNull();
    expect(earthSpendOf(play(fresh(), 'tosShip', { zone: 'shipRow', missionIndex: 0 }))).toBeNull();
    expect(earthSpendOf(play(fresh(), 'plain', awayTeam(0)))).toBeNull();
    expect(earthSpendOf(play(fresh(), 'tos', awayTeam(1)))).toBeNull();
    // No Earth on the table: nothing.
    expect(earthSpendOf(play(initialGameState(table([mission('x', 'Invented HQ', 'h')])), 'tos', awayTeam(0)))).toBeNull();
    // Another Earth: nothing.
    expect(
      earthSpendOf(play(initialGameState(table([mission('x', 'Earth Cradle of the Federation', 'h')])), 'tos', awayTeam(0))),
    ).toBeNull();
  });

  it('works on every version of the mission', () => {
    const promo = initialGameState(table([mission('earth', 'Earth Lush and Beautiful Home (MAH)', 'h')]));
    expect(earthSpendOf(play(promo, 'tos', awayTeam(0)))).toMatchObject({ slot: 0 });
  });

  it('draws 2 and charges 1, in one entry that one undo takes back, once a turn', () => {
    const played = play(initialGameState(earthTable()), 'tos', awayTeam(0));
    const before = spent(played);
    const spentState = act(played, { type: 'missionSpend', slot: 0 });
    expect(spentState.table.hand.length).toBe(played.table.hand.length + 2);
    expect(spentState.table.drawDeck.length).toBe(played.table.drawDeck.length - 2);
    expect(spent(spentState)).toBe(before + 1);
    expect(spentState.log).toHaveLength(played.log.length + 1);
    const entry = spentState.log[spentState.log.length - 1];
    expect(logEntryText(entry)).toBe(`Spent 1 counter at ${EARTH}, and drew 2 cards`);
    expect(isRecordEntry(JSON.parse(JSON.stringify(entry)))).toBe(true);
    // Once a turn: no offer, a second spend changes nothing, a second [TOS] play offers nothing.
    expect(earthSpendOf(spentState)).toBeNull();
    expect(act(spentState, { type: 'missionSpend', slot: 0 })).toBe(spentState);
    expect(earthSpendOf(play(spentState, 'tos2', awayTeam(0)))).toBeNull();
    // One undo takes it all back, and the offer stands again.
    const undone = gameReducer(spentState, { type: 'undo' });
    expect(undone.table).toBe(played.table);
    expect(earthSpendOf(undone)).toMatchObject({ slot: 0 });
  });

  it('comes back the next turn, after a new [TOS] play', () => {
    const played = act(play(initialGameState(earthTable()), 'tos', awayTeam(0)), { type: 'missionSpend', slot: 0 });
    const next = act(played, { type: 'nextTurn' });
    expect(earthSpendOf(next)).toBeNull();
    expect(earthSpendOf(play(next, 'tos2', awayTeam(0)))).toMatchObject({ slot: 0 });
  });

  it('is a charge the chip corrects, counted on draws in the segment total', () => {
    const spentState = act(play(initialGameState(earthTable()), 'tos', awayTeam(0)), { type: 'missionSpend', slot: 0 });
    const index = spentState.log.length - 1;
    const [charge] = entryCharges(spentState.log, index);
    expect(charge).toMatchObject({ target: { entry: index }, cost: 1, draw: false, card: `${EARTH}: draw 2` });
    expect(segmentCounters(spentState.log)).toEqual({ cards: 1, draws: 1 });
    const free = act(spentState, { type: 'correctCharge', target: charge.target, cost: 0 });
    expect(entryCharges(free.log, index)[0].cost).toBe(0);
  });

  it('needs play and draw and a card in the draw deck', () => {
    const played = play(initialGameState(earthTable()), 'tos', awayTeam(0));
    expect(earthSpendOf({ ...played, table: { ...played.table, segment: 'orders' } })).toBeNull();
    expect(earthSpendOf({ ...played, table: { ...played.table, drawDeck: [] } })).toBeNull();
  });
});

describe("Nimbus III's spend (#1754)", () => {
  const korrd = person('korrd', 'Korrd Obsolete Consul');
  const talbot = person('talbot', 'St. John Talbot Embittered Consul');
  const talbot2 = person('talbot2', 'St. John Talbot Embittered Consul');
  const nimbusTable = (extra: Partial<TableState> = {}, missions = [mission('hq', 'Invented HQ', 'h'), mission('nimbus', NIMBUS)]) =>
    table(missions, { drawDeck: [deckCard('d1'), korrd, deckCard('d2'), talbot, talbot2, deckCard('d3')], ...extra });

  it('offers one entry per title of the three in the draw deck', () => {
    expect(nimbusSpendOf(nimbusTable())).toEqual({
      slot: 1,
      candidates: [
        { id: 'korrd', name: 'Korrd Obsolete Consul' },
        { id: 'talbot', name: 'St. John Talbot Embittered Consul' },
      ],
    });
  });

  it('offers nothing with none of the three in the draw deck, with a Unicomplex in a slot, or outside play and draw', () => {
    expect(nimbusSpendOf(nimbusTable({ drawDeck: [deckCard('d1')] }))).toBeNull();
    expect(nimbusSpendOf(nimbusTable({}, [mission('uni', 'Unicomplex Root of the Hive Mind', 'h'), mission('nimbus', NIMBUS)]))).toBeNull();
    expect(nimbusSpendOf(nimbusTable({ segment: 'orders' }))).toBeNull();
    expect(nimbusSpendOf(table([mission('hq', 'Invented HQ', 'h')], { drawDeck: [korrd] }))).toBeNull();
  });

  it('downloads the chosen card into its away team, shuffles the draw deck and charges 3, in one entry that one undo takes back', () => {
    const start = initialGameState(nimbusTable());
    const action = withShuffleOrders(start.table, { type: 'missionSpend', slot: 1, ids: ['talbot'] }, start.log);
    expect(action).toMatchObject({ order: expect.any(Array) });
    const order = (action as { order: string[] }).order;
    const after = gameReducer(start, action);
    expect(after.table.missions[1].awayTeam.map((c) => c.id)).toEqual(['talbot']);
    expect(after.table.drawDeck.map((c) => c.id)).toEqual(order);
    expect(order).not.toContain('talbot');
    expect(spent(after)).toBe(3);
    expect(after.log).toHaveLength(1);
    expect(logEntryText(after.log[0])).toBe(
      `Spent 3 counters at ${NIMBUS}, and downloaded St. John Talbot Embittered Consul into its away team`,
    );
    expect(segmentCounters(after.log)).toEqual({ cards: 3, draws: 0 });
    expect(gameReducer(after, { type: 'undo' }).table).toBe(start.table);
  });

  it('refuses a card that is not one of the three, not in the draw deck, another slot, or a Unicomplex table', () => {
    const start = initialGameState(nimbusTable());
    expect(act(start, { type: 'missionSpend', slot: 1, ids: ['d1'] })).toBe(start);
    expect(act(start, { type: 'missionSpend', slot: 1, ids: ['nobody'] })).toBe(start);
    expect(act(start, { type: 'missionSpend', slot: 0, ids: ['korrd'] })).toBe(start);
    const uni = initialGameState(
      nimbusTable({}, [mission('uni', 'Unicomplex Root of the Hive Mind (MAH)', 'h'), mission('nimbus', NIMBUS)]),
    );
    expect(act(uni, { type: 'missionSpend', slot: 1, ids: ['korrd'] })).toBe(uni);
  });
});

describe('the offers of the page (#2098)', () => {
  it("label each spend from its row, and Nimbus III's download from its test", () => {
    const played = play(initialGameState(earthTable()), 'tos', awayTeam(0));
    const earth = offerAt(played, 0)!;
    expect(spendLabelOf(earth.spend)).toBe('spend 1 counter to draw 2 cards');
    expect(spendShortOf(earth.spend)).toBe('Spend 1: draw 2');
    const nimbus = missionSpendOffersOf(table([mission('n', NIMBUS)], { drawDeck: [person('k', 'Korrd Obsolete Consul')] }), [])[0];
    expect(spendLabelOf(nimbus.spend)).toBe('spend 3 counters to download Caithlin Dar, Korrd, or St. John Talbot');
    expect(spendShortOf(nimbus.spend)).toBe('Spend 3: download');
  });

  it('refuses a spend that was used, and a draw spend with an empty draw deck', () => {
    const played = play(initialGameState(earthTable()), 'tos', awayTeam(0));
    const used = act(played, { type: 'missionSpend', slot: 0 });
    expect(act(used, { type: 'missionSpend', slot: 0 })).toBe(used);
    const empty = { ...played, table: { ...played.table, drawDeck: [] } };
    expect(gameReducer(empty, { type: 'missionSpend', slot: 0 })).toBe(empty);
  });
});

// The fixture `?fixture=missions` with the rows of the card data, read as `tableViewReaders.test.ts` reads them.
const data = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: any = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.collectorsinfo = row.collectorsinfo.replace(/(^|[^0-9])0+(\d+)/g, '$1$2');
    row.originalName = r[head.indexOf('Name')];
    row.missiontype = row.type === 'mission' ? row.mission : '';
    if (row.type !== 'dilemma') row.dilemmatype = '';
    return row;
  });
})();

function missionsFixture(): TableState {
  const deck = deckFromTsv(PRACTICE_MISSIONS_TSV, data);
  const all = extractDrawDeck(deck);
  const cards = all.filter((r: any) => r.originalName !== PRACTICE_MISSIONS_HAND);
  return tableReducer(initialTableState, {
    type: 'resetWithPiles',
    // Each personnel twice, as `costFactsProjection.test.ts` deals it, so the draw deck holds cards.
    cards: createCardInstances([...cards, ...cards.filter((r: any) => r.type === 'personnel')]),
    missions: createCardInstances(extractMissions(deck), 'up'),
    dilemmas: createCardInstances(extractDilemmas(deck)),
    extraHand: createCardInstances(all.filter((r: any) => r.originalName === PRACTICE_MISSIONS_HAND)),
  });
}

describe('the spends on ?fixture=missions, with the real cards (#2098)', () => {
  const start = () => initialGameState(missionsFixture());
  const tomlinson = (state: GameState) => state.table.hand.find((c) => c.card?.originalName === PRACTICE_MISSIONS_HAND)!.id;

  it("draws 2 at Earth after Robert Tomlinson's play into its away team, logs it and undoes it", () => {
    const game = start();
    expect(missionName(game, 0)).toBe(EARTH);
    expect(offerAt(game, 0)).toBeNull();
    const played = play(game, tomlinson(game), awayTeam(0));
    expect(offerAt(played, 0)).toMatchObject({ slot: 0, entries: [played.log.length - 1] });
    const after = act(played, { type: 'missionSpend', slot: 0 });
    expect(after.table.hand).toHaveLength(played.table.hand.length + 2);
    expect(logEntryText(after.log[after.log.length - 1])).toBe(`Spent 1 counter at ${EARTH}, and drew 2 cards`);
    expect(entryCharges(after.log, after.log.length - 1)[0]).toMatchObject({ cost: 1, card: `${EARTH}: draw 2` });
    expect(offerAt(after, 0)).toBeNull();
    expect(gameReducer(after, { type: 'undo' }).table).toBe(played.table);
  });

  it("downloads Korrd into Nimbus III's away team, shuffles, logs it and undoes it", () => {
    const game = start();
    expect(missionName(game, 1)).toBe(NIMBUS);
    const offer = offerAt(game, 1)!;
    expect(offer.candidates!.map((c) => c.name).sort()).toEqual(['Caithlin Dar Innocent Consul', 'Korrd Obsolete Consul']);
    const korrd = offer.candidates!.find((c) => c.name === 'Korrd Obsolete Consul')!;
    const action = withShuffleOrders(game.table, { type: 'missionSpend', slot: 1, ids: [korrd.id] }, game.log);
    const after = gameReducer(game, action);
    expect(after.table.missions[1].awayTeam.map((c) => c.id)).toEqual([korrd.id]);
    expect(after.table.drawDeck.map((c) => c.id)).toEqual((action as { order: string[] }).order);
    expect(logEntryText(after.log[0])).toBe(`Spent 3 counters at ${NIMBUS}, and downloaded Korrd Obsolete Consul into its away team`);
    expect(entryCharges(after.log, 0)[0]).toMatchObject({ cost: 3, card: `${NIMBUS}: Korrd Obsolete Consul` });
    expect(gameReducer(after, { type: 'undo' }).table).toBe(game.table);
  });
});

const missionName = (state: GameState, slot: number) => state.table.missions[slot].mission?.card?.originalName;

// The test seam (#2098): an invented row pushed onto the registry's `MISSION_MODELS`, which `missionModelsWith` reads
// at each call, so no reader and no interpreter is edited for it.
describe('an invented mission with a spend row (#2098)', () => {
  const INVENTED: MissionModel = {
    title: 'Invented Spending Planet',
    label: 'Invented Spending Planet',
    abilities: [
      {
        trigger: 'spend',
        text: 'While you do not command {Invented Rival}, you may spend two counters to draw a card.',
        spend: {
          counters: 2,
          condition: { kind: 'notCommanding', title: 'Invented Rival' },
          steps: [{ kind: 'draw', count: { kind: 'fixed', count: 1 } }],
        },
      },
    ],
  };
  beforeAll(() => MISSION_MODELS.push(INVENTED));
  afterAll(() => MISSION_MODELS.splice(MISSION_MODELS.indexOf(INVENTED), 1));

  it('is offered, runs and logs', () => {
    const game = initialGameState(table([mission('hq', 'Invented HQ', 'h'), mission('inv', 'Invented Spending Planet')]));
    const offer = offerAt(game, 1)!;
    expect(offer).toMatchObject({ slot: 1, mission: 'Invented Spending Planet', entries: [] });
    expect(offer.candidates).toBeUndefined();
    const after = act(game, { type: 'missionSpend', slot: 1 });
    expect(after.table.hand).toHaveLength(game.table.hand.length + 1);
    expect(spent(after)).toBe(2);
    expect(logEntryText(after.log[0])).toBe('Spent 2 counters at Invented Spending Planet, and drew 1 card');
    // No limit: a second spend runs too.
    expect(act(after, { type: 'missionSpend', slot: 1 }).log).toHaveLength(2);
    // Its condition: no offer while a slot holds the rival.
    const rival = initialGameState(table([mission('r', 'Invented Rival', 'h'), mission('inv', 'Invented Spending Planet')]));
    expect(offerAt(rival, 1)).toBeNull();
    expect(act(rival, { type: 'missionSpend', slot: 1 })).toBe(rival);
  });
});

describe('a save from before #2098 (#2098)', () => {
  const row = (collectorsinfo: string, type: string) => ({
    collectorsinfo,
    name: `Card ${collectorsinfo}`,
    imagefile: collectorsinfo,
    type,
  });
  const deck: DeckList = { mission: { count: 1, row: row('1M1', 'mission') }, event: { count: 3, row: row('1E1', 'event') } };
  const inst = (id: string, c: any): CardInstance => ({ id, card: { ...c }, face: 'down' });
  const startTable = (): TableState => ({
    ...initialTableState,
    drawDeck: [inst('card-1', deck.event.row), inst('card-2', deck.event.row), inst('card-3', deck.event.row)],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? { ...inst('card-10', deck.mission.row), face: 'up' as const } : null,
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
  });

  it('loads its old missionSpend entries, in the log and in a redo step, with the lines and the use of before', () => {
    // Two draws, the second undone, so the save has a log of one entry and one redo step.
    const drawn = [
      { type: 'drawCard', from: 'drawDeck', to: 'hand' } as const,
      { type: 'drawCard', from: 'drawDeck', to: 'hand' } as const,
    ].reduce((state, action) => gameReducer(state, withShuffleOrders(state.table, action)), initialGameState(startTable()));
    const game = gameReducer(drawn, { type: 'undo' });
    const turn = game.table.turn;
    const oldEarth = { kind: 'missionSpend', mission: EARTH, spend: 'earth', cost: 1, drew: 2, turn, segment: 'playAndDraw' };
    const oldNimbus = {
      kind: 'missionSpend',
      mission: NIMBUS,
      spend: 'nimbus',
      cost: 3,
      downloaded: 'Korrd Obsolete Consul',
      turn,
      segment: 'playAndDraw',
    };
    const saved = toSavedGame(game.table, deck, 'builder', undefined, undefined, game.log);
    const savedJson = JSON.stringify({ ...saved, log: [oldEarth] });
    const history = JSON.parse(toSavedHistory(game, deck));
    history.redo[0].entry = oldNimbus;

    const restored = fromSavedGame(savedJson, deck, JSON.stringify(history))!;
    expect(restored.log).toHaveLength(1);
    expect(logEntryText(restored.log[0])).toBe(`Spent 1 counter at ${EARTH}, and drew 2 cards`);
    expect(entryCharges(restored.log, 0)[0]).toMatchObject({ cost: 1, card: `${EARTH}: draw 2` });
    expect(segmentCounters(restored.log)).toEqual({ cards: 0, draws: 1 });
    expect(abilityUsable(restored.log, turn, { kind: 'missionSpend', mission: EARTH }, ONCE_EACH_TURN)).toBe(false);
    expect(restored.redo).toHaveLength(1);
    expect(logEntryText(restored.redo[0].entry)).toBe(
      `Spent 3 counters at ${NIMBUS}, and downloaded Korrd Obsolete Consul into its away team`,
    );
    expect(missionSpendLabelOf(restored.redo[0].entry)).toBe(`${NIMBUS}: Korrd Obsolete Consul`);
  });
});

const missionSpendLabelOf = (entry: GameState['log'][number]) => (entry.kind === 'missionSpend' ? missionSpendLabel(entry) : '');
