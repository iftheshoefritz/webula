// Issue #2076: a pending action of a dilemma in a bot's stepped Resolve, the "about to" event it opens, and a prevent
// that skips it.
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. If a
// card, action, or effect is prevented, no further response actions to that card, action, or effect may be taken."
// "When this happens, any costs of the prevented action remain paid." (Rulebook v4, Glossary › actions › Response
// actions, p. 15)
//
// No card definition models an "about to" prevent yet, so the cards are invented: Lucky Ensign, a personnel of the
// attempting group ("When this personnel is about to be stopped by a dilemma, you may discard a card from hand to
// prevent that."), and Watchful Eye, an event in the core with another response to the same stop. The dilemma is an
// invented model, put in the registry under a real title: "Stop a personnel. Kill another." (or the kill first).
import { botResolvePressOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, pendingTriggersOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { score } from '../../../lib/effectSteps';
import type { TimingEvent } from '../../../lib/cards';
import type { GameEventKind, RowResponse, TriggerRow } from '../../../lib/triggers';
import { dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

const ENSIGN = 'Lucky Ensign';
const EYE = 'Watchful Eye';
const isStop = (e: { op: string }) => e.op === 'stop';
const ENSIGN_ROW: TriggerRow = {
  title: ENSIGN,
  text: 'When this personnel is about to be stopped by a dilemma, you may discard a card from hand to prevent that.',
  source: 'self',
  event: { kind: 'aboutTo', self: true, byDilemma: true, where: isStop as never },
  may: true,
  useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
  steps: [],
};
const EYE_ROW: TriggerRow = {
  title: EYE,
  text: 'When your personnel is about to be stopped by a dilemma, you may score 5 points.',
  source: 'core',
  event: { kind: 'aboutTo', byDilemma: true, where: isStop as never },
  may: true,
  steps: [score(5)],
};
let modelled = true;
jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  return {
    ...actual,
    triggerRowsAtStep: (step: TimingEvent, kind: GameEventKind) =>
      modelled && step === 'dilemma.action' && kind === 'aboutTo' ? [ENSIGN_ROW, EYE_ROW] : actual.triggerRowsAtStep(step, kind),
    triggerRowsOf: (name: string) =>
      modelled && name.startsWith(ENSIGN) ? [ENSIGN_ROW] : modelled && name.startsWith(EYE) ? [EYE_ROW] : actual.triggerRowsOf(name),
    responseOfRow: (row: TriggerRow): RowResponse =>
      row === ENSIGN_ROW
        ? { kind: 'prevent', mandatory: false }
        : row === EYE_ROW
          ? { kind: 'other', mandatory: false }
          : actual.responseOfRow(row),
  };
});
jest.mock('posthog-js', () => ({ capture: jest.fn() }));

afterEach(() => {
  modelled = true;
});

let killFirst = false;
const TITLE = 'Emergency Surgery';
const { models, dilemma } = dilemmaList();
dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const [a, b] = s.unstopped();
  if (killFirst) s.kill([b]);
  s.stop([a]);
  if (!killFirst) s.kill([b]);
});
const real = REGISTRY.get(TITLE)!;
beforeAll(() => (REGISTRY as Map<string, unknown>).set(TITLE, models[0]));
afterAll(() => (REGISTRY as Map<string, unknown>).set(TITLE, real));

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const eye: CardInstance = {
  id: 'eye',
  card: {
    collectorsinfo: 'eye',
    imagefile: 'eye',
    type: 'event',
    name: EYE.toLowerCase(),
    originalName: EYE,
    cost: '0',
  } as CardInstance['card'],
  face: 'up',
};
const spare: CardInstance = {
  id: 'spare',
  card: {
    collectorsinfo: 'spare',
    imagefile: 'spare',
    type: 'event',
    name: 'spare',
    originalName: 'Spare Event',
    cost: '0',
  } as CardInstance['card'],
  face: 'up',
};

// The dilemma revealed, the personnel its stop takes renamed Lucky Ensign, Watchful Eye in the core and a card in the
// hand for the use cost. The log holds the flip that revealed it, where the offers before the first action stand.
let ensign = '';
let victim = '';
const deal = (): GameState => {
  const dealt = dealRevealFixtureWithDeck({ title: TITLE, collectorsInfo: '67V005' }, true).table;
  const actions = botResolvePressOf(dealt)!.actions!;
  ensign = actions.find((a) => a.kind === 'stop')!.ids[0];
  victim = actions.find((a) => a.kind === 'kill')!.ids[0];
  const rename = (c: CardInstance): CardInstance =>
    c.id === ensign ? { ...c, card: { ...c.card!, name: ENSIGN.toLowerCase(), originalName: ENSIGN } as CardInstance['card'] } : c;
  const table: TableState = {
    ...dealt,
    missions: dealt.missions.map((m) => ({
      ...m,
      awayTeam: m.awayTeam.map(rename),
      ships: m.ships.map((sh) => ({ ...sh, crew: sh.crew?.map(rename) })),
    })),
    core: [...dealt.core, eye],
    hand: [...dealt.hand, spare],
  };
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  return { ...initialGameState(table), log: [flip] };
};
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const placeOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const ensignOffer = (s: GameState) => aboutToTriggersOf(s).find((o) => o.name === ENSIGN)!;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) game = run(game, botResolveStepOf(game)!.press);
  return game;
};
const dilemmaEntries = (s: GameState) => s.log.filter((e) => e.kind === 'dilemmaResolved');

