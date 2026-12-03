// Issue #2167 (part B of #2084): Lore The One, on `?fixture=bot-responses`.
//
// Lore The One: "While this personnel is facing a dilemma, he cannot be stopped."
// Command Decisions: "Choose a personnel who has Leadership or Officer to be stopped. If you cannot, randomly select a
// personnel to be killed."
// "When a card is selected to perform an action and that card cannot perform that action, that action is ignored. …
// When a card has a player choose a card to perform an action, if that card cannot perform that action, that card
// cannot be chosen. For example: if a player's only Diplomacy or Leadership personnel is Lore, The One, his or her
// opponent cannot choose him to be stopped by Tense Negotiations." (Rulebook v4, "2. Execute Orders" › "Facing
// Dilemmas", p. 11)
// "if the first effect is not performed completely, you must perform the second" (the same section, p. 12).
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer, initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/gameLog';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { cannotBeStoppedOf } from '../../../lib/dilemmaBot/gains';
import { pilePersonnelOf } from '../../../lib/dilemmaBot/pile/pile';
import { PlayState, playPileStack } from '../../../lib/dilemmaBot/pile/play';
import { modelOf } from '../../../lib/dilemmaBot/pile/registry';
import { isPileAction, pileActionsText } from '../../../lib/dilemmaBot/pile/resolve';
import type { PileAttempt, PilePersonnel } from '../../../lib/dilemmaBot/pile/model';
import { BOT_SKILLS, parseRequirementBranches } from '../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../lib/dilemmaBot/simulator';
import { BOT_RESPONSES_CREW, PRACTICE_BOT_RESPONSES_TSV, SECURITY_DRILLS_TITLE } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const LORE = 'Lore The One';
const SHRAN = "Shran In Archer's Debt";

