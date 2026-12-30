import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { stopEventSubject } from '../../effectSteps';

export default defineCard('Are You Brain Dead?!', [
  // An interrupt of the hand (#2600) at the moments of the facing of a dilemma, a "While": "the word "while" (meaning
  // the interrupt can be played any time the indicated condition is true)" (Play and Draw Cards, p. 8), so no
  // once-per-dilemma limit, which binds the "when" responses alone (Glossary › actions › Response actions, p. 15). The
  // use names one of the unstopped personnel facing the dilemma (`eventSubject`), and the verb stop stops him or her
  // (Glossary › stopped, p. 19), so the dilemma's later actions pass over him or her.
  triggered(
    { while: 'personnelFacing', during: 'facingDilemma' },
    triggerRow('While your personnel is facing a dilemma, stop that personnel.', 'hand', { kind: 'facingDilemma' }, [stopEventSubject()], {
      may: true,
    }),
  ),
]);
