import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { responseWindowOf } from '../../../app/decks/practice/responseWindow';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { TRIGGER_ROWS, type RowResponse, type TriggerRow } from '../../../lib/triggers';

// Issue #2006: the response window of the "When" responses to an event, a test per rule of Rulebook v4, Glossary ›
// actions › Response actions, p. 15, and › playing a card, steps 3–9, p. 18. No prevent row is modelled yet, so the
// tests that need one classify a real row as a prevent (`mockKinds`). The cards of the tables are invented, but for
// the titles of the rows.

const mockKinds: Record<string, RowResponse> = {};
jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  return { ...actual, responseOfRow: (row: TriggerRow) => mockKinds[row.title] ?? actual.responseOfRow(row) };
});
jest.mock('posthog-js', () => ({ capture: jest.fn() }));

afterEach(() => Object.keys(mockKinds).forEach((k) => delete mockKinds[k]));

// --- the order of the window, on offers alone ---

const offer = (title: string, source: TriggerRow['source'] = 'core', k = 0): TriggerOffer =>
  ({
    target: { entry: 0, source: `${title}-${k}`, row: 0, event: { kind: 'played', n: 0 } },
    row: { title, source } as TriggerRow,
    event: { kind: 'played' },
    source: null,
    name: title,
  }) as unknown as TriggerOffer;
const kinds: Record<string, RowResponse> = {
  cost: { kind: 'costModifier', mandatory: false },
  mustPrevent: { kind: 'prevent', mandatory: true },
  mayPrevent: { kind: 'prevent', mandatory: false },
  must: { kind: 'other', mandatory: true },
  may: { kind: 'other', mandatory: false },
};
const windowOf = (offers: TriggerOffer[]) => {
  const w = responseWindowOf(offers, (o) => kinds[o.row.title]);
  return w && { stage: w.stage, offers: w.offers.map((o) => o.name), pass: w.pass.map((o) => o.name) };
};

describe('the order of a response window (#2006)', () => {
  it('has no window with no offer', () => {
    expect(windowOf([])).toBeNull();
  });

  it('"Cost modifiers … occur before a card\'s cost is paid, and before any other response action"', () => {
    expect(windowOf([offer('may'), offer('mustPrevent'), offer('cost')])).toEqual({
      stage: 'costModifier',
      offers: ['cost'],
      pass: ['cost'],
    });
  });

  it('prevents "are taken after costs are paid, but before any other response action can be taken", mandatory first', () => {
    expect(windowOf([offer('must'), offer('mayPrevent'), offer('mustPrevent')])).toEqual({
      stage: 'prevent',
      offers: ['mustPrevent'],
      pass: [],
    });
    expect(windowOf([offer('must'), offer('mayPrevent')])).toEqual({ stage: 'prevent', offers: ['mayPrevent'], pass: ['mayPrevent'] });
  });

  it('"each player chooses any one of his or her mandatory response actions": the mandatory ones, all at once, before the optional', () => {
    expect(windowOf([offer('may'), offer('must', 'core', 0), offer('must', 'core', 1)])).toEqual({
      stage: 'mandatory',
      offers: ['must', 'must'],
      pass: [],
    });
  });

  it('"The opportunity to take response actions ends when all players pass consecutively": Pass skips the optional ones', () => {
    expect(windowOf([offer('may', 'core', 0), offer('may', 'core', 1)])).toEqual({
      stage: 'optional',
      offers: ['may', 'may'],
      pass: ['may', 'may'],
    });
  });

  it("offers a bot's response after the player's, in turn order", () => {
    const w = responseWindowOf([offer('may', 'botDeck'), offer('may', 'core')], (o) => kinds[o.row.title]);
    expect(w?.offers.map((o) => o.row.source)).toEqual(['core', 'botDeck']);
  });
});

describe('the response kinds of the rows (#2006)', () => {
  it('"All interrupt response actions are optional": every row played from the hand is', () => {
    const { responseOfRow } = jest.requireActual('../../../lib/triggers');
    const hand = TRIGGER_ROWS.filter((r) => r.source === 'hand');
    expect(hand.length).toBeGreaterThan(0);
    expect(hand.filter((r) => responseOfRow(r).mandatory).map((r) => r.title)).toEqual([]);
  });

  it('"optional response actions use the word \'may\'. Mandatory response actions do not"', () => {
    const { responseOfRow } = jest.requireActual('../../../lib/triggers');
    expect(TRIGGER_ROWS.filter((r) => responseOfRow(r).mandatory === r.may).map((r) => r.title)).toEqual([]);
  });
});

// --- the window on the table ---

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
});
const event = (id: string, name: string) => card(id, { type: 'event', name: name.toLowerCase(), originalName: name, cost: '1' });
const mission = (id: string, name: string, quadrant: string, missiontype = 'p', extra: Record<string, unknown> = {}) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant, ...extra });
const HQ = mission('hq', 'Home Base', 'a', 'h');
const FAR = mission('far', 'Far Rock', 'g', 'p', { affiliation: '[Fed][Kli]', skills: 'Diplomacy', points: '35' });

