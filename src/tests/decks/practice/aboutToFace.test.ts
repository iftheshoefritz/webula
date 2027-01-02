// Issue #2185: step 3.g of a bot attempt, "When . . . about to face . . . dilemma", as its own moment of the table.
//
// "f. Check dilemma for duplication, type, and cost. If it fails any of these, it is overcome. Otherwise, the dilemma's
// cost is deducted from the total allowed. g. "When . . . about to face . . . dilemma" triggers process. h. "When . . .
// facing . . . dilemma" triggers process. i. Your personnel face the dilemma: follow instructions on dilemma"
// (Rulebook v4, Glossary › attempting missions, p. 16)
//
// The cards of the acceptance, each with its real card data: Empok Nor Deadly Salvage (`?fixture=bot-about-to-face`),
// T'Pol Damaged Science Officer, and Chula: The Game, a dilemma of the bot's pile placed on the mission.
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { aboutToFaceEventOf } from '../../../app/decks/practice/game/events/dilemmaFacing';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, createCardInstances, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToFaceTriggersOf, pendingTriggersOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const EMPOK_NOR = 'Empok Nor Deadly Salvage';
const TPOL = "T'Pol Damaged Science Officer";

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);
const personnelOf = (table: TableState) =>
  (attemptingCards(table, table.attempt!.missionIndex, table.attempt!.shipId) ?? []).filter((c) => c.card?.type === 'personnel');
const unstopped = (table: TableState) =>
  personnelOf(table)
    .filter((c) => !c.stopped)
    .map((c) => c.id);

describe('?fixture=bot-about-to-face: Empok Nor Deadly Salvage at 3.g (#2185)', () => {
  const deal = () => initialGameState(dealRevealFixtureWithDeck('bot-about-to-face', true).table);

  it('deals Empok Nor as the attempted mission and reveals Chula: Echoes on top, with its roll kept', () => {
    const { table } = deal();
    expect(table.missions[table.attempt!.missionIndex].mission?.card.originalName).toBe(EMPOK_NOR);
    expect(table.dilemmaStack[0].card.originalName).toBe('Chula: Echoes');
    expect(table.attempt?.revealSnapshot?.picks?.[0]).toHaveLength(3);
  });

  it('offers its mandatory kill after the reveal and the cost check, before the first action of the dilemma', () => {
    const s = deal();
    const event = aboutToFaceEventOf(s.table, s.log);
    expect(event).toMatchObject({ kind: 'aboutToFaceDilemma', missionIndex: s.table.attempt!.missionIndex, faced: 1 });
    expect(event!.personnel.map((p) => p.id)).toEqual(unstopped(s.table));
    // The cost check of 3.f passed: the dilemma is not overcome at its reveal.
    const resolve = botResolveOf(s.table);
    expect(resolve.resolvable && resolve.overcome).toBeFalsy();
    const offers = aboutToFaceTriggersOf(s);
    expect(offers.map((o) => o.name)).toEqual([EMPOK_NOR]);
    expect(offers[0].row.may).toBeFalsy();
    expect(pendingTriggersOf(s).map((o) => o.name)).toEqual([EMPOK_NOR]);
    expect(triggerWindowOf(s)?.offers.map((o) => o.name)).toEqual([EMPOK_NOR]);
    // No action of the Resolve applied yet.
    expect(s.table.attempt?.revealSnapshot?.applied).toBeUndefined();
  });

  it('kills one of those personnel at random, and the kept roll is made again over the group left', () => {
    const s = deal();
    const before = unstopped(s.table);
    const used = run(s, { type: 'useTrigger', target: aboutToFaceTriggersOf(s)[0].target });
    const killed = before.filter((id) => used.table.discard.some((c) => c.id === id));
    expect(killed).toHaveLength(1);
    expect(unstopped(used.table)).toEqual(before.filter((id) => id !== killed[0]));
    const snapshot = used.table.attempt!.revealSnapshot!;
    expect(snapshot.personnel.map((p) => p.id)).not.toContain(killed[0]);
    expect(snapshot.picks?.flat()).not.toContain(killed[0]);
    expect(logEntryText(used.log[used.log.length - 1])).toMatch(/killed .+ at random/);
    // The verb kill (#2329) emits a kill, not by a dilemma, of the personnel in the discard pile.
    const kills = gameEventsOf(used.log[used.log.length - 1], used.table).filter((e) => e.kind === 'killed');
    expect(kills).toEqual([
      {
        kind: 'killed',
        cards: [expect.objectContaining({ id: killed[0] })],
        byDilemma: false,
        attempt: { missionIndex: 0 },
        step: 'killed',
      },
    ]);
    // Once per dilemma: the offer is gone, and the Resolve may start.
    expect(aboutToFaceTriggersOf(used)).toEqual([]);
    expect(botResolveStepOf(used)).toBeTruthy();
    // One undo takes the kill back.
    const undone = run(used, { type: 'undo' });
    expect(unstopped(undone.table)).toEqual(before);
    expect(aboutToFaceTriggersOf(undone).map((o) => o.name)).toEqual([EMPOK_NOR]);
  });

  it('kills the same personnel on a replay of the use, as the action carries the roll', () => {
    const s = deal();
    const action = withShuffleOrders(s.table, { type: 'useTrigger', target: aboutToFaceTriggersOf(s)[0].target }, s.log);
    expect(action.type === 'useTrigger' && action.ids).toHaveLength(1);
    const a = gameReducer(s, action);
    const b = gameReducer(s, action);
    expect(a.table.discard.map((c) => c.id)).toEqual(b.table.discard.map((c) => c.id));
  });

  it('opens again for the next dilemma, which is the second faced', () => {
    const dealt = deal();
    let game = run(dealt, { type: 'useTrigger', target: aboutToFaceTriggersOf(dealt)[0].target });
    for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) {
      const step = botResolveStepOf(game);
      if (!step) break;
      game = run(game, step.press);
    }
    expect(game.table.attempt?.revealSnapshot?.resolved).toBe(true);
    const next = game.table.dilemmaStack[0];
    if (!next || !unstopped(game.table).length) return;
    const revealed = run(game, { type: 'flip', id: next.id });
    const event = aboutToFaceEventOf(revealed.table, revealed.log);
    if (!event) return; // the cost check overcame it, so it is never faced
    expect(event.faced).toBe(2);
    expect(aboutToFaceTriggersOf(revealed).map((o) => o.name)).toEqual([EMPOK_NOR]);
  });

  it('offers nothing at another mission', () => {
    const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true);
    expect(aboutToFaceTriggersOf(initialGameState(table))).toEqual([]);
  });
});

