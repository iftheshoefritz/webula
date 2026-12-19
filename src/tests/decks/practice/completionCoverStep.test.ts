// Issue #2269 (part of #2094): the cover step of a completion, and Weyoun Loyal Subject of the Dominion.
//
// "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement (these requirements are
// always in bold), …" (Rulebook v4, Glossary › skills, p. 19)
//
// Weyoun Loyal Subject of the Dominion is a real row of the card data; every other card is invented.
import { coverChoiceOf } from '../../../app/decks/practice/attempt';
import { asksForCover, checkCover, coverCompletionAction, coverSkillsOf, defaultPickOf } from '../../../app/decks/practice/completionCover';
import { completionBatch } from '../../../app/decks/practice/completionEffects';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { defineCard, indexOf } from '../../../lib/cards';
import { triggered } from '../../../lib/cards/actionAbilities';
import { score } from '../../../lib/effectSteps';
import { triggerRow } from '../../../lib/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const WEYOUN = 'Weyoun Loyal Subject of the Dominion';

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, skills: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills, affiliation: 'Federation', species: 'Human', ...extra });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const planet = (id: string, skills: string) => card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', skills });

function soloTable(slots: Partial<MissionSlot>[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
// An attempt at slot 0 by its away team: Ann alone meets "Diplomacy, Medical", and Weyoun has Diplomacy.
const attempted = (team: CardInstance[] = [person('ann', 'Diplomacy Medical'), real('wey', WEYOUN)]): GameState =>
  run(initialGameState(soloTable([{ mission: planet('rock', 'Diplomacy, Medical'), awayTeam: team }])), {
    type: 'startAttempt',
    missionIndex: 0,
    personnel: team.length,
    subtract: 0,
  });
const choiceOf = (game: GameState) => coverChoiceOf(game.table, 0)!;
const confirmed = (game: GameState, picked: string[]): GameState =>
  dispatch(game, coverCompletionAction(choiceOf(game), checkCover(choiceOf(game), picked), 0));
const weyounOffered = (game: GameState) => pendingTriggersOf(game).some((o) => o.name === WEYOUN);

describe('the cover step of a completion (#2269)', () => {
  it('asks with Weyoun on the table, and proposes the default cover', () => {
    const game = attempted();
    expect(asksForCover(game.table, 0)).toBe(true);
    expect(defaultPickOf(choiceOf(game))).toEqual(['ann']);
    expect(checkCover(choiceOf(game), ['ann'])).toMatchObject({ branch: 0, usedSkills: [{ id: 'ann', skills: ['Diplomacy', 'Medical'] }] });
    expect(coverSkillsOf(choiceOf(game), 'wey')).toEqual(['Diplomacy']);
  });

  it('cannot confirm a cover that leaves a skill unmet', () => {
    const check = checkCover(choiceOf(attempted()), ['wey']);
    expect(check.branch).toBeUndefined();
    expect(check.branches[0]).toEqual([
      { skill: 'Diplomacy', need: 1, have: 1 },
      { skill: 'Medical', need: 1, have: 0 },
    ]);
    expect(checkCover(choiceOf(attempted()), []).branch).toBeUndefined();
  });

  it('cannot confirm a cover with a personnel who uses no skill of it', () => {
    const game = attempted([person('ann', 'Diplomacy Medical'), person('bob', 'Honor'), real('wey', WEYOUN)]);
    expect(checkCover(choiceOf(game), ['ann', 'bob']).branch).toBeUndefined();
  });

  it("offers Weyoun's draw only when he is in the confirmed cover", () => {
    const without = confirmed(attempted(), ['ann']);
    expect(weyounOffered(without)).toBe(false);
    const withHim = confirmed(attempted(), ['ann', 'wey']);
    expect(withHim.log[withHim.log.length - 1]).toMatchObject({
      kind: 'missionCompleted',
      usedSkills: [
        { id: 'ann', skills: ['Diplomacy', 'Medical'] },
        { id: 'wey', skills: ['Diplomacy'] },
      ],
    });
    expect(weyounOffered(withHim)).toBe(true);
    const offer = pendingTriggersOf(withHim).find((o) => o.name === WEYOUN)!;
    expect(offer.row.may).toBe(true);
  });

  it('does not ask with no row that reads the cover', () => {
    expect(asksForCover(attempted([person('ann', 'Diplomacy Medical'), person('bob', 'Diplomacy')]).table, 0)).toBe(false);
  });

  it('does not ask when the personnel involved cannot meet the skills', () => {
    expect(asksForCover(attempted([person('ann', 'Diplomacy'), real('wey', WEYOUN)]).table, 0)).toBe(false);
  });

  it('asks for an invented card whose row reads the cover, with no edit outside its definition', () => {
    const invented = defineCard('Invented Cover Scorer', [
      triggered(
        { when: 'mission.completed' },
        triggerRow(
          'When this personnel uses a skill to complete a mission, score 5 points.',
          'table',
          { kind: 'missionCompleted', cover: 'user' },
          [score(5)],
        ),
      ),
    ]);
    const rows = indexOf('trigger', [invented]);
    const game = attempted([
      person('ann', 'Diplomacy Medical'),
      person('inv', 'Diplomacy', { name: 'Invented Cover Scorer', originalName: 'Invented Cover Scorer' }),
    ]);
    expect(asksForCover(game.table, 0, rows)).toBe(true);
    expect(asksForCover(game.table, 0)).toBe(false);
  });
});

describe('the undo of a completion with its cover (#2269)', () => {
  it('takes back the completion and its cover in one undo', () => {
    const game = attempted();
    const done = confirmed(game, ['ann', 'wey']);
    const undone = dispatch(done, { type: 'undo' });
    expect(undone.table.missions[0].completed).toBeFalsy();
    expect(undone.table).toEqual(game.table);
  });

  it('keeps a taken response as its own undo', () => {
    const done = confirmed(attempted(), ['ann', 'wey']);
    const offer = pendingTriggersOf(done).find((o) => o.name === WEYOUN)!;
    const used = dispatch(done, { type: 'useTrigger', target: offer.target });
    const undone = dispatch(used, { type: 'undo' });
    expect(undone.table.missions[0].completed).toBe(true);
    expect(undone.table).toEqual(done.table);
  });

  it("carries the cover in the batch of a completion effect, the panel's Confirm", () => {
    const game = attempted();
    const completion = coverCompletionAction(choiceOf(game), checkCover(choiceOf(game), ['ann', 'wey']), 0);
    const done = dispatch(game, completionBatch(0, [{ type: 'adjustScore', delta: 5 }], completion));
    const entries = done.log.filter((e): e is Extract<RecordEntry, { kind: 'missionCompleted' }> => e.kind === 'missionCompleted');
    expect(entries.map((e) => e.usedSkills?.map((u) => u.id))).toEqual([['ann', 'wey']]);
    expect(weyounOffered(done)).toBe(true);
    expect(dispatch(done, { type: 'undo' }).table).toEqual(game.table);
  });
});
