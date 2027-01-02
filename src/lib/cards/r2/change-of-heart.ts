import { mustCommandPersonnel } from '../../modifiers/builders';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { rolled } from '../../triggers/events/dilemmaRevealed';

export default defineCard('Change of Heart', [
  mustCommand('interrupt', 3, '[Rom]'),
  // (#2611) The `selectAgain` step of Let's Try That Again, from the hand and on any dilemma whose roll is kept, so it
  // is taken on the revealed card's own button (`events/dilemmaRevealed.ts`) before the dilemma's first action, and its use
  // sends the interrupt to the discard pile. The row's condition is the play requirement, which the button reads. "A
  // random selection", singular: a dilemma that makes two random selections rolls both again, as Let's Try That Again
  // does.
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      'When a random selection is made by a dilemma, you may ignore its results and select again.',
      'hand',
      { kind: 'dilemmaRevealed', where: rolled },
      [{ kind: 'selectAgain' }],
      { may: true, condition: mustCommandPersonnel(3, '[Rom]') },
    ),
  ),
]);
