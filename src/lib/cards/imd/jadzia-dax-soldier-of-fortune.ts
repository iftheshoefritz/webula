import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { sourcePicked } from '../../triggers/events/dilemmaRevealed';
import { triggered } from '../actionAbilities';

export default defineCard('Jadzia Dax Soldier of Fortune', [
  // (#2916) An offer of the personnel on the table when the revealed dilemma's kept random selections take her
  // (`sourcePicked`, Glossary › selections, p. 19). The draw picks an unstopped personnel present with her, she too,
  // and any number up to its printed cost (`personnelCost` with `present` and `upTo`); the place then takes as many
  // cards of the hand as the draw drew (`perDrawn`), in the order picked, the last to the very bottom. Not a "may".
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      'When this personnel is randomly selected by a dilemma, draw cards up to the cost of a personnel present, then place the same number of cards from hand on the bottom of your deck in any order.',
      'table',
      { kind: 'dilemmaRevealed', where: sourcePicked },
      [
        { kind: 'draw', count: { kind: 'personnelCost', present: true, upTo: true } },
        {
          kind: 'place',
          of: { kind: 'fromHand', count: 0, perDrawn: true, text: 'the same number of cards' },
          to: { kind: 'drawDeckBottom' },
        },
      ],
    ),
  ),
]);
