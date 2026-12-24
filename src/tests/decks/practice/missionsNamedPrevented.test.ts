// Issue #2862 (17b-2 of #2802): missions whose dilemmas are named, not prevented, and chosen by the bot. Each mission
// is its real row of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, unpreventableBy, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const MARAYNA = "Marayna's Nebula Inversion Mystery";
const IOTA = 'Iota Geminorum IV Relocate Polygeminus Grex';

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
const person = (id: string): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Physics', affiliation: 'Federation', species: 'Human' });
const real = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up', ...extra };
};
const mission = (id: string) => card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills: 'Physics' });
const dilemma = (id: string, title: string) =>
  card(id, 'dilemma', { name: title.toLowerCase(), originalName: title, cost: '2', dilemmatype: 'p' });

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
const offerOf = (game: GameState, name: string): TriggerOffer | undefined => pendingTriggersOf(game).find((o) => o.name === name);

// A bot game attempting the invented mission of slot 0 with an away team of two, `other` in slot 1, the stack of
// `titles` in place, its top card flipped, and `third`, if any, in slot 2.
function revealed(other: CardInstance, titles: string[], otherSlot: Partial<MissionSlot> = {}, third?: CardInstance): GameState {
  const team = [person('p1'), person('p2')];
  const stack = titles.map((t, i) => ({ ...dilemma(`d${i + 1}`, t), face: 'down' as const }));
  const table = soloTable([{ mission: mission('m0'), awayTeam: team }, { mission: other, ...otherSlot }, { mission: third ?? null }], {
    opponent: 'bot',
    dilemmaStack: stack,
    attempt: {
      missionIndex: 0,
      personnel: team.length,
      subtract: 0,
      draw: 9,
      spend: 9,
      phase: 'face',
      drawn: 0,
      botDraw: 9,
      botSpend: 9,
      botStack: stack.map((c) => c.id),
      botRevealed: [],
    },
  });
  const game = initialGameState(table);
  return gameReducer(game, withShuffleOrders(game.table, { type: 'flip', id: stack[0].id }));
}

describe("Marayna's Nebula Inversion Mystery (#2862)", () => {
  // "When you complete this mission, name a dilemma. When you personnel face that dilemma, you may prevent and overcome
  // it."
  it('names a dilemma on the mission card when the player completes it', () => {
    const team = [person('p1')];
    const game = run(
      initialGameState(soloTable([{ mission: real('marayna', MARAYNA), awayTeam: team }])),
      { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 },
      { type: 'setMissionCompleted', missionIndex: 0, completed: true },
    );
    const offer = offerOf(game, MARAYNA)!;
    expect(offer.row.may).toBe(false);
    const taken = dispatch(game, { type: 'useTrigger', target: offer.target });
    const done = dispatch(taken, { type: 'effectStep', name: 'Racial Tension' });
    expect(done.table.missions[0].mission?.named).toBe('Racial Tension');
  });

  it('offers a "may" prevent of the named dilemma while it is complete, and of no other', () => {
    const named = real('marayna', MARAYNA, { named: 'Racial Tension' });
    const offer = offerOf(revealed(named, ['Racial Tension'], { completed: true }), MARAYNA);
    expect(offer?.row.may).toBe(true);
    expect(offerOf(revealed(named, ['Environmental Contaminants'], { completed: true }), MARAYNA)).toBeUndefined();
    // Not while the mission is not complete, nor when it named nothing.
    expect(offerOf(revealed(named, ['Racial Tension']), MARAYNA)).toBeUndefined();
    expect(offerOf(revealed(real('marayna', MARAYNA), ['Racial Tension'], { completed: true }), MARAYNA)).toBeUndefined();
  });

  it('the use prevents and overcomes the dilemma', () => {
    const game = revealed(real('marayna', MARAYNA, { named: 'Racial Tension' }), ['Racial Tension'], { completed: true });
    const used = dispatch(game, { type: 'useTrigger', target: offerOf(game, MARAYNA)!.target });
    expect(used.table.attempt?.revealSnapshot?.preventedBy).toBe(MARAYNA);
  });
});

describe('Iota Geminorum IV Relocate Polygeminus Grex (#2862)', () => {
  // "{Infestation} cannot be prevented."
  const marayna = (named: string) => real('marayna', MARAYNA, { named });
  const iota = () => real('iota', IOTA);

  it('takes away every prevent offer of an Infestation, revealed at another mission', () => {
    expect(offerOf(revealed(marayna('Infestation'), ['Infestation'], { completed: true }), MARAYNA)).toBeDefined();
    const game = revealed(marayna('Infestation'), ['Infestation'], { completed: true }, iota());
    expect(offerOf(game, MARAYNA)).toBeUndefined();
    expect(pendingTriggersOf(game).filter((o) => o.row.event.kind === 'dilemmaRevealed')).toEqual([]);
  });

  it('leaves the prevent of any other dilemma', () => {
    expect(offerOf(revealed(marayna('Racial Tension'), ['Racial Tension'], { completed: true }, iota()), MARAYNA)).toBeDefined();
  });

  it('names the mission for a revealed Infestation and for an action of it, and nothing for an action of the player', () => {
    const view = tableViewOf(revealed(iota(), ['Infestation']).table);
    const dilemma = { id: 'd1', name: 'Infestation' };
    expect(unpreventableBy(view, { kind: 'dilemmaRevealed', dilemma, dilemmaType: 'p', picks: [] })).toBe('Iota Geminorum IV');
    const aboutTo = { kind: 'aboutTo' as const, op: 'stop' as const, cards: [], dilemma, missionIndex: 0, action: 0 };
    expect(unpreventableBy(view, { ...aboutTo, byDilemma: true })).toBe('Iota Geminorum IV');
    expect(unpreventableBy(view, { ...aboutTo, byDilemma: false })).toBeUndefined();
    expect(
      unpreventableBy(view, { kind: 'dilemmaRevealed', dilemma: { name: 'Racial Tension' }, dilemmaType: 'p', picks: [] }),
    ).toBeUndefined();
  });
});
