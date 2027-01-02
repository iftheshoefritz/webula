import { fromDiscardToHand } from '../../effectSteps';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { sourcePicked } from '../../triggers/events/dilemmaRevealed';

export default defineCard('Beverly Crusher Principled Physician', [
  // (#2916) An offer of the personnel on the table when the revealed dilemma's kept random selections take her
  // (`sourcePicked`). "Randomly selected" has no "by a dilemma", but on the solo table only a dilemma's play rolls a
  // random selection of the player's personnel (Glossary › selections, p. 19). Honor is a skill, as Ba'ku Planet's
  // "[NA] Honor personnel" reads it.
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      'When this personnel is randomly selected, you may take a [NA] Honor personnel from your discard pile into hand.',
      'table',
      { kind: 'dilemmaRevealed', where: sourcePicked },
      [fromDiscardToHand(1, 'a [NA] Honor personnel', [{ types: ['personnel'], affiliations: ['non-aligned'], skills: ['honor'] }])],
      { may: true },
    ),
  ),
]);
