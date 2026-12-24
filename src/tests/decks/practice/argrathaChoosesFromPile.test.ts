// Issue #2907 (17b-2b of #2802): Argratha Rehabilitate Convict, "When a player is about to draw dilemmas, if the player
// on their right began that mission attempt with fewer than six personnel, they may search their dilemma pile to choose
// those dilemmas instead, then shuffle and replace their dilemma pile." In a bot game the bot draws for the player's
// attempt, so it searches its whole pile for as many dilemmas as it would have drawn. The mission is its real row of the
// card data; the dilemmas are the Chula pile's, and every other card is invented.
import { act, renderHook } from '@testing-library/react';
import { cardDefinitionOf } from '../../../lib/cards';
import { missionModelOf } from '../../../lib/missionModels';
import { OPPONENT_DILEMMAS } from '../../../lib/dilemmaBot/opponentPile';
import { answerSearch, type SearchRequest } from '../../../lib/dilemmaBot/searchRequest';
import type { ThreadedSearchResponse } from '../../../lib/dilemmaBot/useSearchWorker';
import { beamPileSearch, CHOOSE_TITLES } from '../../../lib/dilemmaBot/pile/search';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import {
  chosenFromPile,
  dilemmasChosenFromPileBy,
  useBotAttemptStart,
  type BotAttemptAction,
  type BotDrawAction,
} from '../../../app/decks/practice/useBotAttemptStart';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// The search answers only when the test says so: each request waits in `mockRequests`.
const mockRequests: SearchRequest[] = [];
let mockReply: ((r: ThreadedSearchResponse) => void) | null = null;
jest.mock('../../../lib/dilemmaBot/useSearchWorker', () => ({
  useSearchWorker: (onResponse: (r: ThreadedSearchResponse) => void) => {
    mockReply = onResponse;
    return (request: SearchRequest) => mockRequests.push(request);
  },
}));

const ARGRATHA = 'Argratha Rehabilitate Convict';

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, gametext: '', cost: '1', type, name: id, originalName: id, ...extra } as CardInstance['card'],
  face: 'up',
});
const person = (id: string): CardInstance =>
  card(id, 'personnel', {
    integrity: '5',
    cunning: '5',
    strength: '5',
    skills: 'Physics, Science',
    affiliation: 'Federation',
    species: 'Human',
  });
const argratha = (): CardInstance => {
  const row = cardData.find((r) => r.originalName === ARGRATHA);
  if (!row) throw new Error(`no row ${ARGRATHA}`);
  return { id: 'm0', card: { ...row, count: 1 }, face: 'up' };
};
const invented = (skills: string) => card('m0', 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills });
// Three copies of each Chula dilemma, face down.
const pile = (): CardInstance[] =>
  OPPONENT_DILEMMAS.flatMap((d, i) =>
    [0, 1, 2].map((k) => ({
      ...card(`d${i}-${k}`, 'dilemma', { name: d.title.toLowerCase(), originalName: d.title, cost: String(d.cost) }),
      face: 'down' as const,
    })),
  );

function botTable(mission: CardInstance = argratha(), crew = 3): TableState {
  return {
    ...initialTableState,
    opponent: 'bot',
    dilemmaPile: pile(),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission : null,
      ships: [],
      awayTeam: i === 0 ? Array.from({ length: crew }, (_, k) => person(`p${k}`)) : [],
      underMission: [],
    })),
  };
}

const fields = (personnel: number) => ({ missionIndex: 0, personnel, subtract: 0, botDraw: 4, botSpend: 6 });

function started(table: TableState) {
  const actions: (BotAttemptAction | BotDrawAction)[] = [];
  const hook = renderHook(() => useBotAttemptStart(table, (a) => actions.push(a)));
  return { hook, actions };
}

beforeEach(() => {
  mockRequests.length = 0;
});

