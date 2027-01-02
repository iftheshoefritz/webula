import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { triggered, PERSONNEL_PLUS } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { pickedPresent } from '../../triggers/events/dilemmaRevealed';

export default defineCard('Rom Younger Brother', [
  // (#2975) An offer of the personnel on the table when the revealed dilemma's kept random selections take a [Fer]
  // personnel present with him, himself too (`pickedPresent`); with two such picks the player names one
  // (`eventSubject`). The change is keyed to the faced dilemma and ends with it (`until: 'dilemma'`). "A personnel has
  // attributes (Integrity, Cunning, and Strength)" (Types of Cards, p. 3).
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      'When a [Fer] personnel present is randomly selected by a dilemma, you may make that personnel attributes +1 until the end of the dilemma.',
      'table',
      { kind: 'dilemmaRevealed', where: pickedPresent((p) => hasAffiliation(p, 'ferengi')) },
      [
        {
          kind: 'modify',
          of: { kind: 'eventSubject' },
          changes: PERSONNEL_PLUS(1),
          until: 'dilemma',
          text: 'make that personnel attributes +1 until the end of the dilemma',
        },
      ],
      { may: true },
    ),
  ),
]);
