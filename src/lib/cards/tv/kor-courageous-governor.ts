import { defineCard } from '../model';
import { groupFacingGain } from '../modifierAbilities';
import { costAction } from '../costAbilities';
import { twoPaKlingons } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';

export default defineCard('Kor Courageous Governor', [
  costAction(
    'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
    withRows({ title: 'Kor Courageous Governor', label: 'Kor', family: 'ownCost' }, twoPaKlingons(2)),
  ),
  // (#2971) As Kang's.
  groupFacingGain('While facing a dilemma, each of your Klingons present is Strength +1.', {
    attrs: { strength: 1 },
    to: { traits: ['klingon'] },
  }),
]);
