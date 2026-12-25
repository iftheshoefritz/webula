// Issue #3071 (21a-1 of #2813, part of #2758): three rows of the start of the player's turn ("1. Start of Turn", Turn
// Sequence, p. 8), on the pieces the engine has. U.S.S. Relativity Federation Timeship places each non-[Fut] personnel
// the player commands in the discard pile; Data Loyal Brother discards an event from hand or stops himself; Seven of
// Nine Notorious Scapegoat may place a [NA] card from hand on the bottom of the deck. The cards under test are real rows
// of the card data; every other card is invented, and an affiliation is not an icon (#2739).
import { act, renderHook } from '@testing-library/react';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { skillsNowOf } from '../../../app/decks/practice/attemptAbilities';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const RELATIVITY = 'U.S.S. Relativity Federation Timeship';

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};
const real = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: rowOf(name),
  face: 'up',
  ...extra,
});
const invented = (id: string, card: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...card } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, icons = '', affiliation = 'Federation', extra: Partial<CardInstance> = {}) =>
  invented(id, { type: 'personnel', name: `crewman ${id}`, originalName: `Crewman ${id}`, affiliation, icons, species: 'Human' }, extra);
const mission = (id: string, name: string) =>
  invented(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: 's', quadrant: 'a', points: '30' });
const filler = (id: string) => invented(id, { type: 'event', name: `filler ${id}`, originalName: `Filler ${id}` }, { face: 'down' });

