import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { twoPaKlingons } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';

export default defineCard('Kras Merciless Officer', [
  costAction(
    'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
    withRows({ title: 'Kras Merciless Officer', label: 'Kras', family: 'ownCost' }, twoPaKlingons(2)),
  ),
  // (#2976) Khod Conniving Captain's exclusion, while he faces a planet dilemma (a dual one too).
  usedInAttempt({
    text: 'While this personnel is facing a planet dilemma, you may exclude him from any random selections.',
    label: 'Exclude from random selections',
    window: 'facingDilemma',
    facedDilemma: { type: 'planet' },
    steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', self: true }],
  }),
]);
