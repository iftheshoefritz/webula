import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { ONCE_EACH_ATTEMPT } from '../../useLimit';

export default defineCard('Soong-type Android', [
  // (#2962) "While this personnel is facing a dilemma": the facing of 2. Execute Orders › Facing Dilemmas (p. 11). The
  // cost reveals three Androids from hand, which stay there (Glossary › reveal, p. 19). The skill is any of `SKILLS`.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may reveal three Androids from hand to make it attributes +4 and gain a skill of your choice. These effects last until the end of the dilemma. You may do this only once each mission attempt.',
    label: 'Attributes +4 and gain a skill',
    window: 'facingDilemma',
    limit: ONCE_EACH_ATTEMPT,
    cost: [{ kind: 'reveal', of: { kind: 'fromHand', count: 3, test: [{ species: ['android'] }], text: 'three Androids' } }],
    steps: [
      { kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(4), until: 'dilemma' },
      { kind: 'gain', target: 'self', of: { kind: 'skill', exclude: [] }, until: 'dilemma' },
    ],
  }),
]);
