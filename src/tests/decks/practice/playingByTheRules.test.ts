// Issue #2491 (part A of #2484): the "about to be returned" step, and Playing by the Rules, its first card.
//
// Facing Dilemmas (Rulebook v4, p. 11): "Sometimes a dilemma will tell you to place it in a specific location, like back
// in your opponent's dilemma pile (place such cards face up on the bottom of that pile)." Playing by the Rules: "Plays
// in your core. When a dilemma is about to be returned to a dilemma pile during a mission attempt in which it was faced
// (or from beneath an incomplete mission), that mission's owner may discard a non-[Bor] personnel from hand to place
// that dilemma beneath their non-headquarters mission instead." The cards are the real ones of the card data: the bot's
// Ostensible Malfunction, a no-effect dilemma that returns to the dilemma pile, is revealed at Bilana System.
import { BOT_REVEAL_FIXTURES, botResolveOf } from '../../../app/decks/practice/attempt';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { aboutToReturnEventOf } from '../../../app/decks/practice/game/events/dilemmaOvercome';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import type { TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToReturnTriggersOf, pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { isHeadquarters } from '../../../lib/playPlaces/words';
import { BOT_RETURN_CREW, PLAYING_BY_THE_RULES_TITLE, PRACTICE_BOT_RETURN_TSV } from '../../../lib/practiceDeck';
import { STEP_OF_EVENT, eventMissionIndex, eventSubjects, type GameEvent } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck, type BotFixtureExtras } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const RULES = 'Playing by the Rules';
const rulesRow = cardData.find((r) => r.originalName === RULES);
const personnel = cardData.filter((r) => r.type === 'personnel');
const borgRow = personnel.find((r) => String(r.affiliation).includes('borg'));
const fedRow = personnel.find((r) => String(r.affiliation).includes('federation') && !String(r.affiliation).includes('borg'));
const RETURNING = { title: 'Ostensible Malfunction', collectorsInfo: '65V003' };

// The revealed dilemma at the attempted mission, `extras` on the table, and the flip that revealed it in the log.
function deal(extras: BotFixtureExtras = {}, fixture: string | typeof RETURNING = RETURNING): GameState {
  const table = dealRevealFixtureWithDeck(fixture, false, extras).table;
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  return { ...initialGameState(table), log: [flip] };
}
const withRules = (hand: unknown[] = [fedRow]) => deal({ core: [rulesRow], hand });
const offer = (game: GameState) => aboutToReturnTriggersOf(game).find((o) => o.name === RULES);
const handId = (table: TableState, row: unknown) =>
  table.hand.find((c) => c.card === row || c.card?.originalName === (row as any).originalName)!.id;
const ids = (cards: { id: string }[]) => cards.map((c) => c.id);
const nonHeadquarters = (table: TableState) =>
  table.missions.flatMap((m, i) => (m.mission && !isHeadquarters(m.mission.card ?? null) ? [i] : []));
const lastEvents = (game: GameState): GameEvent[] => gameEventsOf(game.log[game.log.length - 1], game.table, game.log[game.log.length - 2]);

describe('the aboutToReturn event (#2491)', () => {
  it('is at step dilemma.aboutToReturn, about the dilemma at its mission', () => {
    const event: GameEvent = { kind: 'aboutToReturn', dilemma: { id: 'pit', name: 'pit' }, missionIndex: 1, action: 0, personnel: [] };
    expect(STEP_OF_EVENT.aboutToReturn).toBe('dilemma.aboutToReturn');
    expect(eventSubjects(event)).toEqual([{ id: 'pit', name: 'pit' }]);
    expect(eventMissionIndex(event)).toBe(1);
  });

  it('holds while the next action of the faced dilemma is its return to the dilemma pile', () => {
    const { table } = deal();
    const top = table.dilemmaStack[0];
    expect(top.card?.originalName).toBe(RETURNING.title);
    expect(aboutToReturnEventOf(table)).toEqual({
      kind: 'aboutToReturn',
      dilemma: { id: top.id, name: RETURNING.title },
      missionIndex: table.attempt!.missionIndex,
      action: 0,
      personnel: expect.any(Array),
      step: 'dilemma.aboutToReturn',
    });
  });

  it('does not hold for a dilemma that is overcome, nor in a solo game, where the player moves it by hand', () => {
    expect(aboutToReturnEventOf(deal({}, 'bot-resolve-noeffect').table)).toBeNull();
    const { table } = deal();
    const { botSpend: _bot, ...solo } = table.attempt!;
    expect(aboutToReturnEventOf({ ...table, attempt: solo })).toBeNull();
  });
});

