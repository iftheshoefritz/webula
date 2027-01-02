// Issue #3289 (part 1 of #3269): Ki-ty-ha in the player's core of a bot game makes each prevent of a dilemma's pending
// stop by one of the player's cards cost one more card from hand (the pile model's `preventStopCost`,
// `preventStopCostOf` in `triggers.ts`).
//
// Ki-ty-ha: "Unless you have Telepathy, randomly select a personnel to be stopped. Place this dilemma in your core. When
// a card you own is about to prevent your personnel from being stopped by a dilemma, you must discard a card from hand
// to prevent that stop."
// T'Rul Guarded Attache: "When this personnel is about to be stopped or killed by a dilemma, you may discard a [DS9]
// personnel from hand to prevent that. You may do this only once each turn."
// Relentless: "When your Honor Klingon is about to be stopped by a dilemma, discard an interrupt from hand to prevent
// that."
//
// "If you meet all the requirements and pay all the costs for taking an action, you may take that action" (Rulebook v4,
// Glossary › actions › Effects, p. 15).
//
// The personnel are invented, on Anneli's row ([DS9]); the dilemma is an invented model under a real title, as
// `aboutToKillCosts.test.ts` puts one.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, preventStopCostOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick, triggerUseStepOf } from '../../../app/decks/practice/triggerUsePick';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const KITYHA = 'Ki-ty-ha';
const TRUL = "T'Rul Guarded Attache";
const RELENTLESS = 'Relentless';
const ESCAPE = 'Escape';

// "Stop the last personnel." or "Kill the last personnel."
const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
const stops = dilemmaList();
stops.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.stop([u[u.length - 1]]);
});
const kills = dilemmaList();
kills.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.kill([u[u.length - 1]]);
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
const invented = (name: string, fields: Record<string, string> = {}) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const DS9 = invented('Invented Ds9');
const COMMON = invented('Invented Common', { icons: '[Stf]' });
const COMMON_2 = invented('Invented Common Two', { icons: '[Stf]' });
const KLINGON = invented('Invented Klingon', { species: 'Klingon', skills: 'honor' });

// The revealed dilemma with `crew` alone attempting, the last of them its subject, `hand` after the fixture's hand, which
// is emptied first, and `core`.
const deal = (model: unknown, crew: object[], hand: object[], core: object[]): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew, hand, core });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const names = new Set(crew.map((c) => (c as { originalName: string }).originalName));
  const moved = crewOf(table)
    .filter((c) => !names.has(c.card!.originalName!))
    .reduce<TableState>(
      (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
      table,
    );
  const handNames = new Set(hand.map((c) => (c as { originalName: string }).originalName));
  return { ...initialGameState({ ...moved, hand: moved.hand.filter((c) => handNames.has(c.card!.originalName!)) }), log: [flip] };
};
const crewOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const take = (s: GameState, name: string, extra: { ids?: string[]; extraIds?: string[] } = {}) =>
  dispatch(s, { type: 'useTrigger', target: offerOf(s, name)!.target, ...extra });
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions ?? [];
const kityha = [rowNamed(KITYHA)];
type UseTrigger = Extract<GameAction, { type: 'useTrigger' }>;

