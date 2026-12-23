import { readFileSync } from 'fs';
import { join } from 'path';
import { cardTitleOf } from '../../../lib/cardTitle';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { ruleWarningsOf } from '../../../app/decks/practice/playRules';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #2177 (part B of #2089): the cards of step 2.e, "chosen dilemmas", read from the card data. Every other card is
// invented. "d. Opponent selects any number (0 or more) of dilemmas from those drawn, uses them to form the dilemma
// stack, and places the rest face up on the bottom of the dilemma pile. e. "When . . . (choose/chosen) dilemmas"
// triggers process." (Rulebook v4, Glossary › attempting missions, p. 16).

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const data = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: Record<string, string> = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.originalName = r[head.indexOf('Name')];
    return row;
  });
})();
const rowOf = (title: string) => {
  const row = data.find((r) => cardTitleOf(r.originalName) === title);
  if (!row) throw new Error(`no card ${title}`);
  return row;
};
const real = (id: string, title: string): CardInstance => ({ id, card: rowOf(title) as unknown as CardInstance['card'], face: 'up' });
const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, more: Record<string, unknown> = {}) =>
  card(id, {
    type: 'personnel',
    name: id,
    originalName: id,
    affiliation: 'federation',
    cost: '2',
    skills: 'diplomacy',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...more,
  });
const ROCK = card('rock', {
  type: 'mission',
  name: 'far rock',
  originalName: 'Far Rock',
  missiontype: 'p',
  quadrant: 'a',
  affiliation: '[Fed]',
  skills: 'Diplomacy',
  points: '35',
});
// Each name differs from its id: the save may hold ids, never names.
const dilemma = (id: string) =>
  card(id, {
    type: 'dilemma',
    name: `snare ${id}`,
    originalName: `Snare ${id}`,
    dilemmatype: 'p',
    cost: '1',
    gametext: 'Randomly select a personnel to be stopped.',
  });

function table(awayTeam: CardInstance[], more: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    dilemmaPile: ['pit', 'wall', 'gap', 'deep'].map((id) => ({ ...dilemma(id), face: 'down' as const })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? ROCK : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...more,
  };
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, actions: GameAction[]) => actions.reduce(send, game);
const offerNamed = (game: GameState, name: string) => pendingTriggersOf(game).find((o) => o.name.startsWith(name));
const use = (game: GameState, name: string) => send(game, { type: 'useTrigger', target: offerNamed(game, name)!.target });
const last = (game: GameState): RecordEntry => game.log[game.log.length - 1];
const pileIds = (game: GameState) => game.table.dilemmaPile.map((c) => c.id);

