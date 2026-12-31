// The data half of the instruction kind `lose` (#3224, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/lose.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a lose from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { CardSelector } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * The verb lose for a time (#2483), the shape of the attempt abilities' `lose` (#2399) on a selector: each personnel of
 * `target` loses `of` until `until`. `useOfAbilitiesAttributesSkills`: it cannot use its abilities, attributes and skills
 * ("each personnel who has that card title cannot use abilities, attributes, and skills until the end of each turn",
 * Deal With the Count Man), a `TimedChange` with `cannotUse`. `turn`: on the table's `turnTimed`, which the next turn
 * clears. It needs no input, so a take runs it at once.
 */
export type LoseInstruction = LoseCharacteristicInstruction | LoseRequirementSkillInstruction;

/** The verb lose for a time on the cards of a selector (#2483). */
export interface LoseCharacteristicInstruction {
  kind: 'lose';
  target: CardSelector;
  of: 'useOfAbilitiesAttributesSkills';
  until: 'turn';
}

/**
 * The verb lose on a requirement (#2672): "subtract a skill from those requirements", one level of one skill the player
 * picks among those the attempted mission's requirements name (`requirementSubtractOptionsOf`): "When a skill is lost
 * (subtracted), only one level of that skill is lost." (Glossary › skills, p. 19). A `TimedChange` with a `subtract`
 * `requirement`, keyed to the mission card, on the attempt, which ends with it. The shape of the attempt abilities'
 * `replace` of a `dilemmaRequirementSkill` (#2400) on the mission's requirements. It waits for the player's pick.
 */
export interface LoseRequirementSkillInstruction {
  kind: 'lose';
  of: 'requirementSkill';
  from: 'attemptedMission';
  until: 'attempt';
}

/** "each personnel who has that card title cannot use abilities, attributes, and skills until the end of each turn" (#2483). */
export const namedCannotUseUntilTurnEnd = (): LoseCharacteristicInstruction => ({
  kind: 'lose',
  target: { kind: 'namedPersonnel' },
  of: 'useOfAbilitiesAttributesSkills',
  until: 'turn',
});
/** "subtract a skill from those requirements" (#2672): one level of a skill of the attempted mission's requirements. */
export const subtractRequirementSkill = (): LoseRequirementSkillInstruction => ({
  kind: 'lose',
  of: 'requirementSkill',
  from: 'attemptedMission',
  until: 'attempt',
});

export const loseSpec: InstructionSpec<LoseInstruction> = {
  follows: (i) => i.of !== 'requirementSkill',
};
