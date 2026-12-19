// Issue #2263 (part of #2094): Hostile Takeover and Urgency read the cover of a completion.
//
// Hostile Takeover: "Unless you have a lower score than each of your opponents or choose to lose 5 points, place this
// dilemma on this mission. When you complete this mission, stop each personnel that used a skill to complete that
// mission."
// Urgency: "Place this dilemma on this mission. Each personnel may use no more than one skill during each dilemma he or
// she faces. Each personnel may use no more than one skill to meet a mission's requirements. At the end of this turn,
// this dilemma returns to its owner's dilemma pile."
//
// "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement (these requirements are
// always in bold), …" (Rulebook v4, Glossary › skills, p. 19)
//
// Hostile Takeover and Urgency are real rows of the card data; every other card is invented.
import { coverChoiceOf, defaultCoverOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import { asksForCover, checkCover, coverCompletionAction, defaultPickOf } from '../../../app/decks/practice/completionCover';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import {
  findInstanceAnywhere,
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { coverOf } from '../../../lib/dilemmaBot/cover';
import type { PlayContext } from '../../../lib/dilemmaBot/pile/model';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { modelOf } from '../../../lib/dilemmaBot/pile/registry';
import { parseRequirementBranches, SKILL_INDEX } from '../../../lib/dilemmaBot/requirements';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TAKEOVER = 'Hostile Takeover';
const URGENCY = 'Urgency';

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
const person = (id: string, skills: string): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills, affiliation: 'Federation', species: 'Human' });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const planet = (id: string, skills: string, placedOn: CardInstance[] = []): CardInstance => ({
  ...card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', skills }),
  ...(placedOn.length ? { placedOn } : {}),
});

