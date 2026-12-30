import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { ownModel, countOf, inRegion } from '../../costModels/titles/missionCount';

export default defineCard('Hogan', [
  // "When you play this personnel, if you command three or more Region: Demilitarized Zone missions, he is
  // cost -1." (#1749)
  costAction(
    'When you play this personnel, if you command three or more Region: Demilitarized Zone missions, he is cost -1.',
    ownModel('Hogan', undefined, ({ play, facts }) => {
      const n = countOf(facts, inRegion('demilitarized zone'));
      return n >= 3 ? { cost: play.printed - 1, reason: `you command ${n} Demilitarized Zone missions` } : null;
    }),
  ),
]);
