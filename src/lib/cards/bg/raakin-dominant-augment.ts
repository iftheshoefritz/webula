import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Raakin Dominant Augment', [
  // (#2195) Rulebook v4, Glossary › attempting missions, 5.c, p. 16: "all of the personnel involved are stopped and
  // all "When . . . fail a mission attempt" triggers … process." The fail's event names the personnel involved, so
  // a `self` row hears it wherever he now is. Mandatory, with no "may". The place in the discard pile is no kill.
  triggered(
    { when: 'attempt.failed' },
    triggerRow(
      "When you fail a mission attempt involving this personnel, place him in his or her owner's discard pile.",
      'self',
      { kind: 'attemptFailed', self: true },
      [],
      { useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
