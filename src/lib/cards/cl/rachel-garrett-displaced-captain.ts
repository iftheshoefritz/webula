import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { returnRandomPresent } from '../../effectSteps';
import { defineCard } from '../model';

export default defineCard('Rachel Garrett Displaced Captain', [
  // (#2784, part 5c of #2764) A response to her stop by a dilemma, not a prevent: the stop stands, as Shran In Archer's
  // Debt's. Mandatory, with no "may". "Your personnel present" is the others of her away team or crew who are not
  // stopped, never herself: "You cannot use another card's text to affect one of your stopped personnel or ships."
  // (Glossary › stopped, p. 20) With none left, no one returns.
  triggered(
    { when: 'stopped' },
    triggerRow(
      "When this personnel is stopped by a dilemma, randomly return one of your personnel present to his or her owner's hand.",
      'self',
      { kind: 'stopped', self: true, byDilemma: true },
      [returnRandomPresent()],
    ),
  ),
]);