// Slot 0 a space mission with `ship` on its ship row and the away team `awayTeam`, slot 1 another.
function turnTable(ship: CardInstance | null, awayTeam: CardInstance[] = [], more: Partial<TableState> = {}): TableState {
  const missions = [mission('m0', 'Far Point'), mission('m1', 'Near Point')];
  return {
    ...initialTableState,
    drawDeck: ['k1', 'k2', 'k3'].map(filler),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: i === 0 && ship ? [ship] : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...more,
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const nextTurn = (game: GameState) => send(game, { type: 'nextTurn' });
const offerOf = (game: GameState, source: string) => pendingTriggersOf(game).find((o) => o.target.source === source);
const takeOffer = (game: GameState, source: string) => send(game, { type: 'useTrigger', target: offerOf(game, source)!.target });
const logText = (game: GameState) => game.log.map(logEntryText).join('\n');
const discardIds = (game: GameState) => game.table.discard.map((c) => c.id);
const panelOf = (game: GameState) => {
  const dispatch = jest.fn();
  const { result } = renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch,
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  );
  return { dispatch, result };
};

describe('U.S.S. Relativity Federation Timeship (#3071)', () => {
  const TEXT = "At the start of each of your turns, place each non-[Fut] personnel you command in his or her owner's discard pile.";
  const table = () =>
    turnTable(
      real('rel', RELATIVITY, {
        crew: [person('fut', '[Cmd][Fut]'), person('crew', '[Cmd]'), person('tired', '[Stf]', 'Federation', { stopped: true })],
      }),
      [person('away', '[TNG]', 'Bajoran')],
      { brig: [person('captive', '[Cmd]', 'Klingon')] },
    );

  it('quotes its clause on one mandatory start-of-turn row', () => {
    const rows = triggerRowsOf(RELATIVITY);
    expect(rows.map((r) => r.text)).toEqual([TEXT]);
    expect(rows[0].event.kind).toBe('turnStarted');
    expect(rows[0].may).toBe(false);
    expect(rowOf(RELATIVITY).gametext).toContain(TEXT.toLowerCase());
  });

  it('at the start of the turn places each non-[Fut] personnel the player commands, stopped too, in the discard pile', () => {
    const game = nextTurn(initialGameState(table()));
    const offer = offerOf(game, 'rel');
    expect(offer?.row.may).toBeFalsy();
    const used = takeOffer(game, 'rel');
    // No pick, so the use runs the place.
    const done = used;
    expect(discardIds(done).sort()).toEqual(['away', 'crew', 'tired']);
    expect(done.table.missions[0].ships[0].crew?.map((c) => c.id)).toEqual(['fut']);
    expect(done.table.missions[0].awayTeam).toEqual([]);
    expect(done.table.brig.map((c) => c.id)).toEqual(['captive']);
    expect(done.table.missions[0].ships.map((s) => s.id)).toEqual(['rel']);
    expect(logText(done)).toMatch(/Crewman crew/);
    expect(offerOf(done, 'rel')).toBeUndefined();
  });

  it('asks nothing after the use: the panel shows no stage', () => {
    const used = takeOffer(nextTurn(initialGameState(table())), 'rel');
    expect(panelOf(used).result.current.triggerStep).toBeFalsy();
  });
});

describe('Data Loyal Brother (#3071)', () => {
  const DATA = 'Data Loyal Brother';
  const TEXT = 'At the start of each of your turns, you must discard an event from hand or stop this personnel.';
  const event = (id: string) => invented(id, { type: 'event', name: `plan ${id}`, originalName: `Plan ${id}` });
  const table = (hand: CardInstance[], extra: Partial<CardInstance> = {}) =>
    turnTable(null, [real('data', DATA, extra), person('mate')], { hand });
  const taken = (hand: CardInstance[]) => takeOffer(nextTurn(initialGameState(table(hand))), 'data');
  const stoppedOf = (game: GameState, id: string) => game.table.missions[0].awayTeam.find((c) => c.id === id)?.stopped === true;
  type Choice = Extract<ReturnType<typeof useEffectStages>['triggerStep'], { step: 'chooseOne' }>;

  it('quotes its clause on one mandatory start-of-turn row', () => {
    const rows = triggerRowsOf(DATA);
    expect(rows.map((r) => r.text)).toEqual([TEXT]);
    expect(rows[0].may).toBe(false);
    expect(rowOf(DATA).gametext).toBe(TEXT.toLowerCase());
  });

  it('offers both options with an event in the hand, and the discard takes only an event', () => {
    const used = taken([person('p-hand'), event('e1')]);
    const { result, dispatch } = panelOf(used);
    const step = () => result.current.triggerStep as Choice;
    expect(step()).toMatchObject({ step: 'chooseOne', options: ['discard an event from hand', 'stop this personnel'] });
    act(() => step().onChoose(0));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'effectStep', option: 0 }));
    const chosen = send(used, { type: 'effectStep', option: 0 });
    expect(send(chosen, { type: 'effectStep', ids: ['p-hand'] })).toBe(chosen);
    const discarded = send(chosen, { type: 'effectStep', ids: ['e1'] });
    expect(discardIds(discarded)).toEqual(['e1']);
    expect(discarded.table.hand.map((c) => c.id)).toEqual(['p-hand']);
    expect(stoppedOf(discarded, 'data')).toBe(false);
  });

  it('stops him when the player chooses the stop, through the confirm of the panel', () => {
    const chosen = send(taken([event('e1')]), { type: 'effectStep', option: 1 });
    const { result, dispatch } = panelOf(chosen);
    const step = () => result.current.triggerStep as Extract<ReturnType<typeof useEffectStages>['triggerStep'], { step: 'orderCost' }>;
    expect(step()).toMatchObject({ step: 'orderCost', task: 'Stop this personnel', noPick: true });
    act(() => step().onPay([]));
    expect(dispatch).toHaveBeenCalledWith({ type: 'effectStep' });
    const stopped = send(chosen, { type: 'effectStep' });
    expect(stoppedOf(stopped, 'data')).toBe(true);
    expect(stoppedOf(stopped, 'mate')).toBe(false);
    expect(stopped.table.hand.map((c) => c.id)).toEqual(['e1']);
    expect(panelOf(stopped).result.current.triggerStep).toBeFalsy();
  });

  it('offers only the stop with no event in the hand', () => {
    const used = taken([person('p-hand')]);
    const { result, dispatch } = panelOf(used);
    const step = () => result.current.triggerStep as Choice;
    expect(step().options).toEqual(['stop this personnel']);
    act(() => step().onChoose(0));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'effectStep', option: 1 }));
  });
});