// The deal the page makes, as in `botResponses.test.ts`.
const deal = (): GameState => {
  const rows = extractDrawDeck(deckFromTsv(PRACTICE_BOT_RESPONSES_TSV, cardData));
  const crew = rows.filter((r: any) => BOT_RESPONSES_CREW.includes(r.originalName));
  const core = rows.filter((r: any) => r.originalName === SECURITY_DRILLS_TITLE);
  const hand = rows.filter((r: any) => !crew.includes(r) && !core.includes(r));
  const { table } = dealRevealFixtureWithDeck('bot-responses', true, { crew, core, hand });
  const flip = { kind: 'flip', cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  return { ...initialGameState(table), log: [flip] };
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const named = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name);
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const loreRow = () => cardData.find((r: any) => r.originalName === LORE)!;

describe('Lore The One cannot be stopped while facing a dilemma (#2167)', () => {
  it('is a stop permission of his definition, which the bot reads into his personnel', () => {
    expect(cannotBeStoppedOf(loreRow())).toBe(true);
    expect(pilePersonnelOf(loreRow() as never).cannotBeStopped).toBe(true);
    const shran = cardData.find((r: any) => r.originalName === SHRAN)!;
    expect(cannotBeStoppedOf(shran)).toBe(false);
    expect(pilePersonnelOf(shran as never).cannotBeStopped).toBeUndefined();
  });

  it('is in the crew of ?fixture=bot-responses, a Leadership personnel whom the choice of Command Decisions does not accept', () => {
    const s = deal();
    const crew = crewOf(s);
    const lore = named(crew, LORE)!;
    expect(String(lore.card?.skills)).toMatch(/Leadership/i);
    // The Resolve waits for the choice, and a selection of Lore alone makes none: no press.
    expect(botResolveOf(s.table)).toMatchObject({ resolvable: true, pending: true });
    expect(botResolveStepOf(s, [lore.id])).toBeNull();
    // Shran, a Leadership and Officer personnel, is a choice.
    expect(botResolveStepOf(s, [named(crew, SHRAN)!.id])?.press).toMatchObject({ type: 'resolveDilemma', chosen: [named(crew, SHRAN)!.id] });
    expect(stoppedOf(s, lore.id)).toBe(false);
  });

  it('is still stopped by the table: the stop of 5.c when the requirements fail is no dilemma\'s', () => {
    // "until the end of step 4.a" (Glossary › attempting missions, 3.h, p. 16): the player stops the involved personnel
    // by hand at 5.c, and the table applies it to Lore as to any other.
    const s = deal();
    const lore = named(crewOf(s), LORE)!.id;
    const stopped = run(s, { type: 'setStopped', ids: crewOf(s).map((c) => c.id), stopped: true } as GameAction);
    expect(stoppedOf(stopped, lore)).toBe(true);
  });

  it('gives no trigger offer and no "about to" offer that names him', () => {
    const s = deal();
    expect(pendingTriggersOf(s).some((o) => o.name === LORE)).toBe(false);
    expect(aboutToTriggersOf(s).some((o) => o.name === LORE)).toBe(false);
  });
});

// The bot's play, with an invented group: Lore and two personnel with no skill, so Lore is the only Leadership or
// Officer personnel.
function person(name: string): PilePersonnel {
  const levels = BOT_SKILLS.map(() => 0);
  return { name, cost: 3, attrs: [5, 5, 5], skills: levels, species: ['human'], affiliation: 'federation', skillDots: 0, hologram: false, printed: { skills: levels.slice(), attrs: [5, 5, 5] } };
}
const attemptOf = (personnel: PilePersonnel[]): PileAttempt => ({
  personnel,
  requirements: parseRequirementBranches('Cunning>0')!,
  mission: { kind: 'planet', points: 35, span: 2, nebula: false },
  table: { headquarters: 1, completedMissions: 0, completedSpaceMission: false, handSize: 7, handHasCunning7Or11: false, discardCopiesMax: 0, missionSkills: [], underMission: [], turn: 1 },
});
const loreOf = () => pilePersonnelOf(loreRow() as never);
type Recorded = { op: string; ks?: number[]; pool?: number[]; cannotBeStopped?: number[] };
const playOf = (title: string, group: PilePersonnel[], picks: number[]) => {
  const effects: Recorded[] = [];
  const result = playPileStack(attemptOf(group), [modelOf(title)!], seededRandom(1), undefined, 0, {
    effects: (e) => effects.push(e as Recorded),
    picks: () => picks,
  });
  return { effects, result };
};

describe("Lore in the bot's play (#2167)", () => {
  it("names him in the Resolve's words: \"Lore cannot be stopped\", and no prevent", () => {
    const actions = [{ kind: 'stop' as const, op: 'stop' as const, ids: [], cannotBeStopped: ['lore'] }];
    expect(isPileAction(actions[0])).toBe(true);
    expect(pileActionsText(actions, () => 'Lore', false, 'Bilana System')).toBe('Lore cannot be stopped');
    expect(pileActionsText([{ ...actions[0], ids: ['a'] }], (id) => (id === 'a' ? 'Ensign' : 'Lore'), false, 'Bilana System')).toBe(
      'stops Ensign, Lore cannot be stopped'
    );
  });

  it('Command Decisions takes its "if you cannot" random kill when Lore is the only Leadership or Officer personnel, and the kill may select him', () => {
    const { effects, result } = playOf('Command Decisions', [loreOf(), person('Ensign A'), person('Ensign B')], [0]);
    // No choice: Lore is no candidate.
    expect(effects.some((e) => e.op === 'playerChooses')).toBe(false);
    expect(effects.find((e) => e.op === 'select')).toMatchObject({ pool: [0, 1, 2], ks: [0] });
    expect(effects.find((e) => e.op === 'kill')).toMatchObject({ ks: [0] });
    expect(result).toMatchObject({ killed: 1, stopped: 0 });
  });

  it('a random stop that selects him (Face Your Fate) leaves him unstopped and records him as unable to be stopped', () => {
    const { effects, result } = playOf('Face Your Fate', [loreOf(), person('Ensign A')], [0]);
    expect(effects.find((e) => e.op === 'stop')).toMatchObject({ ks: [], cannotBeStopped: [0] });
    expect(result.stopped).toBe(0);
  });

  it('the same stop of another personnel stops that personnel', () => {
    const { effects, result } = playOf('Face Your Fate', [loreOf(), person('Ensign A')], [1]);
    expect(effects.find((e) => e.op === 'stop')).toEqual(expect.objectContaining({ ks: [1] }));
    expect(effects.find((e) => e.op === 'stop')?.cannotBeStopped).toBeUndefined();
    expect(result.stopped).toBe(1);
  });

  it('a stop of every personnel (Dangerous Liaisons) stops all but him', () => {
    const group = [loreOf(), person('Ensign A'), person('Ensign B')];
    const result = playPileStack(attemptOf(group), [modelOf('Dangerous Liaisons')!], seededRandom(1));
    expect(result.stopped).toBe(2);
  });

  it("ignores his stop in a fork of the bot's search too, which takes no response, and leaves him out of a choice to be stopped", () => {
    const state = new PlayState({ attempt: attemptOf([loreOf(), person('Ensign A')]), rand: seededRandom(1) });
    const fork = state.fork();
    expect(fork.stoppable([0, 1])).toEqual([1]);
    expect(fork.stop([0, 1])).toBe(false);
    expect([fork.alive[0], fork.alive[1]]).toEqual([1, 0]);
    expect(fork.kill([0])).toBe(true);
    expect(fork.alive[0]).toBe(0);
  });
});
