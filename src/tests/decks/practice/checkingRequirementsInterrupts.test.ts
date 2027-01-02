// Issue #2672 (19b-2 of #2361): Outlining the Stakes, an interrupt of the hand at step 5.b of the player's attempt.
//
// "5. Complete mission attempt … b. "(When/While) . . . checking . . . mission requirements" triggers process and may be
// used until the end of the mission attempt. c. Active Player shows all requirements needed to complete the mission."
// (Rulebook v4, Glossary › attempting missions, p. 16) "When a skill is lost (subtracted), only one level of that skill
// is lost." (Glossary › skills, p. 19)
//
// Outlining the Stakes is the real row of the card data; every other card is invented.
import { coverChoiceOf, defaultCoverOf } from '../../../app/decks/practice/attempt';
import { checkCover, coverPossible } from '../../../app/decks/practice/completionCover';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { checkingRequirementsEventOf } from '../../../app/decks/practice/game/events/attemptEnd';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { checkingRequirementsTriggersOf, pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { MODIFIER_ROWS } from '../../../lib/modifiers';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const STAKES = 'Outlining the Stakes';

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
const romulan = (id: string, skills: string) =>
  card(id, 'personnel', {
    integrity: '5',
    cunning: '5',
    strength: '5',
    skills,
    affiliation: 'Romulan',
    icons: '[Rom]',
    species: 'Romulan',
  });
const planet = (skills: string) => card('rock', 'mission', { missiontype: 'p', quadrant: 'a', points: '30', skills });
const stakes = (id: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === STAKES);
  if (!row) throw new Error(`no row ${STAKES}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);

const TEAM = () => [romulan('r1', 'Diplomacy'), romulan('r2', 'Medical'), romulan('r3', 'Honor')];

/** An attempt at slot 0 by the away team, its stack empty in `'face'`: step 5.b. */
function checking(requirements: string, team: CardInstance[] = TEAM(), hand = [stakes('s1')], score = 10): GameState {
  const table: TableState = {
    ...initialTableState,
    segment: 'orders',
    score,
    hand,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? planet(requirements) : null,
      ships: [],
      awayTeam: i === 0 ? team : [],
      underMission: [],
    })),
  };
  return run(
    initialGameState(table),
    { type: 'startAttempt', missionIndex: 0, personnel: team.length, subtract: 0 },
    { type: 'setAttemptPhase', phase: 'face' },
  );
}
const offersOf = (game: GameState) => pendingTriggersOf(game).filter((o) => o.source?.card?.originalName === STAKES);
const choiceOf = (game: GameState) => coverChoiceOf(game.table, 0)!;
const subtracted = (game: GameState, skill: string): GameState => {
  const [offer] = offersOf(game);
  const used = run(game, { type: 'useTrigger', target: offer.target });
  return run(used, { type: 'effectStep', skill } as GameAction);
};
const skillCount = (game: GameState, branch: number, skill: string) =>
  choiceOf(game).branches[branch].skills[
    ['acquisition', 'anthropology', 'archaeology', 'astrometrics', 'biology', 'diplomacy'].indexOf(skill)
  ];

describe('the definition (#2672)', () => {
  it('quotes the card text, with the play requirement and an interrupt of the hand at 5.b', () => {
    const text = String(cardData.find((r) => r.originalName === STAKES)!.gametext);
    const [row] = triggerRowsOf(STAKES);
    expect(text.toLowerCase()).toContain(row.text.toLowerCase());
    expect(row).toMatchObject({ source: 'hand', may: true, useCost: [{ kind: 'score', points: -5 }] });
    expect(row.event.kind).toBe('checkingRequirements');
    expect(row.steps).toEqual([{ kind: 'lose', of: 'requirementSkill', from: 'attemptedMission', until: 'attempt' }]);
    expect(cardDefinitionOf(STAKES)?.abilities.at(-1)?.opens).toEqual({ when: 'attempt.checkingRequirements' });
    expect(MODIFIER_ROWS.filter((r) => r.title === STAKES).map((r) => r.changes.play)).toEqual(['forbid']);
    expect(text.toLowerCase()).toContain('to play this interrupt, you must command three [rom] personnel.');
  });
});

describe('Outlining the Stakes (#2672)', () => {
  it('is offered once the stack is empty, with three [Rom] personnel and 5 points', () => {
    const game = checking('Diplomacy, Medical, Security');
    expect(checkingRequirementsEventOf(game.table)?.skills).toEqual(['Diplomacy', 'Medical', 'Security']);
    expect(offersOf(game)).toHaveLength(1);
    expect(checkingRequirementsTriggersOf(game)).toHaveLength(1);
  });

  it('is not offered with two [Rom] personnel, at a score of 0, or while a dilemma is in the stack', () => {
    expect(offersOf(checking('Diplomacy, Medical, Security', TEAM().slice(0, 2)))).toEqual([]);
    expect(offersOf(checking('Diplomacy, Medical, Security', TEAM(), [stakes('s1')], 0))).toEqual([]);
    const game = checking('Diplomacy, Medical, Security');
    const facing = { ...game, table: { ...game.table, dilemmaStack: [card('pit', 'dilemma', { dilemmatype: 'p' })] } };
    expect(checkingRequirementsEventOf(facing.table)).toBeNull();
    expect(offersOf(facing)).toEqual([]);
  });

  it('loses 5 points and subtracts the picked skill, so a cover one skill short becomes possible', () => {
    const game = checking('Diplomacy, Medical, Security');
    expect(coverPossible(choiceOf(game))).toBe(false);
    const [offer] = offersOf(game);
    const used = run(game, { type: 'useTrigger', target: offer.target });
    expect(used.table.score).toBe(5);
    expect(pendingTriggerOf(used)?.stage.lead).toMatchObject({ kind: 'lose', of: 'requirementSkill' });
    // A skill the requirements do not name is refused.
    expect(run(used, { type: 'effectStep', skill: 'Honor' } as GameAction)).toBe(used);
    const done = run(used, { type: 'effectStep', skill: 'Security' } as GameAction);
    expect(pendingTriggerOf(done)).toBeNull();
    expect(done.table.resolving).toEqual([]);
    expect(done.table.discard.map((c) => c.id)).toEqual(['s1']);
    expect(done.table.hand).toEqual([]);
    expect(coverPossible(choiceOf(done))).toBe(true);
    expect(checkCover(choiceOf(done), ['r1', 'r2'])).toMatchObject({ branch: 0 });
    expect(defaultCoverOf(done.table, 0).usedSkills).toEqual([
      { id: 'r1', skills: ['Diplomacy'] },
      { id: 'r2', skills: ['Medical'] },
    ]);
    expect(logEntryText(done.log.at(-1)!)).toContain('subtracted Security from the requirements of rock');
  });

  it('takes one level of 2 X, not both', () => {
    const game = checking('2 Diplomacy, Medical');
    const done = subtracted(game, 'Diplomacy');
    expect(skillCount(done, 0, 'diplomacy')).toBe(1);
    expect(checkingRequirementsEventOf(done.table)?.skills).toEqual(['Diplomacy', 'Medical']);
  });

  it('subtracts from each branch of an "or" mission that names the skill, and leaves the other alone', () => {
    const game = checking('Diplomacy, Security or Biology, Medical');
    const done = subtracted(game, 'Diplomacy');
    expect(skillCount(done, 0, 'diplomacy')).toBe(0);
    expect(skillCount(done, 1, 'biology')).toBe(1);
  });

  it('offers a second copy for a second skill, each for 5 points', () => {
    const game = checking('Diplomacy, Medical, Security, Biology', TEAM(), [stakes('s1'), stakes('s2')]);
    const once = subtracted(game, 'Security');
    expect(offersOf(once)).toHaveLength(1);
    const twice = subtracted(once, 'Biology');
    expect(twice.table.score).toBe(0);
    expect(coverPossible(choiceOf(twice))).toBe(true);
  });

  it('is taken back by one undo, and a new attempt at the mission reads the printed requirements', () => {
    const game = checking('Diplomacy, Medical, Security');
    const done = subtracted(game, 'Security');
    const undone = gameReducer(done, { type: 'undo' });
    expect(undone.table.score).toBe(10);
    expect(undone.table.hand.map((c) => c.id)).toEqual(['s1']);
    expect(coverPossible(choiceOf(undone))).toBe(false);
    const again = run(
      done,
      { type: 'endAttempt' },
      // The end of an attempt not completed stops its personnel (5.c); a new turn's attempt has them unstopped.
      { type: 'setStopped', ids: ['r1', 'r2', 'r3'], stopped: false },
      { type: 'startAttempt', missionIndex: 0, personnel: 3, subtract: 0 },
      { type: 'setAttemptPhase', phase: 'face' },
    );
    expect(coverPossible(choiceOf(again))).toBe(false);
  });
});
