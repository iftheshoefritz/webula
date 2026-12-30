import { defineCard } from '../model';
import { groupFacingGain } from '../modifierAbilities';
import { costAction } from '../costAbilities';
import { twoPaKlingons } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';

export default defineCard('Kang Vigilant Commander', [
  costAction(
    'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
    withRows({ title: 'Kang Vigilant Commander', label: 'Kang', family: 'ownCost' }, twoPaKlingons(2)),
  ),
  // (#2971) Each Klingon of his attempting group, he too, whatever the affiliation: "Klingons" is the species.
  groupFacingGain('While facing a dilemma, each of your Klingons present is Integrity +2.', {
    attrs: { integrity: 2 },
    to: { traits: ['klingon'] },
  }),
]);
