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
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { personnelAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { costPayable, orderCardsOf } from '../../../app/decks/practice/orders';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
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

describe('Malcolm Reed Weapons Expert (#2841): a place of the revealed dilemma up to a printed cost', () => {
  const NAME = 'Malcolm Reed Weapons Expert';
  const CLAUSE =
    "Order - Place this personnel on the bottom of his owner's deck to reveal the top card of an opponent's dilemma pile. If that dilemma costs 3 or less, place it face up beneath your non-[HQ] mission.";
  const deal = (cost: string, extra: Partial<TableState> = {}) =>
    initialGameState(
      tableOf(
        [{ mission: mission(0), awayTeam: [real('reed', NAME)] }, { mission: mission(1, { missiontype: 'H' }) }, { mission: mission(2) }],
        {
          segment: 'orders',
          drawDeck: [card('d1', 'event')],
          dilemmaPile: [dilemma('p1', cost), dilemma('p2')],
          ...extra,
        },
      ),
    );
  const used = (cost: string) => send(deal(cost), { type: 'useOrder', id: 'reed', order: 0 });

  it('quotes its clause, and is an order of a bot game only', () => {
    expect(quotes(NAME, CLAUSE)).toBe(true);
    expect(orderCardsOf(deal('3').table).map((o) => o.instance.id)).toEqual(['reed']);
    expect(orderCardsOf(deal('3', { opponent: undefined }).table)).toEqual([]);
  });

  it('goes to the bottom of the deck, and a dilemma of cost 3 goes face up beneath the mission picked', () => {
    const game = used('3');
    expect(ids(game.table.drawDeck)).toEqual(['d1', 'reed']);
    const step = panelOf(game).orderStep as {
      step: string;
      revealed: CardInstance[];
      beneath: { which?: string; missions: { index: number; beneath: CardInstance[] }[] };
    };
    expect(step.step).toBe('revealDilemmas');
    expect(step.beneath.which).toBe('a dilemma that costs 3 or less');
    expect(ids(step.revealed)).toEqual(['p1']);
    // Never the headquarters mission.
    expect(step.beneath.missions.map((m) => [m.index, ids(m.beneath)])).toEqual([
      [0, ['p1']],
      [2, ['p1']],
    ]);
    const placed = send(game, { type: 'effectStep', missionIndex: 2 } as GameAction);
    expect(placed.table.missions[2].underMission).toMatchObject([{ id: 'p1', face: 'up' }]);
    expect(ids(placed.table.dilemmaPile)).toEqual(['p2']);
    expect(send(game, { type: 'effectStep', missionIndex: 1 } as GameAction).table).toBe(game.table);
  });

  it('leaves a dilemma of cost 4 on top of the pile', () => {
    const game = used('4');
    const ran = send(game, { type: 'effectStep' } as GameAction);
    expect(ids(ran.table.dilemmaPile)).toEqual(['p1', 'p2']);
    expect(ran.table.missions.every((m) => !m.underMission.length)).toBe(true);
    expect(panelOf(ran).orderStep).toBeUndefined();
  });
});

describe('Assimilated Transport (#2841): a kill of six personnel not owned aboard this ship', () => {
  const NAME = 'Assimilated Transport';
  const CLAUSE =
    "Order - Kill six personnel you command but do not own aboard this ship to place the top three dilemmas of the opponent on your left's dilemma pile beneath this mission. You may do this only if the ship is at one of your non-headquarters missions.";
  const taken = (n: number, prefix = 'b') =>
    Array.from({ length: n }, (_, i): CardInstance => ({ ...person(`${prefix}${i}`), owner: 'bot' }));
  const deal = (crew: CardInstance[], missiontype = 'S', elsewhere: CardInstance[] = []) =>
    initialGameState(
      tableOf(
        [
          { mission: mission(0), ships: [{ ...card('other', 'ship'), crew: elsewhere }] },
          { mission: mission(1, { missiontype }), ships: [{ ...real('cube', NAME), crew }] },
        ],
        { segment: 'orders' },
      ),
    );
  const orderOf = (s: GameState) => orderCardsOf(s.table).find((o) => o.instance.id === 'cube');
  const SIX = taken(6);

  it('quotes its clause, and is offered at a mission that is not a headquarters mission only', () => {
    expect(quotes(NAME, CLAUSE)).toBe(true);
    expect(orderOf(deal(SIX))).toBeDefined();
    expect(orderOf(deal(SIX, 'H'))).toBeUndefined();
  });

  it('is payable with six of them aboard it, not with five, one of the player or one aboard another ship', () => {
    const payable = (s: GameState) => costPayable(s.table, orderOf(s)!.model.cost, 'cube');
    expect(payable(deal([...SIX, person('mine')]))).toBe(true);
    expect(payable(deal([...taken(5), person('mine')], 'S', taken(1, 'x')))).toBe(false);
  });

  it('kills the six picked and places the top three dilemmas face up beneath the mission it is at', () => {
    const s = deal([...SIX, person('mine')]);
    expect(send(s, { type: 'useOrder', id: 'cube', order: 0, ids: ids(SIX).slice(0, 5) })).toBe(s);
    expect(send(s, { type: 'useOrder', id: 'cube', order: 0, ids: [...ids(SIX).slice(0, 5), 'mine'] })).toBe(s);
    const paid = send(s, { type: 'useOrder', id: 'cube', order: 0, ids: ids(SIX) });
    expect(ids(paid.table.missions[1].ships[0].crew!)).toEqual(['mine']);
    expect(panelOf(paid).orderStep).toMatchObject({ step: 'placeShip', beneath: true, picked: 1, missions: [{ index: 1 }] });
    for (const action of [{ type: 'effectStep' }, { type: 'effectStep', missionIndex: 1 }]) {
      const placed = send(paid, action as GameAction);
      expect(placed.table.missions[1].underMission.map((c) => [c.id, c.face])).toEqual([
        ['p1', 'up'],
        ['p2', 'up'],
        ['p3', 'up'],
      ]);
      expect(ids(placed.table.dilemmaPile)).toEqual(['p4', 'p5']);
    }
    expect(send(paid, { type: 'effectStep', missionIndex: 0 } as GameAction).table).toBe(paid.table);
  });
});

describe('Lyndsay Ballard Back From the Dead (#2841): while facing the last dilemma', () => {
  const NAME = 'Lyndsay Ballard Back From the Dead';
  const CLAUSE =
    "While this personnel is facing the last dilemma on your opponent's dilemma stack, you may kill her to make each [Voy] personnel present attributes +1 until the end of this turn.";
  const OTHERS = ['Kathryn Janeway Regretful Leader', 'Dohlem'];
  const rowNamed = (name: string) => ({ ...cardData.find((r) => r.originalName === name)!, count: 1 });
  const base = initialGameState(dealRevealFixtureWithDeck('bot-drills', false, { crew: [NAME, ...OTHERS].map(rowNamed) }).table);
  const crewOf = (t: TableState) => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
  const last = { ...base, table: { ...base.table, dilemmaStack: base.table.dilemmaStack.slice(0, 1) } };
  const under = { ...base, table: { ...last.table, dilemmaStack: [...last.table.dilemmaStack, dilemma('below')] } };
  const idOf = (name: string) => crewOf(base.table).find((c) => c.card?.originalName === name)!.id;
  const offersOf = (s: GameState) => facingDilemmaOffersOf(s).filter((o) => o.name === NAME);
  const attributes = (s: GameState, id: string) =>
    personnelAttributesOnTable(
      s.table,
      crewOf(s.table).find((c) => c.id === id)!,
    );
  const [lyndsay, janeway, dohlem] = [NAME, ...OTHERS].map(idOf);

  it('quotes its clause, and is offered on the last dilemma of the stack only', () => {
    expect(quotes(NAME, CLAUSE)).toBe(true);
    expect(offersOf(last)).toHaveLength(1);
    expect(offersOf(under)).toEqual([]);
  });

  it('kills her, and each other [Voy] personnel present is attributes +1 to the end of the turn', () => {
    const [offer] = offersOf(last);
    const used = send(last, { type: 'useAttemptAbility', id: lyndsay, index: offer.ability.index, targetId: offer.targetId });
    expect(ids(used.table.discard)).toContain(lyndsay);
    expect(used.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed', cost: { killedPersonnel: [NAME] } });
    expect(logEntryText(used.log.at(-1)!)).toContain(`illed ${NAME}`);
    expect(gameEventsOf(used.log.at(-1)!, used.table).map((e) => e.kind)).toContain('killed');
    const before = attributes(last, janeway);
    expect(attributes(used, janeway)).toEqual({
      integrity: before.integrity + 1,
      cunning: before.cunning + 1,
      strength: before.strength + 1,
    });
    expect(attributes(used, dohlem)).toEqual(attributes(last, dohlem));
    // The dilemma's play no longer holds her.
    expect(JSON.stringify(botResolveOf(used.table))).not.toContain(lyndsay);
    // The change is the turn's, not the dilemma's.
    const ended = send(used, { type: 'endAttempt' });
    const janewayAfter = ended.table.missions
      .flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((x) => x.crew ?? [])])
      .find((c) => c.id === janeway)!;
    expect(personnelAttributesOnTable(ended.table, janewayAfter)).toEqual(attributes(used, janeway));
  });
});