// A bot game: the bot's dilemmas lie on the player's mission cards.
function botTable(slots: Partial<MissionSlot>[]): TableState {
  return {
    ...initialTableState,
    opponent: 'bot',
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const attempted = (slots: Partial<MissionSlot>[]): GameState =>
  run(initialGameState(botTable(slots)), { type: 'startAttempt', missionIndex: 0, personnel: slots[0].awayTeam!.length, subtract: 0 });
const choiceOf = (game: GameState) => coverChoiceOf(game.table, 0)!;
const confirmed = (game: GameState, picked: string[]): GameState =>
  dispatch(game, coverCompletionAction(choiceOf(game), checkCover(choiceOf(game), picked), 0));
const stopped = (game: GameState, id: string) => !!findInstanceAnywhere(game.table, id)?.instance.stopped;

describe('Hostile Takeover (#2263)', () => {
  // Ann and Bob meet "Diplomacy, Science"; Cat has Medical, which the mission does not name.
  const team = () => [person('ann', 'Diplomacy'), person('bob', 'Science'), person('cat', 'Medical')];
  const game = () => attempted([{ mission: planet('rock', 'Diplomacy, Science', [real('ht', TAKEOVER)]), awayTeam: team() }]);

  it('makes the completion of its mission ask for the cover', () => {
    expect(asksForCover(game().table, 0)).toBe(true);
  });

  it('does not make the completion of another mission ask', () => {
    const other = attempted([
      { mission: planet('rock', 'Diplomacy, Science'), awayTeam: team() },
      { mission: planet('moon', 'Honor', [real('ht', TAKEOVER)]) },
    ]);
    expect(asksForCover(other.table, 0)).toBe(false);
  });

  it("stops the confirmed cover's users, mandatory", () => {
    const done = confirmed(game(), ['ann', 'bob']);
    const offer = pendingTriggersOf(done).find((o) => o.name === TAKEOVER)!;
    expect(offer.row.may).toBe(false);
    const used = dispatch(done, { type: 'useTrigger', target: offer.target });
    expect(['ann', 'bob', 'cat'].map((id) => stopped(used, id))).toEqual([true, true, false]);
    expect(logEntryText(used.log[used.log.length - 1] as RecordEntry)).toContain('stopped ann and bob');
  });

  // The verb stop (#2315): one `stopped` event for the users it stopped, not by a dilemma, as a player's stop gives it.
  it('gives one stopped event, not by a dilemma, for the users it stopped', () => {
    const done = confirmed(game(), ['ann', 'bob']);
    const offer = pendingTriggersOf(done).find((o) => o.name === TAKEOVER)!;
    const used = dispatch(done, { type: 'useTrigger', target: offer.target });
    const entry = used.log[used.log.length - 1] as RecordEntry;
    const stops = gameEventsOf(entry, used.table).filter((e) => e.kind === 'stopped');
    expect(stops).toMatchObject([
      {
        kind: 'stopped',
        cards: [
          { id: 'ann', name: 'ann' },
          { id: 'bob', name: 'bob' },
        ],
        byDilemma: false,
      },
    ]);
  });

  it('gives no stopped event when it stopped no one', () => {
    const done = confirmed(game(), ['ann', 'bob']);
    // Ann and Bob are stopped before the stop: none is left to stop.
    const before = { ...done, table: tableReducer(done.table, { type: 'setStopped', ids: ['ann', 'bob'], stopped: true }) };
    const offer = pendingTriggersOf(before).find((o) => o.name === TAKEOVER)!;
    const used = dispatch(before, { type: 'useTrigger', target: offer.target });
    const entry = used.log[used.log.length - 1] as RecordEntry;
    expect(logEntryText(entry)).toContain('stopped no one');
    expect(gameEventsOf(entry, used.table).filter((e) => e.kind === 'stopped')).toEqual([]);
  });

  it('is not offered for a completion from before the cover', () => {
    const done = confirmed(game(), ['ann', 'bob']);
    const old = { ...done, log: done.log.map((e) => (e.kind === 'missionCompleted' ? { ...e, usedSkills: undefined } : e)) };
    expect(pendingTriggersOf(old).some((o) => o.name === TAKEOVER)).toBe(false);
  });

  it('is placed on the mission by the bot, with no effect during the attempt', () => {
    expect(modelOf(TAKEOVER)).toMatchObject({ goesUnder: false, placement: 'placedOn', family: 'no-effect' });
  });
});

describe('Urgency (#2263)', () => {
  // Ann alone has "Diplomacy, Science"; under Urgency she provides one of them, and Bob the other.
  const team = () => [person('ann', 'Diplomacy Science'), person('bob', 'Science')];
  const game = (placed = [real('ur', URGENCY)]) => attempted([{ mission: planet('rock', 'Diplomacy, Science', placed), awayTeam: team() }]);

  it('makes the completion ask, with no row that reads the cover', () => {
    expect(asksForCover(game().table, 0)).toBe(true);
    expect(asksForCover(game([]).table, 0)).toBe(false);
  });

  it('gives the default cover one skill per personnel', () => {
    expect(choiceOf(game()).oneSkillEach).toBe(true);
    expect(defaultCoverOf(game().table, 0).usedSkills).toEqual([
      { id: 'ann', skills: ['Diplomacy'] },
      { id: 'bob', skills: ['Science'] },
    ]);
    expect(defaultPickOf(choiceOf(game()))).toEqual(['ann', 'bob']);
    // With no Urgency, Ann covers both skills alone.
    expect(defaultCoverOf(game([]).table, 0).usedSkills).toEqual([{ id: 'ann', skills: ['Diplomacy', 'Science'] }]);
  });

  it('cannot confirm a cover that uses two skills of one personnel', () => {
    const check = checkCover(choiceOf(game()), ['ann']);
    expect(check.branch).toBeUndefined();
    expect(check.branches[0]).toEqual([
      { skill: 'Diplomacy', need: 1, have: 1 },
      { skill: 'Science', need: 1, have: 0 },
    ]);
    expect(checkCover(choiceOf(game([])), ['ann']).branch).toBe(0);
    const done = confirmed(game(), ['ann', 'bob']);
    expect(done.table.missions[0].completed).toBe(true);
    expect((done.log[done.log.length - 1] as Extract<RecordEntry, { kind: 'missionCompleted' }>).usedSkills).toEqual([
      { id: 'ann', skills: ['Diplomacy'] },
      { id: 'bob', skills: ['Science'] },
    ]);
  });

  it('does not ask when the involved personnel cannot meet the skills one each', () => {
    const alone = attempted([
      { mission: planet('rock', 'Diplomacy, Science', [real('ur', URGENCY)]), awayTeam: [person('ann', 'Diplomacy Science')] },
    ]);
    expect(asksForCover(alone.table, 0)).toBe(false);
  });

  it('finds the cover a greedy pick would miss: the one personnel a rarer skill needs', () => {
    const branch = parseRequirementBranches('Diplomacy, Science')![0];
    const skills = [[SKILL_INDEX.science, SKILL_INDEX.diplomacy], [SKILL_INDEX.science]];
    const level = (k: number, i: number) => (skills[k].includes(i) ? 1 : 0);
    // Ann takes Science first in skill order, then gives it to Bob for the Diplomacy only she has.
    expect(coverOf(branch, [0, 1], level, { oneSkillEach: true })).toEqual([
      { k: 0, skills: [SKILL_INDEX.diplomacy] },
      { k: 1, skills: [SKILL_INDEX.science] },
    ]);
  });

  it("limits the pile engine's check of the mission once it lies there", () => {
    expect(modelOf(URGENCY)).toMatchObject({ goesUnder: false, placement: 'placedOn', oneSkillEach: true });
    const meets = (game: GameState, team: number) => {
      const { attempt } = pileAttemptOf(pileTableInputOf(game.table, 0, undefined, true));
      const play = new PlayState({ attempt, rand: () => 0 } as PlayContext);
      return play.meetsWithout(team === 1 ? [1] : []);
    };
    // Ann alone, without Bob: she meets both skills with no Urgency, and one of them under it.
    expect(meets(game([]), 1)).toBe(true);
    expect(meets(game(), 1)).toBe(false);
    expect(meets(game(), 2)).toBe(true);
  });
});
