// Issue #2082 (part A1 of #2008): the first real "about to" prevents, Relam and Revised Chakotay Imposturous First
// Officer, on the machinery of #2076 and #2077.
//
// Relam: "When this personnel is about to be stopped by a dilemma, you may discard an event from hand to prevent that."
// Revised Chakotay: "When one of your personnel present is about to be stopped or killed by a dilemma, you may discard a
// card titled {Chakotay} or Revised Chakotay from hand to prevent that."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. If a
// card, action, or effect is prevented, no further response actions to that card, action, or effect may be taken."
// (Rulebook v4, Glossary › actions › Response actions, p. 15)
//
// Both join the crew of the ship at Bilana System of a bot attempt that the test deals; the hand holds the piles deal's
// two events, Chakotay First Officer and a second Revised Chakotay.
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { tableViewOf, viewCardOf } from '../../../app/decks/practice/tableView';
import { aboutToTriggersOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf, type GameEventOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const RELAM = 'Relam';
const CHAKOTAY = 'Revised Chakotay Imposturous First Officer';
const RELAM_TEXT = 'When this personnel is about to be stopped by a dilemma, you may discard an event from hand to prevent that.';
const CHAKOTAY_TEXT =
  'When one of your personnel present is about to be stopped or killed by a dilemma, you may discard a card titled {Chakotay} or Revised Chakotay from hand to prevent that.';
const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};

// An invented model under a real title, as `aboutToPrevent.test.ts` puts one: "Stop the first personnel and Relam."
const STOP_TWO = 'Emergency Surgery';
const { models, dilemma } = dilemmaList();
dilemma(STOP_TWO, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.stop([u[0], u[u.length - 2]]);
});
const real = REGISTRY.get(STOP_TWO)!;
beforeAll(() => (REGISTRY as Map<string, unknown>).set(STOP_TWO, models[0]));
afterAll(() => (REGISTRY as Map<string, unknown>).set(STOP_TWO, real));

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const byName = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;

let relam = '';
let chakotay = '';
let first = '';
let events: string[] = [];
let titled = '';
let revised = '';
// The revealed dilemma with Relam and Revised Chakotay at the end of the attempting crew. The log holds the flip.
const deal = (fixture: { title: string; collectorsInfo: string }, edit: (t: TableState) => TableState = (t) => t): GameState => {
  const dealt = dealRevealFixtureWithDeck(fixture, true, {
    crew: [rowNamed(RELAM), rowNamed(CHAKOTAY)],
    hand: [rowNamed('Chakotay First Officer'), rowNamed(CHAKOTAY)],
  });
  const table = edit(dealt.table);
  const attempt = table.attempt!;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId)!;
  relam = byName(row, RELAM);
  chakotay = byName(row, CHAKOTAY);
  first = row[0].id;
  events = table.hand.filter((c) => c.card?.type === 'event').map((c) => c.id);
  titled = byName(table.hand, 'Chakotay First Officer');
  revised = byName(table.hand, CHAKOTAY);
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  return { ...initialGameState(table), log: [flip] };
};
const COMMAND_DECISIONS = { title: 'Command Decisions', collectorsInfo: '1S017' };
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const placeOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const offerOf = (s: GameState, name: string): TriggerOffer => aboutToTriggersOf(s).find((o) => o.name === name)!;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) game = run(game, botResolveStepOf(game)!.press);
  return game;
};
// The player's choice of Command Decisions, which stops the Resolve before the stop.
const choose = (s: GameState, id: string): GameState => {
  const step = botResolveStepOf(s, [id])!;
  expect(step.stops).toBe(true);
  return run(s, step.press);
};
// A use as the page dispatches it: `withShuffleOrders` rolls the "if you cannot" branch's select.
const use = (s: GameState, offer: TriggerOffer, ids: string[], subject?: string): { action: GameAction; used: GameState } => {
  const action = withShuffleOrders(s.table, { type: 'useTrigger', target: offer.target, ids, ...(subject ? { subject } : {}) }, s.log);
  return { action, used: run(s, action) };
};

describe('the definitions (#2082)', () => {
  it.each([
    [RELAM, RELAM_TEXT, 'self', [{ types: ['event'] }]],
    [CHAKOTAY, CHAKOTAY_TEXT, 'table', [{ titles: ['chakotay', 'revised chakotay'] }]],
  ])('%s: a "prevent" response opened when a dilemma acts, with a filtered discard from hand', (title, text, source, test) => {
    const [ability] = cardDefinitionOf(title)!.abilities;
    expect(ability).toMatchObject({ clause: text, is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(ability.mandatory).toBeUndefined();
    const [row] = triggerRowsOf(title);
    expect(row).toMatchObject({
      source,
      may: true,
      steps: [],
      useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test } }],
      event: { kind: 'aboutTo', byDilemma: true },
    });
  });

  it('Relam is a "this personnel" row; Revised Chakotay prevents for one personnel', () => {
    expect(triggerRowsOf(RELAM)[0].event.self).toBe(true);
    expect(triggerRowsOf(RELAM)[0].preventsOne).toBeUndefined();
    expect(triggerRowsOf(CHAKOTAY)[0].event.self).toBeUndefined();
    expect(triggerRowsOf(CHAKOTAY)[0].preventsOne).toBe(true);
  });
});

