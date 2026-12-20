// Issue #2505 (part 2 of #2500): Medical Teams, a response of the core that places a personnel about to be killed by
// a dilemma on the event instead.
//
// Medical Teams: "Plays in your core. When your [DS9] personnel is about to be killed by a dilemma, you may place him or
// her on this event instead. When this event is destroyed, you may place each personnel here at your headquarters
// mission." The second clause is not modelled.
//
// "Instead … do not prevent the effect they replace" (Rulebook v4, Glossary › instead, p. 17). The row is carried on a
// prevent, as Escape's "stopped instead" is, so that the Resolve's re-play skips the kill for that personnel.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const MEDICAL = 'Medical Teams';
const MEDICAL_TEXT = 'When your [DS9] personnel is about to be killed by a dilemma, you may place him or her on this event instead.';
// A [DS9] personnel, put at the end of the attempting crew.
const ANNELI = 'Anneli';

// Invented models under a real title, as `aboutToResponses.test.ts` puts one: "Kill the last personnel, then the
// first.", or "Stop the last personnel."
const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
const kills = dilemmaList();
kills.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.kill([u[u.length - 1]]);
  s.kill([s.unstopped()[0]]);
});
const stops = dilemmaList();
stops.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.stop([u[u.length - 1]]);
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const named = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name);
const placeOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const offerOf = (s: GameState): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === MEDICAL);
const crewOf = (t: TableState) => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const use = (s: GameState, offer: TriggerOffer, subject?: string) =>
  run(s, withShuffleOrders(s.table, { type: 'useTrigger', target: offer.target, ids: [], ...(subject ? { subject } : {}) }, s.log));
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) game = run(game, botResolveStepOf(game)!.press);
  return game;
};

// The revealed dilemma with `crew` at the end of the attempting crew and Medical Teams in the core. The log holds the
// flip.
const deal = (model: unknown, crew: string[] = [ANNELI]): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew: crew.map(rowNamed), core: [rowNamed(MEDICAL)], hand: [] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  return { ...initialGameState(table), log: [flip] };
};

describe('the definition (#2505)', () => {
  it('is an optional "prevent" response of the core on a kill by a dilemma, which places the personnel on the event', () => {
    const ability = cardDefinitionOf(MEDICAL)!.abilities.find((a) => a.clause === MEDICAL_TEXT)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(MEDICAL)[0]).toMatchObject({
      source: 'core',
      may: true,
      steps: [],
      useCost: [],
      preventsOne: true,
      instead: 'placeOnThis',
      event: { kind: 'aboutTo', byDilemma: true },
    });
  });
});

describe('Medical Teams (#2505)', () => {
  it('is offered on the kill of a [DS9] personnel, for that personnel', () => {
    const s = deal(kills.models[0]);
    const anneli = named(crewOf(s.table), ANNELI)!.id;
    const offer = offerOf(s)!;
    expect(offer.event).toMatchObject({ kind: 'aboutTo', op: 'kill', cards: [{ id: anneli }] });
  });

  it('is not offered on the stop of a [DS9] personnel', () => {
    expect(offerOf(deal(stops.models[0]))).toBeUndefined();
  });

  it('is not offered on the kill of a personnel without [DS9]', () => {
    const s = deal(kills.models[0], []);
    const last = crewOf(s.table)
      .filter((c) => c.card?.type === 'personnel')
      .at(-1)!;
    expect(String(last.card?.icons ?? '').toLowerCase()).not.toContain('[ds9]');
    expect(aboutToTriggersOf(s).find((o) => o.event.kind === 'aboutTo' && o.event.op === 'kill')).toBeUndefined();
    expect(offerOf(s)).toBeUndefined();
  });

  it('places the personnel on the event instead of the kill, with no killed event, and the log reads it', () => {
    const s = deal(kills.models[0]);
    const anneli = named(crewOf(s.table), ANNELI)!.id;
    const medical = named(s.table.core, MEDICAL)!.id;
    const used = use(s, offerOf(s)!);
    expect(placeOf(used, anneli)).toEqual({ zone: 'on', targetId: medical });
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([
      expect.objectContaining({ op: 'kill', ids: [anneli], instead: 'placeOnThis' }),
    ]);
    expect(used.log.map(logEntryText).some((t) => t.includes(`prevented ${ANNELI} from being killed, placed on ${MEDICAL} instead`))).toBe(
      true,
    );
    const done = pressAll(used);
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(placeOf(done, anneli)).toEqual({ zone: 'on', targetId: medical });
    expect(done.table.discard.some((c) => c.id === anneli)).toBe(false);
    // The dilemma's second kill still takes the first personnel.
    const first = crewOf(s.table)[0].id;
    expect(placeOf(done, first)).toBe('discard');
    const killed = done.log
      .flatMap((entry, i) => gameEventsOf(entry, done.table, done.log[i - 1]))
      .flatMap((e) => (e.kind === 'killed' ? e.cards.map((c) => c.name) : []));
    expect(killed.length).toBeGreaterThan(0);
    expect(killed).not.toContain(ANNELI);
  });

  it('is undone whole', () => {
    const s = deal(kills.models[0]);
    const used = use(s, offerOf(s)!);
    const undone = run(used, { type: 'undo' });
    expect(undone.table).toEqual(s.table);
    expect(undone.log).toEqual(s.log);
  });
});