describe('Seven of Nine Notorious Scapegoat (#3071)', () => {
  const SEVEN = 'Seven of Nine Notorious Scapegoat';
  const TEXT = 'At the start of your turn, you may place a [NA] card from hand on the bottom of your deck.';
  const hand = () => [
    person('fed'),
    person('na', '', 'Non-Aligned'),
    invented('na-ship', { type: 'ship', name: 'far ship', originalName: 'Far Ship', affiliation: 'Non-Aligned' }),
  ];
  const started = (cards: CardInstance[]) => nextTurn(initialGameState(turnTable(null, [real('seven', SEVEN)], { hand: cards })));

  it('quotes its clause on one optional start-of-turn row', () => {
    const rows = triggerRowsOf(SEVEN);
    expect(rows.map((r) => r.text)).toEqual([TEXT]);
    expect(rows[0].may).toBe(true);
    expect(rowOf(SEVEN).gametext).toBe(TEXT.toLowerCase());
  });

  it('places one [NA] personnel or ship of the hand on the bottom of the deck, through the panel', () => {
    const used = takeOffer(started(hand()), 'seven');
    const { result, dispatch } = panelOf(used);
    const step = () => result.current.triggerStep as Extract<ReturnType<typeof useEffectStages>['triggerStep'], { step: 'bottom' }>;
    expect(step()).toMatchObject({ step: 'bottom', count: 1 });
    expect(step().hand.map((c) => c.id)).toEqual(['na', 'na-ship']);
    act(() => step().onPlace(['na-ship']));
    expect(dispatch).toHaveBeenCalledWith({ type: 'effectStep', ids: ['na-ship'] });
    expect(send(used, { type: 'effectStep', ids: ['fed'] })).toBe(used);
    const placed = send(used, { type: 'effectStep', ids: ['na-ship'] });
    expect(placed.table.hand.map((c) => c.id)).toEqual(['fed', 'na']);
    expect(placed.table.drawDeck.at(-1)?.id).toBe('na-ship');
    expect(discardIds(placed)).toEqual([]);
  });

  it('is not offered with no [NA] card in the hand', () => {
    expect(offerOf(started([person('fed')]), 'seven')).toBeUndefined();
    expect(offerOf(started(hand()), 'seven')).toBeDefined();
  });
});

// Issue #3073 (21b-1 of #2814): Xhosa Sponsored Transport and Brathaw First Mate.
describe('Xhosa Sponsored Transport (#3073)', () => {
  const XHOSA = 'Xhosa Sponsored Transport';
  const TEXT =
    'At the start of each of your turns, if this ship is staffed at a non-headquarters mission, you may place an equipment or a personnel from your discard pile on top of your deck.';
  const captain = () => person('captain', '[Cmd]', 'Bajoran');
  const discard = () => [
    filler('ev'),
    person('dead', '', 'Bajoran'),
    invented('tool', { type: 'equipment', name: 'tool', originalName: 'Tool' }),
  ];
  const started = (crew: CardInstance[], pile = discard(), missiontype = 's') => {
    const table = turnTable(real('xhosa', XHOSA, { crew }), [], { discard: pile });
    table.missions[0].mission!.card!.missiontype = missiontype;
    return nextTurn(initialGameState(table));
  };

  it('quotes its clause on one optional start-of-turn row', () => {
    const rows = triggerRowsOf(XHOSA);
    expect(rows.map((r) => r.text)).toEqual([TEXT]);
    expect(rows[0].may).toBe(true);
    expect(rowOf(XHOSA).gametext).toContain(TEXT.toLowerCase());
  });

  it('places one equipment or personnel of the discard pile on top of the deck, through the panel', () => {
    const used = takeOffer(started([captain()]), 'xhosa');
    const { result, dispatch } = panelOf(used);
    const step = () => result.current.triggerStep as Extract<ReturnType<typeof useEffectStages>['triggerStep'], { step: 'orderCost' }>;
    expect(step()).toMatchObject({ step: 'orderCost', count: 1 });
    expect(step().cards.map((c) => c.id)).toEqual(['dead', 'tool']);
    act(() => step().onPay(['tool']));
    expect(dispatch).toHaveBeenCalledWith({ type: 'effectStep', ids: ['tool'] });
    expect(send(used, { type: 'effectStep', ids: ['ev'] })).toBe(used);
    const placed = send(used, { type: 'effectStep', ids: ['tool'] });
    expect(placed.table.drawDeck[0].id).toBe('tool');
    expect(discardIds(placed)).toEqual(['ev', 'dead']);
  });

  it('is offered only while she is staffed, at a non-headquarters mission, with such a card in the discard pile', () => {
    expect(offerOf(started([captain()]), 'xhosa')).toBeDefined();
    expect(offerOf(started([]), 'xhosa')).toBeUndefined();
    expect(offerOf(started([person('ensign', '[Stf]', 'Bajoran')]), 'xhosa')).toBeUndefined();
    expect(offerOf(started([person('guest', '[Cmd]', 'Klingon')]), 'xhosa')).toBeUndefined();
    expect(offerOf(started([captain()], discard(), 'h'), 'xhosa')).toBeUndefined();
    expect(offerOf(started([captain()], [filler('ev')]), 'xhosa')).toBeUndefined();
  });
});

