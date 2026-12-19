// Issue #2070: a press of Resolve stops at the first moment between a dilemma's actions where a "While ... facing a
// dilemma" offer exists ("2. Execute Orders" › "Facing Dilemmas", p. 11), and the next press plays on from there.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { BOT_REVEAL_FIXTURES, botResolvePressOf, botResolveSplitOf } from '../../../app/decks/practice/attempt';
import { attemptAbilitiesOf, facingDilemmaOffersOf, gainSkillOptionsOf } from '../../../app/decks/practice/attemptAbilities';
import { dilemmaPreventionOf } from '../../../app/decks/practice/triggers';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { PRACTICE_BOT_DRILLS_TSV, SECURITY_DRILLS_TITLE } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const press = (s: GameState) => run(s, botResolveStepOf(s)!.press);

describe("?fixture=bot-drills: Bynars' Password stops Data, then is overcome", () => {
  const dealt = () => {
    const core = extractDrawDeck(deckFromTsv(PRACTICE_BOT_DRILLS_TSV, cardData));
    return dealRevealFixtureWithDeck('bot-drills', false, { core });
  };
  const deal = (): GameState => initialGameState(dealt().table);
  const drillsOf = (s: GameState) => s.table.core.find((c) => c.card?.originalName === SECURITY_DRILLS_TITLE)!;
  const fedOf = (s: GameState) => s.table.hand.find((c) => c.card?.affiliation === 'federation')!.id;
  const useDrills = (s: GameState) => {
    const offer = attemptAbilitiesOf(s).find((o) => o.id === drillsOf(s).id && o.targetName.startsWith('Seven of Nine'))!;
    return run(s, {
      type: 'useAttemptAbility',
      id: drillsOf(s).id,
      index: 0,
      targetId: offer.targetId,
      skill: 'Engineer',
      ids: [fedOf(s)],
    });
  };

  it('stops after the stop, with Drills offered again and the overcome next', () => {
    const s = deal();
    const step = botResolveStepOf(s)!;
    expect(step.stops).toBe(true);
    expect(step.preview).toBe('Next: stops Data Lucasian Chair *VP');
    expect(step.press.actions?.map((a) => a.kind)).toEqual(['stop']);
    expect(step.press.move).toBeUndefined();

    const stopped = press(s);
    const snapshot = stopped.table.attempt?.revealSnapshot;
    expect(snapshot?.applied?.length).toBe(1);
    expect(snapshot?.resolved).toBeUndefined();
    expect(stopped.table.dilemmaStack[0].id).toBe(s.table.dilemmaStack[0].id);
    expect(facingDilemmaOffersOf(stopped).some((o) => o.id === drillsOf(s).id)).toBe(true);
    const next = botResolveStepOf(stopped)!;
    expect(next.stops).toBe(false);
    expect(next.preview).toBe('Next: overcome; it goes under Bilana System Evaluate Soliton Wave');
  });

  it('resolves on the second press after a use, with one entry that lists the stop, the use and the overcome', () => {
    const s = deal();
    const used = useDrills(press(s));
    const done = press(used);
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(done.table.dilemmaStack.map((c) => c.id)).not.toContain(s.table.dilemmaStack[0].id);
    const entries = done.log.filter((e) => e.kind === 'dilemmaResolved' || e.kind === 'dilemmaContinued');
    expect(entries).toHaveLength(1);
    expect(entries[0]).not.toHaveProperty('notes');
    const text = logEntryText(entries[0]);
    expect(text).toMatch(/stopped Data Lucasian Chair/);
    expect(text).toMatch(/Security Drills/);
    expect(text).toMatch(/goes under Bilana System/);
    expect(text).not.toMatch(/already/);
    // One undo takes back the whole dilemma, the use between its actions too.
    expect(run(done, { type: 'undo' }).table).toEqual(s.table);
  });

  it('holds a Drills skill used at the start through the middle actions, and drops it after the last one', () => {
    // A gain that does not meet "2 Engineer or 2 Programming", so Data is still stopped before the overcome.
    const s = deal();
    const offer = attemptAbilitiesOf(s).find(
      (o) => o.id === drillsOf(s).id && !o.targetName.startsWith('Seven of Nine') && !o.targetName.startsWith('Data'),
    )!;
    const skill = gainSkillOptionsOf(s.table, offer.targetId).find((k) => k !== 'Engineer' && k !== 'Programming')!;
    const used = run(s, { type: 'useAttemptAbility', id: drillsOf(s).id, index: 0, targetId: offer.targetId, skill, ids: [fedOf(s)] });
    expect(used.table.attempt?.timed).toHaveLength(1);
    const middle = press(used);
    expect(middle.table.attempt?.revealSnapshot?.applied?.length).toBe(1);
    expect(middle.table.attempt?.timed).toHaveLength(1);
    const done = press(middle);
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(done.table.attempt?.timed).toBeUndefined();
  });

  it('gives back the same progress, offers, preview and entry after a reload at the stop', () => {
    const { table: dealtTable, deck } = dealt();
    const stopped = press(initialGameState(dealtTable));
    // The save checks the table against the deck, which holds the cards the fixture adds too.
    const full = { ...deck, ...deckFromTsv(PRACTICE_BOT_DRILLS_TSV, cardData) };
    const table = fromSavedGame(JSON.stringify(toSavedGame(stopped.table, full, 'builder')), full)!.table;
    const restored: GameState = { ...stopped, table };
    expect(table.attempt?.revealSnapshot?.applied).toEqual(stopped.table.attempt?.revealSnapshot?.applied);
    expect(facingDilemmaOffersOf(restored)).toEqual(facingDilemmaOffersOf(stopped));
    expect(botResolveStepOf(restored)).toEqual(botResolveStepOf(stopped));
  });

  it('does not stop at a moment with no facing offer', () => {
    const s = deal();
    const split = botResolveSplitOf(s.table, [], null, () => false)!;
    expect(split.stops).toBe(false);
    expect(split.press).toEqual(botResolvePressOf(s.table));
  });
});

