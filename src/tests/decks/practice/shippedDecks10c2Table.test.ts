// Issue #2975 (10c-2 of #2844): the clauses of the shipped decks that a completion, a start of a turn or a cost sets
// off. Rom Younger Brother's is in `shippedDecks10c2.test.ts`. The real cards beside invented ones.
//
// Umat'Adan Eager Fifth: "While this personnel is facing a dilemma, return your non-Alpha Jem'Hadar present to its
// owner's hand to make this personnel attributes +2 until the end of that dilemma."
//
// Artim, Anij and Sojef: "At the start of your turn, if this personnel is not on Ba'ku Planet, remove him [her] from the
// game."
//
// Seska Cardassian Agent: "When this personnel uses a skill, your [Fed] Leadership personnel and your [Fed] Officer
// personnel are attributes -1 until the end of the turn."
import { act, renderHook } from '@testing-library/react';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  findInstanceAnywhere,
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { attributeOf } from '../../../lib/modifiers';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ADAN = "Umat'Adan Eager Fifth";
const JEM = "Odera'Klen";
const JEM_TWO = "Rak'tazan";
const SESKA = 'Seska Cardassian Agent';
const ARTIM = 'Artim Inspirational Child';
const ANIJ = 'Anij Guiding Light';
const SOJEF = 'Sojef Pacifistic Luddite';

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]) => actions.reduce(send, game);
const offered = (game: GameState) => pendingTriggersOf(game).map((o) => o.name);
const take = (game: GameState, name: string) =>
  send(game, { type: 'useTrigger', target: pendingTriggersOf(game).find((o) => o.name === name)!.target });
const attributes = (game: GameState, id: string) =>
  (['integrity', 'cunning', 'strength'] as const).map((a) =>
    attributeOf(tableReadOf(game.table).view, modifierCardOf(findInstanceAnywhere(game.table, id)!.instance), a),
  );
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;

it.each([ADAN, ARTIM, ANIJ, SOJEF, SESKA])('%s quotes its game text', (title) => {
  for (const ability of cardDefinitionOf(title)!.abilities) expect(gametextOf(title)).toContain(ability.clause.toLowerCase());
});

describe("Umat'Adan Eager Fifth (#2975)", () => {
  const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
  // `?fixture=bot-drills`: Bynars' Password revealed at Bilana System, a space mission, with `crew` in the crew.
  const deal = (...crew: string[]): GameState =>
    initialGameState(dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(...crew) }).table);
  const crewOf = (s: GameState) => {
    const { missionIndex, shipId } = s.table.attempt!;
    return s.table.missions[missionIndex].ships.find((ship) => ship.id === shipId)!.crew!;
  };
  const idOf = (s: GameState, name: string) => crewOf(s).find((c) => c.card!.originalName === name)!.id;
  const offerOf = (s: GameState) => facingDilemmaOffersOf(s).find((o) => o.name.startsWith(ADAN));
  const use = (s: GameState, id: string): GameState => {
    const adan = idOf(s, ADAN);
    return send(s, { type: 'useAttemptAbility', id: adan, index: 0, targetId: adan, ids: [id] });
  };
  const resolve = (s: GameState): GameState => {
    const r = botResolveOf(s.table);
    if (!r.resolvable) throw new Error('not resolvable');
    return send(s, {
      type: 'resolveDilemma',
      dilemmaId: s.table.dilemmaStack[0].id,
      dilemma: "Bynars' Password",
      changes: r.changes,
      notes: r.notes,
      ...(r.move ? { move: r.move } : {}),
    });
  };

  it("is offered while he faces a dilemma with a non-Alpha Jem'Hadar present", () => {
    expect(offerOf(deal(ADAN, JEM))).toBeDefined();
    // He is an Alpha Jem'Hadar himself, and the rest of the crew are no Jem'Hadar.
    expect(offerOf(deal(ADAN))).toBeUndefined();
  });

  it("is not offered for a stopped Jem'Hadar, or one who is not present", () => {
    const s = deal(ADAN, JEM);
    const jem = idOf(s, JEM);
    expect(offerOf({ ...s, table: tableReducer(s.table, { type: 'setStopped', ids: [jem], stopped: true }) })).toBeUndefined();
    const away = tableReducer(s.table, { type: 'move', id: jem, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } });
    expect(offerOf({ ...s, table: away })).toBeUndefined();
  });

  it("returns the Jem'Hadar to the hand, and he is attributes +2 for each use until the end of the dilemma", () => {
    const s = deal(ADAN, JEM, JEM_TWO);
    const [adan, jem, two] = [ADAN, JEM, JEM_TWO].map((n) => idOf(s, n));
    const before = attributes(s, adan);
    const once = use(s, jem);
    expect(once.table.hand.map((c) => c.id)).toContain(jem);
    expect(crewOf(once).map((c) => c.id)).not.toContain(jem);
    expect(attributes(once, adan)).toEqual(before.map((n) => n! + 2));
    expect(logEntryText(once.log.at(-1)!)).toContain(`returned ${JEM} to hand`);
    const twice = use(once, two);
    expect(attributes(twice, adan)).toEqual(before.map((n) => n! + 4));
    expect(offerOf(twice)).toBeUndefined();
    expect(attributes(resolve(twice), adan)).toEqual(before);
  });

  it('takes no payment but one that qualifies', () => {
    const s = deal(ADAN, JEM);
    expect(use(s, idOf(s, ADAN))).toBe(s);
    const other = crewOf(s).find((c) => ![ADAN, JEM].includes(c.card!.originalName!))!;
    expect(use(s, other.id)).toBe(s);
  });

  it("its button asks for the Jem'Hadar, and the pick pays the use", () => {
    let game = deal(ADAN, JEM, JEM_TWO);
    const jem = idOf(game, JEM);
    const dispatch = jest.fn((action: GameAction) => {
      game = gameReducer(game, action);
    });
    const { result } = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
    act(() => result.current.takeStripAbility(result.current.abilityOffers.find((o) => o.name.startsWith(ADAN))!));
    expect(dispatch).not.toHaveBeenCalled();
    const step = result.current.abilityCostStep;
    if (step?.step !== 'orderCost') throw new Error('no cost pick');
    expect(step.cards.map((c) => c.card!.originalName)).toEqual([JEM, JEM_TWO]);
    act(() => step.onPay([jem]));
    expect(game.table.hand.map((c) => c.id)).toContain(jem);
  });
});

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
    affiliation: 'Federation',
    species: 'Human',
    skills: 'Law',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const planet = (id: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'mission', missiontype: 'p', mission: 'p', quadrant: 'a', points: '30', skills: 'Law', affiliation: '', ...row });
