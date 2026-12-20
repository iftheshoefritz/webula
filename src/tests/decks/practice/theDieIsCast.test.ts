// Issue #2504 (part 1 of #2500): The Die Is Cast, a response of the core that prevents a stop by a dilemma.
//
// The Die Is Cast: "When your [Car] personnel or [Rom] personnel is about to be stopped by a dilemma at a [GQ] mission,
// you may discard the top two cards of your deck (or an event from hand) to prevent that. You may do this only once
// each dilemma."
// Telepathic Deception: "Unless you have Biology, Exobiology, and Security or Telepathy and Cunning>28, all your personnel
// are stopped and this dilemma returns to its owner's dilemma pile."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. If a
// card, action, or effect is prevented, no further response actions to that card, action, or effect may be taken."
// (Rulebook v4, Glossary › actions › Response actions, p. 15)
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { preventableSubjectsOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseStepOf } from '../../../app/decks/practice/triggerUsePick';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const DIE = 'The Die Is Cast';
const DIE_TEXT =
  'When your [Car] personnel or [Rom] personnel is about to be stopped by a dilemma at a [GQ] mission, you may discard the top two cards of your deck (or an event from hand) to prevent that. You may do this only once each dilemma.';
// A [Car] and a [Rom] personnel with no skill of Telepathic Deception's requirement, so the stop stands.
const MARRITZA = 'Aamin Marritza Honorable Patriot';
const MARETH = 'Mareth';
const DECEPTION = { title: 'Telepathic Deception', collectorsInfo: '2C024' };
// Chamra Vortex, a [GQ] space mission, takes the place of Bilana System, the attempted slot.
const CHAMRA_VORTEX = '1U181';

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
const withFlip = (table: TableState): GameState => {
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  return { ...initialGameState(table), log: [flip] };
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const named = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name);
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => triggerWindowOf(s)?.offers.find((o) => o.name === name);
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const isEvent = (c: CardInstance) => String(c.card?.type ?? '').toLowerCase() === 'event';
const resolveAll = (s: GameState): GameState => {
  let r = s;
  for (let i = 0; i < 8 && !r.table.attempt?.revealSnapshot?.resolved; i++) r = run(r, botResolveStepOf(r)!.press);
  return r;
};

// Telepathic Deception revealed at the attempted slot, `crew` at the end of the crew, The Die Is Cast in the core. At
// Chamra Vortex unless `mission` is false, where the slot keeps Bilana System, an [AQ] mission.
const deal = (crew: string[], { gq = true } = {}): GameState =>
  withFlip(
    dealRevealFixtureWithDeck({ ...DECEPTION, ...(gq ? { mission: CHAMRA_VORTEX } : {}) }, true, {
      crew: crew.map(rowNamed),
      core: [rowNamed(DIE)],
      hand: [],
    }).table,
  );
const withTable = (s: GameState, change: (t: TableState) => Partial<TableState>): GameState => ({
  ...s,
  table: { ...s.table, ...change(s.table) },
});

describe('the definition (#2504)', () => {
  it('is an optional "prevent" response of the core on a stop by a dilemma', () => {
    const ability = cardDefinitionOf(DIE)!.abilities.find((a) => a.clause === DIE_TEXT)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(DIE)[0]).toMatchObject({
      source: 'core',
      may: true,
      steps: [],
      preventsOne: true,
      limit: { per: 'dilemma' },
      event: { kind: 'aboutTo', byDilemma: true },
      useCost: [
        {
          kind: 'discard',
          of: {
            kind: 'fromHandChoice',
            options: [
              { count: 2, drawDeckTop: true },
              { count: 1, test: [{ types: ['event'] }] },
            ],
          },
        },
      ],
    });
  });
});

