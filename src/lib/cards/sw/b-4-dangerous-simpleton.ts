import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('B-4 Dangerous Simpleton', [
  // (#2962) "While this personnel is attempting a mission" is the span of 3.h to 5.a (Glossary › attempting missions,
  // p. 16). The cost reveals three Androids from hand, which stay there: "after you reveal a card, it returns to the
  // location it was revealed from" (Glossary › reveal, p. 19). Android is the species. The VP printing shares the row.
  usedInAttempt({
    text: 'While this personnel is attempting a mission, you may reveal three Androids from hand to make him Cunning +7 and gain Intelligence and Treachery. These effects last until the end of the mission attempt. You may only do this once each turn.',
    label: 'Cunning +7, gain Intelligence and Treachery',
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'reveal', of: { kind: 'fromHand', count: 3, test: [{ species: ['android'] }], text: 'three Androids' } }],
    steps: [
      { kind: 'modify', target: 'self', changes: { cunning: 7 }, until: 'attempt' },
      { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Intelligence' }, until: 'attempt' },
      { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Treachery' }, until: 'attempt' },
    ],
  }),
]);
