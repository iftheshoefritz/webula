import { mustCommandPersonnel } from '../../modifiers/builders';
import { subtractRequirementSkill } from '../../effectSteps';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Outlining the Stakes', [
  mustCommand('interrupt', 3, '[Rom]'),
  // (#2672) An interrupt of the hand at step 5.b of the player's attempt, once its stack is empty: "b. "(When/While)
  // . . . checking . . . mission requirements" triggers process and may be used until the end of the mission attempt.
  // c. Active Player shows all requirements needed to complete the mission." (Glossary › attempting missions, p. 16).
  // So before 5.c, not at "about to complete" (5.d); "If the mission requirements change at any point during part 5,
  // return to the beginning of part 5" (5.d), so another copy may be used after it. The 5 points are its use cost, and
  // a score of 0 offers nothing (Glossary › lose points, p. 17). "When a skill is lost (subtracted), only one level of
  // that skill is lost." (Glossary › skills, p. 19): one level of the picked skill goes from every branch of the
  // mission's requirements that names it, to the end of the attempt, and the cover step reads what is left
  // (`coverChoiceOf`). Only a skill is offered, and with none left to subtract there is no offer.
  triggered(
    { when: 'attempt.checkingRequirements' },
    triggerRow(
      "When you are checking if your personnel can meet a mission's requirements, lose 5 points to subtract a skill from those requirements.",
      'hand',
      { kind: 'checkingRequirements', where: (event) => event.skills.length > 0 },
      [subtractRequirementSkill()],
      { may: true, useCost: [{ kind: 'score', points: -5 }], condition: mustCommandPersonnel(3, '[Rom]') },
    ),
  ),
]);
