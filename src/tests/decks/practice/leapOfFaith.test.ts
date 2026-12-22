// Issue #2685 (batch 13b-1b of #2361): Leap of Faith, "When your Kai, Prylar, or Vedek is randomly selected by a dilemma,
// if the cost of that dilemma is less than the cost of that personnel, he or she cannot be stopped by dilemmas until the
// end of this turn."
//
// "When a card is selected to perform an action and that card cannot perform that action, that action is ignored. …
// Koval … is randomly selected to be stopped by Pinned Down. Since he cannot be stopped by dilemmas, the action of
// stopping him is ignored" (Rulebook v4, 7. Execute Orders, grey box, p. 11).
//
// A Pattern of Lies (cost 2), revealed at Bilana System: "Randomly select three personnel. Unless at least one of them is
// a different species than the others, all three are stopped." The test sets the kept roll by hand. Winn Adami Religious
// Opportunist (Vedek, cost 3), Bareil Antos Escort (Vedek, cost 4), Teero Anaydis Misguided Vedek (cost 2) and Dohlem
// (Vedek, cost 1) are Bajorans, so a roll of three of them stops all three.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick, triggerUseStepOf } from '../../../app/decks/practice/triggerUsePick';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { stoppableFacingDilemma } from '../../../lib/triggers/titles/aboutTo';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { BOT_LEAP_OF_FAITH_CREW, PRACTICE_BOT_LEAP_OF_FAITH_TSV } from '../../../lib/practiceDeck';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const LEAP = 'Leap of Faith';
const TEXT =
  'When your Kai, Prylar, or Vedek is randomly selected by a dilemma, if the cost of that dilemma is less than the cost of that personnel, he or she cannot be stopped by dilemmas until the end of this turn.';
const WINN = 'Winn Adami Religious Opportunist'; // Vedek, cost 3
const BAREIL = 'Bareil Antos Escort'; // Vedek, cost 4
const TEERO = 'Teero Anaydis Misguided Vedek'; // Vedek, cost 2
const DOHLEM = 'Dohlem'; // Vedek, cost 1
const PATTERN = { title: 'A Pattern of Lies', collectorsInfo: '10C001' };

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented Bajoran with no keyword, cost 5.
const LAYMAN = {
  ...rowNamed(WINN),
  name: 'Invented Layman',
  originalName: 'Invented Layman',
  title: 'Invented Layman',
  collectorsinfo: 'invented-layman',
  keywords: '',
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
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const crewOf = (s: GameState | TableState) => {
  const table = 'table' in s ? s.table : s;
  return attemptingCards(table, table.attempt!.missionIndex, table.attempt!.shipId)!;
};
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
// The crew of `crew` alone, the fixture crew moved to the away team at the first mission, and the kept roll `picks` (by
// title) in place of the flip's.
const deal = (crew: (string | object)[], picks: string[]): GameState => {
  const rows = crew.map((c) => (typeof c === 'string' ? rowNamed(c) : c));
  const s = dealRevealFixtureWithDeck(PATTERN, true, { crew: rows, hand: [rowNamed(LEAP)] });
  const names = new Set(rows.map((r: any) => r.originalName));
  let table = crewOf(s.table)
    .filter((c) => !names.has(c.card?.originalName ?? ''))
    .reduce((t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }), s.table);
  const ids = picks.map((n) => idOf(crewOf(table), n));
  const attempt = table.attempt!;
  table = { ...table, attempt: { ...attempt, revealSnapshot: { ...attempt.revealSnapshot!, picks: [ids] } } };
  return withFlip(table);
};
const offerOf = (s: GameState): TriggerOffer | undefined => triggerWindowOf(s)?.offers.find((o) => o.name === LEAP);
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const resolve = (s: GameState): GameState => {
  let r = s;
  for (let i = 0; i < 8 && !r.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(r); i++)
    r = gameReducer(r, botResolveStepOf(r)!.press);
  return r;
};
// Whether the dilemma bot reads `id` as one that cannot be stopped, for any dilemma it plays now.
const botImmune = (table: TableState, id: string) =>
  !!pileTableInputOf(table, table.attempt!.missionIndex, table.attempt!.shipId).cards.find((c) => c.id === id)?.cannotBeStopped;

describe('the definition (#2685)', () => {
  it('is an optional interrupt of the hand at the reveal, whose step forbids the stop of the personnel it names', () => {
    const [ability] = cardDefinitionOf(LEAP)!.abilities;
    expect(ability).toMatchObject({ clause: TEXT, is: 'action', opens: { when: 'dilemma.revealed' } });
    expect(triggerRowsOf(LEAP)[0]).toMatchObject({
      source: 'hand',
      may: true,
      steps: [{ kind: 'forbid', verb: 'stop', of: { kind: 'eventSubject' }, by: 'dilemmas', until: 'turn' }],
    });
    expect(triggerRowsOf(LEAP)[0].useCost).toBeUndefined();
  });
});