describe('Brathaw First Mate (#3073)', () => {
  const BRATHAW = 'Brathaw First Mate';
  const TEXT =
    'At the start of your turn, you may discard a card from hand to make this personnel gain a skill required by this mission until the end of this turn.';
  const started = (skills: string, aboard = false, hand = [filler('h1'), filler('h2')]) => {
    const brathaw = real('brathaw', BRATHAW);
    const ship = invented(
      'ship',
      { type: 'ship', name: 'far ship', originalName: 'Far Ship', affiliation: 'Non-Aligned' },
      { crew: [brathaw] },
    );
    const table = turnTable(aboard ? ship : null, aboard ? [] : [brathaw], { hand });
    table.missions[0].mission!.card!.skills = skills;
    table.missions[1].mission!.card!.skills = 'Exobiology';
    return nextTurn(initialGameState(table));
  };
  const REQUIRED = 'diplomacy, 2 medical or telepathy, and cunning>30';
  const paid = (game: GameState) => send(game, { type: 'useTrigger', target: offerOf(game, 'brathaw')!.target, ids: ['h1'] });

  it('quotes its clause on one optional start-of-turn row', () => {
    const rows = triggerRowsOf(BRATHAW);
    expect(rows.map((r) => r.text)).toEqual([TEXT]);
    expect(rows[0].may).toBe(true);
    expect(rowOf(BRATHAW).gametext).toBe(TEXT.toLowerCase());
  });

  it.each([false, true])('discards a card, then gains a skill his mission requires until the turn ends (aboard: %s)', (aboard) => {
    const used = paid(started(REQUIRED, aboard));
    expect(discardIds(used)).toEqual(['h1']);
    const { result, dispatch } = panelOf(used);
    const step = () => result.current.triggerStep as Extract<ReturnType<typeof useEffectStages>['triggerStep'], { step: 'chooseSkill' }>;
    expect(step()).toMatchObject({ step: 'chooseSkill', skills: ['Diplomacy', 'Medical', 'Telepathy'] });
    act(() => step().onChoose('Medical'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'effectStep', skill: 'Medical' });
    expect(send(used, { type: 'effectStep', skill: 'Exobiology' })).toBe(used);
    const gained = send(used, { type: 'effectStep', skill: 'Medical' });
    expect(skillsNowOf(gained.table, 'brathaw')).toEqual(['Anthropology', 'Diplomacy', 'Law', 'Medical', 'Officer']);
    expect(gained.table.turnTimed).toEqual([expect.objectContaining({ targetId: 'brathaw', skills: ['Medical'] })]);
    expect(logText(gained)).toMatch(/Medical/);
    expect(skillsNowOf(nextTurn(gained).table, 'brathaw')).not.toContain('Medical');
  });

  it('is not offered at a mission that requires no skill', () => {
    expect(offerOf(started(''), 'brathaw')).toBeUndefined();
    expect(offerOf(started(REQUIRED), 'brathaw')).toBeDefined();
  });
});