describe('Argratha Rehabilitate Convict (#2907)', () => {
  it('is a drawDilemmas row of the mission, opened about to draw dilemmas, quoting the card', () => {
    const [ability] = cardDefinitionOf(ARGRATHA)!.abilities;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'attempt.aboutToDrawDilemmas' }, mandatory: false });
    expect(missionModelOf(ARGRATHA)?.abilities).toEqual([
      {
        trigger: 'drawDilemmas',
        text: 'When a player is about to draw dilemmas, if the player on their right began that mission attempt with fewer than six personnel, they may search their dilemma pile to choose those dilemmas instead, then shuffle and replace their dilemma pile.',
        draw: { kind: 'chooseFromPile', fewerThan: 6 },
      },
    ]);
  });

  it('lets the bot search while the attempt began with fewer than six personnel, and not with six, nor without the mission', () => {
    expect(dilemmasChosenFromPileBy(botTable(), 5)).toBe('Argratha');
    expect(dilemmasChosenFromPileBy(botTable(), 6)).toBeUndefined();
    expect(dilemmasChosenFromPileBy(botTable(invented('Physics')), 1)).toBeUndefined();
  });

  it('asks the search to choose the draw from the whole pile, and hands over the chosen dilemmas and the rest shuffled', () => {
    const table = botTable();
    const { hook, actions } = started(table);
    act(() => hook.result.current.start(fields(5), 3));

    expect(mockRequests).toHaveLength(1);
    expect(mockRequests[0]).toMatchObject({ kind: 'table', n: 6, choose: 4 });
    expect(mockRequests[0].drawn).toHaveLength(table.dilemmaPile.length);
    act(() => mockReply!({ ...answerSearch(mockRequests[0]), thread: 'background' }));

    const [action] = actions;
    expect(action).toMatchObject({ type: 'botAttempt', chosenBy: 'Argratha', random: false });
    expect(action.drawn).toHaveLength(4);
    expect(action.stack.every((id) => action.drawn.includes(id))).toBe(true);
    expect(action.stack.length).toBeGreaterThan(0);
    expect(action.pile).toHaveLength(table.dilemmaPile.length - 4);
    expect(action.pile.every((c) => c.face === 'down' && !action.drawn.includes(c.id))).toBe(true);

    // The reducer takes it as a draw, and the log names the search.
    const game = gameReducer(initialGameState(table), action);
    expect(game.table.attempt).toMatchObject({ phase: 'face', drawn: 4 });
    expect(game.table.dilemmaStack.map((c) => c.id)).toEqual(action.stack);
    expect(game.table.dilemmaPile).toHaveLength(table.dilemmaPile.length - action.stack.length);
    expect(logEntryText(game.log[game.log.length - 1])).toMatch(
      /the bot chose 4 dilemmas from its dilemma pile with Argratha \(then shuffled it\) and put \d+ in the stack/,
    );
  });

  it('draws from the top with six personnel', () => {
    const table = botTable();
    const { hook, actions } = started(table);
    act(() => hook.result.current.start(fields(6), 3));
    expect(mockRequests[0]).not.toHaveProperty('choose');
    expect(mockRequests[0].drawn).toHaveLength(4);
    act(() => mockReply!({ ...answerSearch(mockRequests[0]), thread: 'background' }));
    expect(actions[0].drawn).toEqual(table.dilemmaPile.slice(0, 4).map((c) => c.id));
    expect(actions[0]).not.toHaveProperty('chosenBy');
  });

  it('chooses at random from the shuffled pile when the bot cannot read the requirements', () => {
    // The attempt is at an invented mission the bot cannot read; Argratha is in the next slot.
    const unread = botTable(invented(''));
    const table: TableState = { ...unread, missions: unread.missions.map((m, i) => (i === 1 ? { ...m, mission: argratha() } : m)) };
    const { hook, actions } = started(table);
    act(() => hook.result.current.start(fields(2), 3));
    expect(mockRequests).toHaveLength(0);
    expect(actions[0]).toMatchObject({ chosenBy: 'Argratha', random: true });
    expect(actions[0].drawn).toHaveLength(4);
    expect(actions[0].pile).toHaveLength(table.dilemmaPile.length - 4);
  });
});

describe('the choice from the whole pile (#2907)', () => {
  const attempt = pileAttemptOf({
    cards: [1, 2, 3].map((k) => ({
      card: { type: 'personnel', name: `p${k}`, skills: 'Physics, Science', integrity: 5, cunning: 5, strength: 5, cost: 2 },
    })),
    mission: { missiontype: 'p', skills: 'Physics, 2 Science' },
    placedOn: [],
    underMission: [],
    missions: [],
    hand: [],
    discard: [],
    turn: 1,
  }).attempt;
  // Two copies of 28 planet dilemmas of the registry: a pile of 56 with three times the titles of the Chula pile.
  const titles = [...REGISTRY.values()]
    .filter((m) => m.status === 'play' && m.kind !== 'space' && m.family !== 'no-effect')
    .map((m) => m.title)
    .filter((_, i) => i % 3 === 0)
    .slice(0, 28);
  const wholePile = titles.flatMap((t) => [t, t]);

  it('takes no stack longer than the dilemmas it chooses', () => {
    for (const choose of [1, 2, 3])
      expect(beamPileSearch(attempt, wholePile, 12, 1, {}, choose).best.stack.length).toBeLessThanOrEqual(choose);
  });

  it(`grows the beam with ${CHOOSE_TITLES} titles at most, so a search of the whole pile scores about as many stacks as a draw of ${CHOOSE_TITLES}`, () => {
    const chosen = beamPileSearch(attempt, wholePile, 8, 1, {}, 8);
    const unbounded = beamPileSearch(attempt, wholePile, 8, 1);
    const drawOfTen = beamPileSearch(attempt, titles.slice(0, CHOOSE_TITLES), 8, 1);
    expect(new Set(chosen.ranked.flatMap((s) => s.stack)).size).toBeLessThanOrEqual(CHOOSE_TITLES);
    expect(chosen.stackCount).toBeLessThan(unbounded.stackCount / 3);
    expect(chosen.stackCount).toBeLessThan(drawOfTen.stackCount + titles.length);
  });

  it('chosenFromPile takes the stack, then the first other cards, and shuffles the rest face down', () => {
    const cards = pile().slice(0, 6);
    // Cards 3 to 5 share a title, and the stack takes the first of them.
    const stackTitle = cards[4].card.originalName as string;
    const { drawn, pile: rest } = chosenFromPile(cards, [stackTitle], 3);
    expect(drawn.map((c) => c.id)).toEqual([cards[3].id, cards[0].id, cards[1].id]);
    expect(rest.map((c) => c.id).sort()).toEqual([cards[2].id, cards[4].id, cards[5].id].sort());
    expect(rest.every((c) => c.face === 'down')).toBe(true);
  });

  it('a botDrawDilemmas of the chosen dilemmas passes the reducer as a draw does', () => {
    const table = tableReducer(botTable(), { type: 'startAttempt', missionIndex: 0, personnel: 3, subtract: 0, botDraw: 4, botSpend: 6 });
    const { drawn, pile: rest } = chosenFromPile(table.dilemmaPile, [], 4);
    const after = tableReducer(table, {
      type: 'botDrawDilemmas',
      pile: rest,
      drawn: drawn.map((c) => c.id),
      stack: [drawn[0].id],
      random: false,
      chosenBy: 'Argratha',
    });
    expect(after.attempt).toMatchObject({ phase: 'face', drawn: 4 });
    expect(after.dilemmaStack.map((c) => c.id)).toEqual([drawn[0].id]);
  });
});
