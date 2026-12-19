// Issue #2075: the "When … facing a dilemma" responses at the moments of a bot's stepped Resolve, once per dilemma,
// and a skill gained by a "While" action at the moment after a select, which the check after it counts.
//
// "You may use applicable game text ("When/While . . . facing a dilemma") only before or after any of these actions,
// not in the middle of one." (Rulebook v4, "2. Execute Orders" › "Facing Dilemmas", p. 11–12)
// "Response actions triggered "when" personnel are "facing a dilemma" can only be used once per dilemma." (Glossary ›
// actions › Response actions, p. 15)
//
// No card definition models a "When … facing a dilemma" response yet, so the response is an invented card, Steady
// Nerves, whose row the trigger registry is mocked to hold.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { botResolvePressOf } from '../../../app/decks/practice/attempt';
import { attemptAbilitiesOf, attemptingGroupOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import type { CardInstance, TableState } from '../../../app/decks/practice/tableReducer';
import { facingDilemmaTriggersOf, pendingTriggersOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { selectRandom, sk } from '../../../lib/dilemmaBot/pile/families';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { score } from '../../../lib/effectSteps';
import { PRACTICE_BOT_DRILLS_TSV, SECURITY_DRILLS_TITLE } from '../../../lib/practiceDeck';
import type { TimingEvent } from '../../../lib/cards';
import type { GameEventKind, TriggerRow } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

const NERVES = 'Steady Nerves';
const NERVES_ROW: TriggerRow = {
  title: NERVES,
  text: 'When your personnel is facing a dilemma, you may score 5 points.',
  source: 'core',
  event: { kind: 'facingDilemma' },
  may: true,
  steps: [score(5)],
};
let nervesModelled = true;
jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  return {
    ...actual,
    triggerRowsAtStep: (step: TimingEvent, kind: GameEventKind) =>
      nervesModelled && step === 'dilemma.action' && kind === 'facingDilemma' ? [NERVES_ROW] : actual.triggerRowsAtStep(step, kind),
    triggerRowsOf: (name: string) => (nervesModelled && name.startsWith(NERVES) ? [NERVES_ROW] : actual.triggerRowsOf(name)),
  };
});
jest.mock('posthog-js', () => ({ capture: jest.fn() }));

afterEach(() => {
  nervesModelled = true;
});

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const press = (s: GameState) => run(s, botResolveStepOf(s)!.press);
const nerves: CardInstance = {
  id: 'nerves',
  card: {
    collectorsinfo: 'nerves',
    imagefile: 'nerves',
    type: 'event',
    name: NERVES.toLowerCase(),
    originalName: NERVES,
    cost: '0',
  } as CardInstance['card'],
  face: 'up',
};
const withNerves = (table: TableState): TableState => ({ ...table, core: [...table.core, nerves] });
const nervesOffers = (s: GameState) => pendingTriggersOf(s).filter((o) => o.target.source === 'nerves');

describe('a "When … facing a dilemma" response at the moments of a Resolve (#2075)', () => {
  // Becalmed: a kept roll, a check, stops and the overcome, so it has several moments.
  const deal = () => initialGameState(withNerves(dealRevealFixtureWithDeck('bot-resolve-becalmed', true).table));

  it('stops the press at the first moment and offers the response there, through the response window', () => {
    const s = deal();
    expect(facingDilemmaTriggersOf(s)).toHaveLength(1);
    const step = botResolveStepOf(s)!;
    expect(step.stops).toBe(true);
    expect(step.press.actions).toHaveLength(1);
    const stopped = press(s);
    expect(nervesOffers(stopped)).toHaveLength(1);
    expect(triggerWindowOf(stopped)?.offers.map((o) => o.name)).toEqual([NERVES]);
    // Not taken, it stands again at the next moment, at the same address.
    const next = press(stopped);
    expect(next.table.attempt?.revealSnapshot?.resolved).toBeUndefined();
    expect(nervesOffers(next).map((o) => o.target)).toEqual(nervesOffers(stopped).map((o) => o.target));
  });

  it('is used once on the dilemma: the press then runs to the end, and the use records the dilemma', () => {
    const s = deal();
    const dilemmaId = s.table.dilemmaStack[0].id;
    const stopped = press(s);
    const used = run(stopped, { type: 'useTrigger', target: nervesOffers(stopped)[0].target });
    const entry = used.log[used.log.length - 1];
    expect(entry).toMatchObject({ kind: 'triggerUsed', card: NERVES, dilemmaId });
    expect(nervesOffers(used)).toEqual([]);
    expect(facingDilemmaTriggersOf(used)).toEqual([]);
    const step = botResolveStepOf(used)!;
    expect(step.stops).toBe(false);
    const done = run(used, step.press);
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    // One undo takes back the rest of the dilemma, the next the use.
    expect(run(done, { type: 'undo' }).log).toEqual(used.log);
    expect(nervesOffers(run(done, { type: 'undo' }, { type: 'undo' }))).toHaveLength(1);
  });

  it('is offered again on the next dilemma of the stack', () => {
    const s = deal();
    const stopped = press(s);
    const used = run(stopped, { type: 'useTrigger', target: nervesOffers(stopped)[0].target });
    let game = used;
    for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) game = press(game);
    expect(game.table.attempt?.revealSnapshot?.resolved).toBe(true);
    const next = game.table.dilemmaStack[0];
    expect(next).toBeDefined();
    const revealed = run(game, { type: 'flip', id: next.id });
    // The used limit is the faced dilemma's: the next one starts at 0.
    expect(facingDilemmaTriggersOf(revealed).map((o) => o.name)).toEqual([NERVES]);
  });

  it('leaves the press and the log as they were with no such row', () => {
    const s = deal();
    nervesModelled = false;
    expect(facingDilemmaTriggersOf(s)).toEqual([]);
    const step = botResolveStepOf(s)!;
    expect(step.stops).toBe(false);
    expect(step.press).toEqual(botResolvePressOf(s.table));
    expect(logEntryText(press(s).log[0])).toBe(logEntryText(run(s, botResolvePressOf(s.table)!).log[0]));
  });
});