describe("T'Pol Damaged Science Officer at 3.g (#2185)", () => {
  const tpolRow = cardData.find((r) => r.originalName === TPOL);
  // Becalmed at Bilana System, with T'Pol at the end of the crew; `revealedBefore` dilemmas count as revealed before it.
  const deal = (revealedBefore: string[] = [], log: RecordEntry[] = []): GameState => {
    const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, { crew: [tpolRow] });
    const attempt = table.attempt!;
    return {
      ...initialGameState({ ...table, attempt: { ...attempt, botRevealed: [...revealedBefore, ...(attempt.botRevealed ?? [])] } }),
      log: [...log],
    };
  };
  const tpolOf = (s: GameState) => personnelOf(s.table).find((c) => c.card?.originalName === TPOL)!;
  const tpolOffers = (s: GameState) => aboutToFaceTriggersOf(s).filter((o) => o.name === TPOL);

  it('is in the attempt', () => {
    expect(tpolRow).toBeDefined();
    expect(tpolOf(deal())).toBeDefined();
  });

  it('is not offered before the first or the second dilemma', () => {
    expect(tpolOffers(deal())).toEqual([]);
    expect(tpolOffers(deal(['d1']))).toEqual([]);
  });

  it('stops her before the third faced dilemma, and the Resolve reads the group without her', () => {
    const s = deal(['d1', 'd2']);
    expect(aboutToFaceEventOf(s.table, s.log)?.faced).toBe(3);
    const offers = tpolOffers(s);
    expect(offers).toHaveLength(1);
    expect(offers[0].row.may).toBeFalsy();
    const used = run(s, { type: 'useTrigger', target: offers[0].target });
    expect(tpolOf(used).stopped).toBe(true);
    const snapshot = used.table.attempt!.revealSnapshot!;
    expect(snapshot.personnel.find((p) => p.id === tpolOf(used).id)?.stopped ?? true).toBe(true);
    expect(snapshot.picks?.flat()).not.toContain(tpolOf(used).id);
    expect(tpolOffers(used)).toEqual([]);
  });

  it('does not count a dilemma overcome at its reveal, which was not faced', () => {
    const overcome = {
      kind: 'dilemmaResolved',
      turn: 1,
      dilemmaId: 'd2',
      dilemma: 'An Overcome Dilemma',
      ops: [],
      overcome: true,
    } as unknown as RecordEntry;
    const s = deal(['d1', 'd2'], [overcome]);
    expect(aboutToFaceEventOf(s.table, s.log)?.faced).toBe(2);
    expect(tpolOffers(s)).toEqual([]);
  });

  it('is off at a Region: Delphic Expanse mission', () => {
    const s = deal(['d1', 'd2']);
    const at = s.table.attempt!.missionIndex;
    const slot = s.table.missions[at];
    const delphic = { ...slot, mission: { ...slot.mission!, card: { ...slot.mission!.card, keywords: 'region: delphic expanse.' } } };
    const table = { ...s.table, missions: s.table.missions.map((m, i) => (i === at ? delphic : m)) };
    expect(tpolOffers({ ...s, table })).toEqual([]);
  });
});