describe('Playing by the Rules in a bot game (#2491)', () => {
  it('has a card definition, from the card data', () => {
    expect(rulesRow).toBeDefined();
    expect(borgRow).toBeDefined();
    expect(fedRow).toBeDefined();
  });

  it('is offered with a non-[Bor] personnel in hand, and not with only a [Bor] one or none', () => {
    const s = withRules();
    expect(offer(s)?.event).toMatchObject({ kind: 'aboutToReturn', action: 0 });
    expect(offer(s)?.row.may).toBe(true);
    expect(pendingTriggersOf(s).some((o) => o.name === RULES)).toBe(true);
    expect(offer(withRules([borgRow]))).toBeUndefined();
    expect(offer(deal({ core: [rulesRow] }))).toBeUndefined();
    // Not without the card in the core.
    expect(offer(deal({ hand: [fedRow] }))).toBeUndefined();
  });

  it('stops the Resolve before the return while the offer stands, and the press declines it', () => {
    const s = withRules();
    const top = s.table.dilemmaStack[0];
    const step = botResolveStepOf(s)!;
    expect(step.press.actions).toEqual([{ kind: 'return', ids: [] }]);
    expect(step.preview).toMatch(/^Next: returns to the dilemma pile/);
    const pressed = gameReducer(s, step.press);
    expect(pressed.table.dilemmaPile.at(-1)?.id).toBe(top.id);
    expect(offer(pressed)).toBeUndefined();
  });

  it('discards the personnel and places the dilemma beneath the picked non-headquarters mission; undo restores the table', () => {
    const s = withRules();
    const top = s.table.dilemmaStack[0];
    const attempted = s.table.attempt!.missionIndex;
    const fed = handId(s.table, fedRow);
    // The [Bor] personnel is no payment.
    const borg = withRules([borgRow, fedRow]);
    expect(gameReducer(borg, { type: 'useTrigger', target: offer(borg)!.target, ids: [handId(borg.table, borgRow)] } as GameAction)).toBe(
      borg,
    );
    const paid = gameReducer(s, { type: 'useTrigger', target: offer(s)!.target, ids: [fed] } as GameAction);
    expect(paid.table.discard.some((c) => c.id === fed)).toBe(true);
    expect(paid.table.dilemmaStack[0].id).toBe(top.id);
    // The pick: a headquarters mission is refused; another non-headquarters mission takes it.
    const hq = s.table.missions.findIndex((m) => m.mission && isHeadquarters(m.mission.card ?? null));
    if (hq >= 0) expect(gameReducer(paid, { type: 'effectStep', missionIndex: hq } as GameAction)).toBe(paid);
    const other = nonHeadquarters(s.table).find((i) => i !== attempted)!;
    const placed = gameReducer(paid, { type: 'effectStep', missionIndex: other } as GameAction);
    const { table } = placed;
    expect(ids(table.missions[other].underMission)).toContain(top.id);
    expect(table.dilemmaStack.some((c) => c.id === top.id)).toBe(false);
    expect(table.dilemmaPile.some((c) => c.id === top.id)).toBe(false);
    // Its Resolve ends there: nothing is left to press, and the next dilemma may be revealed.
    expect(table.attempt!.revealSnapshot!.resolved).toBe(true);
    expect(botResolveOf(table).resolvable).toBe(false);
    expect(offer(placed)).toBeUndefined();
    expect(table.dilemmaStack[0]?.face).toBe('down');
    // A place, not an overcome event.
    const events = lastEvents(placed);
    expect(events.some((e) => e.kind === 'placed' && e.cards.some((c) => c.id === top.id))).toBe(true);
    expect(events.some((e) => e.kind === 'dilemmaOvercome')).toBe(false);
    expect(logEntryText(placed.log[placed.log.length - 1])).toContain(`placed ${RETURNING.title} beneath`);
    const undone = gameReducer(placed, { type: 'undo' } as GameAction);
    expect(undone.table).toEqual(s.table);
  });

  it('places it beneath the attempted mission when the player picks that one', () => {
    const s = withRules();
    const top = s.table.dilemmaStack[0];
    const attempted = s.table.attempt!.missionIndex;
    expect(nonHeadquarters(s.table)).toContain(attempted);
    const paid = gameReducer(s, { type: 'useTrigger', target: offer(s)!.target, ids: [handId(s.table, fedRow)] } as GameAction);
    const placed = gameReducer(paid, { type: 'effectStep', missionIndex: attempted } as GameAction);
    expect(ids(placed.table.missions[attempted].underMission)).toContain(top.id);
  });

  it('a skip lets the return happen', () => {
    const s = withRules();
    const top = s.table.dilemmaStack[0];
    const skipped = gameReducer(s, { type: 'skipTrigger', target: offer(s)!.target } as GameAction);
    expect(offer(skipped)).toBeUndefined();
    const step = botResolveStepOf(skipped)!;
    const pressed = gameReducer(skipped, step.press);
    expect(pressed.table.dilemmaPile.at(-1)?.id).toBe(top.id);
    expect(ids(pressed.table.hand)).toEqual(ids(s.table.hand));
  });
});

