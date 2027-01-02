import { defineCard } from '../model';
import { fromDiscardToHand } from '../../effectSteps';
import { sourcePicked } from '../../triggers/events/dilemmaRevealed';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Chalan Aroya Accessible Restaurateur', [
  // (#2916) An offer of the personnel on the table when the revealed dilemma's kept random selections take her
  // (`sourcePicked`, Glossary › selections, p. 19). Any card of the discard pile.
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      'When this personnel is randomly selected by a dilemma, you may take a card from your discard pile into hand.',
      'table',
      { kind: 'dilemmaRevealed', where: sourcePicked },
      [fromDiscardToHand(1, 'a card', [{}])],
      { may: true },
    ),
  ),
]);
