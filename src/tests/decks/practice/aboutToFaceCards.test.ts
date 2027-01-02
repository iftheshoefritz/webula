// Issue #2187: the rest of step 3.g of a bot attempt, "When . . . about to face . . . dilemma".
//
// "f. Check dilemma for duplication, type, and cost. If it fails any of these, it is overcome. Otherwise, the dilemma's
// cost is deducted from the total allowed. g. "When . . . about to face . . . dilemma" triggers process."
// (Rulebook v4, Glossary › attempting missions, p. 16)
//
// The cards of the acceptance, each with its real card data: Math is Just Another Language, Telle Macet's Aide and
// Quantum Filament. The other personnel are invented.
import { aboutToFaceEventOf } from '../../../app/decks/practice/game/events/dilemmaFacing';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { effectSubjectOf, pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { resolvingDriverOf } from '../../../app/decks/practice/game/effectInProgress';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { attemptingCards, createCardInstances, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToFaceTriggersOf } from '../../../app/decks/practice/triggers';
import { cardData, dealRevealFixtureWithDeck, type BotFixtureExtras } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const MATH = 'Math is Just Another Language';
const TELLE = "Telle Macet's Aide";
const FILAMENT = 'Quantum Filament';

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);
const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};
const personnelOf = (table: TableState) =>
  (attemptingCards(table, table.attempt!.missionIndex, table.attempt!.shipId) ?? []).filter((c) => c.card?.type === 'personnel');
const offersOf = (s: GameState, name: string) => aboutToFaceTriggersOf(s).filter((o) => o.source?.card?.originalName === name);
const last = (s: GameState): RecordEntry => s.log[s.log.length - 1];

// An invented [SF] personnel, from a personnel row of the card data.
const invented = (name: string, fields: Record<string, string>) => ({
  ...cardData.find((r) => r.type === 'personnel'),
  name,
  originalName: name,
  collectorsinfo: `x-${name}`,
  ...fields,
});
const LINGUIST = invented('Invented Linguist', { affiliation: 'starfleet', icons: '[Stf]', skills: 'Anthropology Programming' });
const CODER = invented('Invented Coder', { affiliation: 'starfleet', icons: '[Stf]', skills: 'Programming' });

// Becalmed, a dual dilemma, revealed at Bilana System to the crew, with its 3.g window open.
const deal = (extras: BotFixtureExtras = {}, edit: (t: TableState) => TableState = (t) => t): GameState =>
  initialGameState(edit(dealRevealFixtureWithDeck('bot-resolve-becalmed', true, extras).table));

describe('Math is Just Another Language at 3.g (#2187)', () => {
  // "When your [SF] personnel who has Anthropology and Programming is about to face a dilemma, lose 5 points to examine
  // the dilemma stack."
  it('is offered from the hand with such a personnel in the attempt, and not without one', () => {
    const scored = (t: TableState) => ({ ...t, score: 10 });
    expect(offersOf(deal({ crew: [LINGUIST], hand: [rowOf(MATH)] }, scored), MATH)).toHaveLength(1);
    expect(offersOf(deal({ crew: [CODER], hand: [rowOf(MATH)] }, scored), MATH)).toEqual([]);
    expect(offersOf(deal({ crew: [LINGUIST] }, scored), MATH)).toEqual([]);
  });

  it('is not offered at a score of 0 (#2462)', () => {
    // "If the cost to play a card or perform an action requires the player to lose points and that player does not
    // have any points, that card cannot be played or that action cannot be taken." (Glossary › lose points, p. 17)
    expect(offersOf(deal({ crew: [LINGUIST], hand: [rowOf(MATH)] }), MATH)).toEqual([]);
  });

  it('loses 5 points, shows the stack, moves nothing and names none of its dilemmas', () => {
    const s = deal({ crew: [LINGUIST], hand: [rowOf(MATH)] }, (t) => ({ ...t, score: 10 }));
    const [offer] = offersOf(s, MATH);
    expect(offer.row.may).toBe(true);
    expect(offer.row.text).toContain('lose 5 points to examine the dilemma stack');
    const used = run(s, { type: 'useTrigger', target: offer.target });
    expect(used.table.score).toBe(5);
    // It resolves in the resolving zone while its stage runs (#2595), then goes to the discard pile.
    expect(used.table.resolving.some((c) => c.card?.originalName === MATH)).toBe(true);
    expect(resolvingDriverOf(used.table)).toEqual({ kind: 'trigger', target: offer.target });
    expect(effectSubjectOf(used)?.kind).toBe('trigger');
    expect(run(used, { type: 'cancelResolving' })).toBe(used);
    expect(pendingTriggerOf(used)?.stage.lead).toEqual({ kind: 'examine', of: { kind: 'dilemmaStack' } });
    const done = run(used, { type: 'effectStep' } as GameAction);
    expect(pendingTriggerOf(done)).toBeNull();
    expect(done.table.resolving).toEqual([]);
    expect(done.table.discard.some((c) => c.card?.originalName === MATH)).toBe(true);
    // One undo takes back the take and its stage: the card is back in the hand.
    expect(gameReducer(done, { type: 'undo' }).table.hand.some((c) => c.card?.originalName === MATH)).toBe(true);
    expect(done.table.dilemmaStack.map((c) => c.id)).toEqual(s.table.dilemmaStack.map((c) => c.id));
    expect(logEntryText(last(done))).toContain(`examined the dilemma stack (${s.table.dilemmaStack.length}`);
    // Once per dilemma.
    expect(offersOf(done, MATH)).toEqual([]);
  });
});