// A solo attempt: three dilemmas drawn, `pit` in the stack, then the move to facing (2.d), which sends `wall` and
// `gap` to the bottom of the pile, face up.
function faced(core: CardInstance[]): GameState {
  return run(initialGameState(table([person('ann')], { core })), [
    { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 },
    { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand' },
    { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand' },
    { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand' },
    { type: 'move', id: 'pit', to: 'dilemmaStack' },
    { type: 'setAttemptPhase', phase: 'face' },
  ]);
}

describe('Storage Compartment (#2177)', () => {
  // "When you have chosen dilemmas, you may place one unused planet dilemma or space dilemma on this event instead of
  // beneath your dilemma pile."
  const storage = () => real('sc', 'Storage Compartment');

  it('is offered at the move to facing, and places the unchosen dilemma the player picks on it, in one entry and one undo', () => {
    const game = faced([storage()]);
    expect(pileIds(game)).toEqual(['deep', 'wall', 'gap']);
    const offer = offerNamed(game, 'Storage Compartment');
    expect(offer?.event).toMatchObject({
      kind: 'dilemmasChosen',
      step: 'attempt.chosenDilemmas',
      unchosen: [{ id: 'wall' }, { id: 'gap' }],
    });
    expect(offer?.row.may).toBe(true);
    const taken = use(game, 'Storage Compartment');
    expect(pendingTriggerOf(taken)?.stage.lead).toMatchObject({
      kind: 'place',
      of: { kind: 'unchosenDilemmas', upTo: 1 },
      to: { kind: 'onThis' },
    });
    // Two picks are one too many; a card that is not unchosen is none of them.
    expect(send(taken, { type: 'effectStep', ids: ['wall', 'gap'] } as GameAction)).toBe(taken);
    expect(send(taken, { type: 'effectStep', ids: ['deep'] } as GameAction)).toBe(taken);
    const placed = send(taken, { type: 'effectStep', ids: ['gap'] } as GameAction);
    expect(pileIds(placed)).toEqual(['deep', 'wall']);
    expect(placed.table.core[0].placedOn?.map((c) => c.id)).toEqual(['gap']);
    expect(placed.log.length).toBe(game.log.length + 1);
    expect(logEntryText(last(placed))).toContain('placed Snare gap on this event instead of beneath the dilemma pile');
    const undone = send(placed, { type: 'undo' } as GameAction);
    expect(pileIds(undone)).toEqual(['deep', 'wall', 'gap']);
    expect(undone.table.core[0].placedOn).toBeUndefined();
  });

  it('leaves the pile as it is when skipped, and is not offered in a bot game', () => {
    const game = faced([storage()]);
    const skipped = send(game, { type: 'skipTrigger', target: offerNamed(game, 'Storage Compartment')!.target });
    expect(pileIds(skipped)).toEqual(['deep', 'wall', 'gap']);
    expect(offerNamed(skipped, 'Storage Compartment')).toBeUndefined();
    expect(offerNamed(botStarted([storage()]), 'Storage Compartment')).toBeUndefined();
  });

  it('is not offered when no dilemma went unchosen', () => {
    const game = run(initialGameState(table([person('ann')], { core: [storage()] })), [
      { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 },
      { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand' },
      { type: 'move', id: 'pit', to: 'dilemmaStack' },
      { type: 'setAttemptPhase', phase: 'face' },
    ]);
    expect(offerNamed(game, 'Storage Compartment')).toBeUndefined();
  });
});

describe('Heightened Perception (#2177)', () => {
  // "When you have chosen dilemmas, you may place any unchosen dilemmas face down on this event."
  const perception = () => real('hp', 'Heightened Perception');

  it('places several unchosen dilemmas on it in one entry', () => {
    const game = faced([perception()]);
    const taken = use(game, 'Heightened Perception');
    const placed = send(taken, { type: 'effectStep', ids: ['wall', 'gap'] } as GameAction);
    expect(pileIds(placed)).toEqual(['deep']);
    expect(placed.table.core[0].placedOn?.map((c) => c.id)).toEqual(['wall', 'gap']);
    expect(placed.log.length).toBe(game.log.length + 1);
    expect(logEntryText(last(placed))).toContain('placed Snare wall and Snare gap on this event');
    expect(pileIds(send(placed, { type: 'undo' } as GameAction))).toEqual(['deep', 'wall', 'gap']);
  });

  it('takes a dilemma only while it is still on the pile', () => {
    const game = faced([perception()]);
    const moved = send(game, { type: 'move', id: 'wall', to: 'discard' });
    // The offer belongs to the move to facing, the last action entry; a manual move is a new action, so take it first.
    const taken = use(game, 'Heightened Perception');
    const elsewhere = { ...taken, table: { ...taken.table, dilemmaPile: moved.table.dilemmaPile, discard: moved.table.discard } };
    expect(send(elsewhere, { type: 'effectStep', ids: ['wall'] } as GameAction)).toBe(elsewhere);
  });
});

// A bot game's Start: the bot draws `pit`, `wall` and `gap`, stacks `pit`, and sends the rest to the bottom.
function botStarted(core: CardInstance[], awayTeam: CardInstance[] = [person('ann')], hand: CardInstance[] = []): GameState {
  const start = initialGameState(table(awayTeam, { core, hand, opponent: 'bot' }));
  return send(start, {
    type: 'botAttempt',
    missionIndex: 0,
    personnel: awayTeam.length,
    subtract: 0,
    botDraw: 3,
    botSpend: 3,
    pile: [start.table.dilemmaPile[3]],
    drawn: ['pit', 'wall', 'gap'],
    stack: ['pit'],
    random: false,
  } as GameAction);
}

describe('Cold Calculations (#2177)', () => {
  // "To play this interrupt, you must command three [Voy] Treachery personnel. When an opponent has chosen dilemmas, you
  // may examine each of the unchosen dilemmas."
  const cold = () => real('cc', 'Cold Calculations');
  const traitor = (id: string) => person(id, { icons: '[voy]', skills: 'treachery' });
  const traitors = () => [traitor('t1'), traitor('t2'), traitor('t3')];

  it("is offered from the hand after the bot's Start, shows its unchosen dilemmas, and names none of them", () => {
    const game = botStarted([], traitors(), [cold()]);
    const offer = offerNamed(game, 'Cold Calculations');
    expect(offer?.event).toMatchObject({ kind: 'dilemmasChosen', bot: true, step: 'attempt.chosenDilemmas' });
    const taken = use(game, 'Cold Calculations');
    // In the resolving zone while its stage runs (#2595), then in the discard pile.
    expect(taken.table.resolving.map((c) => c.id)).toEqual(['cc']);
    const pending = pendingTriggerOf(taken);
    expect(pending?.stage.lead).toEqual({ kind: 'examine', of: { kind: 'unchosenDilemmas' } });
    const done = send(taken, { type: 'effectStep' } as GameAction);
    expect(pendingTriggerOf(done)).toBeNull();
    expect(done.table.discard.map((c) => c.id)).toEqual(['cc']);
    // Nothing moved.
    expect(pileIds(done)).toEqual(pileIds(game));
    const entry = last(done);
    expect(logEntryText(entry)).toContain('examined 2 unchosen dilemmas');
    // Neither the log text nor the save names the bot's unchosen dilemmas: the entries hold their ids only.
    expect(JSON.stringify(done.log).toLowerCase()).not.toContain('snare');
    expect(logEntryText(entry).toLowerCase()).not.toContain('snare');
  });

  it('is not offered without three [Voy] Treachery personnel, nor in a solo game', () => {
    expect(offerNamed(botStarted([], [...traitors().slice(0, 2), person('ann')], [cold()]), 'Cold Calculations')).toBeUndefined();
    const solo = run(initialGameState(table(traitors(), { hand: [cold()] })), [
      { type: 'startAttempt', missionIndex: 0, personnel: 3, subtract: 0 },
      { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand' },
      { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand' },
      { type: 'move', id: 'pit', to: 'dilemmaStack' },
      { type: 'setAttemptPhase', phase: 'face' },
    ]);
    expect(offerNamed(solo, 'Cold Calculations')).toBeUndefined();
  });

  it('quotes its play requirement (#2645): the rule check warns on a play with two [Voy] Treachery personnel', () => {
    expect(cardDefinitionOf('Cold Calculations')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'trigger']);
    expect(cardDefinitionOf('Cold Calculations')?.abilities[0].clause).toBe(
      'To play this interrupt, you must command three [Voy] Treachery personnel.',
    );
    const warningsWith = (awayTeam: CardInstance[]) => {
      const t = table(awayTeam, { hand: [cold()] });
      return ruleWarningsOf(t, t.hand[0], 'core', true).filter((w) => w.rule === 'playRequirement');
    };
    expect(warningsWith(traitors())).toEqual([]);
    expect(warningsWith(traitors().slice(0, 2))).toEqual([
      { rule: 'playRequirement', title: 'Cold Calculations', condition: 'you must command three [Voy] Treachery personnel' },
    ]);
  });
});

describe('with no 2.e row on the table (#2177)', () => {
  it('offers nothing at the move to facing or at a bot Start', () => {
    expect(pendingTriggersOf(faced([]))).toEqual([]);
    expect(pendingTriggersOf(botStarted([])).filter((o) => o.event.kind === 'dilemmasChosen')).toEqual([]);
  });
});
