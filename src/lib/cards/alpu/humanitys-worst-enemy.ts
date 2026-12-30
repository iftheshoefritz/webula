import { rowAt } from '../../modifiers/builders';
import { each } from '../../modifiers/model';
import { isPersonnel, hasAffiliation, hasKeyword, commanded } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { topOnThis } from '../../effectSteps';

export default defineCard("Humanity's Worst Enemy", [
  // (#2566) A mandatory start-of-turn trigger of the event in the core, as Energize's: "When your turn begins, you may
  // complete any actions that happen "at the start of each of your turns."" (Turn Sequence, p. 8).
  triggered(
    { turn: 'start' },
    triggerRow('At the start of your turn, place the top card of your deck on this event.', 'core', { kind: 'turnStarted' }, [
      topOnThis(1),
    ]),
  ),
  // A solo table has no opponent ship, as Pi Off Course reads it.
  modifier(
    'Plays in your core. While no opponent commands a ship at a Region: Sector 001 mission, each of your [SF] Dissident personnel is Cunning +1 and Strength +1.',
    WHILE,
    rowAt(
      'core',
      'any',
      each(['cunning', 'strength'], ({ view, target }) =>
        isPersonnel(target) && hasAffiliation(target, 'starfleet') && hasKeyword(target, 'dissident') && commanded(view, target) ? 1 : 0,
      ),
    ),
  ),
]);