describe("Telle Macet's Aide at 3.g (#2187)", () => {
  // "When this personnel is about to face a dual dilemma, you may discard three cards from hand to exchange that dilemma
  // with a dual dilemma beneath this mission that this personnel has not faced this turn."
  const DUAL_UNDER = () => createCardInstances([rowOf('Chula: Echoes')], 'up')[0];
  // The dilemmas beneath the attempted mission: `under` alone, or none.
  const withUnder = (t: TableState, under: ReturnType<typeof DUAL_UNDER> | null = DUAL_UNDER()): TableState => {
    const at = t.attempt!.missionIndex;
    return { ...t, missions: t.missions.map((m, i) => (i === at ? { ...m, underMission: under ? [under] : [] } : m)) };
  };

  it('is offered with a dual dilemma beneath the mission, and not without one', () => {
    expect(
      offersOf(
        deal({ crew: [rowOf(TELLE)] }, (t) => withUnder(t)),
        TELLE,
      ),
    ).toHaveLength(1);
    expect(
      offersOf(
        deal({ crew: [rowOf(TELLE)] }, (t) => withUnder(t, null)),
        TELLE,
      ),
    ).toEqual([]);
  });

  it('is not offered for a dilemma beneath the mission that an attempt faced this turn', () => {
    const under = DUAL_UNDER();
    const s = deal({ crew: [rowOf(TELLE)] }, (t) => withUnder(t, under));
    const faced = {
      kind: 'dilemmaResolved',
      turn: s.table.turn,
      dilemmaId: under.id,
      dilemma: 'Chula: Echoes',
      ops: [],
    } as unknown as RecordEntry;
    expect(aboutToFaceEventOf(s.table, [faced])?.underUnfaced).toEqual([]);
    expect(offersOf({ ...s, log: [faced] }, TELLE)).toEqual([]);
  });

  it('discards three cards and exchanges the faced dilemma, which the next Reveal replaces', () => {
    const under = DUAL_UNDER();
    const s = deal({ crew: [rowOf(TELLE)] }, (t) => withUnder(t, under));
    const faced = s.table.dilemmaStack[0];
    const [offer] = offersOf(s, TELLE);
    expect(offer.row.may).toBe(true);
    const hand = s.table.hand.slice(0, 3).map((c) => c.id);
    expect(run(s, { type: 'useTrigger', target: offer.target, ids: hand.slice(0, 2) })).toBe(s);
    const used = run(s, { type: 'useTrigger', target: offer.target, ids: hand });
    expect(hand.every((id) => used.table.discard.some((c) => c.id === id))).toBe(true);
    expect(pendingTriggerOf(used)?.stage.lead).toMatchObject({
      kind: 'exchange',
      replacement: { place: { kind: 'beneathMission' } },
      filter: [{ kind: 'dual' }, { kind: 'notFacedThisTurn' }],
    });
    const done = run(used, { type: 'effectStep', ids: [under.id] } as GameAction);
    expect(pendingTriggerOf(done)).toBeNull();
    const at = done.table.attempt!.missionIndex;
    expect(done.table.missions[at].underMission.map((c) => c.id)).toContain(faced.id);
    expect(done.table.dilemmaStack[0]).toMatchObject({ id: under.id, face: 'down' });
    expect(done.table.attempt!.revealSnapshot).toBeUndefined();
    expect(done.table.attempt!.botRevealed).not.toContain(faced.id);
    expect(logEntryText(last(done))).toContain('exchanged Becalmed with Chula: Echoes from beneath');
    // The next Reveal reveals the new dilemma, with its own snapshot and 3.g.
    const revealed = run(done, { type: 'flip', id: under.id });
    expect(revealed.table.attempt!.revealSnapshot?.dilemmaId).toBe(under.id);
    expect(aboutToFaceEventOf(revealed.table, revealed.log)?.dilemma.id).toBe(under.id);
  });

  it('is not offered for a dilemma that is not dual', () => {
    const s = deal({ crew: [rowOf(TELLE)] }, (t) =>
      withUnder({
        ...t,
        dilemmaStack: [{ ...t.dilemmaStack[0], card: { ...t.dilemmaStack[0].card, dilemmatype: 'S' } }, ...t.dilemmaStack.slice(1)],
      }),
    );
    expect(offersOf(s, TELLE)).toEqual([]);
  });
});