const table = (slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  segment: 'orders',
  drawDeck: Array.from({ length: 12 }, (_, i) => card(`d${i}`, { type: 'event' }, { face: 'down' })),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i < 3 ? planet(`m${i}`) : null,
    ships: [],
    awayTeam: [],
    underMission: [],
    ...slots[i],
  })),
  ...extra,
});

describe.each([ARTIM, ANIJ, SOJEF])("%s, not on Ba'ku Planet at the start of the turn (#2975)", (title) => {
  const BAKU = real('baku', "Ba'ku Planet Collect Metaphasic Particles");
  const nextTurn = (slots: Partial<MissionSlot>[]) => send(initialGameState(table(slots, { turn: 1 })), { type: 'nextTurn' });

  it('must be removed from the game', () => {
    const game = nextTurn([{ mission: BAKU }, { awayTeam: [real('him', title), person('ann')] }]);
    const offer = pendingTriggersOf(game).find((o) => o.name === title)!;
    expect(offer.row.may).toBe(false);
    const used = take(game, title);
    expect(used.table.discard.filter((c) => c.removedFromGame).map((c) => c.id)).toEqual(['him']);
    expect(used.table.missions[1].awayTeam.map((c) => c.id)).toEqual(['ann']);
    expect(offered(used)).not.toContain(title);
  });

  it("aboard a ship at Ba'ku Planet is not on the planet", () => {
    const ship = { ...card('ship', { type: 'ship', affiliation: 'Federation', range: '8' }), crew: [real('him', title)] };
    expect(offered(nextTurn([{ mission: BAKU, ships: [ship] }]))).toContain(title);
  });

  it('stays in its away team, and in the hand', () => {
    expect(offered(nextTurn([{ mission: BAKU, awayTeam: [real('him', title)] }]))).not.toContain(title);
    const inHand = initialGameState(table([], { turn: 1, hand: [real('him', title)] }));
    expect(offered(send(inHand, { type: 'nextTurn' }))).not.toContain(title);
  });
});

describe('Seska Cardassian Agent (#2975)', () => {
  const team = (skills: string) =>
    run(
      initialGameState(
        table([
          {
            mission: planet('goal', { skills }),
            awayTeam: [
              real('her', SESKA),
              person('leader', { skills: 'Leadership' }),
              person('both', { skills: 'Leadership Officer' }),
              person('law'),
              person('klingon', { affiliation: 'Klingon', skills: 'Officer' }),
            ],
          },
          { awayTeam: [person('far', { skills: 'Officer' })] },
        ]),
      ),
      { type: 'startAttempt', missionIndex: 0, personnel: 5, subtract: 0 },
      { type: 'setMissionCompleted', missionIndex: 0, completed: true },
    );

  it('makes each [Fed] Leadership or Officer personnel attributes -1 until the end of the turn, wherever they are', () => {
    const game = team('Programming');
    expect(pendingTriggersOf(game).find((o) => o.name === SESKA)!.row.may).toBe(false);
    const used = take(game, SESKA);
    const minus = [4, 4, 4];
    const same = [5, 5, 5];
    expect(['leader', 'both', 'far', 'law', 'klingon'].map((id) => attributes(used, id))).toEqual([minus, minus, minus, same, same]);
    // Her own skills hold neither.
    expect(attributes(used, 'her')).toEqual(attributes(game, 'her'));
    expect(attributes(send(used, { type: 'nextTurn' }), 'leader')).toEqual(same);
  });

  it('is not offered when another personnel uses the skill', () => {
    expect(offered(team('Law'))).not.toContain(SESKA);
  });
});