// "You cannot use the game text … of any of your personnel or ships that are stopped." (Glossary › stopped, p. 20)
describe('the filters of the rows: stopped, and present (#2082)', () => {
  const s = deal(COMMAND_DECISIONS);
  const aboutTo = (op: 'stop' | 'kill' | 'brig', ids: string[]): GameEventOf<'aboutTo'> => ({
    kind: 'aboutTo',
    op,
    cards: ids.map((id) => ({ id, name: id })),
    byDilemma: true,
    dilemma: { name: 'Command Decisions' },
    missionIndex: s.table.attempt!.missionIndex,
    action: 0,
  });
  const passes = (title: string, table: TableState, sourceId: string, event: GameEventOf<'aboutTo'>) => {
    const source = findInstanceAnywhere(table, sourceId)!.instance;
    return triggerRowsOf(title)[0].event.where!(event as never, { view: tableViewOf(table), source: viewCardOf(source) });
  };
  const stopped = (id: string) => tableReducer(s.table, { type: 'setStopped', ids: [id], stopped: true });
  const awayTeam = () =>
    s.table.missions.find((m) => m.awayTeam.some((c) => c.card?.type === 'personnel'))!.awayTeam.find((c) => c.card?.type === 'personnel')!
      .id;

  it('Relam listens to a stop while he is unstopped, never to a kill', () => {
    expect(passes(RELAM, s.table, relam, aboutTo('stop', [relam]))).toBe(true);
    expect(passes(RELAM, stopped(relam), relam, aboutTo('stop', [relam]))).toBe(false);
    expect(passes(RELAM, s.table, relam, aboutTo('kill', [relam]))).toBe(false);
  });

  it('Revised Chakotay listens to a stop or a kill of a personnel present with him, himself included, while he is unstopped', () => {
    expect(passes(CHAKOTAY, s.table, chakotay, aboutTo('stop', [first]))).toBe(true);
    expect(passes(CHAKOTAY, s.table, chakotay, aboutTo('kill', [first]))).toBe(true);
    expect(passes(CHAKOTAY, s.table, chakotay, aboutTo('stop', [chakotay]))).toBe(true);
    expect(passes(CHAKOTAY, s.table, chakotay, aboutTo('brig', [first]))).toBe(false);
    expect(passes(CHAKOTAY, stopped(chakotay), chakotay, aboutTo('stop', [first]))).toBe(false);
    // "A stopped personnel is not present" (docs/ubiquitous-language.md › "present with").
    expect(passes(CHAKOTAY, stopped(first), chakotay, aboutTo('stop', [first]))).toBe(false);
    // An away team at another mission is not present with him.
    expect(passes(CHAKOTAY, s.table, chakotay, aboutTo('stop', [awayTeam()]))).toBe(false);
  });
});