describe('Chula: The Game at 3.g on the table (#2185)', () => {
  // A Chula dilemma revealed at Moab IV with Chula: The Game placed on the mission: "When your personnel are about to
  // face a dilemma whose title begins with "Chula" here, randomly select one of your personnel attempting this mission
  // to be stopped." The table before the flip, with The Game on the mission and the top card face down.
  const beforeFlip = (title = 'Chula: Echoes', collectorsInfo = '1C015'): TableState => {
    const { table } = dealRevealFixtureWithDeck({ title, collectorsInfo, awayTeamSlot: 0 });
    const at = table.attempt!.missionIndex;
    const slot = table.missions[at];
    const game = createCardInstances([cardData.find((r) => r.originalName === 'Chula: The Game')], 'up')[0];
    const top = table.dilemmaStack[0];
    return {
      ...table,
      missions: table.missions.map((m, i) =>
        i === at ? { ...slot, mission: { ...slot.mission!, placedOn: [...(slot.mission!.placedOn ?? []), game] } } : m,
      ),
      dilemmaStack: [{ ...top, face: 'down' }, ...table.dilemmaStack.slice(1)],
      attempt: { ...table.attempt!, botRevealed: [], revealSnapshot: undefined },
    };
  };
  const reveal = (table: TableState) => run(initialGameState(table), { type: 'flip', id: table.dilemmaStack[0].id });

  it('stops one personnel with the reveal, before the snapshot and its kept roll', () => {
    const before = beforeFlip();
    const { table } = reveal(before);
    const snapshot = table.attempt!.revealSnapshot!;
    expect(snapshot.hooks).toHaveLength(1);
    const [hook] = snapshot.hooks!;
    expect(hook.by).toBe('Chula: The Game');
    expect(hook.ids).toHaveLength(1);
    expect(unstopped(before)).toContain(hook.ids[0]);
    expect(personnelOf(table).find((c) => c.id === hook.ids[0])?.stopped).toBe(true);
    // The snapshot holds the stop, and the kept roll of three is made over the group the stop left.
    expect(snapshot.personnel.find((p) => p.id === hook.ids[0])?.stopped).toBe(true);
    expect(snapshot.picks?.flat()).toHaveLength(3);
    expect(snapshot.picks?.flat()).not.toContain(hook.ids[0]);
  });

  it('logs the stop with the flip, and one undo takes both back', () => {
    const before = beforeFlip();
    const game = reveal(before);
    expect(logEntryText(game.log[game.log.length - 1])).toMatch(/^Turned Chula: Echoes face up; Chula: The Game stopped .+/);
    expect(unstopped(run(game, { type: 'undo' }).table)).toEqual(unstopped(before));
  });

  it('does not stop the personnel again in the Resolve', () => {
    const { table } = reveal(beforeFlip());
    const r = botResolveOf(table);
    if (!r.resolvable) throw new Error(r.reason);
    const hooked = table.attempt!.revealSnapshot!.hooks![0].ids[0];
    expect(r.changes.flatMap((c) => ('ids' in c ? c.ids : []))).not.toContain(hooked);
  });

  it('makes no stop before a dilemma whose title does not begin with "Chula"', () => {
    const { table } = reveal(beforeFlip('Hard of Heart', '38V004'));
    expect(table.attempt!.revealSnapshot!.hooks).toBeUndefined();
    expect(unstopped(table)).toHaveLength(personnelOf(table).length);
  });
});

describe('with no 3.g row and no 3.g hook on the table (#2185)', () => {
  it('Reveal and Resolve dispatch and log as before', () => {
    const s = initialGameState(dealRevealFixtureWithDeck('bot-resolve-becalmed', true).table);
    expect(aboutToFaceTriggersOf(s)).toEqual([]);
    expect(s.table.attempt!.revealSnapshot!.hooks).toBeUndefined();
    const step = botResolveStepOf(s)!;
    const done = run(s, step.press);
    expect(logEntryText(done.log[done.log.length - 1])).toMatch(/^Resolved Becalmed/);
  });
});