describe('a prevent of the first action of a dilemma (#2076)', () => {
  beforeEach(() => {
    killFirst = false;
  });

  it('stops the Resolve before the stop, and offers the prevent in the prevent stage', () => {
    const s = deal();
    expect(aboutToTriggersOf(s).map((o) => o.name)).toEqual([ENSIGN, EYE]);
    expect(ensignOffer(s).target.action).toBe(0);
    const window = triggerWindowOf(s)!;
    expect(window.stage).toBe('prevent');
    expect(window.offers.map((o) => o.name)).toEqual([ENSIGN]);
    // The stop is the press's first action: the preview names it, and a press declines the prevent.
    const step = botResolveStepOf(s)!;
    expect(step.press.actions?.[0]).toMatchObject({ kind: 'stop', ids: [ensign] });
    expect(step.preview).toMatch(new RegExp(`^Next: stops ${ENSIGN}`));
  });

  it('leaves the personnel unstopped, pays the cost, applies the rest of the dilemma, and logs one dilemma entry', () => {
    const s = deal();
    const used = run(s, { type: 'useTrigger', target: ensignOffer(s).target, ids: ['spare'] });
    expect(used).not.toBe(s);
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([{ index: 0, op: 'stop', ids: [ensign] }]);
    expect(placeOf(used, 'spare')).toBe('discard');
    expect(logEntryText(used.log[used.log.length - 1])).toBe(
      `${ENSIGN}: discarded Spare Event, then prevented ${ENSIGN} from being stopped`,
    );
    // After a used prevent, no other response to that action is offered.
    expect(aboutToTriggersOf(used)).toEqual([]);
    expect(pendingTriggersOf(used).some((o) => o.event.kind === 'aboutTo')).toBe(false);
    const done = pressAll(used);
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(stoppedOf(done, ensign)).toBe(false);
    expect(placeOf(done, victim)).toBe('discard');
    // "Any costs of the prevented action remain paid."
    expect(placeOf(done, 'spare')).toBe('discard');
    expect(dilemmaEntries(done)).toHaveLength(1);
  });

  it('is taken back by one undo', () => {
    const s = deal();
    const used = run(s, { type: 'useTrigger', target: ensignOffer(s).target, ids: ['spare'] });
    const undone = run(used, { type: 'undo' });
    expect(undone.table).toEqual(s.table);
    expect(undone.log).toEqual(s.log);
  });

  it('without the prevent, the press stops the personnel as before', () => {
    const s = deal();
    const done = pressAll(s);
    expect(stoppedOf(done, ensign)).toBe(true);
    expect(placeOf(done, victim)).toBe('discard');
    expect(dilemmaEntries(done)).toHaveLength(1);
  });

  it('leaves the press and the log as they were with no "about to" row', () => {
    modelled = false;
    const s = deal();
    expect(aboutToTriggersOf(s)).toEqual([]);
    const step = botResolveStepOf(s)!;
    expect(step.stops).toBe(false);
    expect(step.press).toEqual(botResolvePressOf(s.table));
  });
});

describe('a prevent between the actions of a dilemma (#2076)', () => {
  beforeEach(() => {
    killFirst = true;
  });

  it('stops after the kill, before the stop, and the prevent nests in the dilemma entry', () => {
    const s = deal();
    expect(aboutToTriggersOf(s)).toEqual([]);
    const step = botResolveStepOf(s)!;
    expect(step.stops).toBe(true);
    expect(step.press.actions?.map((a) => a.kind)).toEqual(['kill']);
    const pressed = run(s, step.press);
    expect(placeOf(pressed, victim)).toBe('discard');
    const offer = ensignOffer(pressed);
    expect(offer.target).toMatchObject({ entry: 1, action: 1 });
    expect(botResolveStepOf(pressed)!.preview).toMatch(new RegExp(`^Next: stops ${ENSIGN}`));
    const used = run(pressed, { type: 'useTrigger', target: offer.target, ids: ['spare'] });
    expect(used.log).toHaveLength(pressed.log.length);
    expect(aboutToTriggersOf(used)).toEqual([]);
    const done = pressAll(used);
    expect(stoppedOf(done, ensign)).toBe(false);
    expect(dilemmaEntries(done)).toHaveLength(1);
    expect(logEntryText(dilemmaEntries(done)[0])).toContain(
      `${ENSIGN}: discarded Spare Event, then prevented ${ENSIGN} from being stopped`,
    );
  });
});