describe('Quantum Filament at the 3.g moment of the table (#2187)', () => {
  // "Damage - When your personnel aboard this ship are about to face a dilemma, randomly select one of them to be
  // stopped." Becalmed at Bilana System, with Quantum Filament on the attempting ship, the top card face down.
  const beforeFlip = (onShip: boolean): TableState => {
    const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed');
    const at = table.attempt!.missionIndex;
    const filament = createCardInstances([rowOf(FILAMENT)], 'up')[0];
    const top = table.dilemmaStack[0];
    const missions = table.missions.map((m, i) =>
      i === at && onShip
        ? { ...m, ships: m.ships.map((s) => (s.id === table.attempt!.shipId ? { ...s, placedOn: [...(s.placedOn ?? []), filament] } : s)) }
        : m,
    );
    return {
      ...table,
      missions,
      dilemmaStack: [{ ...top, face: 'down' }, ...table.dilemmaStack.slice(1)],
      attempt: { ...table.attempt!, botRevealed: [], revealSnapshot: undefined },
    };
  };
  const reveal = (table: TableState) => run(initialGameState(table), { type: 'flip', id: table.dilemmaStack[0].id });

  it('stops one personnel aboard with the reveal, before the snapshot, and logs it', () => {
    const before = beforeFlip(true);
    const game = reveal(before);
    const snapshot = game.table.attempt!.revealSnapshot!;
    expect(snapshot.hooks).toHaveLength(1);
    expect(snapshot.hooks![0].by).toBe(FILAMENT);
    const [stopped] = snapshot.hooks![0].ids;
    expect(personnelOf(game.table).find((c) => c.id === stopped)?.stopped).toBe(true);
    expect(logEntryText(last(game))).toContain(`${FILAMENT} stopped`);
  });

  it("stops one personnel for one filament when the rest of the stack shares the top card's title", () => {
    // The stack after Becalmed is three Chula: Echoes: the hooks before the two after the top are not the top's.
    const table = beforeFlip(true);
    const echoes = { ...table, dilemmaStack: [{ ...table.dilemmaStack[1], face: 'down' as const }, ...table.dilemmaStack.slice(2)] };
    expect(echoes.dilemmaStack.map((c) => c.card?.originalName)).toEqual(['Chula: Echoes', 'Chula: Echoes', 'Chula: Echoes']);
    const hooks = reveal(echoes).table.attempt!.revealSnapshot!.hooks!;
    expect(hooks).toHaveLength(1);
    expect(hooks[0].ids).toHaveLength(1);
  });

  it('stops no one with no filament on the ship', () => {
    expect(reveal(beforeFlip(false)).table.attempt!.revealSnapshot!.hooks).toBeUndefined();
  });
});