describe('Ki-ty-ha in the core (#3289)', () => {
  it("makes a prevent of a dilemma's stop ask for one more card from hand, picked last, and its use takes both", () => {
    const s = deal(stops.models[0], [rowNamed(TRUL)], [DS9, COMMON], kityha);
    const [ds9, common] = [idOf(s.table.hand, DS9.originalName), idOf(s.table.hand, COMMON.originalName)];
    const offer = offerOf(s, TRUL)!;
    expect(offer).toBeDefined();
    expect(triggerUseNeedsPick(offer, s.table)).toBe(true);
    // The row's own cost is picked first.
    const onPick = jest.fn();
    const first = triggerUseStepOf(offer, s.table, { target: offer.target }, onPick, jest.fn())!;
    expect(first.cards.map((c) => c.id)).toEqual([ds9]);
    first.onPay([ds9]);
    const use: UseTrigger = { type: 'useTrigger', target: offer.target, ids: [ds9] };
    expect(onPick).toHaveBeenCalledWith({ target: offer.target, use });
    // The extra discard leaves out the card of the row's own pick, and the use carries both.
    const onUse = jest.fn();
    const second = triggerUseStepOf(offer, s.table, { target: offer.target, use }, jest.fn(), onUse)!;
    expect(first.task).not.toContain(KITYHA);
    expect(second).toMatchObject({ task: expect.stringMatching(/^Discard a card.* for Ki-ty-ha, to use /), count: 1 });
    expect(second.cards.map((c) => c.id)).toEqual([common]);
    second.onPay([common]);
    expect(onUse).toHaveBeenCalledWith({ ...use, extraIds: [common] });
    // The row's own cost alone does not pay it.
    expect(take(s, TRUL, { ids: [ds9] })).toBe(s);
    const used = take(s, TRUL, { ids: [ds9], extraIds: [common] });
    expect(zoneOf(used, ds9)).toBe('discard');
    expect(zoneOf(used, common)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop' })]);
    // The log names the extra discard.
    const text = used.log.map((e) => logEntryText(e)).join('\n');
    expect(text).toContain(COMMON.originalName);
    expect(text).toContain(DS9.originalName);
  });

  it('is not offered when the hand holds only the card the row’s own cost needs', () => {
    expect(offerOf(deal(stops.models[0], [rowNamed(TRUL)], [DS9], kityha), TRUL)).toBeUndefined();
  });

  it('adds one discard per copy in the core', () => {
    const two = [rowNamed(KITYHA), rowNamed(KITYHA)];
    expect(offerOf(deal(stops.models[0], [rowNamed(TRUL)], [DS9, COMMON], two), TRUL)).toBeUndefined();
    const s = deal(stops.models[0], [rowNamed(TRUL)], [DS9, COMMON, COMMON_2], two);
    const offer = offerOf(s, TRUL)!;
    expect(preventStopCostOf(offer, s.table)).toEqual([{ kind: 'discard', of: expect.objectContaining({ kind: 'fromHand', count: 2 }) }]);
    const [ds9, common, common2] = [DS9, COMMON, COMMON_2].map((r) => idOf(s.table.hand, r.originalName));
    const use: UseTrigger = { type: 'useTrigger', target: offer.target, ids: [ds9] };
    const step = triggerUseStepOf(offer, s.table, { target: offer.target, use }, jest.fn(), jest.fn())!;
    expect(step.count).toBe(2);
    const used = take(s, TRUL, { ids: [ds9], extraIds: [common, common2] });
    expect([ds9, common, common2].map((id) => zoneOf(used, id))).toEqual(['discard', 'discard', 'discard']);
  });

  it('costs nothing more for a prevent of a kill, of a row that prevents "stopped or killed"', () => {
    const s = deal(kills.models[0], [rowNamed(TRUL)], [DS9], kityha);
    const offer = offerOf(s, TRUL)!;
    expect(offer).toBeDefined();
    expect(preventStopCostOf(offer, s.table)).toEqual([]);
    const ds9 = idOf(s.table.hand, DS9.originalName);
    const used = take(s, TRUL, { ids: [ds9] });
    expect(zoneOf(used, ds9)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill' })]);
  });

  it('changes nothing without Ki-ty-ha in the core, or in a game by hand', () => {
    const s = deal(stops.models[0], [rowNamed(TRUL)], [DS9], []);
    const offer = offerOf(s, TRUL)!;
    expect(preventStopCostOf(offer, s.table)).toEqual([]);
    const ds9 = idOf(s.table.hand, DS9.originalName);
    expect(zoneOf(take(s, TRUL, { ids: [ds9] }), ds9)).toBe('discard');
    const withKityha = deal(stops.models[0], [rowNamed(TRUL)], [DS9, COMMON], kityha);
    const byHand = { ...withKityha.table, opponent: undefined };
    expect(preventStopCostOf(offerOf(withKityha, TRUL)!, byHand)).toEqual([]);
  });

  it('never takes an interrupt played from the hand for its own extra discard', () => {
    const interrupts = [rowNamed(RELENTLESS), rowNamed(ESCAPE)];
    expect(offerOf(deal(stops.models[0], [KLINGON], interrupts, kityha), RELENTLESS)).toBeUndefined();
    const s = deal(stops.models[0], [KLINGON], [...interrupts, COMMON], kityha);
    const offer = offerOf(s, RELENTLESS)!;
    expect(offer).toBeDefined();
    const [escape, common] = [idOf(s.table.hand, ESCAPE), idOf(s.table.hand, COMMON.originalName)];
    // The row's own discard is picked first, so the extra discard cannot take Escape, the only other interrupt, and
    // leave the row's own pick with none.
    const step = triggerUseStepOf(offer, s.table, { target: offer.target }, jest.fn(), jest.fn())!;
    expect(step.cards.map((c) => c.id)).toEqual([escape]);
    const use: UseTrigger = { type: 'useTrigger', target: offer.target, ids: [escape] };
    const extra = triggerUseStepOf(offer, s.table, { target: offer.target, use }, jest.fn(), jest.fn())!;
    expect(extra.cards.map((c) => c.id)).toEqual([common]);
    expect(take(s, RELENTLESS, { ids: [escape], extraIds: [idOf(s.table.hand, RELENTLESS)] })).toBe(s);
    const used = take(s, RELENTLESS, { ids: [escape], extraIds: [common] });
    expect(zoneOf(used, escape)).toBe('discard');
    expect(zoneOf(used, common)).toBe('discard');
  });
});
