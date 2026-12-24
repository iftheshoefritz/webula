// Issue #2956 (8a-1 of #2767): responses to a play and to a skill gained. The real cards beside invented ones.
// - The Viceroy Shinzon's Protector: "When you play {Shinzon} or another Reman at this mission, you may examine the top
//   card of your deck, then place it on the top or bottom of your deck."
// - Keevan Conniving Liar: "When you play a Jem'Hadar at this mission, you may choose to have each player draw a card."
// - Noonien Soong Often-Wrong: "When you play an Android, you may discard a card from hand to download an Android."
// - Parek Privileged Legate: "When this personnel gains a skill, he may gain any one skill of your choice until the end
//   of this turn. You may do this only once each turn."
import { skillsNowOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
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

const VICEROY = "The Viceroy Shinzon's Protector";
const KEEVAN = 'Keevan Conniving Liar';
const SOONG = 'Noonien Soong Often-Wrong';
const PAREK = 'Parek Privileged Legate';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    name: id,
    originalName: id,
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, row: Record<string, unknown> = {}) =>
  card(id, {
    type: 'personnel',
    affiliation: 'Romulan',
    species: 'Romulan',
    skills: 'Law',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const deckCard = (id: string, row: Record<string, unknown> = {}) => card(id, { type: 'event', ...row }, { face: 'down' });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const planet = (id: string) => card(id, { type: 'mission', missiontype: 'p', mission: 'p', quadrant: 'a', points: '30', skills: 'Law' });

function table(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'playAndDraw',
    drawDeck: Array.from({ length: 6 }, (_, i) => deckCard(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i < 3 ? planet(`m${i}`) : null,
      ships: [],
      awayTeam: [],
      underMission: [],
      ...slots[i],
    })),
    ...extra,
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offered = (game: GameState) => pendingTriggersOf(game).map((o) => o.name);
const offerOf = (game: GameState, name: string) => pendingTriggersOf(game).find((o) => o.name === name);
const take = (game: GameState, name: string, ids?: string[]) =>
  send(game, { type: 'useTrigger', target: offerOf(game, name)!.target, ...(ids ? { ids } : {}) });
const playAt = (game: GameState, id: string, missionIndex: number) =>
  send(game, { type: 'move', id, to: { zone: 'missionPile', missionIndex, pile: 'awayTeam' } });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe("The Viceroy Shinzon's Protector (#2956)", () => {
  const reman = (id: string) => person(id, { species: 'Reman' });
  const start = (...hand: CardInstance[]) => initialGameState(table([{}, { awayTeam: [real('vic', VICEROY)] }], { hand }));

  it('is offered for a Reman or {Shinzon} played at his mission, not elsewhere or another species', () => {
    // A Human: "{Shinzon}" is the title, not a Reman.
    const shinzon = real('shinzon', 'Shinzon Romulan Praetor');
    const game = start(reman('r'), person('rom'), shinzon);
    expect(offered(playAt(game, 'r', 1))).toEqual([VICEROY]);
    expect(offered(playAt(game, 'shinzon', 1))).toEqual([VICEROY]);
    expect(offered(playAt(game, 'r', 0))).toEqual([]);
    expect(offered(playAt(game, 'rom', 1))).toEqual([]);
    expect(offerOf(playAt(game, 'r', 1), VICEROY)!.row.may).toBe(true);
  });

  it('examines the top card of the deck and places it on the bottom', () => {
    const game = playAt(start(reman('r')), 'r', 1);
    const taken = take(game, VICEROY);
    const placed = send(taken, { type: 'effectStep', take: [], top: [], bottom: ['d1'] });
    expect(ids(placed.table.drawDeck)).toEqual(['d2', 'd3', 'd4', 'd5', 'd6', 'd1']);
  });
});

describe('Keevan Conniving Liar (#2956)', () => {
  const jem = (id: string) => person(id, { affiliation: 'Dominion', species: "Jem'Hadar" });
  const start = (...hand: CardInstance[]) => initialGameState(table([{}, { awayTeam: [real('kv', KEEVAN)] }], { hand }));

  it("draws a card for a Jem'Hadar played at his mission", () => {
    const game = start(jem('j'), jem('j2'), person('vorta', { species: 'Vorta' }));
    const played = playAt(game, 'j', 1);
    expect(offered(played)).toEqual([KEEVAN]);
    expect(offered(playAt(game, 'j', 2))).toEqual([]);
    expect(offered(playAt(game, 'vorta', 1))).toEqual([]);
    const drew = take(played, KEEVAN);
    expect(ids(drew.table.hand)).toContain('d1');
  });
});

describe('Noonien Soong Often-Wrong (#2956)', () => {
  const android = (id: string, extra: Partial<CardInstance> = {}) =>
    card(id, { type: 'personnel', affiliation: 'Non-Aligned', species: 'Android', cost: '3' }, extra);
  const start = (...hand: CardInstance[]) =>
    initialGameState(
      table([{}, { awayTeam: [real('ns', SOONG)] }], {
        hand,
        drawDeck: [deckCard('d1'), android('deckDroid', { face: 'down' }), deckCard('d2'), deckCard('d3')],
      }),
    );

  it('is offered for an Android play anywhere, not for another species', () => {
    const game = start(android('a'), person('h', { species: 'Human' }), deckCard('spare', { type: 'event' }));
    expect(offered(playAt(game, 'a', 2))).toEqual([SOONG]);
    expect(offered(playAt(game, 'h', 1))).toEqual([]);
  });

  it('discards a card from hand to download an Android', () => {
    const spare = { ...deckCard('spare'), face: 'up' as const };
    const game = playAt(start(android('a'), spare), 'a', 1);
    const taken = take(game, SOONG, ['spare']);
    expect(ids(taken.table.discard)).toEqual(['spare']);
    // A card that is no Android is refused.
    expect(gameReducer(taken, { type: 'effectStep', ids: ['d2'] })).toBe(taken);
    const downloaded = send(taken, { type: 'effectStep', ids: ['deckDroid'] });
    expect(ids(downloaded.table.hand)).toEqual(['deckDroid']);
  });
});

describe('Parek Privileged Legate (#2956)', () => {
  // An attempt ability's gain of a skill, its target by name, as its record names it (#2331).
  const gained = (game: GameState, target: string, skill: string): GameState => ({
    ...game,
    log: [...game.log, { turn: 1, kind: 'attemptAbilityUsed', id: 'x', card: 'Gainer', target, skill } as unknown as RecordEntry],
  });
  const start = () => initialGameState(table([{ awayTeam: [real('pk', PAREK), person('other')] }]));

  it('is offered when he gains a skill, not when another personnel does', () => {
    expect(offered(gained(start(), PAREK, 'Law'))).toEqual([PAREK]);
    expect(offered(gained(start(), 'other', 'Law'))).toEqual([]);
  });

  it('gains a skill of the player for the turn, once each turn, though his own gain is a skill gained', () => {
    const game = gained(start(), PAREK, 'Law');
    const taken = take(game, PAREK);
    expect(send(taken, { type: 'effectStep', skill: 'Not a skill' })).toBe(taken);
    const done = send(taken, { type: 'effectStep', skill: 'Navigation' });
    expect(skillsNowOf(done.table, 'pk')).toContain('Navigation');
    // His own gain is a `skillGained` event (`skillGainedEventsOf`), which the once-each-turn limit refuses.
    expect(gameEventsOf(done.log.at(-1)!, done.table).filter((e) => e.kind === 'skillGained')).toEqual([
      expect.objectContaining({ cards: [{ id: 'pk', name: PAREK }], skill: 'Navigation' }),
    ]);
    expect(offered(done)).toEqual([]);
    expect(offered(gained(done, PAREK, 'Law'))).toEqual([]);
  });

  // Torture: "Each of your Intelligence personnel gains that captive's skills until the end of your turn."
  it('is offered once for an order that gives him several skills, and one skip ends the offer', () => {
    const parek = real('pk', PAREK);
    parek.card = { ...parek.card, skills: `${parek.card.skills}, Intelligence` };
    const torture = real('tor', 'Torture');
    const captive = person('cap', { skills: 'Honor, Medical, Science' });
    const game = initialGameState(table([{ awayTeam: [parek] }], { segment: 'orders', hand: [torture], brig: [captive] }));
    const done = send(send(game, { type: 'useOrder', id: 'tor', order: 0 }), { type: 'effectStep', ids: ['cap'] });
    expect(skillsNowOf(done.table, 'pk')).toEqual(expect.arrayContaining(['Honor', 'Medical', 'Science']));
    expect(offered(done)).toEqual([PAREK]);
    expect(offered(send(done, { type: 'skipTrigger', target: offerOf(done, PAREK)!.target }))).toEqual([]);
    const taken = send(take(done, PAREK), { type: 'effectStep', skill: 'Navigation' });
    expect(skillsNowOf(taken.table, 'pk')).toContain('Navigation');
    expect(offered(taken)).toEqual([]);
  });
});