describe('?fixture=bot-resolve-return (#2492)', () => {
  // The page's extras, read from the fixture's TSV: Playing by the Rules joins the core, Altman the hand.
  const titles = PRACTICE_BOT_RETURN_TSV.split('\n').map((line) => line.split('\t')[1]);
  const rows = titles.map((t) => cardData.find((r) => r.originalName === t));
  const fixture = () =>
    deal(
      { core: rows.filter((r) => r.originalName === PLAYING_BY_THE_RULES_TITLE), hand: rows.filter((r) => r.originalName === 'Altman') },
      'bot-resolve-return',
    );

  it('is a bot fixture that reveals the returning dilemma, and its extras are in the card data', () => {
    expect(BOT_REVEAL_FIXTURES['bot-resolve-return']).toEqual(RETURNING);
    expect(practiceFixtureOf('bot-resolve-return')).toMatchObject({ bot: true, botReveal: RETURNING });
    expect(rows.every(Boolean)).toBe(true);
    const extras = practiceFixtureOf('bot-resolve-return')!.extras(cardData)!;
    expect(extras.core.map((r: any) => r.originalName)).toEqual([RULES]);
    expect(extras.lateHand.map((r: any) => r.originalName)).toEqual(['Altman', 'Essential Regrets']);
    // #2621: Tasha Yar, Integrity 7, the personnel Essential Regrets stops.
    expect(extras.crew.map((r: any) => r.originalName)).toEqual(BOT_RETURN_CREW);
    expect(Number(cardData.find((r) => r.originalName === BOT_RETURN_CREW[0])?.integrity)).toBe(7);
    expect(rows.find((r) => r.type === 'personnel')?.affiliation).not.toMatch(/borg/);
  });

  it('stops the Resolve at the return with the offer; its use places the dilemma beneath the mission, not on the pile', () => {
    const s = fixture();
    const top = s.table.dilemmaStack[0];
    expect(top.card?.originalName).toBe(RETURNING.title);
    expect(s.table.core.at(-1)?.card?.originalName).toBe(RULES);
    const o = offer(s)!;
    expect(pendingTriggersOf(s).some((p) => p.name === RULES)).toBe(true);
    const altman = s.table.hand.at(-1)!;
    expect(altman.card?.type).toBe('personnel');
    const paid = gameReducer(s, { type: 'useTrigger', target: o.target, ids: [altman.id] } as GameAction);
    const attempted = s.table.attempt!.missionIndex;
    const { table } = gameReducer(paid, { type: 'effectStep', missionIndex: attempted } as GameAction);
    expect(ids(table.missions[attempted].underMission)).toContain(top.id);
    expect(table.dilemmaPile.at(-1)?.id).toBe(s.table.dilemmaPile.at(-1)?.id);
    expect(table.discard.some((c) => c.id === altman.id)).toBe(true);
  });
});
