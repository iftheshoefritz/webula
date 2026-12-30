import { defineCard } from '../model';
import { unstop } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Fel Hands-on', [
  // (#2197) Rulebook v4, Glossary › attempting missions, 5.c, p. 16: "all of the personnel involved are stopped and
  // all "When . . . fail a mission attempt" triggers … process." So the row hears the fail after the stop, and the
  // personnel it unstops are those the fail stopped. Removed from the game: "do not place it in any discard pile"
  // (Glossary › remove from the game, p. 19). The two groups are of one size, a card in one of them only.
  triggered(
    { when: 'attempt.failed' },
    triggerRow(
      'When you fail a mission attempt involving this personnel, you may remove him from the game to unstop up to two stopped Breen and an equal number of stopped [Dom] personnel at that mission.',
      'self',
      { kind: 'attemptFailed', self: true },
      [
        unstop(2, 'stopped Breen', [{ types: ['personnel'], species: ['breen'] }], {
          at: 'eventMission',
          pairedWith: {
            test: [{ types: ['personnel'], affiliations: ['dominion'] }],
            testText: 'stopped [Dom] personnel at that mission',
          },
        }),
      ],
      { may: true, useCost: [{ kind: 'remove', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
