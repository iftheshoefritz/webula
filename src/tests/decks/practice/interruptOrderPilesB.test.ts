import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { cardDefinitionOf } from '../../../lib/cards';
import type { DeckList } from '../../../types';
import { MODIFIER_ROWS } from '../../../lib/modifiers';
import { costFactsSource } from '../../../lib/costModels/factsSource';
import { costFactsOf } from '../../../app/decks/practice/costFacts';

// Issue #2620 (batch 15b of #2361): My Patience Has Limits, Rule of Acquisition #239 and Lasting Peace. An interrupt's
// order is used from the hand, and its use plays it: "You may execute only one order at a time. This includes playing
// interrupts" (Rulebook v4, 2. Execute Orders, p. 10). The interrupts are the real cards; the other cards are invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const interrupt = (id: string, name: string) => card(id, { type: 'interrupt', name: name.toLowerCase(), originalName: name });
const person = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'federation',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const event = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'event', name: name.toLowerCase(), originalName: name, ...row });
const dilemma = (id: string, name: string) => card(id, { type: 'dilemma', name: name.toLowerCase(), originalName: name }, { face: 'down' });
const mission = (id: string, name: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: 'P', quadrant: 'A' });

function table(
  over: Partial<TableState> = {},
  awayTeam: CardInstance[] = [],
  under: CardInstance[] = [],
  title = 'Invented Planet',
): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', title) : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: i === 0 ? under : [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const dispatch = (state: GameState, action: GameAction): GameState => gameReducer(state, withShuffleOrders(state.table, action, state.log));
const offered = (state: GameState) => availableOrdersOf(state).map((o) => [o.instance.id, o.model.index]);
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);
const sorted = (list: string[]) => [...list].sort();
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const requirementOf = (title: string) => {
  const [row] = MODIFIER_ROWS.filter((r) => r.title === title);
  expect(row.changes.play).toBe('forbid');
  return (t: TableState) => row.condition!.holds(costFactsSource(costFactsOf(t, [])));
};

