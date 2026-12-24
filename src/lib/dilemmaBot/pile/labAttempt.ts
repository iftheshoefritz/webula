import { AttemptedMission, KeywordChange, PersonnelGain, SkillLoss, lossSuspendedBy } from '../gains';
import { COPIES_OF_EACH, OPPONENT_DILEMMAS } from '../opponentPile';
import { parseRequirementBranches } from '../requirements';
import { PlayerChoice, Rand, partnerGroupOf } from '../simulator';
import { PileAttempt, PileTable } from './model';
import { PilePersonnelRow } from './tableAttempt';
import { pilePersonnelOf } from './pile';
import { modelOf } from './registry';

// The `PileAttempt` of the dilemma lab (#1509). The lab has no table, so the attempt plays against a
// plain one, and it has no ship.

/** A mission of the lab: its requirements, the fields the gains read, and the facts of a `PileMission`. */
export interface LabMissionFacts extends AttemptedMission {
  requirements: string;
  span?: number;
  /** A Nebula mission: "nebula" in its keywords or its name. */
  nebula?: boolean;
}

/** The lab's table: no headquarters, no completed mission, a hand of 7, an empty discard pile, no dilemma under the mission, turn 1, a score of 0 as in a fresh game (#1541). */
export const LAB_TABLE: PileTable = {
  headquarters: 0,
  completedMissions: 0,
  completedSpaceMission: false,
  handSize: 7,
  handHasCunning7Or11: false,
  discardCopiesMax: 0,
  missionSkills: [],
  underMission: [],
  turn: 1,
  score: 0,
};

export interface LabAttemptOptions {
  /** The copies of the pile's leading placed dilemma on the mission (`LAB_PLACED`, #2102). */
  placedCopies: number;
  choice: PlayerChoice;
  /** The keyword changes in force for the deck (`LabDeck.keywordChanges`, #2111), which may suspend a skill loss (`lossSuspendedBy`). */
  keywordChanges?: readonly KeywordChange[];
}

/** The gains and the skill loss the lab page projected for a personnel (#2111), each absent when it has none. */
export interface LabGains {
  gains?: PersonnelGain[];
  loss?: SkillLoss;
}

/**
 * A lab row as `botPersonnelOf` reads it (#2111): its projected gains and loss, none where absent, never its definition's.
 * The lab has no ship (#2973): a personnel with a "Commander:" keyword is taken to be aboard the ship it commands, with
 * the crew, so a gain that needs "your corresponding Commander … aboard his or her ship" counts with one in the crew.
 */
export const labRowOf = <R extends LabGains & { keywords?: string | number }>(
  row: R,
): R & { gains: PersonnelGain[]; loss: SkillLoss | null; commandsItsShip?: boolean } => ({
  ...row,
  gains: row.gains ?? [],
  loss: row.loss ?? null,
  ...(/\bcommander:/i.test(String(row.keywords ?? '')) ? { commandsItsShip: true } : {}),
});

/** The lab's attempt of `crew` at `mission`, or null when the bot cannot read the mission's requirements. */
export function labPileAttemptOf(
  crew: ReadonlyArray<PilePersonnelRow & LabGains>,
  mission: LabMissionFacts,
  { placedCopies, choice, keywordChanges = [] }: LabAttemptOptions,
): PileAttempt | null {
  const requirements = parseRequirementBranches(mission.requirements);
  if (!requirements) return null;
  const attempted: AttemptedMission = { missiontype: mission.missiontype, quadrant: mission.quadrant, points: mission.points };
  return {
    ...partnerGroupOf(crew.map((row) => pilePersonnelOf(labRowOf(row), attempted, undefined, lossSuspendedBy(row.loss, keywordChanges)))),
    requirements,
    mission: {
      kind: mission.missiontype === 's' ? 'space' : 'planet',
      points: Number(mission.points) || 0,
      span: mission.span ?? 0,
      nebula: Boolean(mission.nebula),
    },
    table: placedCopies > 0 && LAB_PLACED ? { ...LAB_TABLE, onMission: Array<string>(placedCopies).fill(LAB_PLACED) } : LAB_TABLE,
    choice,
  };
}

/**
 * The title of the lab pile that leads every stack and is placed on the mission once faced (#2102), found by
 * its model (`leads`, `placement: 'placedOn'`): the lab's selector sets its copies on the mission.
 */
export const LAB_PLACED: string | undefined = OPPONENT_DILEMMAS.map((d) => d.title).find((title) => {
  const model = modelOf(title);
  return !!model?.leads && model.placement === 'placedOn';
});

/**
 * N dilemmas of the Chula pile, as titles, one per copy: 3 of each title, less the copies of `LAB_PLACED`
 * on the mission and `underMission` other copies. A drawn 0-cost dilemma uses one of the N draws too.
 */
export function drawLabTitles(n: number, placedCopies: number, underMission: number, rand: Rand): string[] {
  const pile = OPPONENT_DILEMMAS.flatMap((d) => Array<string>(COPIES_OF_EACH).fill(d.title));
  for (let c = 0; c < placedCopies; c++) pile.splice(pile.indexOf(LAB_PLACED!), 1);
  for (let i = pile.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pile[i], pile[j]] = [pile[j], pile[i]];
  }
  for (let u = 0; u < underMission; u++) {
    const i = pile.findIndex((title) => title !== LAB_PLACED);
    if (i >= 0) pile.splice(i, 1);
  }
  return pile.slice(0, Math.max(0, n));
}
