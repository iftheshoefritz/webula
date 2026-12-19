import { CardInstance, initialTableState, MISSION_SLOTS, MissionSlot, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { nameableCardTitles } from '../../../app/decks/practice/dilemmaTitles';
import { endOfTurnOffered, offerSkippable, pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { personnelAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { cardData } from '../../fixtures/botFixtureTables';
import { rowPrintedCardTitleOf } from '../../../lib/cardTitle';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2190: the end-of-turn events of the core and their generic steps. The events and the missions are real rows of
// the card data; the hand, the deck and the discard pile are invented.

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

const SICKBAY = 'Sickbay';
const TRAP = 'Sensing a Trap';
const ROA = 'Rule of Acquisition #102';
const SIGHT = 'A Sight for Sore Eyes';
const CURVE = 'Learning Curve';
const DURANJA = 'Duranja';
const OOMOX = 'Oo-mox';
const EARTH = 'Earth Cradle of the Federation';
const FERENGINAR = 'Ferenginar Financial Hub';

// Earth (0), or Ferenginar with `ferenginar`; the events of `core` in the core, each by its own title as id.
function table(
  options: {
    core?: string[];
    score?: number;
    ferenginar?: boolean;
    discard?: CardInstance[];
    deck?: number;
    awayTeam?: CardInstance[];
  } = {},
): TableState {
  const slots: Partial<MissionSlot>[] = [
    { mission: instance('m0', options.ferenginar ? FERENGINAR : EARTH), awayTeam: options.awayTeam ?? [] },
  ];
  return {
    ...initialTableState,
    segment: 'orders',
    turn: 2,
    score: options.score ?? 10,
    core: (options.core ?? []).map((name) => instance(name, name)),
    hand: Array.from({ length: 3 }, (_, i) => filler(`h${i}`)),
    drawDeck: Array.from({ length: options.deck ?? 5 }, (_, i) => filler(`d${i}`)),
    discard: options.discard ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  };
}

const gameOf = (t: TableState, log: RecordEntry[] = []): GameState => ({ ...initialGameState(t), log });
const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const advance = { type: 'advanceSegment' } as const;
const toDiscard = (game: GameState): GameState => {
  const next = dispatch(game, advance);
  expect(next.table.segment).toBe('discard');
  return next;
};
const sourcesOf = (game: GameState): string[] => pendingTriggersOf(game).map((o) => o.target.source);
const offerFor = (game: GameState, source: string): TriggerOffer => {
  const found = pendingTriggersOf(game).find((o) => o.target.source === source);
  if (!found) throw new Error(`no offer for ${source}`);
  return found;
};
const use = (game: GameState, source: string): GameState => dispatch(game, { type: 'useTrigger', target: offerFor(game, source).target });
const lastText = (game: GameState): string => logEntryText(game.log[game.log.length - 1]);
const ids = (cards: CardInstance[]): string[] => cards.map((c) => c.id);

// A play of a personnel from the hand in turn 2, with the icons the log keeps of it.
const played = (icons: string[]): RecordEntry =>
  ({
    kind: 'move',
    turn: 2,
    segment: 'playAndDraw',
    moves: [
      {
        cards: ['Someone'],
        from: { kind: 'hand' },
        to: { kind: 'awayTeam', mission: EARTH },
        costs: [2],
        plays: [{ type: 'personnel', unique: false, icons, keywords: [], species: [], skills: [] }],
      },
    ],
  }) as unknown as RecordEntry;

describe('Sickbay (#2190)', () => {
  // "At the end of your turn, destroy this event."
  it('destroys itself, with no Skip, and one undo puts it back', () => {
    const discard = toDiscard(gameOf(table({ core: [SICKBAY] })));
    expect(offerSkippable(offerFor(discard, SICKBAY))).toBe(false);
    const done = use(discard, SICKBAY);
    expect(ids(done.table.core)).toEqual([]);
    expect(ids(done.table.discard)).toEqual([SICKBAY]);
    expect(lastText(done)).toBe('Sickbay: destroyed Sickbay');
    // The verb destroy (#2329) emits its own event, with the card found in the discard pile.
    expect(gameEventsOf(done.log[done.log.length - 1], done.table).filter((e) => e.kind === 'destroyed')).toEqual([
      { kind: 'destroyed', cards: [{ id: SICKBAY, name: SICKBAY }], step: 'cards.destroyed' },
    ]);
    expect(sourcesOf(done)).toEqual([]);
    expect(ids(dispatch(done, { type: 'undo' }).table.core)).toEqual([SICKBAY]);
  });
});

describe('Sensing a Trap (#2190)', () => {
  // "At the end of each of your turns, name a card."
  it('names any card title, kept on the event', () => {
    const taken = use(toDiscard(gameOf(table({ core: [TRAP] }))), TRAP);
    const named = dispatch(taken, { type: 'effectStep', name: 'Tosk' });
    expect(named.table.core[0].named).toBe('Tosk');
    expect(lastText(named)).toContain('named Tosk');
    expect(sourcesOf(named)).toEqual([]);
  });

  it('offers every title of the card data, not only dilemmas and events', () => {
    const titles = nameableCardTitles(table(), cardData);
    const of = (name: string) => rowPrintedCardTitleOf(row(name));
    expect(titles).toEqual(
      expect.arrayContaining([of('Tosk Noble Prey'), of(SICKBAY), of(EARTH), of('U.S.S. Enterprise-E Federation Envoy')]),
    );
  });
});

describe('Rule of Acquisition #102 (#2190)', () => {
  // "At the end of each of your turns, place the top card of your deck on this event."
  it('places the top card of the draw deck on the event', () => {
    const done = use(toDiscard(gameOf(table({ core: [ROA] }))), ROA);
    expect(ids(done.table.core[0].placedOn ?? [])).toEqual(['d0']);
    expect(ids(done.table.drawDeck)).toEqual(['d1', 'd2', 'd3', 'd4']);
    expect(lastText(done)).toContain('from the top of the draw deck on this card');
    expect(ids(dispatch(done, { type: 'undo' }).table.drawDeck)).toEqual(['d0', 'd1', 'd2', 'd3', 'd4']);
  });

  it('places nothing from an empty draw deck', () => {
    const done = use(toDiscard(gameOf(table({ core: [ROA], deck: 0 }))), ROA);
    expect(done.table.core[0].placedOn ?? []).toEqual([]);
    expect(lastText(done)).toContain('placed no card from the draw deck');
  });
});

describe('A Sight for Sore Eyes (#2190)', () => {
  // "At the start of each of your turns, score 5 points. At the end of each of your turns, if you have at least 5
  // points, lose 5 points."
  it('loses 5 points at the end of the turn with at least 5 points', () => {
    const done = use(toDiscard(gameOf(table({ core: [SIGHT], score: 7 }))), SIGHT);
    expect(done.table.score).toBe(2);
    expect(lastText(done)).toBe('A Sight for Sore Eyes: lost 5 points');
  });

  it('is not offered with fewer than 5 points, and scores 5 points at the start of the next turn', () => {
    const start = gameOf(table({ core: [SIGHT], score: 4 }));
    expect(endOfTurnOffered(start)).toBe(false);
    // No end-of-turn offer: the next-turn button ends the turn, and the start of turn 3 offers the score.
    const next = dispatch(start, advance);
    expect(next.table.turn).toBe(3);
    // A mandatory row of the start of the turn keeps its Skip (#2149).
    expect(offerSkippable(offerFor(next, SIGHT))).toBe(true);
    const done = use(next, SIGHT);
    expect(done.table.score).toBe(9);
    expect(lastText(done)).toBe('A Sight for Sore Eyes: scored 5 points');
  });
});

describe('Learning Curve (#2190)', () => {
  // "At the end of your turn, if you played two or more [Maq] personnel this turn, place the top two cards of your deck
  // on this event."
  it('places the top two cards on the event after two [Maq] personnel this turn', () => {
    const done = use(toDiscard(gameOf(table({ core: [CURVE] }), [played(['[maq]']), played(['[maq]', '[fed]'])])), CURVE);
    expect(ids(done.table.core[0].placedOn ?? [])).toEqual(['d0', 'd1']);
    expect(ids(done.table.drawDeck)).toEqual(['d2', 'd3', 'd4']);
  });

  it('is not offered after one', () => {
    const discard = dispatch(gameOf(table({ core: [CURVE] }), [played(['[maq]']), played(['[fed]'])]), advance);
    expect(sourcesOf(discard)).toEqual([]);
  });
});

describe('Duranja (#2190)', () => {
  // "At the end of each of your turns, you make take a card from your discard pile and place it on top of your deck."
  const discarded = [filler('x0'), filler('x1')];

  it('places the picked card of the discard pile on top of the deck, unshuffled', () => {
    const discard = toDiscard(gameOf(table({ core: [DURANJA], discard: discarded })));
    expect(offerSkippable(offerFor(discard, DURANJA))).toBe(true);
    const taken = use(discard, DURANJA);
    const done = dispatch(taken, { type: 'effectStep', ids: ['x1'] });
    expect(ids(done.table.drawDeck)).toEqual(['x1', 'd0', 'd1', 'd2', 'd3', 'd4']);
    expect(ids(done.table.discard)).toEqual(['x0']);
    expect(lastText(done)).toContain('onto the top of the draw deck');
  });

  it('takes one card at most, and may take none', () => {
    const taken = use(toDiscard(gameOf(table({ core: [DURANJA], discard: discarded }))), DURANJA);
    expect(dispatch(taken, { type: 'effectStep', ids: ['x0', 'x1'] })).toBe(taken);
    const none = dispatch(taken, { type: 'effectStep', ids: [] });
    expect(ids(none.table.drawDeck)).toEqual(['d0', 'd1', 'd2', 'd3', 'd4']);
  });
});

describe('Oo-mox (#2190)', () => {
  // "Each of your [Fer] personnel is attributes +1. At the end of your turn, place this event beneath your Ferenginar."
  it('goes beneath Ferenginar', () => {
    const done = use(toDiscard(gameOf(table({ core: [OOMOX], ferenginar: true }))), OOMOX);
    expect(ids(done.table.core)).toEqual([]);
    expect(ids(done.table.missions[0].underMission)).toEqual([OOMOX]);
    expect(lastText(done)).toContain('placed Oo-mox beneath Ferenginar');
  });

  it('stays in the core with no Ferenginar', () => {
    const done = use(toDiscard(gameOf(table({ core: [OOMOX] }))), OOMOX);
    expect(ids(done.table.core)).toEqual([OOMOX]);
    expect(lastText(done)).toContain('kept Oo-mox where it was, with no mission of that title to place it beneath');
  });

  it('makes each [Fer] personnel attributes +1, and no other', () => {
    const ferengi = {
      id: 'fer',
      card: cardData.find((r) => r.type === 'personnel' && r.affiliation === 'ferengi')!,
      face: 'up',
    } as CardInstance;
    const other = {
      id: 'fed',
      card: cardData.find((r) => r.type === 'personnel' && r.affiliation === 'federation')!,
      face: 'up',
    } as CardInstance;
    const printed = (c: CardInstance) => ({
      integrity: Number(c.card.integrity),
      cunning: Number(c.card.cunning),
      strength: Number(c.card.strength),
    });
    const plus = (a: ReturnType<typeof printed>) => ({ integrity: a.integrity + 1, cunning: a.cunning + 1, strength: a.strength + 1 });
    const t = table({ core: [OOMOX], awayTeam: [ferengi, other] });
    expect(personnelAttributesOnTable(t, ferengi)).toEqual(plus(printed(ferengi)));
    expect(personnelAttributesOnTable(t, other)).toEqual(printed(other));
  });
});

describe('the end-of-turn actions in any order, each once (Discard Excess Cards, p. 13)', () => {
  // "Each of these actions may be performed only once per turn. You may perform them in any order."
  it.each([
    [ROA, SICKBAY],
    [SICKBAY, ROA],
  ])('takes %s, then %s', (first, second) => {
    const discard = toDiscard(gameOf(table({ core: [ROA, SICKBAY] })));
    expect(sourcesOf(discard).sort()).toEqual([ROA, SICKBAY].sort());
    const one = use(discard, first);
    expect(sourcesOf(one)).toEqual([second]);
    const both = use(one, second);
    expect(sourcesOf(both)).toEqual([]);
    expect(ids(both.table.discard)).toEqual([SICKBAY]);
  });
});
