import { CHECKING_REQUIREMENTS } from '../missionAbilities';
import { defineCard } from '../model';
import { modifier } from '../modifierAbilities';
import { rowAt } from '../../modifiers/builders';
import { counted } from '../../modifiers/model';

// (#2928) "When you check if this mission's requirements can be met": step 5.b of an attempt here (Glossary › attempting
// missions, p. 16: "b. \"(When/While) . . . checking . . . mission requirements\" triggers process and may be used until
// the end of the mission attempt."). Read where the practice attempt builds the attempted mission's row
// (`requirementAttributesReductionOf`), so the bot's search and the cover step read the reduced numbers after each `>`
// during an attempt here, and none once it ends. A dual dilemma is one whose `dilemmatype` is D, the dilemmas beneath
// this mission counted as they stand, so one overcome during the attempt counts by the time the requirements are checked.
export default defineCard('Norcadia Prime Shore Leave', [
  modifier(
    "When you check if this mission's requirements can be met, reduce its attribute requirements by 2 (limit 10) for each dual dilemma beneath this mission until the end of that mission attempt.",
    CHECKING_REQUIREMENTS,
    rowAt('mission', 'self', {
      requirementAttributes: counted(
        ({ view, slot }) =>
          view.attempt?.missionIndex === slot.index
            ? slot.underMission.filter((c) => c.type === 'dilemma' && String(c.row?.dilemmatype ?? '').toLowerCase() === 'd').length
            : 0,
        2,
        10,
      ),
    }),
  ),
]);
