// Issue #2643 (part 19a of #2608, a batch of #2361): two interrupts of the hand that answer a mission attempt, The First
// of Many on a stop while the attempt is in progress, and Data Laughing at its end.
//
// "c. Active Player shows all requirements needed to complete the mission. If he or she cannot, all of the personnel
// involved are stopped and all "When . . . fail a mission attempt" triggers and "When . . . mission attempt fails"
// triggers process." (Rulebook v4, Glossary › attempting missions, 5.c, p. 16)
//
// The two cards are real rows of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingTriggerOf, triggerUnstopCandidatesOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import {
  attemptingCards,
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import type { UnstopInstruction } from '../../../lib/effectSteps';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const FIRST = 'The First of Many';
const LAUGHING = 'Data Laughing';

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
const person = (id: string, affiliation: string, stopped = false): CardInstance => ({
  ...card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Diplomacy', affiliation }),
  ...(stopped ? { stopped: true } : {}),
});
const borg = (id: string, stopped = false) => person(id, 'Borg', stopped);
const fed = (id: string, stopped = false) => person(id, 'Federation', stopped);
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const dilemma = (id: string) => card(id, 'dilemma', { dilemmatype: 'p' });

// A solo table: the mission `slots[i]` at slot i, the rest empty, with `hand` and a draw deck of two cards.
function soloTable(slots: Partial<MissionSlot>[], hand: CardInstance[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand,
    drawDeck: [card('top', 'event'), card('next', 'event')],
    dilemmaPile: ['pit', 'wall'].map((id) => ({ ...dilemma(id), face: 'down' as const })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}
const planet = (id: string) => card(id, 'mission', { missiontype: 'p', quadrant: 'a' });

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const offerOf = (game: GameState, name: string): TriggerOffer | undefined => pendingTriggersOf(game).find((o) => o.name === name);
const use = (game: GameState, name: string, extra: Record<string, unknown> = {}): GameState => {
  const offer = offerOf(game, name);
  if (!offer) throw new Error(`no offer of ${name}`);
  return dispatch(game, { type: 'useTrigger', target: offer.target, ...extra } as GameAction);
};
const stoppedIds = (game: GameState, slot = 0): string[] => game.table.missions[slot].awayTeam.filter((c) => c.stopped).map((c) => c.id);
const attempt = (personnel: number): GameAction => ({ type: 'startAttempt', missionIndex: 0, personnel, subtract: 0 });
const stop = (...ids: string[]): GameAction => ({ type: 'setStopped', ids, stopped: true });
const complete: GameAction = { type: 'setMissionCompleted', missionIndex: 0, completed: true };
const end: GameAction = { type: 'endAttempt' };

describe('The First of Many (#2643)', () => {
  // "When your Borg is stopped while attempting a mission, discard the top card of your deck to unstop one of your
  // other stopped Borg present. The Borg you unstop joins the mission attempt."
  const TEXT =
    'When your Borg is stopped while attempting a mission, discard the top card of your deck to unstop one of your other stopped Borg present. The Borg you unstop joins the mission attempt.';
  const team = () => [borg('b1'), borg('b2'), borg('b3', true), fed('f1', true), borg('b4')];
  const table = (slots: Partial<MissionSlot>[] = [], extra: Partial<TableState> = {}) =>
    soloTable([{ mission: planet('rock'), awayTeam: team() }, ...slots], [real('tfom', FIRST)], extra);
  const stoppedInAttempt = (...ids: string[]) => run(initialGameState(table()), attempt(3), stop(...(ids.length ? ids : ['b1'])));

  it('is offered from the hand, as a may, on a stop of a Borg during the attempt, quoting the card', () => {
    const offer = offerOf(stoppedInAttempt(), FIRST)!;
    expect(offer).toBeDefined();
    expect(offer.row.text).toBe(TEXT);
    expect(offer.row.may).toBe(true);
    expect(offer.event).toMatchObject({ kind: 'stopped', attempt: { missionIndex: 0 } });
  });

  it('is not offered on the stop of a non-Borg, nor outside an attempt', () => {
    const fedStopped = run(
      initialGameState(soloTable([{ mission: planet('rock'), awayTeam: [...team(), fed('f2')] }], [real('tfom', FIRST)])),
      attempt(4),
      stop('f2'),
    );
    expect(offerOf(fedStopped, FIRST)).toBeUndefined();
    expect(offerOf(run(initialGameState(table()), stop('b1')), FIRST)).toBeUndefined();
  });

  it('is not offered on the stop of a fail (5.c), which comes after the attempt ended', () => {
    const failed = run(initialGameState(table()), attempt(3), end);
    expect(failed.table.attempt).toBeUndefined();
    expect(stoppedIds(failed)).toEqual(['b1', 'b2', 'b3', 'f1', 'b4']);
    expect(offerOf(failed, FIRST)).toBeUndefined();
  });

  it('is not offered with no other stopped Borg present', () => {
    const alone = run(
      initialGameState(
        soloTable(
          [
            { mission: planet('rock'), awayTeam: [borg('b1'), borg('b2'), fed('f1', true)] },
            // A stopped Borg at another mission is not present.
            { mission: planet('far'), awayTeam: [borg('b9', true)] },
          ],
          [real('tfom', FIRST)],
        ),
      ),
      attempt(2),
      stop('b1'),
    );
    expect(offerOf(alone, FIRST)).toBeUndefined();
  });

  it('discards the top card of the deck, and unstops one other stopped Borg present, never the one just stopped', () => {
    const game = stoppedInAttempt();
    const used = use(game, FIRST);
    expect(used.table.discard.map((c) => c.id)).toContain('top');
    expect(used.table.drawDeck.map((c) => c.id)).toEqual(['next']);
    const pending = pendingTriggerOf(used)!;
    expect(pending.stage.lead.kind).toBe('unstop');
    const candidates = triggerUnstopCandidatesOf(used, pending, pending.stage.lead as UnstopInstruction).map((c) => c.id);
    expect(candidates).toEqual(['b3']);

    const done = dispatch(used, { type: 'effectStep', ids: ['b3'] });
    expect(stoppedIds(done)).toEqual(['b1', 'f1']);
    // It joins the attempt: an unstopped personnel of the attempting group.
    const attempting = (attemptingCards(done.table, 0) ?? []).filter((c) => !c.stopped).map((c) => c.id);
    expect(attempting).toContain('b3');
    expect(done.table.discard.map((c) => c.id)).toContain('tfom');
  });

  it('gives no offer with an empty deck, which cannot pay the cost', () => {
    const game = run(initialGameState(table([], { drawDeck: [] })), attempt(3), stop('b1'));
    expect(offerOf(game, FIRST)).toBeUndefined();
  });
});

describe('Data Laughing (#2643)', () => {
  // "When a mission attempt that began with six or more personnel ends, each player may discard a card from hand to
  // draw three cards."
  const TEXT =
    'When a mission attempt that began with six or more personnel ends, each player may discard a card from hand to draw three cards.';
  const people = (n: number, stopped: string[] = []) =>
    Array.from({ length: n }, (_, i) => fed(`p${i + 1}`, stopped.includes(`p${i + 1}`)));
  const hand = () => [real('dl', LAUGHING), card('chaff', 'event')];
  const table = (awayTeam: CardInstance[]) =>
    soloTable([{ mission: planet('rock'), awayTeam }], hand(), {
      drawDeck: ['d1', 'd2', 'd3', 'd4'].map((id) => card(id, 'event')),
    });

  it('is offered at the fail of an attempt that began with six, quoting the card', () => {
    const failed = run(initialGameState(table(people(6))), attempt(6), end);
    const offer = offerOf(failed, LAUGHING)!;
    expect(offer).toBeDefined();
    expect(offer.row.text).toBe(TEXT);
    expect(offer.row.may).toBe(true);
    expect(offer.event).toMatchObject({ kind: 'attemptFailed', began: 6 });
  });

  it('is offered at the completion of an attempt that began with six', () => {
    const completed = run(initialGameState(table(people(7))), attempt(7), complete);
    expect(offerOf(completed, LAUGHING)?.event).toMatchObject({ kind: 'missionCompleted', began: 7 });
  });

  it('is not offered at an attempt that began with five, even after a sixth joined', () => {
    // p6 is stopped as the attempt begins, so five begin it; unstopped later, six attempt.
    const game = run(initialGameState(table(people(6, ['p6']))), attempt(5), { type: 'setStopped', ids: ['p6'], stopped: false });
    expect(offerOf(run(game, end), LAUGHING)).toBeUndefined();
    expect(offerOf(run(game, complete), LAUGHING)).toBeUndefined();
  });

  it('is not offered at a completion outside an attempt', () => {
    expect(offerOf(run(initialGameState(table(people(6))), complete), LAUGHING)).toBeUndefined();
  });

  it('discards a card from hand, not itself, to draw three cards', () => {
    const failed = run(initialGameState(table(people(6))), attempt(6), end);
    const used = use(failed, LAUGHING, { ids: ['chaff'] });
    const done = pendingTriggerOf(used) ? dispatch(used, { type: 'effectStep' }) : used;
    expect(done.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining(['chaff', 'dl']));
    expect(done.table.hand.map((c) => c.id)).toEqual(['d1', 'd2', 'd3']);
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(['d4']);
  });
});