// "If you choose Relam to be stopped by Command Decisions, then use his text to prevent that, you have not completely
// performed the first effect, and must then randomly select a personnel to be killed." (Execute Orders › Facing
// Dilemmas, p. 12)
describe('Command Decisions with Relam chosen (#2082)', () => {
  it('stops before the stop and offers both prevents, Relam first', () => {
    const s = deal(COMMAND_DECISIONS);
    const resolve = botResolveOf(s.table);
    expect(resolve.resolvable && !!resolve.pending).toBe(true);
    expect(aboutToTriggersOf(s)).toEqual([]);
    const chosen = choose(s, relam);
    expect(stoppedOf(chosen, relam)).toBe(false);
    expect(aboutToTriggersOf(chosen).map((o) => o.name)).toEqual([RELAM, CHAKOTAY]);
    const window = triggerWindowOf(chosen)!;
    expect(window.stage).toBe('prevent');
    expect(window.offers.map((o) => o.name)).toEqual([RELAM, CHAKOTAY]);
  });

  it('Relam prevents his stop with an event, and a randomly selected personnel is killed', () => {
    const chosen = choose(deal(COMMAND_DECISIONS), relam);
    const { action, used } = use(chosen, offerOf(chosen, RELAM), [events[0]]);
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([{ index: 0, op: 'stop', ids: [relam] }]);
    expect(placeOf(used, events[0])).toBe('discard');
    expect(used.log.map(logEntryText).some((t) => t.endsWith(`then prevented ${RELAM} from being stopped`))).toBe(true);
    if (action.type !== 'useTrigger') throw new Error('not a useTrigger');
    const victim = action.picks![0][0];
    // No other response to the prevented stop: the next "about to" is the branch's kill.
    expect(aboutToTriggersOf(used).every((o) => o.event.kind === 'aboutTo' && o.event.op === 'kill')).toBe(true);
    const done = pressAll(used);
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    if (victim !== relam) expect(stoppedOf(done, relam)).toBe(false);
    expect(placeOf(done, victim)).toBe('discard');
  });

  it('is taken back by one undo', () => {
    const chosen = choose(deal(COMMAND_DECISIONS), relam);
    const { used } = use(chosen, offerOf(chosen, RELAM), [events[0]]);
    const undone = run(used, { type: 'undo' });
    expect(undone.table).toEqual(chosen.table);
    expect(undone.log).toEqual(chosen.log);
  });

  it('takes no card but an event for Relam', () => {
    const chosen = choose(deal(COMMAND_DECISIONS), relam);
    expect(run(chosen, { type: 'useTrigger', target: offerOf(chosen, RELAM).target, ids: [titled] })).toBe(chosen);
  });

  it('offers no Relam with no event in the hand', () => {
    const noEvents = (t: TableState): TableState => ({ ...t, hand: t.hand.filter((c) => c.card?.type !== 'event') });
    const chosen = choose(deal(COMMAND_DECISIONS, noEvents), relam);
    expect(aboutToTriggersOf(chosen).map((o) => o.name)).toEqual([CHAKOTAY]);
  });

  it('offers Revised Chakotay alone for another chosen personnel, and he prevents its stop', () => {
    const s = deal(COMMAND_DECISIONS);
    const other = attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!.find(
      (c) => c.id !== relam && c.id !== chakotay && /leadership|officer/i.test(String(c.card?.skills)),
    )!.id;
    const chosen = choose(s, other);
    expect(aboutToTriggersOf(chosen).map((o) => o.name)).toEqual([CHAKOTAY]);
    const offer = offerOf(chosen, CHAKOTAY);
    // A card of another title does not pay; a subject outside the action is refused.
    expect(run(chosen, { type: 'useTrigger', target: offer.target, ids: [events[0]] })).toBe(chosen);
    expect(run(chosen, { type: 'useTrigger', target: offer.target, ids: [titled], subject: relam })).toBe(chosen);
    // "Titled {Chakotay}": Chakotay First Officer pays, with the one subject left out.
    const { action, used } = use(chosen, offer, [titled]);
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([{ index: 0, op: 'stop', ids: [other] }]);
    expect(placeOf(used, titled)).toBe('discard');
    if (action.type !== 'useTrigger') throw new Error('not a useTrigger');
    // The branch's random kill, after a press past the prevented stop: Revised Chakotay is offered again, for the kill
    // of a personnel present with him, and a Revised Chakotay pays.
    const victim = action.picks![0][0];
    const pressed = run(used, botResolveStepOf(used)!.press);
    expect(placeOf(pressed, victim)).not.toBe('discard');
    const kill = offerOf(pressed, CHAKOTAY);
    expect(kill.event).toMatchObject({ kind: 'aboutTo', op: 'kill', cards: [{ id: victim }] });
    const { used: saved } = use(pressed, kill, [revised]);
    expect(saved.table.attempt?.revealSnapshot?.preventedActions?.[1]).toMatchObject({ op: 'kill', ids: [victim] });
    const done = pressAll(saved);
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(placeOf(done, victim)).not.toBe('discard');
    expect(stoppedOf(done, other)).toBe(false);
  });
});

describe('an action that stops Relam and another personnel (#2082)', () => {
  const STOP_TWO_FIXTURE = { title: STOP_TWO, collectorsInfo: '67V005' };

  it('Relam prevents his own stop alone; the other personnel is still stopped', () => {
    const s = deal(STOP_TWO_FIXTURE);
    expect(aboutToTriggersOf(s).map((o) => o.name)).toEqual([RELAM, CHAKOTAY]);
    const { used } = use(s, offerOf(s, RELAM), [events[1]]);
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([{ index: 0, op: 'stop', ids: [relam] }]);
    // One prevent per action (#2082): after Relam's, Revised Chakotay is not offered for the other's stop.
    expect(aboutToTriggersOf(used)).toEqual([]);
    const done = pressAll(used);
    expect(stoppedOf(done, relam)).toBe(false);
    expect(stoppedOf(done, first)).toBe(true);
  });

  it('Revised Chakotay prevents the stop of the personnel the use names, and of no other', () => {
    const s = deal(STOP_TWO_FIXTURE);
    const offer = offerOf(s, CHAKOTAY);
    // Two personnel of the action are present with him: the use must name one.
    expect(run(s, { type: 'useTrigger', target: offer.target, ids: [titled] })).toBe(s);
    const { used } = use(s, offer, [titled], first);
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([{ index: 0, op: 'stop', ids: [first] }]);
    const done = pressAll(used);
    expect(stoppedOf(done, first)).toBe(false);
    expect(stoppedOf(done, relam)).toBe(true);
  });
});
