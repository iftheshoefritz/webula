import type { SkillUse } from '../../../lib/triggers';
import { skillName } from '../../../lib/dilemmaBot/pile/play';
import { coverChoiceOf, type CoverChoice } from './attempt';
import { completionReadsCover } from './triggers';
import type { TableAction, TableState } from './tableReducer';

// The cover step of a completion (#2269): the player picks the personnel who use their skills to complete the mission.
// "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement" (Rulebook v4, Glossary ›
// skills, p. 19); the attribute part of a requirement is met by every personnel remaining in the attempt (2. Execute
// Orders › Checking Mission Requirements, p. 12), so only the skills are checked here. Pure, so a test drives it with
// no React.

/** One skill of a branch: what the branch needs and what the picked personnel have. */
export interface CoverNeed {
  skill: string;
  need: number;
  have: number;
}

export interface CoverCheck {
  /** Each branch's skills, met or unmet by the picked personnel. */
  branches: CoverNeed[][];
  /** The first branch every skill of which the picked personnel meet, each of them providing one; undefined: none. */
  branch?: number;
  /** The cover Confirm records: each picked personnel with the skills of the met branch it has. */
  usedSkills: SkillUse[];
}

/**
 * Whether the involved personnel together meet every skill of a branch of `choice`: else no pick can be confirmed, and
 * the completion, which the player marks by hand, records the default cover with no step, as it does with no reader.
 */
export const coverPossible = (choice: CoverChoice): boolean =>
  choice.branches.some((b) => b.skills.every((need, i) => choice.personnel.reduce((t, p) => t + p.skills[i], 0) >= need));

/** The ids of the default cover, the step's first pick. */
export const defaultPickOf = (choice: CoverChoice): string[] => choice.cover.usedSkills.map((u) => u.id);

/** The names of the skills of `id` that a branch of `choice` names, for the step's row of that personnel. */
export function coverSkillsOf(choice: CoverChoice, id: string): string[] {
  const skills = choice.personnel.find((p) => p.id === id)?.skills ?? [];
  return skills.flatMap((n, i) => (n > 0 && choice.branches.some((b) => b.skills[i] > 0) ? [n > 1 ? `${n} ${skillName(i)}` : skillName(i)] : []));
}

/**
 * Checks the personnel `picked` against each branch of `choice`. A branch is met when the picked personnel's summed
 * skills reach each of its skills and each picked personnel has a skill it names: one who provides none uses no skill.
 */
export function checkCover(choice: CoverChoice, picked: readonly string[]): CoverCheck {
  const people = choice.personnel.filter((p) => picked.includes(p.id));
  const branches = choice.branches.map((b) =>
    b.skills.flatMap((need, i) => (need > 0 ? [{ skill: skillName(i), need, have: people.reduce((t, p) => t + p.skills[i], 0) }] : []))
  );
  const index = choice.branches.findIndex(
    (b, n) => people.length > 0 && branches[n].every((s) => s.have >= s.need) && people.every((p) => b.skills.some((need, i) => need > 0 && p.skills[i] > 0))
  );
  if (index < 0) return { branches, usedSkills: [] };
  const b = choice.branches[index];
  return {
    branches,
    branch: index,
    usedSkills: people.map((p) => ({ id: p.id, skills: b.skills.flatMap((need, i) => (need > 0 && p.skills[i] > 0 ? [skillName(i)] : [])) })),
  };
}

/**
 * The completion action of a confirmed cover: `setMissionCompleted` with the cover, the met branch only for an "or"
 * requirement, as the default cover records it (`defaultCoverOf`). The panel's Confirm dispatches it alone or as the
 * first action of the completion effect's batch: one entry and one undo either way.
 */
export function coverCompletionAction(choice: CoverChoice, check: CoverCheck, missionIndex: number): TableAction {
  return {
    type: 'setMissionCompleted',
    missionIndex,
    completed: true,
    usedSkills: check.usedSkills,
    ...(choice.branches.length > 1 && check.branch !== undefined ? { branch: check.branch } : {}),
  };
}

/**
 * Whether completing the mission at `missionIndex` opens the cover step: a row on the table reads the cover
 * (`completionReadsCover`), and the involved personnel can meet the requirement's skills (`coverPossible`).
 */
export function asksForCover(table: TableState, missionIndex: number, rows?: Parameters<typeof completionReadsCover>[2]): boolean {
  if (!completionReadsCover(table, missionIndex, rows)) return false;
  const choice = coverChoiceOf(table, missionIndex);
  return !!choice && coverPossible(choice);
}