describe('Leap of Faith (#2685)', () => {
  it('is offered when the roll takes a Vedek whose cost is greater than the dilemma cost', () => {
    const s = deal([WINN, TEERO, DOHLEM], [WINN, TEERO, DOHLEM]);
    const offer = offerOf(s)!;
    expect(offer.event).toMatchObject({ kind: 'dilemmaRevealed' });
    // One qualifies, so the use names him with no pick.
    expect(triggerUseNeedsPick(offer, s.table)).toBe(false);
  });

  it('is not offered for an equal or lower cost, for a personnel with none of the keywords, nor for a chosen selection', () => {
    expect(offerOf(deal([WINN, TEERO, DOHLEM], [TEERO, DOHLEM]))).toBeUndefined();
    expect(offerOf(deal([WINN, LAYMAN, DOHLEM], [LAYMAN.originalName, DOHLEM]))).toBeUndefined();
    // No random selection: the player chooses (no kept roll).
    expect(offerOf(deal([WINN, TEERO, DOHLEM], []))).toBeUndefined();
  });

  it('marks him for the turn, so the dilemma stop of him is ignored, a later dilemma cannot stop him, and the next turn can', () => {
    const s = deal([WINN, TEERO, DOHLEM], [WINN, TEERO, DOHLEM]);
    const [winn, teero, dohlem, leap] = [...[WINN, TEERO, DOHLEM].map((n) => idOf(crewOf(s), n)), idOf(s.table.hand, LEAP)];
    expect(botImmune(s.table, winn)).toBe(false);
    const used = dispatch(s, { type: 'useTrigger', target: offerOf(s)!.target });
    expect(used.table.turnTimed).toEqual([expect.objectContaining({ targetId: winn, cannotBeStoppedByDilemmas: true })]);
    expect(findInstanceAnywhere(used.table, leap)?.zone).toBe('discard');
    expect(used.log.map(logEntryText).join('\n')).toMatch(/cannot be stopped by dilemmas until the end of the turn/);
    expect(botImmune(used.table, winn)).toBe(true);
    expect(stoppableFacingDilemma(tableViewOf(used.table), winn)).toBe(false);
    // The Resolve of A Pattern of Lies stops the other two and ignores the stop of Winn Adami.
    const r = resolve(used);
    expect([stoppedOf(r, winn), stoppedOf(r, teero), stoppedOf(r, dohlem)]).toEqual([false, true, true]);
    // The turn's next dilemma reads him the same.
    expect(botImmune(r.table, winn)).toBe(true);
    const next = tableReducer(tableReducer(r.table, { type: 'endAttempt' }), { type: 'nextTurn' });
    expect(next.turnTimed ?? []).toEqual([]);
    expect(stoppableFacingDilemma(tableViewOf(next), winn)).toBe(true);
  });

  it('with two qualifying personnel in the roll, the player names one', () => {
    const s = deal([WINN, BAREIL, DOHLEM], [WINN, BAREIL, DOHLEM]);
    const [winn, bareil] = [WINN, BAREIL].map((n) => idOf(crewOf(s), n));
    const offer = offerOf(s)!;
    expect(triggerUseNeedsPick(offer, s.table)).toBe(true);
    const onUse = jest.fn();
    const step = triggerUseStepOf(offer, s.table, { target: offer.target }, jest.fn(), onUse)!;
    expect(new Set(step.cards.map((c) => c.id))).toEqual(new Set([winn, bareil]));
    // A use that names no one is refused.
    expect(dispatch(s, { type: 'useTrigger', target: offer.target })).toBe(s);
    step.onPay([bareil]);
    const action = onUse.mock.calls[0][0];
    expect(action).toMatchObject({ type: 'useTrigger', subject: bareil });
    const used = dispatch(s, action);
    expect(used.table.turnTimed).toEqual([expect.objectContaining({ targetId: bareil, cannotBeStoppedByDilemmas: true })]);
    const r = resolve(used);
    expect([stoppedOf(r, winn), stoppedOf(r, bareil)]).toEqual([true, false]);
  });
});

describe('?fixture=bot-resolve-pattern (#2685)', () => {
  it('adds Leap of Faith at the end of the hand and a Vedek above the dilemma cost at the end of the crew', () => {
    const rows = extractDrawDeck(deckFromTsv(PRACTICE_BOT_LEAP_OF_FAITH_TSV, cardData));
    const crew = rows.filter((r: any) => BOT_LEAP_OF_FAITH_CREW.includes(r.originalName));
    const hand = rows.filter((r: any) => !crew.includes(r));
    const { table } = dealRevealFixtureWithDeck('bot-resolve-pattern', true, { crew, hand });
    expect(table.hand.at(-1)?.card?.originalName).toBe(LEAP);
    expect(crewOf(table).at(-1)?.card?.originalName).toBe(BOT_LEAP_OF_FAITH_CREW[0]);
    expect(Number(crewOf(table).at(-1)?.card?.cost)).toBeGreaterThan(2);
  });
});