describe('The Die Is Cast (#2504)', () => {
  it('is offered for a [Car] personnel at a [GQ] mission, and prevents the stop of that one only', () => {
    const s = deal([MARRITZA]);
    const offer = offerOf(s, DIE)!;
    expect(offer).toBeDefined();
    const marritza = named(crewOf(s), MARRITZA)!.id;
    expect(preventableSubjectsOf(offer, s.table)).toEqual([marritza]);
  });

  it('is not offered at a mission without [GQ]', () => {
    expect(offerOf(deal([MARRITZA], { gq: false }), DIE)).toBeUndefined();
  });

  it('is not offered with no [Car] or [Rom] personnel in the group', () => {
    expect(offerOf(deal([]), DIE)).toBeUndefined();
  });

  it('pays with the top two cards of the draw deck', () => {
    const s = deal([MARRITZA]);
    const marritza = named(crewOf(s), MARRITZA)!.id;
    const top = s.table.drawDeck.slice(0, 2).map((c) => c.id);
    const hand = s.table.hand.map((c) => c.id);
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, DIE)!.target, option: 0, ids: [] });
    for (const id of top) expect(zoneOf(used, id)).toBe('discard');
    expect(used.table.drawDeck.length).toBe(s.table.drawDeck.length - 2);
    const entry = used.log.find((e) => e.kind === 'triggerUsed');
    expect(entry).toMatchObject({ cost: { discardedTop: expect.any(Array) } });
    expect(entry).not.toMatchObject({ cost: { discarded: expect.anything() } });
    expect(used.table.hand.map((c) => c.id)).toEqual(hand);
    expect(zoneOf(used, named(s.table.core, DIE)!.id)).toBe('core');
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([expect.objectContaining({ op: 'stop', ids: [marritza] })]);
    const r = resolveAll(used);
    expect(stoppedOf(r, marritza)).toBe(false);
    const others = crewOf(s).filter((c) => c.id !== marritza && String(c.card?.type).toLowerCase() === 'personnel');
    expect(others.length).toBeGreaterThan(0);
    for (const c of others) expect(stoppedOf(r, c.id)).toBe(true);
  });

  it('pays with an event from hand', () => {
    const s = deal([MARRITZA]);
    const marritza = named(crewOf(s), MARRITZA)!.id;
    const event = s.table.hand.find(isEvent)!;
    const deck = s.table.drawDeck.map((c) => c.id);
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, DIE)!.target, option: 1, ids: [event.id] });
    expect(zoneOf(used, event.id)).toBe('discard');
    expect(used.table.drawDeck.map((c) => c.id)).toEqual(deck);
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([expect.objectContaining({ op: 'stop', ids: [marritza] })]);
    expect(stoppedOf(resolveAll(used), marritza)).toBe(false);
  });

  it('refuses a non-event of the hand', () => {
    const s = deal([MARRITZA]);
    const other = s.table.hand.find((c) => !isEvent(c))!;
    expect(dispatch(s, { type: 'useTrigger', target: offerOf(s, DIE)!.target, option: 1, ids: [other.id] })).toBe(s);
  });

  it('is not offered with fewer than two cards in the draw deck and no event in hand', () => {
    const s = deal([MARRITZA]);
    const short = withTable(s, (t) => ({ drawDeck: t.drawDeck.slice(0, 1), hand: t.hand.filter((c) => !isEvent(c)) }));
    expect(offerOf(short, DIE)).toBeUndefined();
    // Either one alone pays.
    expect(
      offerOf(
        withTable(s, (t) => ({ drawDeck: t.drawDeck.slice(0, 1) })),
        DIE,
      ),
    ).toBeDefined();
    expect(
      offerOf(
        withTable(s, (t) => ({ hand: t.hand.filter((c) => !isEvent(c)) })),
        DIE,
      ),
    ).toBeDefined();
  });

  it('shows the two options, and the top of the deck with no card to pick', () => {
    const s = deal([MARRITZA]);
    const offer = offerOf(s, DIE)!;
    const used: GameAction[] = [];
    const step = triggerUseStepOf(offer, s.table, { target: offer.target, option: 0 }, jest.fn(), (a) => used.push(a))!;
    expect(step.options?.map((o) => o.text)).toEqual(['the top two cards of your deck', 'an event']);
    expect(step).toMatchObject({ noPick: true, cards: [], task: `Discard the top two cards of your deck to use ${DIE}` });
    step.onPay([]);
    expect(used).toEqual([{ type: 'useTrigger', target: offer.target, ids: [], option: 0 }]);
    const hand = triggerUseStepOf(offer, s.table, { target: offer.target, option: 1 }, jest.fn(), jest.fn())!;
    expect(hand.cards.length).toBeGreaterThan(0);
    expect(hand.cards.every(isEvent)).toBe(true);
    expect(hand.noPick).toBeUndefined();
  });

  it('asks which personnel when two may be prevented for, after the option', () => {
    const s = deal([MARRITZA, MARETH]);
    const offer = offerOf(s, DIE)!;
    const ids = [MARRITZA, MARETH].map((n) => named(crewOf(s), n)!.id);
    expect(preventableSubjectsOf(offer, s.table)).toEqual(ids);
    const picks: unknown[] = [];
    triggerUseStepOf(offer, s.table, { target: offer.target, option: 0 }, (p) => picks.push(p), jest.fn())!.onPay([]);
    expect(picks).toEqual([{ target: offer.target, option: 0, ids: [] }]);
    const used: GameAction[] = [];
    const next = triggerUseStepOf(offer, s.table, picks[0] as never, jest.fn(), (a) => used.push(a))!;
    next.onPay([ids[1]]);
    expect(used).toEqual([{ type: 'useTrigger', target: offer.target, ids: [], option: 0, subject: ids[1] }]);
    const after = dispatch(s, used[0]);
    expect(after.table.attempt?.revealSnapshot?.preventedActions).toEqual([expect.objectContaining({ op: 'stop', ids: [ids[1]] })]);
  });

  it('is offered only once each dilemma', () => {
    const s = deal([MARRITZA, MARETH]);
    const mareth = named(crewOf(s), MARETH)!.id;
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, DIE)!.target, option: 0, ids: [], subject: mareth });
    expect(offerOf(used, DIE)).toBeUndefined();
    // The use as if made on another action of the same dilemma, so this stop is pending again, with no use of its own:
    // the limit alone ends the offer.
    const snapshot = used.table.attempt!.revealSnapshot!;
    const again: GameState = {
      ...withTable(used, (t) => ({ attempt: { ...t.attempt!, revealSnapshot: { ...snapshot, preventedActions: [] } } })),
      log: used.log.map((e) => (e.kind === 'triggerUsed' ? { ...e, target: { ...e.target, action: 7 } } : e)),
    };
    const event = offerOf(s, DIE)!.event;
    const dilemma = event.kind === 'aboutTo' ? event.dilemma.id : undefined;
    expect(used.log.some((e) => e.kind === 'triggerUsed' && e.dilemmaId === dilemma)).toBe(true);
    expect(offerOf(again, DIE)).toBeUndefined();
  });

  it('is undone whole', () => {
    const s = deal([MARRITZA]);
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s, DIE)!.target, option: 0, ids: [] });
    expect(run(used, { type: 'undo' } as GameAction).table).toEqual(s.table);
  });
});
