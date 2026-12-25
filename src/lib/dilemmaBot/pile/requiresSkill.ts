import { seededRandom } from '../simulator';
import { SKILLS } from '../../missionRequirements';
import { dilemmaRequirementsOf } from '../../dilemmaRequirements';
import { DilemmaModel, PileAttempt } from './model';
import { LABEL_SEED } from './label';
import { playPileStack } from './play';
import { modelOf } from './registry';
import { requiredSkillsOf } from './play';
import { BOT_SKILLS } from '../requirements';

// Whether a dilemma "requires a skill" (#1761), for a mission's "does not require a skill". The
// owner's ruling: read it from the bot's model where one exists, and from the dilemma's text otherwise.
// Like `label.ts`, this file imports nothing from the practice table.

/**
 * Whether the play of `model`, alone, against the group of `attempt`, reads a skill in a check of its own:
 * a skill of a personnel ("unless you have Diplomacy", "a personnel with Medical") or a branch of a
 * requirement that names a skill. A check of attributes only, and the mission check after the stack, read
 * none. The play is the label's seeded play, so the answer is stable.
 */
export function modelRequiresSkill(model: DilemmaModel, attempt: PileAttempt): boolean {
  let read = false;
  playPileStack({ ...attempt, spend: undefined }, [model], seededRandom(LABEL_SEED), undefined, 0, { skillRead: () => (read = true) });
  return read;
}

const SKILL_WORDS = new RegExp(`\\b(${SKILLS.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i');

type DilemmaTextRow = { gametext?: string; requirements?: string };

/**
 * Whether a dilemma the bot has no model of names a skill as a word: in its requirements, the bold runs
 * (#1978), when the card data has them, and else anywhere in its game text. The bold decides: "a Diplomacy
 * personnel" in plain type is not a requirement (Glossary › dilemmas, p. 17).
 */
export function textRequiresSkill(row: DilemmaTextRow | null | undefined): boolean {
  const runs = dilemmaRequirementsOf(row);
  return runs ? runs.some((run) => SKILL_WORDS.test(run)) : SKILL_WORDS.test(row?.gametext ?? '');
}

/** Whether the dilemma of `row` requires a skill: its model's play when the registry holds its title, else its text. */
export function dilemmaRequiresSkill(row: ({ originalName?: string } & DilemmaTextRow) | null | undefined, attempt: PileAttempt): boolean {
  const model = row?.originalName ? modelOf(row.originalName) : undefined;
  return model ? modelRequiresSkill(model, attempt) : textRequiresSkill(row);
}

/**
 * The skills the dilemma of `row` requires (#2827, "a dilemma that requires Honor or Officer"), lower case, read where
 * `dilemmaRequiresSkill` reads whether it requires one: its model's play when the registry holds its title, else its text.
 */
export function dilemmaRequiredSkills(
  row: ({ originalName?: string } & DilemmaTextRow) | null | undefined,
  attempt: PileAttempt,
): string[] {
  const model = row?.originalName ? modelOf(row.originalName) : undefined;
  if (model) return [...requiredSkillsOf(model, attempt)].map((i) => BOT_SKILLS[i].toLowerCase());
  const runs = dilemmaRequirementsOf(row) ?? [row?.gametext ?? ''];
  return SKILLS.filter((skill) => runs.some((run) => new RegExp(`\\b${skill}\\b`, 'i').test(run))).map((s) => s.toLowerCase());
}

/**
 * Whether the play of `model`, alone, against the group of `attempt`, makes a check of the group's requirements that the
 * personnel facing it do not meet (#3024, James T. Kirk Living Legend's "a dilemma that has requirements you cannot
 * meet"): the check the bot's Resolve makes (`has`), with the player's changes of the faced dilemma's requirements and the
 * personnel's gains. The play is the label's seeded play, as `modelRequiresSkill`'s, and changes no table. A dilemma
 * with no check of the group's requirements has none you cannot meet.
 */
export function modelRequirementsUnmet(model: DilemmaModel, attempt: PileAttempt): boolean {
  let unmet = false;
  playPileStack({ ...attempt, spend: undefined }, [model], seededRandom(LABEL_SEED), undefined, 0, {
    requirementsChecked: (met) => (unmet ||= !met),
  });
  return unmet;
}

/**
 * Whether the dilemma of `row` has requirements the group cannot meet (#3024): its model's play when the registry holds
 * its title. A dilemma the bot has no model of is read as having none, since no check of the bot's reads it.
 */
export function dilemmaRequirementsUnmet(row: { originalName?: string } | null | undefined, attempt: PileAttempt): boolean {
  const model = row?.originalName ? modelOf(row.originalName) : undefined;
  return model ? modelRequirementsUnmet(model, attempt) : false;
}
