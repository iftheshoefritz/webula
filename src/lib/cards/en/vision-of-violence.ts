import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { inCombatInvolving } from '../../triggers/events/combat';
import { triggered } from '../actionAbilities';
import { addToCombatTotal } from '../../effectSteps';

// Vision of Violence (#2655): an interrupt of the hand, offered while a combat that involves a [Baj] personnel of the
// player's waits for its result (Other Important Rules › Combat, pp. 13–14), never in an engagement, nor in a combat
// that totals cost. The player picks one [Baj] personnel of the discard pile, whose printed Strength is added to the
// total of that combat; the card stays there. With none it adds nothing: "you must perform as much as you can"
// (Glossary › actions › Effects, p. 15).
export default defineCard('Vision of Violence', [
  triggered(
    { while: 'personnelInCombat', during: 'inCombat' },
    triggerRow(
      'When your [Baj] personnel is in combat, add the Strength of a [Baj] personnel in your discard pile to your total Strength.',
      'hand',
      { kind: 'inCombat', where: inCombatInvolving([{ types: ['personnel'], affiliations: ['bajoran'] }]) },
      [
        addToCombatTotal(
          'strength',
          {
            source: { kind: 'discardPile' },
            test: [{ types: ['personnel'], affiliations: ['bajoran'] }],
            text: 'a [Baj] personnel in your discard pile',
          },
          'add his or her Strength to your total Strength',
        ),
      ],
      { may: true },
    ),
  ),
]);
