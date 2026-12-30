import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';
import { limitPerDilemma } from '../../useLimit';

export default defineCard('Naomi Wildman Obliging Assistant', [
  // A personnel's ability to another personnel present (#2788): one offer per unstopped [Voy] personnel of her group,
  // herself too. One use for each dilemma, counted on the faced dilemma.
  usedInAttempt({
    text: 'While your [Voy] personnel present is facing a dilemma, you may discard a [Voy] card from hand to have that personnel gain one level of every skill he or she already has until the end of that dilemma. You may do this only once each dilemma.',
    label: 'Every skill +1',
    window: 'facingDilemma',
    who: [{ types: ['personnel'], icons: ['[voy]'] }],
    limit: limitPerDilemma(1),
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ icons: ['[voy]'] }], text: 'a [Voy] card' } }],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'everySkillItHas' }, until: 'dilemma' }],
  }),
]);
