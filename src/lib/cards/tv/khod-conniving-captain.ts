import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { twoPaKlingons } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';

export default defineCard('Khod Conniving Captain', [
  costAction(
    'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
    withRows({ title: 'Khod Conniving Captain', label: 'Khod', family: 'ownCost' }, twoPaKlingons(2)),
  ),
  // (#2976) "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Glossary ›
  // selections, p. 19): offered while he faces a space dilemma (`facedDilemma`, a dual one too), before the dilemma's
  // first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). The use leaves him alone (`self`)
  // out of the random selections of the faced dilemma's own text until that dilemma ends (`excludeChosen`). Not
  // modelled: a random selection outside a dilemma's own text.
  usedInAttempt({
    text: 'While this personnel is facing a space dilemma, you may exclude him from any random selections.',
    label: 'Exclude from random selections',
    window: 'facingDilemma',
    facedDilemma: { type: 'space' },
    steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', self: true }],
  }),
]);