function table(placedOnHq: CardInstance[] = [], ships: CardInstance[] = []): TableState {
  const missions = [{ ...HQ, placedOn: placedOnHq }, FAR];
  return {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: i === 1 ? ships : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const complete = (game: GameState): GameState => send(game, { type: 'setMissionCompleted', missionIndex: 1, completed: true });
const inWindow = (game: GameState) => (triggerWindowOf(game)?.offers ?? []).map((o) => `${o.name}@${o.target.source}`).sort();
const targetOf = (game: GameState, source: string) => triggerWindowOf(game)!.offers.find((o) => o.target.source === source)!.target;

// Distant Exploration, on the headquarters, and U.S.S. Enterprise-E Federation Envoy, at the completed [Fed] mission,
// both score on the completion, with no "may": mandatory.
const DISTANT = event('dx', 'Distant Exploration');
const DISTANTS = [event('dx1', 'Distant Exploration'), event('dx2', 'Distant Exploration')];
const ENVOY = card('envoy', {
  type: 'ship',
  name: 'u.s.s. enterprise-e',
  originalName: 'U.S.S. Enterprise-E Federation Envoy',
  cost: '6',
  affiliation: 'federation',
});

describe('the response window on the table (#2006)', () => {
  it('reads as before with no window rule in play: every offer of one stage stands, as #1904 offered them', () => {
    const done = complete(initialGameState(table([DISTANT])));
    expect(inWindow(done)).toEqual(['Distant Exploration@dx']);
    expect(pendingTriggersOf(done)).toHaveLength(1);
  });

  it('"he or she must perform that action once for each copy": two copies, two mandatory offers', () => {
    const done = complete(initialGameState(table(DISTANTS)));
    expect(inWindow(done)).toEqual(['Distant Exploration@dx1', 'Distant Exploration@dx2']);
    expect(triggerWindowOf(done)?.stage).toBe('mandatory');
  });

  it('holds the optional offers until the mandatory ones are taken or skipped, and refuses them before', () => {
    mockKinds['U.S.S. Enterprise-E Federation Envoy'] = { kind: 'other', mandatory: false };
    const done = complete(initialGameState(table(DISTANTS, [ENVOY])));
    expect(pendingTriggersOf(done)).toHaveLength(3);
    expect(inWindow(done)).toEqual(['Distant Exploration@dx1', 'Distant Exploration@dx2']);
    const optional = pendingTriggersOf(done).find((o) => o.target.source === 'envoy')!.target;
    expect(gameReducer(done, { type: 'useTrigger', target: optional })).toBe(done);
    expect(gameReducer(done, { type: 'skipTrigger', target: optional })).toBe(done);
    expect(gameReducer(done, { type: 'passTriggers' })).toBe(done);
    // The player picks the order of the mandatory ones.
    const first = send(done, { type: 'useTrigger', target: targetOf(done, 'dx2') });
    expect(inWindow(first)).toEqual(['Distant Exploration@dx1']);
    const both = send(first, { type: 'skipTrigger', target: targetOf(first, 'dx1') });
    expect(inWindow(both)).toEqual(['U.S.S. Enterprise-E Federation Envoy@envoy']);
    expect(triggerWindowOf(both)?.pass.map((o) => o.target.source)).toEqual(['envoy']);
  });

  it('closes on Pass, in one entry that one undo takes back', () => {
    mockKinds['Distant Exploration'] = { kind: 'other', mandatory: false };
    const done = complete(initialGameState(table(DISTANTS)));
    const passed = send(done, { type: 'passTriggers' });
    expect(passed.table).toBe(done.table);
    expect(passed.log).toHaveLength(done.log.length + 1);
    expect(logEntryText(passed.log[passed.log.length - 1])).toBe('Passed: Distant Exploration, Distant Exploration');
    expect(pendingTriggersOf(passed)).toEqual([]);
    expect(gameReducer(passed, { type: 'passTriggers' })).toBe(passed);
    const back = gameReducer(passed, { type: 'undo' });
    expect(back.log).toEqual(done.log);
    expect(inWindow(back)).toEqual(['Distant Exploration@dx1', 'Distant Exploration@dx2']);
  });

  it('"If a card, action, or effect is prevented, no further response actions to that card, action, or effect may be taken"', () => {
    mockKinds['Distant Exploration'] = { kind: 'prevent', mandatory: false };
    const done = complete(initialGameState(table([DISTANT], [ENVOY])));
    expect(triggerWindowOf(done)?.stage).toBe('prevent');
    expect(inWindow(done)).toEqual(['Distant Exploration@dx']);
    const prevented = send(done, { type: 'useTrigger', target: targetOf(done, 'dx') });
    expect(pendingTriggersOf(prevented)).toEqual([]);
    // Skipped, the prevent leaves the other responses to come.
    const skipped = send(done, { type: 'skipTrigger', target: targetOf(done, 'dx') });
    expect(inWindow(skipped)).toEqual(['U.S.S. Enterprise-E Federation Envoy@envoy']);
  });
});
