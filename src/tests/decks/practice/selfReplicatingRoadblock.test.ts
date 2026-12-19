import { tableReducer, initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { botResolveOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { nameableCardTitles } from '../../../app/decks/practice/dilemmaTitles';
import { pendingTriggersOf, revealedDilemmaReturnOf } from '../../../app/decks/practice/triggers';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { returnedNamesAt } from '../../../lib/triggers';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { modelOf } from '../../../lib/dilemmaBot/pile/registry';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { playPileStack } from '../../../lib/dilemmaBot/pile/play';
import { DeckList } from '../../../types';

// Issue #1789: Self-Replicating Roadblock names a dilemma when it is played on a mission card, and the
// dilemma bot reads the named dilemma. The personnel and the mission are invented.
// Issue #2114: the name is the `nameCard` step of the card's "when you play" effect, and the return a trigger row on
// `dilemma.revealed` (`returnRevealedDilemma`), both in its definition: these cases read the primitives.

const ROADBLOCK_TITLE = 'Self-Replicating Roadblock';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    skills: 'Physics',
    integrity: 5,
    cunning: 5,
    strength: 5,
    cost: '2',
  });
const dilemma = (id: string, title: string, cost = '2') =>
  card(id, { type: 'dilemma', name: title.toLowerCase(), originalName: title, cost }, { face: 'down' });
const roadblock = (id = 'rb') => card(id, { type: 'event', name: ROADBLOCK_TITLE.toLowerCase(), originalName: ROADBLOCK_TITLE, cost: '2' });
const mission = card('m0', {
  type: 'mission',
  name: 'test mission',
  originalName: 'Test Mission',
  missiontype: 'p',
  skills: 'Physics',
  points: 35,
  span: 3,
});

// Racial Tension: a dilemma of the registry, cost 2.
const NAMED = 'Racial Tension';

function table({ hand = [roadblock()], placed = [] as CardInstance[], stack = [] as CardInstance[], attempt = false } = {}): TableState {
  const crew = [person('p1', 'Alpha'), person('p2', 'Beta'), person('p3', 'Gamma')];
  return {
    ...initialTableState,
    opponent: 'bot',
    hand,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? { ...mission, ...(placed.length ? { placedOn: placed } : {}) } : null,
      ships: [],
      awayTeam: i === 0 ? crew : [],
      underMission: [],
    })),
    dilemmaStack: stack,
    ...(attempt
      ? {
          attempt: {
            missionIndex: 0,
            personnel: crew.length,
            subtract: 0,
            draw: 9,
            spend: 9,
            phase: 'face' as const,
            drawn: 0,
            botDraw: 9,
            botSpend: 9,
            botStack: stack.map((c) => c.id),
            botRevealed: [],
          },
        }
      : {}),
  };
}

// The charged play onto the mission card, as the page charges it.
const place = (game: GameState): GameState => gameReducer(game, { type: 'move', id: 'rb', to: { zone: 'on', targetId: 'm0' }, cost: 2 });
const nameIt = (game: GameState, named = NAMED): GameState => gameReducer(game, { type: 'effectStep', name: named });
// The card the play asks a name for, and what it names, or null.
const toNameOf = (game: GameState) => {
  const pending = pendingPlayEffectOf(game);
  return pending && pending.stage.lead.kind === 'nameCard' ? { id: pending.id, of: pending.stage.lead.of } : null;
};

