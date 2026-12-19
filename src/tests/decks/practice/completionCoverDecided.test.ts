// Issue #2284 (C4 of #2094): the cover cards of the decide list whose own part is modelled. Dukat Liberator and
// Protector, Ro Laren Maquis Sympathizer, Toreth Cautious Commander and Seska Complicated Loyalties act only on an
// opponent, and Revok Eager Ally's effect acts only on an opponent's dilemma pile, which no bot step removes from: none
// of them has a row.
//
// "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement (these requirements are
// always in bold), …" (Rulebook v4, Glossary › skills, p. 19)
//
// Each card of the issue is a real row of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { completionReadsCover, pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const KES = 'Kes Experienced Ocampa';
const REESE = 'Paxton Reese Stellar Cartographer';
const RAYVA = 'Rayva Bureaucratic Ally';

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, skills: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills, affiliation: 'Federation', species: 'Human', ...extra });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const mission = (id: string, skills: string, extra: Record<string, unknown> = {}) =>
  card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills, ...extra });

function soloTable(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
// An attempt at slot 0 by its away team, then the completion.
const completed = (m: CardInstance, team: CardInstance[], extra: Partial<TableState> = {}): GameState =>
  run(
    initialGameState(soloTable([{ mission: m, awayTeam: team }], extra)),
    { type: 'startAttempt', missionIndex: 0, personnel: team.length, subtract: 0 },
    { type: 'setMissionCompleted', missionIndex: 0, completed: true },
  );
const lastCompletion = (game: GameState) =>
  game.log.filter((e): e is Extract<RecordEntry, { kind: 'missionCompleted' }> => e.kind === 'missionCompleted').pop()!;
const offerOf = (game: GameState, name: string): TriggerOffer | undefined => pendingTriggersOf(game).find((o) => o.name === name);
const use = (game: GameState, name: string): GameState => dispatch(game, { type: 'useTrigger', target: offerOf(game, name)!.target });
const users = (game: GameState) => lastCompletion(game).usedSkills?.map((u) => u.id);

describe('the cards of the decide list (#2284)', () => {
  it('model only the own part of Kes, Paxton Reese and Rayva, each on the cover', () => {
    for (const name of [KES, REESE, RAYVA]) {
      expect(
        triggerRowsOf(name)
          .filter((r) => r.event.kind === 'missionCompleted')
          .map((r) => r.event.cover),
      ).toEqual(['user']);
    }
    for (const name of [
      'Dukat Liberator and Protector',
      'Ro Laren Maquis Sympathizer',
      'Toreth Cautious Commander',
      'Revok Eager Ally',
      'Seska Complicated Loyalties',
    ]) {
      expect(triggerRowsOf(name)).toEqual([]);
    }
  });
});

describe(`${KES} (#2284)`, () => {
  // "When this personnel uses a skill to complete a [DQ] mission, each player may download a personnel with that
  // skill." She has Medical; the draw deck has a Medical personnel, a Science one and a Medical event.
  const deck = () => [person('sci', 'Science'), card('ev', 'event', { skills: 'Medical' }), person('doc', 'Medical')];

  it('downloads a personnel with the skill she used, when she is a user at a [DQ] mission', () => {
    const game = completed(mission('rock', 'Medical', { quadrant: 'd' }), [real('kes', KES)], { drawDeck: deck() });
    expect(completionReadsCover(game.table, 0)).toBe(true);
    expect(lastCompletion(game).usedSkills).toEqual([{ id: 'kes', skills: ['Medical'] }]);
    expect(offerOf(game, KES)!.row.may).toBe(true);
    const used = use(game, KES);
    // Science is a skill of hers she did not use; the event is no personnel.
    expect(dispatch(used, { type: 'effectStep', ids: ['sci'] })).toBe(used);
    expect(dispatch(used, { type: 'effectStep', ids: ['ev'] })).toBe(used);
    const taken = dispatch(used, { type: 'effectStep', ids: ['doc'] });
    expect(taken.table.hand.map((c) => c.id)).toEqual(['doc']);
  });

  it('is offered nothing at a mission of another quadrant, or when she used no skill', () => {
    expect(
      offerOf(completed(mission('rock', 'Medical', { quadrant: 'a' }), [real('kes', KES)], { drawDeck: deck() }), KES),
    ).toBeUndefined();
    const notUser = completed(mission('rock', 'Medical', { quadrant: 'd' }), [person('ann', 'Medical'), real('kes', KES)], {
      drawDeck: deck(),
    });
    expect(users(notUser)).toEqual(['ann']);
    expect(offerOf(notUser, KES)).toBeUndefined();
  });
});

describe(`${REESE} (#2284)`, () => {
  // "When this personnel uses a skill to complete a [GQ] mission, each player may download a personnel and place him or
  // her in his or her owner's discard pile." He has Astrometrics.
  const deck = () => [card('ev', 'event'), person('pal', 'Honor')];

  it('downloads a personnel to the discard pile, when he is a user at a [GQ] mission', () => {
    const game = completed(mission('rock', 'Astrometrics', { quadrant: 'g' }), [real('pax', REESE)], { drawDeck: deck() });
    expect(users(game)).toEqual(['pax']);
    expect(offerOf(game, REESE)!.row.may).toBe(true);
    const used = use(game, REESE);
    expect(dispatch(used, { type: 'effectStep', ids: ['ev'] })).toBe(used);
    const placed = dispatch(used, { type: 'effectStep', ids: ['pal'] });
    expect(placed.table.discard.map((c) => c.id)).toEqual(['pal']);
    expect(placed.table.hand).toEqual([]);
    expect(logEntryText(placed.log[placed.log.length - 1])).toContain('in the discard pile');
  });

  it('is offered nothing at a mission of another quadrant, or when he used no skill', () => {
    expect(
      offerOf(completed(mission('rock', 'Astrometrics', { quadrant: 'a' }), [real('pax', REESE)], { drawDeck: deck() }), REESE),
    ).toBeUndefined();
    const notUser = completed(mission('rock', 'Astrometrics', { quadrant: 'g' }), [person('ann', 'Astrometrics'), real('pax', REESE)], {
      drawDeck: deck(),
    });
    expect(offerOf(notUser, REESE)).toBeUndefined();
  });
});

describe(`${RAYVA} (#2284)`, () => {
  // "When this personnel uses a skill to complete a mission, each player removes the top two cards of his or her dilemma
  // pile from the game. You may do this only once each mission attempt." She has Diplomacy.
  const pile = () => [card('d1', 'dilemma'), card('d2', 'dilemma'), card('d3', 'dilemma')].map((c) => ({ ...c, face: 'down' as const }));

  it('removes the top two cards of the dilemma pile from the game, mandatory, when she is a user', () => {
    const game = completed(mission('rock', 'Diplomacy'), [real('ray', RAYVA)], { dilemmaPile: pile() });
    expect(users(game)).toEqual(['ray']);
    expect(offerOf(game, RAYVA)!.row.may).toBe(false);
    const used = use(game, RAYVA);
    expect(used.table.dilemmaPile.map((c) => c.id)).toEqual(['d3']);
    expect(used.table.discard.map((c) => [c.id, c.removedFromGame])).toEqual([
      ['d1', true],
      ['d2', true],
    ]);
    expect(logEntryText(used.log[used.log.length - 1])).toContain('d1 and d2, the top of the dilemma pile, from the game');
  });

  it("leaves the bot's dilemma pile in a bot game", () => {
    const game = completed(mission('rock', 'Diplomacy'), [real('ray', RAYVA)], { dilemmaPile: pile(), opponent: 'bot' });
    const used = use(game, RAYVA);
    expect(used.table.dilemmaPile.map((c) => c.id)).toEqual(['d1', 'd2', 'd3']);
    expect(logEntryText(used.log[used.log.length - 1])).toContain('removed no dilemma from the game');
  });

  it('is offered nothing when she used no skill', () => {
    const notUser = completed(mission('rock', 'Diplomacy'), [person('ann', 'Diplomacy'), real('ray', RAYVA)], { dilemmaPile: pile() });
    expect(offerOf(notUser, RAYVA)).toBeUndefined();
  });
});
