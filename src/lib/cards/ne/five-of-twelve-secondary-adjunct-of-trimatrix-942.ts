import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

// "When a card is selected to perform an action and that card cannot perform that action, that action is ignored. …
// if a player's only Diplomacy or Leadership personnel is Lore, The One, his or her opponent cannot choose him to be
// stopped by Tense Negotiations" (Execute Orders › Facing Dilemmas, p. 11). His text covers the facing only, "until the
// end of step 4.a" (Glossary › attempting missions, 3.h): the stop of a failed attempt (5.c) still stops him (#2167).
export default defineCard('Five of Twelve Secondary Adjunct of Trimatrix 942', [
  // (#2196) Rulebook v4, Glossary › attempting missions, 5.c, p. 16: "If he or she cannot, all of the personnel
  // involved are stopped …". His part of that stop is a pending action (`aboutToFail`), and the row prevents it for
  // his own card, so the fail stops the others and not him; it still involves him. Mandatory, with no "may". The FOW
  // printing shares the title, and the row.
  triggered(
    { when: 'attempt.aboutToFail' },
    triggerRow(
      'When you fail a mission attempt involving this personnel, he is not stopped.',
      'self',
      { kind: 'aboutToFail', self: true },
      [],
    ),
    'prevent',
  ),
]);