describe('naming a card with Self-Replicating Roadblock (#1789)', () => {
  it('asks for a name once the event is played on a mission card', () => {
    const start = initialGameState(table());
    expect(toNameOf(start)).toBeNull();
    const placed = place(start);
    expect(toNameOf(placed)).toEqual({ id: 'rb', of: { kind: 'cardTitle', types: ['dilemma', 'event'] } });
  });

  // #2114: a move with no charge is no play, so it asks for nothing; the badge names the card.
  it('asks for no name after a free move onto a mission card', () => {
    const moved = gameReducer(initialGameState(table()), { type: 'move', id: 'rb', to: { zone: 'on', targetId: 'm0' } });
    expect(toNameOf(moved)).toBeNull();
  });

  it('records the name in the play, so one undo takes back both', () => {
    const placed = place(initialGameState(table()));
    const named = nameIt(placed);
    expect(named.log).toHaveLength(1);
    expect(logEntryText(named.log[0])).toMatch(new RegExp(`; named ${NAMED}$`));
    expect(named.table.missions[0].mission!.placedOn![0].named).toBe(NAMED);
    expect(toNameOf(named)).toBeNull();
    const undone = gameReducer(named, { type: 'undo' });
    expect(undone.log).toHaveLength(0);
    expect(undone.table.hand.map((c) => c.id)).toEqual(['rb']);
    expect(undone.table.hand[0].named).toBeUndefined();
  });

  it('logs a name changed later as an entry of its own', () => {
    const named = nameIt(place(initialGameState(table())));
    const changed = gameReducer(named, { type: 'setNamed', id: 'rb', named: 'Wavefront' });
    expect(changed.log).toHaveLength(2);
    expect(logEntryText(changed.log[1])).toBe(`${ROADBLOCK_TITLE} on Test Mission named Wavefront`);
    expect(gameReducer(changed, { type: 'undo' }).table.missions[0].mission!.placedOn![0].named).toBe(NAMED);
  });

  it('logs a name given from the badge after a free move as an entry of its own', () => {
    const moved = gameReducer(initialGameState(table()), { type: 'move', id: 'rb', to: { zone: 'on', targetId: 'm0' } });
    const named = gameReducer(moved, { type: 'setNamed', id: 'rb', named: NAMED });
    expect(named.log).toHaveLength(2);
    expect(logEntryText(named.log[1])).toBe(`${ROADBLOCK_TITLE} on Test Mission named ${NAMED}`);
    expect(gameReducer(named, { type: 'undo' }).table.missions[0].mission!.placedOn![0].named).toBeUndefined();
  });

  it('clears the name when the card moves', () => {
    const named = nameIt(place(initialGameState(table())));
    const moved = gameReducer(named, { type: 'move', id: 'rb', to: 'hand' });
    expect(moved.table.hand.find((c) => c.id === 'rb')!.named).toBeUndefined();
  });

  it('keeps the name in the save', () => {
    const named = nameIt(place(initialGameState(table())));
    const deck: DeckList = Object.fromEntries(
      [roadblock(), mission, person('p1', 'Alpha'), person('p2', 'Beta'), person('p3', 'Gamma')].map((c) => [
        c.card.collectorsinfo,
        { count: 1, row: c.card },
      ]),
    );
    const json = JSON.stringify(toSavedGame(named.table, deck, 'builder', undefined, undefined, named.log));
    const restored = fromSavedGame(json, deck);
    expect(restored?.table.missions[0].mission?.placedOn?.[0].named).toBe(NAMED);
    expect(logEntryText(restored!.log[0])).toMatch(new RegExp(`; named ${NAMED}$`));
  });

  // A save from before #2114: the name amended the placement's move (`RecordMove.named`).
  it('loads, renders and undoes an old save whose move holds the name', () => {
    const placedNamed = { ...roadblock(), named: NAMED };
    const before = table();
    const after = table({ hand: [], placed: [placedNamed] });
    const log: RecordEntry[] = [
      {
        kind: 'move',
        moves: [{ cards: [ROADBLOCK_TITLE], from: { kind: 'hand' }, to: { kind: 'on', card: 'Test Mission' }, named: NAMED }],
        turn: 1,
        segment: 'playAndDraw',
      },
    ];
    const deck: DeckList = Object.fromEntries(
      [roadblock(), mission, person('p1', 'Alpha'), person('p2', 'Beta'), person('p3', 'Gamma')].map((c) => [
        c.card.collectorsinfo,
        { count: 1, row: c.card },
      ]),
    );
    const json = JSON.stringify(toSavedGame(after, deck, 'builder', undefined, undefined, log));
    const restored = fromSavedGame(json, deck)!;
    expect(restored.table.missions[0].mission?.placedOn?.[0].named).toBe(NAMED);
    expect(logEntryText(restored.log[0])).toMatch(new RegExp(`, naming ${NAMED}$`));
    expect(toNameOf({ ...initialGameState(restored.table), log: restored.log })).toBeNull();
    const undone = gameReducer({ table: restored.table, log: restored.log, undo: [before], redo: [] }, { type: 'undo' });
    expect(undone.log).toHaveLength(0);
    expect(undone.table.hand.map((c) => c.id)).toEqual(['rb']);
  });

  it('lists the bot pile first, then every dilemma, then every event', () => {
    const all = [dilemma('a', 'Wavefront').card, dilemma('b', NAMED).card, roadblock().card];
    const bot = { ...table(), dilemmaPile: [dilemma('b', NAMED)] };
    expect(nameableCardTitles(bot, all, ['dilemma', 'event'])).toEqual([NAMED, 'Wavefront', ROADBLOCK_TITLE]);
  });
});