describe('My Patience Has Limits (#2620): "To play this interrupt, you must command three [Rom] personnel. Order - Lose 5 points to name a dilemma. …"', () => {
  const rom = (id: string) => person(id, `Invented Romulan ${id}`, { affiliation: 'romulan' });
  // The bot's pile: two Echoes, a Trap and a Riddle.
  const pile = () => [
    dilemma('e1', 'Invented Echoes'),
    dilemma('t1', 'Invented Trap'),
    dilemma('e2', 'Invented Echoes'),
    dilemma('r1', 'Invented Riddle'),
  ];
  const start = (opts: { score?: number; bot?: boolean; crew?: CardInstance[] } = {}) =>
    initialGameState(
      table(
        {
          hand: [interrupt('mp', 'My Patience Has Limits')],
          dilemmaPile: pile(),
          score: opts.score ?? 15,
          ...(opts.bot === false ? {} : { opponent: 'bot' as const }),
        },
        opts.crew ?? [rom('r1p'), rom('r2p'), rom('r3p')],
      ),
    );
  const used = (opts: Parameters<typeof start>[0] = {}) => dispatch(start(opts), { type: 'useOrder', id: 'mp', order: 0 });

  it('models the play requirement and the order', () => {
    expect(cardDefinitionOf('My Patience Has Limits')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    const holds = requirementOf('My Patience Has Limits');
    expect([holds(start().table), holds(start({ crew: [rom('a'), rom('b'), person('f', 'Invented Fed')] }).table)]).toEqual([true, false]);
    const s = used({ crew: [rom('a'), rom('b')] });
    expect(pendingOrderOf(s)?.condition?.status).toBe('notMet');
  });

  it('is offered in a bot game only, and not with no points to lose', () => {
    expect(offered(start())).toEqual([['mp', 0]]);
    expect(offered(start({ bot: false }))).toEqual([]);
    expect(offered(start({ score: 0 }))).toEqual([]);
  });

  it('loses 5 points and plays the interrupt, then asks for the name and the removal', () => {
    const s = used();
    expect(s.table.score).toBe(10);
    expect(pendingOrderOf(s)?.stage.lead.kind).toBe('takeNamedDilemmas');
    expect(run(s, { type: 'effectStep', name: 'Invented Echoes' })).toBe(s);
  });

  it('removes no copy, and shuffles the pile', () => {
    const done = dispatch(used(), { type: 'effectStep', name: 'Invented Echoes', remove: 'none' });
    expect(sorted(ids(done.table.dilemmaPile))).toEqual(['e1', 'e2', 'r1', 't1']);
    expect(done.table.score).toBe(10);
    expect(pendingOrderOf(done)).toBeNull();
    expect(lastText(done)).toContain("named Invented Echoes, revealed 2 copies in the bot's dilemma pile, removed no copy");
  });

  it('removes one copy for no more points', () => {
    const done = dispatch(used(), { type: 'effectStep', name: 'Invented Echoes', remove: 'one' });
    expect(sorted(ids(done.table.dilemmaPile))).toEqual(['e2', 'r1', 't1']);
    expect(done.table.discard.find((c) => c.id === 'e1')?.removedFromGame).toBe(true);
    expect(done.table.score).toBe(10);
  });

  it('removes each copy for 5 more points, once', () => {
    const done = dispatch(used(), { type: 'effectStep', name: 'Invented Echoes', remove: 'each' });
    expect(sorted(ids(done.table.dilemmaPile))).toEqual(['r1', 't1']);
    expect(done.table.discard.filter((c) => c.removedFromGame).map((c) => c.id)).toEqual(['e1', 'e2']);
    expect(done.table.score).toBe(5);
    expect(lastText(done)).toContain('removed Invented Echoes and Invented Echoes from the game, lost 5 points');
  });

  it('refuses each copy with no points left to lose', () => {
    const s = used({ score: 5 });
    expect(s.table.score).toBe(0);
    expect(run(s, { type: 'effectStep', name: 'Invented Echoes', remove: 'each' })).toBe(s);
  });

  it('names no unrevealed dilemma in the log or the save', () => {
    const done = dispatch(used(), { type: 'effectStep', name: 'Invented Echoes', remove: 'one' });
    const text = done.log.map((e) => logEntryText(e)).join('\n');
    expect(text).not.toMatch(/Trap|Riddle/);
    const saved = JSON.stringify(done.log);
    expect(saved).not.toMatch(/Trap|Riddle/);
    const cards = [...done.table.hand, ...done.table.discard, ...done.table.dilemmaPile, ...done.table.missions[0].awayTeam];
    const deck: DeckList = Object.fromEntries([...cards, mission('m0', 'Invented Planet')].map((c) => [c.id, { count: 1, row: c.card }]));
    const restored = fromSavedGame(JSON.stringify(toSavedGame(done.table, deck, 'builder', undefined, undefined, done.log)), deck)!;
    expect(restored.log.map((e) => logEntryText(e))).toEqual(done.log.map((e) => logEntryText(e)));
    expect(ids(restored.table.dilemmaPile)).toEqual(ids(done.table.dilemmaPile));
  });
});

describe('Rule of Acquisition #239 (#2620): "Order - Discard a card from hand and place a card from beneath your {Ferenginar} on top of your deck to download a card and place it beneath your Ferenginar."', () => {
  const ferenginar = card('fer', {
    type: 'mission',
    name: 'ferenginar test hub',
    originalName: 'Ferenginar Test Hub',
    title: 'Ferenginar',
    missiontype: 'P',
  });
  const start = (opts: { under?: CardInstance[]; ferenginar?: boolean } = {}) => {
    const t = table(
      {
        hand: [interrupt('roa', 'Rule of Acquisition #239'), event('h1', 'Invented Hand Card')],
        drawDeck: [event('t1', 'Invented Top'), person('d1', 'Invented Download')],
      },
      [],
      opts.under ?? [event('u1', 'Invented Beneath'), event('u2', 'Invented Beneath Two')],
    );
    return initialGameState(
      opts.ferenginar === false ? t : { ...t, missions: t.missions.map((m, i) => (i === 0 ? { ...m, mission: ferenginar } : m)) },
    );
  };

  it('models the order, with the condition "if you command {Ferenginar}"', () => {
    expect(cardDefinitionOf('Rule of Acquisition #239')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['order']);
    expect(offered(start())).toEqual([['roa', 0]]);
  });

  it('is not offered with nothing beneath Ferenginar, or with no Ferenginar', () => {
    expect(offered(start({ under: [] }))).toEqual([]);
    expect(offered(start({ ferenginar: false }))).toEqual([]);
  });

  it('discards a card, places a card from beneath Ferenginar on top of the deck, and downloads a card beneath Ferenginar', () => {
    const s = start();
    // Never the interrupt itself, and never a card that is not beneath Ferenginar.
    expect(run(s, { type: 'useOrder', id: 'roa', order: 0, picks: [['roa'], ['u1']] })).toBe(s);
    expect(run(s, { type: 'useOrder', id: 'roa', order: 0, picks: [['h1'], ['t1']] })).toBe(s);
    const used = dispatch(s, { type: 'useOrder', id: 'roa', order: 0, picks: [['h1'], ['u2']] });
    expect(ids(used.table.discard)).toEqual(['h1']);
    expect(ids(used.table.drawDeck)).toEqual(['u2', 't1', 'd1']);
    expect(ids(used.table.missions[0].underMission)).toEqual(['u1']);
    expect(lastText(used)).toContain('discarded Invented Hand Card');
    expect(lastText(used)).toContain('placed Invented Beneath Two on top of the draw deck');
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('download');
    const done = dispatch(used, { type: 'effectStep', ids: ['d1'] });
    expect(ids(done.table.missions[0].underMission)).toEqual(['u1', 'd1']);
    expect(sorted(ids(done.table.drawDeck))).toEqual(['t1', 'u2']);
    expect(ids(done.table.discard)).toEqual(['h1', 'roa']);
    expect(pendingOrderOf(done)).toBeNull();
  });
});

describe('Lasting Peace (#2620): "To play this interrupt, you must command a [Baj] Diplomacy personnel. Order - Place an equal number of [Baj] personnel and non-[Baj] personnel from your discard pile on top of your deck in any order."', () => {
  const bajoran = (id: string) => person(id, `Invented Bajoran ${id}`, { affiliation: 'bajoran' });
  const diplomat = (over: Partial<CardInstance> = {}) =>
    card(
      'dip',
      { type: 'personnel', name: 'invented diplomat', originalName: 'Invented Diplomat', affiliation: 'bajoran', skills: 'Diplomacy' },
      over,
    );
  const start = (awayTeam: CardInstance[] = [diplomat()]): GameState =>
    initialGameState(
      table(
        {
          hand: [interrupt('lp', 'Lasting Peace')],
          drawDeck: [event('t1', 'Invented Top')],
          discard: [
            bajoran('b1'),
            bajoran('b2'),
            person('f1', 'Invented Fed One'),
            person('f2', 'Invented Fed Two'),
            event('e1', 'Invented Event'),
          ],
        },
        awayTeam,
      ),
    );
  const used = (s = start()) => dispatch(s, { type: 'useOrder', id: 'lp', order: 0 });

  it('requires an unstopped [Baj] personnel with Diplomacy', () => {
    const holds = requirementOf('Lasting Peace');
    expect(holds(start().table)).toBe(true);
    expect(holds(start([diplomat({ stopped: true })]).table)).toBe(false);
    expect(holds(start([bajoran('b9')]).table)).toBe(false);
    expect(offered(start())).toEqual([['lp', 0]]);
  });

  it('puts the picked cards on top of the deck, the last one picked on the very top, with no shuffle', () => {
    const done = dispatch(used(), { type: 'effectStep', ids: ['f2', 'b1'] });
    expect(ids(done.table.drawDeck)).toEqual(['b1', 'f2', 't1']);
    expect(ids(done.table.discard)).toEqual(['b2', 'f1', 'e1', 'lp']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(lastText(done)).toContain('from the discard pile onto the top of the draw deck');
  });

  it('refuses an unequal pick and a card that is no personnel, and allows two of each or none', () => {
    const s = used();
    expect(dispatch(s, { type: 'effectStep', ids: ['b1'] })).toBe(s);
    expect(dispatch(s, { type: 'effectStep', ids: ['b1', 'b2', 'f1'] })).toBe(s);
    expect(dispatch(s, { type: 'effectStep', ids: ['b1', 'e1'] })).toBe(s);
    expect(ids(dispatch(s, { type: 'effectStep', ids: ['b1', 'b2', 'f1', 'f2'] }).table.drawDeck)).toEqual(['f2', 'f1', 'b2', 'b1', 't1']);
    const none = dispatch(s, { type: 'effectStep', ids: [] });
    expect(ids(none.table.drawDeck)).toEqual(['t1']);
    expect(pendingOrderOf(none)).toBeNull();
  });
});
