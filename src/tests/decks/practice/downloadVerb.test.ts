// Issue #2357 (7b1 of #2297): the verb download into the hand and onto the draw deck. Rulebook v4, Play and Draw Cards ›
// Important Game Terms (p. 9): "Download: This word allows you to look through your deck for the specified card, reveal
// that card to all players so they can verify that the correct card was downloaded, place it in your hand, and shuffle
// the remaining cards in your deck." The cards move through the
// move primitive, the record keeps the shape the kind wrote, so a saved game reads the same, and each download emits
// `downloaded`, with the cards and where they went. The cards are invented.
import { downloadAboard, downloadIntoAwayTeam, downloadIntoHand, downloadOntoDrawDeck } from '../../../app/decks/practice/game/download';
import { moveCards } from '../../../app/decks/practice/game/move';
import type { PendingOrder } from '../../../app/decks/practice/game/pending';
import { isPlayEffectRecord, type EffectStepRecord, type RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { recordStepName, runStage } from '../../../app/decks/practice/game/runStage';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { downloadedEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { download, shuffle, stagesOf, type DownloadInstruction, type Instruction } from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';
import { TIMING_EVENTS } from '../../../lib/cards';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string): CardInstance => ({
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
  } as CardInstance['card'],
  face: 'down',
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The hand holds h1; the draw deck the events d0 and d1 and the equipment q0.
const table = (): TableState => ({
  ...initialTableState,
  hand: [{ ...card('h1', 'event'), face: 'up' }],
  drawDeck: [card('d0', 'event'), card('q0', 'equipment'), card('d1', 'event')],
});

const orderUsed = (...steps: EffectStepRecord[]): RecordEntry => ({
  kind: 'orderUsed',
  turn: 1,
  id: 'src',
  card: 'src',
  order: 0,
  effect: { steps },
});
const order = (steps: Instruction[], i = 0) => ({
  kind: 'order' as const,
  pending: { id: 'src' } as PendingOrder,
  stage: stagesOf(steps)[i],
});
const events = (upTo: number) => download(upTo, 'an event', [{ types: ['event'] }]);
const onTop: DownloadInstruction = { ...events(1), to: { kind: 'drawDeckTop' } };

describe('the verb download into the hand and onto the draw deck (#2357)', () => {
  it('keeps the kind, its builder and its record name, and has a step of its own', () => {
    expect(events(2)).toMatchObject({ kind: 'download', to: { kind: 'hand' } });
    expect(recordStepName(events(2))).toBe('download');
    expect(STEP_OF_EVENT.downloaded).toBe('cards.downloaded');
    expect(TIMING_EVENTS).toContain('cards.downloaded');
  });

  it('moves the cards from the draw deck into the hand through the move primitive, and onto the deck after the shuffle', () => {
    const t = table();
    const hand = downloadIntoHand(t, ['d1', 'd0'])!;
    expect(ids(hand.hand)).toEqual(['h1', 'd1', 'd0']);
    expect(ids(hand.drawDeck)).toEqual(['q0']);
    expect(ids(downloadOntoDrawDeck(hand, 'd1')!.drawDeck)).toEqual(['d1', 'q0']);
    // A card not in the draw deck is refused, and nothing moves.
    expect(downloadIntoHand(t, ['d0', 'h1'])).toBeNull();
    // A stage: into the hand, then the shuffle in the order the action carries.
    const ran = runStage(initialGameState(t), order([events(2), shuffle()]), { ids: ['d0', 'd1'], order: ['q0'] })!;
    expect(ids(ran.table.hand)).toEqual(['h1', 'd0', 'd1']);
    expect(ran.record).toEqual({ step: 'download', cards: ['d0', 'd1'] });
    // Onto the top of the draw deck: the shuffle leaves it on top.
    const top = runStage(initialGameState(t), order([onTop, shuffle()]), { ids: ['d1'], order: ['q0', 'd0'] })!;
    expect(ids(top.table.drawDeck)).toEqual(['d1', 'q0', 'd0']);
    expect(ids(top.table.hand)).toEqual(['h1']);
    expect(top.record).toEqual({ step: 'download', cards: ['d1'], placed: 'on top of the draw deck' });
  });

  it('reads its event from each record shape the kind wrote', () => {
    const t = table();
    const inHand = { ...t, hand: [...t.hand, card('d0', 'event')] };
    expect(downloadedEventsOf(inHand, { steps: [{ step: 'download', cards: ['d0'] } as EffectStepRecord] })).toEqual([
      { kind: 'downloaded', cards: [{ id: 'd0', name: 'd0' }], to: 'hand' },
    ]);
    expect(
      downloadedEventsOf(t, { steps: [{ step: 'download', cards: ['d1'], placed: 'on top of the draw deck' } as EffectStepRecord] }),
    ).toEqual([{ kind: 'downloaded', cards: [{ id: 'd1', name: 'd1' }], to: 'drawDeckTop' }]);
    expect(gameEventsOf(orderUsed({ step: 'download', cards: ['d0'], shuffled: false } as EffectStepRecord), inHand)).toEqual([
      { kind: 'downloaded', cards: [{ id: 'd0', name: 'd0' }], to: 'hand', step: 'cards.downloaded' },
    ]);
    // No card, or skipped: none.
    const none = (s: EffectStepRecord) => expect(downloadedEventsOf(t, { steps: [s] })).toEqual([]);
    none({ step: 'download', cards: [] } as EffectStepRecord);
    none({ step: 'download', skipped: true } as EffectStepRecord);
  });

  it('replays a saved stage of the old shape to the same table, log line and the new event', () => {
    // A save from `main` holds the action `{ ids, order }` of a download stage onto the top of the draw deck and the
    // record `download` with `placed`.
    const ran = runStage(initialGameState(table()), order([onTop, shuffle()]), { ids: ['d0'], order: ['d1', 'q0'] })!;
    expect(ids(ran.table.drawDeck)).toEqual(['d0', 'd1', 'q0']);
    const old = { step: 'download', cards: ['d0'], placed: 'on top of the draw deck' } as EffectStepRecord;
    expect(ran.record).toEqual(old);
    expect(isPlayEffectRecord({ steps: [old] })).toBe(true);
    expect(logEntryText(orderUsed(old))).toContain('downloaded d0');
    expect(logEntryText(orderUsed(old))).toContain('placed it on top of the draw deck');
    expect(gameEventsOf(orderUsed(old), ran.table)).toContainEqual({
      kind: 'downloaded',
      cards: [{ id: 'd0', name: 'd0' }],
      to: 'drawDeckTop',
      step: 'cards.downloaded',
    });
  });

  it('refuses a stage whose pick does not fit, and leaves the table unchanged', () => {
    const t = table();
    const state = initialGameState(t);
    // The equipment fails the test; three cards are more than the step takes; a card not in the draw deck.
    expect(runStage(state, order([events(2), shuffle()]), { ids: ['q0'] })).toBeNull();
    expect(runStage(state, order([events(2), shuffle()]), { ids: ['d0', 'd1', 'q0'] })).toBeNull();
    expect(runStage(state, order([events(2), shuffle()]), { ids: ['h1'] })).toBeNull();
    expect(ids(t.hand)).toEqual(['h1']);
    expect(ids(t.drawDeck)).toEqual(['d0', 'q0', 'd1']);
  });
});

// Issue #2358 (7b2 of #2297): the other destinations of the verb download, to a place and with play.
const named = (id: string, type: string, name: string): CardInstance => {
  const c = card(id, type);
  return { ...c, face: 'up', card: { ...c.card, name, originalName: name } as CardInstance['card'] };
};
const slotWith = (over: Partial<TableState['missions'][number]>) => ({ ...initialTableState.missions[0], ...over });
// Mission m0 with the away team p1 and the ship s1, crewed by c1; the draw deck holds d0, q0, a second Odo (o2) and d1;
// the core holds k0, with the card pl placed on it.
const placesTable = (): TableState => ({
  ...table(),
  core: [{ ...named('k0', 'event', 'k0'), placedOn: [named('pl', 'equipment', 'pl')] }],
  drawDeck: [card('d0', 'event'), card('q0', 'equipment'), named('o2', 'personnel', 'Odo'), card('d1', 'event')],
  missions: [
    slotWith({
      mission: named('m0', 'mission', 'm0'),
      awayTeam: [named('p1', 'personnel', 'Odo')],
      ships: [{ ...named('s1', 'ship', 's1'), crew: [named('c1', 'personnel', 'c1')] }],
    }),
    ...initialTableState.missions.slice(1),
  ],
});
const stage = (...steps: Instruction[]) => stagesOf(steps)[0];
const spend = (...steps: Instruction[]) => ({ kind: 'spend' as const, slot: 0, stage: stage(...steps) });
const downloadedOf = (t: TableState, ...steps: EffectStepRecord[]) => downloadedEventsOf(t, { steps });

describe('the verb download to a place and with play (#2358)', () => {
  it('moves the cards into the away team of a spend and aboard a ship through the move primitive', () => {
    const t = placesTable();
    const team = downloadIntoAwayTeam(t, ['d1', 'd0'], 0)!;
    expect(ids(team.missions[0].awayTeam)).toEqual(['p1', 'd1', 'd0']);
    expect(ids(team.drawDeck)).toEqual(['q0', 'o2']);
    const aboard = downloadAboard(t, 'q0', 's1')!;
    expect(ids(aboard.missions[0].ships[0].crew ?? [])).toEqual(['c1', 'q0']);
    // A card not in the draw deck is refused, and nothing moves.
    expect(downloadIntoAwayTeam(t, ['d0', 'h1'], 0)).toBeNull();
    expect(downloadAboard(t, 'h1', 's1')).toBeNull();
  });

  it('dispatches the charged move of a download with play, and only that move', () => {
    const t = placesTable();
    const move = { type: 'move' as const, id: 'q0', to: { zone: 'crew' as const, shipId: 's1' }, cost: 0 };
    const played = downloadAboard(t, 'q0', 's1', move)!;
    expect(ids(played.missions[0].ships[0].crew ?? [])).toEqual(['c1', 'q0']);
    // A charged move of another card, or to another ship, is refused.
    expect(downloadAboard(t, 'd0', 's1', move)).toBeNull();
    expect(downloadAboard(t, 'q0', 's2', move)).toBeNull();
  });

  it('reads its event from each record shape the kind wrote', () => {
    const t = placesTable();
    const team = downloadIntoAwayTeam(t, ['d0'], 0)!;
    expect(downloadedOf(team, { step: 'download', cards: ['d0'], placed: 'into its away team' } as EffectStepRecord)).toEqual([
      { kind: 'downloaded', cards: [{ id: 'd0', name: 'd0' }], to: 'awayTeam' },
    ]);
    const aboard = downloadAboard(t, 'q0', 's1')!;
    expect(downloadedOf(aboard, { step: 'download', cards: ['q0'], placed: 'aboard s1' } as EffectStepRecord)).toEqual([
      { kind: 'downloaded', cards: [{ id: 'q0', name: 'q0' }], to: 'aboard' },
    ]);
    // A copy of a commanded personnel, into the hand.
    const copied = downloadIntoHand(t, ['o2'])!;
    expect(downloadedOf(copied, { step: 'download', cards: ['Odo'], copyOf: 'Odo' } as EffectStepRecord)).toEqual([
      { kind: 'downloaded', cards: [{ id: 'o2', name: 'Odo' }], to: 'hand' },
    ]);
    // The place destinations (`placeDownloaded`).
    const core = moveCards(t, ['d0'], { to: 'core' })!;
    expect(downloadedOf(core, { step: 'download', cards: ['d0'], placed: 'in the core' } as EffectStepRecord)).toEqual([
      { kind: 'downloaded', cards: [{ id: 'd0', name: 'd0' }], to: 'core' },
    ]);
    const on = moveCards(t, ['q0'], { to: { zone: 'on', targetId: 'k0' } })!;
    expect(downloadedOf(on, { step: 'download', cards: ['q0'], placed: 'on k0' } as EffectStepRecord)).toEqual([
      { kind: 'downloaded', cards: [{ id: 'q0', name: 'q0' }], to: 'on' },
    ]);
    const present = moveCards(t, ['q0'], { to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } })!;
    expect(downloadedOf(present, { step: 'download', cards: ['q0'], placed: 'present with Odo' } as EffectStepRecord)).toEqual([
      { kind: 'downloaded', cards: [{ id: 'q0', name: 'q0' }], to: 'presentWith' },
    ]);
    // One into the core and the other to the discard pile (`each`, `discarded`).
    const both = moveCards(moveCards(t, ['d0'], { to: 'core' })!, ['d1'], { to: 'discard' })!;
    expect(
      downloadedOf(both, { step: 'download', cards: ['d0', 'd1'], placed: 'in the core', discarded: 'd1' } as EffectStepRecord),
    ).toEqual([
      { kind: 'downloaded', cards: [{ id: 'd0', name: 'd0' }], to: 'core' },
      { kind: 'downloaded', cards: [{ id: 'd1', name: 'd1' }], to: 'discardPile' },
    ]);
    // A `placed` no download writes gives none.
    expect(downloadedOf(t, { step: 'download', cards: ['d0'], placed: 'somewhere else' } as EffectStepRecord)).toEqual([]);
  });

  it('gives downloaded aboard and played for a download with play, whose move from the draw deck is in the same entry', () => {
    const t = placesTable();
    const after = downloadAboard(t, 'q0', 's1', { type: 'move', id: 'q0', to: { zone: 'crew', shipId: 's1' }, cost: 0 })!;
    const entry: RecordEntry = {
      kind: 'move',
      turn: 1,
      moves: [{ cards: ['q0'], from: { kind: 'drawDeck' }, to: { kind: 'crew', ship: 's1' }, costs: [0] } as never],
      effectOf: {
        target: { entry: 0 } as never,
        card: 'src',
        effect: { steps: [{ step: 'download', cards: ['q0'], shuffled: false } as EffectStepRecord] },
      },
    };
    const events = gameEventsOf(entry, after);
    expect(events.filter((e) => e.kind === 'downloaded')).toEqual([
      { kind: 'downloaded', cards: [{ id: 'q0', name: 'q0' }], to: 'aboard', step: 'cards.downloaded' },
    ]);
    expect(events.filter((e) => e.kind === 'played')).toHaveLength(1);
  });

  it('replays a saved stage of the old shape into the away team to the same table, log line and the new event', () => {
    // A save from `main` holds the action `{ ids }` of a mission spend's download and the record with `placed`.
    const ran = runStage(initialGameState(placesTable()), spend({ ...events(1), to: { kind: 'thisAwayTeam' } }), { ids: ['d0'] })!;
    expect(ids(ran.table.missions[0].awayTeam)).toEqual(['p1', 'd0']);
    expect(ids(ran.table.drawDeck)).toEqual(['q0', 'o2', 'd1']);
    const old = { step: 'download', cards: ['d0'], placed: 'into its away team', shuffled: false } as EffectStepRecord;
    expect(ran.record).toEqual(old);
    expect(logEntryText(orderUsed(old))).toContain('downloaded d0');
    expect(logEntryText(orderUsed(old))).toContain('into its away team');
    expect(gameEventsOf(orderUsed(old), ran.table)).toContainEqual({
      kind: 'downloaded',
      cards: [{ id: 'd0', name: 'd0' }],
      to: 'awayTeam',
      step: 'cards.downloaded',
    });
  });

  it('replays a saved copy of a commanded personnel into the hand', () => {
    const copy: DownloadInstruction = { ...events(1), of: { kind: 'copyOfCommanded' } } as DownloadInstruction;
    const ran = runStage(initialGameState(placesTable()), order([copy]), { personnelId: 'p1' })!;
    expect(ids(ran.table.hand)).toEqual(['h1', 'o2']);
    expect(ran.record).toEqual({ step: 'download', cards: ['Odo'], copyOf: 'Odo', shuffled: false });
    expect(gameEventsOf(orderUsed(ran.record), ran.table)).toContainEqual({
      kind: 'downloaded',
      cards: [{ id: 'o2', name: 'Odo' }],
      to: 'hand',
      step: 'cards.downloaded',
    });
  });

  it('refuses a stage whose pick does not fit, and leaves the table unchanged', () => {
    const t = placesTable();
    const state = initialGameState(t);
    const toTeam = { ...events(1), to: { kind: 'thisAwayTeam' as const } };
    // Not a spend; a card not in the draw deck; a commanded personnel with no copy in the draw deck.
    expect(runStage(state, order([toTeam]), { ids: ['d0'] })).toBeNull();
    expect(runStage(state, spend(toTeam), { ids: ['h1'] })).toBeNull();
    expect(
      runStage(state, order([{ ...events(1), of: { kind: 'copyOfCommanded' } } as DownloadInstruction]), { personnelId: 'c1' }),
    ).toBeNull();
    expect(ids(t.hand)).toEqual(['h1']);
    expect(ids(t.missions[0].awayTeam)).toEqual(['p1']);
    expect(ids(t.drawDeck)).toEqual(['d0', 'q0', 'o2', 'd1']);
  });
});