describe('every bot-resolve fixture resolves in one press (#2070)', () => {
  it.each(Object.keys(BOT_REVEAL_FIXTURES).filter((f) => f.startsWith('bot-resolve-')))('%s', (fixture) => {
    const { table } = dealRevealFixtureWithDeck(fixture, true);
    const step = botResolveStepOf(initialGameState(table));
    const whole = botResolvePressOf(table, [], dilemmaPreventionOf(initialGameState(table)));
    if (!whole) return expect(step).toBeNull();
    expect(step?.stops).toBe(false);
    expect(step?.press).toEqual(whole);
  });
});

describe('a press split at every moment (#2070)', () => {
  // Becalmed: the kept roll, the check, the stops and the overcome, one press at each moment.
  const deal = () => initialGameState(dealRevealFixtureWithDeck('bot-resolve-becalmed', true).table);
  const always = (s: GameState) => botResolveSplitOf(s.table, [], null, () => true)!;

  it('applies one action a press, and logs as one press does', () => {
    const s = deal();
    const whole = run(s, botResolvePressOf(s.table)!);
    let game = s;
    for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) {
      const split = always(game);
      expect(split.press.actions).toHaveLength(1);
      expect(split.preview).toMatch(/^Next: /);
      game = run(game, split.press);
    }
    expect(game.table.attempt?.revealSnapshot?.applied).toEqual(whole.table.attempt?.revealSnapshot?.applied);
    expect(game.table.dilemmaStack).toEqual(whole.table.dilemmaStack);
    expect(game.log).toHaveLength(1);
    expect(logEntryText(game.log[0])).toBe(logEntryText(whole.log[0]));
    expect(run(game, { type: 'undo' }).table).toEqual(s.table);
  });

  it('applies the modifiers with the first part, and the entry names them once', () => {
    const s = deal();
    const first = {
      ...always(s).press,
      modifiers: { abilitiesOff: true as const },
      modifiersClause: 'abilities off for the rest of the attempt',
    };
    const started = run(s, first);
    expect(started.table.attempt?.revealSnapshot?.resolved).toBeUndefined();
    expect(started.table.attempt?.modifiers).toEqual({ abilitiesOff: true });
    let game = started;
    for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) {
      const split = always(game);
      expect(split.press.modifiers).toBeUndefined();
      game = run(game, split.press);
    }
    expect(game.table.attempt?.modifiers).toEqual({ abilitiesOff: true });
    expect(logEntryText(game.log[0]).match(/abilities off for the rest of the attempt/g)).toHaveLength(1);
  });
});
