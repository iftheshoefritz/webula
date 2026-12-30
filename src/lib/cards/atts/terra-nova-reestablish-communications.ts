import { ATTEMPT_BEGINS } from '../missionAbilities';
import { defineCard } from '../model';
import { modifier } from '../modifierAbilities';
import { counted } from '../../modifiers/model';
import { rowAt } from '../../modifiers/builders';

// (#2928) "When you begin a mission attempt here" (Glossary › attempting missions, p. 16, 1.b: "\"When . . . begins a
// mission attempt\" triggers process."), as it opens: the dilemmas beneath the player's missions counted as the attempt
// began (`Attempt.beganBeneath`), so one overcome later changes nothing. Read where the practice attempt builds the
// attempted mission's row (`requirementAttributesReductionOf`), so the bot's search and the cover step read the reduced
// numbers after each `>`; it ends with the attempt, as the view's `attempt` does.
export default defineCard('Terra Nova Reestablish Communications', [
  modifier(
    'When you begin a mission attempt here, reduce the attribute requirements of this mission by 1 (limit 10) for each dilemma beneath your missions until the end of the mission attempt.',
    ATTEMPT_BEGINS,
    rowAt('mission', 'self', {
      requirementAttributes: counted(
        ({ view, slot }) => (view.attempt?.missionIndex === slot.index ? (view.attempt.beganBeneath ?? 0) : 0),
        1,
        10,
      ),
    }),
  ),
]);
