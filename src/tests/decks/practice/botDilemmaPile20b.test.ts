// Issue #2841 (batch 20b of #2779): six clauses on the bot's dilemma pile and stack, each with a small general extension
// of the effect steps. On the solo table the dilemma pile and the dilemma stack are the bot's, "an opponent's" (#2242).
// The card under test is its real row of the card data; every other card is invented.
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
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
import { cardDefinitionOf } from '../../../lib/cards';
import { attemptingCards, tableReducer } from '../../../app/decks/practice/tableReducer';
import { triggerWindowOf } from '../../../app/decks/practice/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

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
const person = (id: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, 'personnel', {
    integrity: '5',
    cunning: '5',
    strength: '5',
    skills: 'Honor',
    affiliation: 'Non-Aligned',
    species: 'Human',
    ...extra,
  });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const dilemma = (id: string, cost = '1'): CardInstance => ({ ...card(id, 'dilemma', { cost, dilemmatype: 'Dual' }), face: 'down' });
const PILE = () => ['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => dilemma(id));
const tableOf = (slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  opponent: 'bot',
  dilemmaPile: PILE(),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  ...extra,
});
const mission = (i: number, extra: Record<string, unknown> = {}) => card(`m${i}`, 'mission', { missiontype: 'P', points: '30', ...extra });

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const quotes = (title: string, clause: string) => cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause);
const panelOf = (game: GameState) =>
  renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  ).result.current;

describe('Worf Principled Warrior (#2841): the count of the personnel you command that pass a test, with a limit', () => {
  const NAME = 'Worf Principled Warrior';
  const CLAUSE =
    "When you play this personnel, examine a number of cards from the top of an opponent's dilemma pile equal to the number of [NA] Honor personnel you command (limit three). Then replace them in the same order.";
  const AWAY_TEAM = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;
  const played = (awayTeam: CardInstance[], extra: Partial<TableState> = {}) =>
    send(initialGameState(tableOf([{ mission: mission(0), awayTeam }], { segment: 'playAndDraw', hand: [real('worf', NAME)], ...extra })), {
      type: 'move',
      id: 'worf',
      to: AWAY_TEAM,
    });

  it('quotes its clause', () => {
    expect(quotes(NAME, CLAUSE)).toBe(true);
  });

  it('examines one card for each unstopped [NA] Honor personnel, and leaves the pile as it was', () => {
    const game = played([
      person('na1'),
      person('na2'),
      person('fed', { affiliation: 'Federation' }),
      person('noHonor', { skills: 'Science' }),
      { ...person('stopped'), stopped: true },
    ]);
    expect(pendingPlayEffectOf(game)?.stage.lead).toMatchObject({ kind: 'examine', of: { kind: 'dilemmaPileTop' } });
    expect(panelOf(game).playedStep).toMatchObject({ step: 'examineDilemmas', pileTop: true });
    expect(ids((panelOf(game).playedStep as { cards: CardInstance[] }).cards)).toEqual(['p1', 'p2']);
    const ran = send(game, { type: 'effectStep' });
    expect(pendingPlayEffectOf(ran)).toBeNull();
    expect(ids(ran.table.dilemmaPile)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
  });

  it('examines three at most', () => {
    const game = played(['a', 'b', 'c', 'd', 'e'].map((id) => person(id)));
    expect(ids((panelOf(game).playedStep as { cards: CardInstance[] }).cards)).toEqual(['p1', 'p2', 'p3']);
  });

  it('has no effect in a game that is not against the bot', () => {
    expect(pendingPlayEffectOf(played([person('na1')], { opponent: undefined }))).toBeNull();
  });
});

describe('Leeta Union Member (#2841): a place beneath a picked mission worth a least number of points', () => {
  const NAME = 'Leeta Union Member';
  const CLAUSE =
    "When this personnel is randomly selected by a dilemma, you may take the top card of the opponent on your left's dilemma pile and place it face up beneath your mission that is worth 40 or more points.";
  const rowNamed = (name: string) => ({ ...cardData.find((r) => r.originalName === name)!, count: 1 });
  // A Pattern of Lies revealed at Bilana System (slot 2) to a crew of Leeta, Winn Adami and Dohlem; the fixture's other
  // crew goes to the away team of slot 0. The kept roll is `picks`, by title; `worth40` gives those slots 40 points.
  const deal = (picks: string[], worth40: number[] = [1], bot = true): GameState => {
    const crew = [NAME, 'Winn Adami Religious Opportunist', 'Dohlem'];
    const s = dealRevealFixtureWithDeck({ title: 'A Pattern of Lies', collectorsInfo: '10C001' }, true, { crew: crew.map(rowNamed) });
    const crewOf = (t: TableState) => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
    let table = crewOf(s.table)
      .filter((c) => !crew.includes(c.card?.originalName ?? ''))
      .reduce(
        (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
        s.table,
      );
    const picked = picks.map((n) => crewOf(table).find((c) => c.card?.originalName === n)!.id);
    table = {
      ...table,
      ...(bot ? {} : { opponent: undefined }),
      attempt: { ...table.attempt!, revealSnapshot: { ...table.attempt!.revealSnapshot!, picks: [picked] } },
      missions: table.missions.map((m, i) =>
        worth40.includes(i) && m.mission ? { ...m, mission: { ...m.mission, card: { ...m.mission.card!, points: '40' } } } : m,
      ),
    };
    const flip = {
      kind: 'flip',
      cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
      turn: table.turn,
      segment: table.segment,
    };
    return { ...initialGameState(table), log: [flip as never] };
  };
  const offerOf = (s: GameState) => triggerWindowOf(s)?.offers.find((o) => o.name === NAME);

  it('quotes its clause', () => {
    expect(quotes(NAME, CLAUSE)).toBe(true);
  });

  it('is offered when the roll takes her, not when it takes others only', () => {
    expect(offerOf(deal([NAME]))).toBeDefined();
    expect(offerOf(deal(['Dohlem']))).toBeUndefined();
  });

  it('places the top card of the pile face up beneath a mission worth 40 or more, never one worth less', () => {
    const s = deal([NAME], [1, 3]);
    const used = send(s, { type: 'useTrigger', target: offerOf(s)!.target });
    const top = used.table.dilemmaPile[0].id;
    expect(send(used, { type: 'effectStep', missionIndex: 0 } as GameAction).table).toBe(used.table);
    const placed = send(used, { type: 'effectStep', missionIndex: 3 } as GameAction);
    expect(ids(placed.table.missions[3].underMission)).toContain(top);
    expect(placed.table.missions[3].underMission.find((c) => c.id === top)?.face).toBe('up');
    expect(ids(placed.table.dilemmaPile)).not.toContain(top);
  });

  it('places nothing with no mission worth 40 or more', () => {
    const s = deal([NAME], []);
    const used = send(s, { type: 'useTrigger', target: offerOf(s)!.target });
    const ran = send(used, { type: 'effectStep' } as GameAction);
    expect(ran.table.dilemmaPile).toEqual(used.table.dilemmaPile);
    expect(ran.table.missions.map((m) => m.underMission)).toEqual(used.table.missions.map((m) => m.underMission));
  });
});
