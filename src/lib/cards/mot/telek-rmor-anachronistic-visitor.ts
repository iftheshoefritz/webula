import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { score } from '../../effectSteps';
import { defineCard } from '../model';

// (#2282) A user of the cover at a [DQ] mission. "place him in his owner's discard pile" is the use's cost, a discard
// of a personnel by its own text (a discard of itself, as Raakin's). The text keeps the card data's "owner s".
export default defineCard("Telek R'Mor Anachronistic Visitor", [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete a [DQ] mission, you may place him in his owner s discard pile to score 5 points.',
      'table',
      { kind: 'missionCompleted', cover: 'user', mission: { quadrant: 'd' } },
      [score(5)],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
