import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { rolled } from '../../triggers/events/dilemmaRevealed';
import { triggered } from '../actionAbilities';

export default defineCard("Let's Try That Again, Shall We?", [
  // "Plays in your core." The dilemma's own kind is planet (`dilemmatype` `p`), never dual. Taken on the revealed
  // card's own button (`events/dilemmaRevealed.ts`).
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      'When any number of personnel are randomly selected by a planet dilemma, you may destroy this event to ignore its results and select again.',
      'core',
      { kind: 'dilemmaRevealed', where: (event) => event.dilemmaType === 'p' && rolled(event) },
      [{ kind: 'selectAgain' }],
      { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