describe('a skill gained at the moment after a select meets the check after it (#2075, the gap of #2060)', () => {
  // An invented dilemma: "Randomly select three personnel. Unless those personnel have 3 Engineer, your opponent
  // chooses one of them to be killed." It stands in for Emergency Surgery, whose "Biology or Medical" a gain of
  // Security Drills cannot meet: Drills gives "a skill he or she already has".
  const TITLE = 'Emergency Surgery';
  const { models, dilemma } = dilemmaList();
  dilemma(
    TITLE,
    D,
    1,
    'random-select',
    selectRandom(3, (s, sel) => {
      const engineers = sel.reduce((n, k) => n + s.skill(k, sk('engineer')), 0);
      if (s.checkTogether(sel, engineers >= 3, '3 Engineer', 'the selected personnel')) return;
      s.kill(s.botChoice(sel));
    }),
  );
  const real = REGISTRY.get(TITLE)!;
  beforeAll(() => (REGISTRY as Map<string, unknown>).set(TITLE, models[0]));
  afterAll(() => (REGISTRY as Map<string, unknown>).set(TITLE, real));

  // The Drills table, with the dilemma revealed and its roll kept: Simmons and Daniels have Engineer, Tessa Omond none.
  // "Apply card text to attributes" is on, as on `?fixture=bot-drills`, so the bot counts a gained skill.
  const SELECTED = ['Simmons', 'Tessa Omond Temporal Conspirator', 'Daniels Timeless Guardian'];
  let simmons = '';
  const deal = (): GameState => {
    nervesModelled = false;
    const core = extractDrawDeck(deckFromTsv(PRACTICE_BOT_DRILLS_TSV, cardData));
    const { table } = dealRevealFixtureWithDeck({ title: TITLE, collectorsInfo: '67V005', cardText: true }, true, { core });
    const group = attemptingGroupOf(table)!.cards;
    const picks = SELECTED.map((name) => group.find((c) => c.card?.originalName === name)!.id);
    simmons = picks[0];
    const snapshot = table.attempt!.revealSnapshot!;
    return initialGameState({ ...table, attempt: { ...table.attempt!, cardText: true, revealSnapshot: { ...snapshot, picks: [picks] } } });
  };
  const drillsOf = (s: GameState) => s.table.core.find((c) => c.card?.originalName === SECURITY_DRILLS_TITLE)!;
  const fedOf = (s: GameState) => s.table.hand.find((c) => c.card?.affiliation === 'federation')!.id;
  const killed = (s: GameState) =>
    s.log.some((e) => e.kind === 'dilemmaResolved' && e.ops.some((o) => o.op === 'kill' && o.cards.length > 0));

  it('stops after the select, at the Drills offer', () => {
    const s = deal();
    const step = botResolveStepOf(s)!;
    expect(step.stops).toBe(true);
    expect(step.press.actions?.map((a) => a.kind)).toEqual(['select']);
  });

  it('meets the check with the gain', () => {
    const selected = press(deal());
    const offer = attemptAbilitiesOf(selected).find((o) => o.id === drillsOf(selected).id && o.targetId === simmons)!;
    const gained = run(selected, {
      type: 'useAttemptAbility',
      id: offer.id,
      index: 0,
      targetId: simmons,
      skill: 'Engineer',
      ids: [fedOf(selected)],
    });
    expect(gained).not.toBe(selected);
    let game = gained;
    for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) game = press(game);
    expect(game.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(killed(game)).toBe(false);
  });

  it('does not meet it without the gain', () => {
    let game = press(deal());
    for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) game = press(game);
    expect(game.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(killed(game)).toBe(true);
  });
});
