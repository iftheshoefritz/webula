import { defineCard } from '../model';
import { groupFacingGain } from '../modifierAbilities';
import { costAction } from '../costAbilities';
import { twoPaKlingons } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';

export default defineCard('Koloth Ingratiating Captain', [
  costAction(
    'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
    withRows({ title: 'Koloth Ingratiating Captain', label: 'Koloth', family: 'ownCost' }, twoPaKlingons(2)),
  ),
  // (#2971) As Kang's.
  groupFacingGain('While facing a dilemma, each of your Klingons present is Cunning +2.', {
    attrs: { cunning: 2 },
    to: { traits: ['klingon'] },
  }),
]);