describe('the bot reads the named dilemma (#1789)', () => {
  const placed = [{ ...roadblock(), named: NAMED }];

  it('hands the bot the titles named at the attempted mission', () => {
    const t = table({ placed, hand: [] });
    expect(returnedNamesAt(tableViewOf(t).missions[0])).toEqual([NAMED]);
    expect(pileAttemptOf(pileTableInputOf(t, 0)).attempt.table.returnedHere).toEqual([NAMED]);
  });

  it('plays a named dilemma as returning to the pile with no effect', () => {
    const { attempt } = pileAttemptOf(pileTableInputOf(table({ placed, hand: [] }), 0));
    const model = modelOf(NAMED)!;
    const result = playPileStack(attempt, [model], () => 0);
    expect(result.backToPile).toBe(1);
    expect(result.stopped).toBe(0);
  });

  it('returns the revealed named dilemma to the bottom of the dilemma pile', () => {
    const t = tableReducer(table({ placed, hand: [], stack: [dilemma('d1', NAMED), dilemma('d2', 'Wavefront')], attempt: true }), {
      type: 'flip',
      id: 'd1',
    });
    expect(revealedDilemmaReturnOf(t)?.row.title).toBe(ROADBLOCK_TITLE);
    expect(pendingTriggersOf(initialGameState(t))).toEqual([]);
    const r = botResolveOf(t);
    expect(r).toMatchObject({
      resolvable: true,
      preview: `Named by ${ROADBLOCK_TITLE}: no effect; returns to the dilemma pile`,
      changes: [],
      returned: ROADBLOCK_TITLE,
      move: { to: 'dilemmaPile', position: 'bottom' },
    });
    if (!r.resolvable) throw new Error();
    const game = gameReducer(initialGameState(t), {
      type: 'resolveDilemma',
      dilemmaId: 'd1',
      dilemma: NAMED,
      changes: r.changes,
      notes: r.notes,
      move: r.move!,
      returned: r.returned!,
    });
    expect(game.table.dilemmaPile.map((c) => [c.id, c.face])).toEqual([['d1', 'up']]);
    expect(logEntryText(game.log[0])).toMatch(
      new RegExp(`^Resolved ${NAMED}: named by ${ROADBLOCK_TITLE}, no effect; it returns to the dilemma pile$`),
    );
  });

  it('does not return a dilemma of another title', () => {
    const t = tableReducer(table({ placed, hand: [], stack: [dilemma('d2', 'Wavefront')], attempt: true }), { type: 'flip', id: 'd2' });
    expect(revealedDilemmaReturnOf(t)).toBeNull();
  });

  it('does not return a dilemma named at another mission', () => {
    const t = tableReducer(table({ placed, hand: [], stack: [dilemma('d1', NAMED)], attempt: true }), { type: 'flip', id: 'd1' });
    const elsewhere: TableState = { ...t, attempt: { ...t.attempt!, missionIndex: 1 } };
    expect(revealedDilemmaReturnOf(elsewhere)).toBeNull();
  });

  // "When you name a card, you do so by card title only, not subtitle." (Glossary › naming cards, p. 18, #1974)
  it('returns a dilemma by its card title, in any case, and not one whose name only starts with it', () => {
    const titled = card(
      'd3',
      { type: 'dilemma', name: 'test snag', originalName: 'Test Snag', title: 'test snag', originalTitle: 'Test Snag', cost: '2' },
      { face: 'down' },
    );
    const named = [{ ...roadblock(), named: 'TEST SNAG' }];
    const t = tableReducer(table({ placed: named, hand: [], stack: [titled], attempt: true }), { type: 'flip', id: 'd3' });
    expect(revealedDilemmaReturnOf(t)?.row.title).toBe(ROADBLOCK_TITLE);
    const longer = card(
      'd4',
      { type: 'dilemma', name: 'test snag again', originalName: 'Test Snag Again', title: 'test snag again', cost: '2' },
      { face: 'down' },
    );
    const u = tableReducer(table({ placed: named, hand: [], stack: [longer], attempt: true }), { type: 'flip', id: 'd4' });
    expect(revealedDilemmaReturnOf(u)).toBeNull();
  });

  it('offers card titles in their printed case', () => {
    const subtitled = card('x', {
      type: 'dilemma',
      name: 'test snag (promo)',
      originalName: 'Test Snag (Promo)',
      title: 'test snag',
      originalTitle: 'Test Snag',
    }).card;
    expect(nameableCardTitles({ ...table(), opponent: undefined }, [subtitled, roadblock().card], ['dilemma', 'event'])).toEqual([
      'Test Snag',
      ROADBLOCK_TITLE,
    ]);
  });
});
