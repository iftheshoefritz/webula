// Issue #2262 (part A of #2094): the cover of a completion, recorded, with Risa Shore Leave and Ixtana'Rax.
//
// "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement (these requirements are
// always in bold), …" (Rulebook v4, Glossary › skills, p. 19)
//
// "You may use the same personnel to provide more than one skill. You meet an attribute requirement by totaling all
// your personnel remaining in the attempt." (Rulebook v4, 2. Execute Orders › Checking Mission Requirements, p. 12)
//
// Risa Shore Leave, Ixtana'Rax Honored Elder and Beverly Crusher Captain Picard are real rows of the card data; every
// other card is invented.
import { defaultCoverOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { completionReadsCover, pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { defineCard, indexOf } from '../../../lib/cards';
import { triggered } from '../../../lib/cards/actionAbilities';
import { coverOf } from '../../../lib/dilemmaBot/cover';
import { PlayState } from '../../../lib/dilemmaBot/pile/play';
import type { PlayContext } from '../../../lib/dilemmaBot/pile/model';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { BOT_SKILLS, parseRequirementBranches, SKILL_INDEX } from '../../../lib/dilemmaBot/requirements';
import { draw } from '../../../lib/effectSteps';
import { triggerRow, type GameEventOf } from '../../../lib/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const RISA = 'Risa Shore Leave';
const IXTANA = "Ixtana'Rax Honored Elder";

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
const planet = (id: string, skills: string, extra: Record<string, unknown> = {}) =>
  card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', skills, ...extra });

function soloTable(slots: Partial<MissionSlot>[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const complete: GameAction = { type: 'setMissionCompleted', missionIndex: 0, completed: true };
// An attempt at slot 0 by its away team, then the completion.
const completed = (mission: CardInstance, team: CardInstance[]): GameState =>
  run(
    initialGameState(soloTable([{ mission, awayTeam: team }])),
    { type: 'startAttempt', missionIndex: 0, personnel: team.length, subtract: 0 },
    complete,
  );
const lastEntry = (game: GameState) => game.log[game.log.length - 1] as Extract<RecordEntry, { kind: 'missionCompleted' }>;
const offerOf = (game: GameState, name: string): TriggerOffer | undefined => pendingTriggersOf(game).find((o) => o.name === name);

describe('the cover of a completion (#2262)', () => {
  it('records the personnel who provided each skill, and the attribute requirement adds no user', () => {
    // Cat has no skill the mission names: her Integrity counts toward the total, and she uses no skill.
    const team = [person('ann', 'Diplomacy Science'), person('bob', 'Science'), person('cat', 'Medical', { integrity: '9' })];
    const game = completed(planet('rock', 'Diplomacy, 2 Science, and Integrity>14'), team);
    expect(lastEntry(game)).toMatchObject({
      kind: 'missionCompleted',
      usedSkills: [
        { id: 'ann', skills: ['Diplomacy', 'Science'] },
        { id: 'bob', skills: ['Science'] },
      ],
    });
    expect(lastEntry(game).branch).toBeUndefined();
    // The log reads as before the cover.
    expect(logEntryText(lastEntry(game))).toBe(logEntryText({ ...lastEntry(game), usedSkills: undefined }));
  });

  it('records the met branch of an "or" requirement', () => {
    const team = [person('ann', 'Medical'), person('bob', 'Science')];
    const game = completed(planet('rock', 'Honor, Security or Medical, Science'), team);
    expect(lastEntry(game)).toMatchObject({
      usedSkills: [
        { id: 'ann', skills: ['Medical'] },
        { id: 'bob', skills: ['Science'] },
      ],
      branch: 1,
    });
  });

  it('records no users with no one involved, and nothing for a mission marked not complete', () => {
    const game = run(initialGameState(soloTable([{ mission: planet('rock', 'Diplomacy') }])), complete);
    expect(lastEntry(game).usedSkills).toBeUndefined();
    const undone = run(game, { type: 'setMissionCompleted', missionIndex: 0, completed: false });
    expect(lastEntry(undone)).toEqual(expect.not.objectContaining({ usedSkills: expect.anything() }));
  });

  it("agrees with the bot's PlayState.skillUsers for the same personnel, gained skills included", () => {
    // Beverly Crusher Captain Picard: "While this personnel is attempting a mission worth 40 or more points, she … gains
    // Medical." With the gain she covers 2 Medical alone; without it Dan's Medical is needed too.
    const team = () => [person('dan', 'Medical'), real('bev', 'Beverly Crusher Captain Picard')];
    for (const [points, users] of [
      ['40', ['bev']],
      ['30', ['bev', 'dan']],
    ] as const) {
      const table = run(initialGameState(soloTable([{ mission: planet('rock', '2 Medical', { points }), awayTeam: team() }])), {
        type: 'startAttempt',
        missionIndex: 0,
        personnel: 2,
        subtract: 0,
      }).table;
      const cover = defaultCoverOf(table, 0).usedSkills.map((u) => u.id);
      expect([...cover].sort()).toEqual([...users].sort());
      const { attempt, personnelIds } = pileAttemptOf(pileTableInputOf(table, 0, undefined, true));
      const play = new PlayState({ attempt, rand: () => 0 } as PlayContext);
      expect(play.skillUsers(attempt.requirements[0]).map((k) => personnelIds[k])).toEqual(cover);
    }
  });

  it('gives each user one skill under the one-skill limit', () => {
    const branch = parseRequirementBranches('Diplomacy, Science')![0];
    const skills = [[SKILL_INDEX.diplomacy, SKILL_INDEX.science], [SKILL_INDEX.science]];
    const level = (k: number, i: number) => (skills[k].includes(i) ? 1 : 0);
    expect(coverOf(branch, [0, 1], level)).toEqual([{ k: 0, skills: [SKILL_INDEX.diplomacy, SKILL_INDEX.science] }]);
    expect(coverOf(branch, [0, 1], level, { oneSkillEach: true })).toEqual([
      { k: 0, skills: [SKILL_INDEX.diplomacy] },
      { k: 1, skills: [SKILL_INDEX.science] },
    ]);
    expect(BOT_SKILLS[SKILL_INDEX.science]).toBe('science');
  });
});

describe('the missionCompleted event carries the cover (#2262)', () => {
  const table = soloTable([
    { mission: planet('rock', 'Diplomacy'), awayTeam: [person('ann', 'Diplomacy')], involved: ['ann'], completed: true },
  ]);
  const event = (body: object) =>
    gameEventsOf(
      { turn: 1, kind: 'missionCompleted', mission: 'rock', completed: true, ...body } as RecordEntry,
      table,
    )[0] as GameEventOf<'missionCompleted'>;

  it('from an entry with usedSkills', () => {
    expect(event({ usedSkills: [{ id: 'ann', skills: ['Diplomacy'] }] }).usedSkills).toEqual([{ id: 'ann', skills: ['Diplomacy'] }]);
  });

  it('gives no users from an entry from before', () => {
    expect(event({}).usedSkills).toBeUndefined();
  });
});

describe('Risa Shore Leave (#2262)', () => {
  // "When you complete this mission, score 5 points for each different species of personnel who uses his or her skills
  // to complete this mission." Its second branch is met: the Klingon adds Integrity and no skill, so no species.
  const team = () => [
    person('ann', 'Anthropology Diplomacy', { integrity: '10', species: 'Human' }),
    person('vel', 'Exobiology Officer', { integrity: '10', species: 'Vulcan' }),
    person('tom', 'Diplomacy', { integrity: '10', species: 'Human' }),
    person('kor', 'Medical', { integrity: '10', species: 'Klingon' }),
  ];

  it('scores 5 for each species of the default cover', () => {
    const game = completed(real('risa', RISA), team());
    expect(lastEntry(game)).toMatchObject({ usedSkills: [{ id: 'ann' }, { id: 'vel' }], branch: 1 });
    const offer = offerOf(game, RISA)!;
    expect(offer.row.may).toBe(false);
    const used = dispatch(game, { type: 'useTrigger', target: offer.target });
    expect(used.table.score - game.table.score).toBe(10);
  });

  it('is offered nothing for a completion from before the cover', () => {
    const game = completed(real('risa', RISA), team());
    const old = { ...game, log: game.log.map((e) => (e.kind === 'missionCompleted' ? { ...e, usedSkills: undefined } : e)) };
    expect(offerOf(old, RISA)).toBeUndefined();
  });
});

describe("Ixtana'Rax Honored Elder (#2262)", () => {
  // "When this personnel uses one of his skills to complete a mission, he is killed."
  it('is killed when he is in the cover', () => {
    const game = completed(planet('rock', 'Honor, Diplomacy'), [real('ix', IXTANA), person('ann', 'Diplomacy')]);
    expect(lastEntry(game).usedSkills?.map((u) => u.id)).toEqual(['ix', 'ann']);
    const offer = offerOf(game, IXTANA)!;
    expect(offer.row.may).toBe(false);
    const used = dispatch(game, { type: 'useTrigger', target: offer.target });
    expect(used.table.discard.map((c) => c.id)).toEqual(['ix']);
  });

  it('is offered nothing when he used no skill', () => {
    const game = completed(planet('rock', 'Diplomacy'), [real('ix', IXTANA), person('ann', 'Diplomacy')]);
    expect(lastEntry(game).usedSkills?.map((u) => u.id)).toEqual(['ann']);
    expect(offerOf(game, IXTANA)).toBeUndefined();
  });
});

describe('completionReadsCover (#2262)', () => {
  it('says yes for an invented card whose row reads the cover, with no edit outside its definition', () => {
    const invented = defineCard('Invented Cover Reader', [
      triggered(
        { when: 'mission.completed' },
        triggerRow(
          'When this personnel uses a skill to complete a mission, you may draw a card.',
          'table',
          { kind: 'missionCompleted', cover: 'user' },
          [draw(1)],
          { may: true },
        ),
      ),
    ]);
    const rows = indexOf('trigger', [invented]);
    const reader = person('reader', 'Diplomacy', { name: 'Invented Cover Reader', originalName: 'Invented Cover Reader' });
    expect(completionReadsCover(soloTable([{ mission: planet('rock', 'Diplomacy'), awayTeam: [reader] }]), 0, rows)).toBe(true);
    expect(
      completionReadsCover(soloTable([{ mission: planet('rock', 'Diplomacy'), awayTeam: [person('ann', 'Diplomacy')] }]), 0, rows),
    ).toBe(false);
  });

  it("says yes with Risa Shore Leave or Ixtana'Rax on the table, and no on a table with no such row", () => {
    expect(completionReadsCover(soloTable([{ mission: real('risa', RISA) }]), 0)).toBe(true);
    expect(completionReadsCover(soloTable([{ mission: planet('rock', 'Diplomacy'), awayTeam: [real('ix', IXTANA)] }]), 0)).toBe(true);
    expect(completionReadsCover(soloTable([{ mission: planet('rock', 'Diplomacy'), awayTeam: [person('ann', 'Diplomacy')] }]), 0)).toBe(
      false,
    );
  });
});
