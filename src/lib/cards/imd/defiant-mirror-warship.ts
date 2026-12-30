import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { MINUS } from '../../costModels/titles/common';
import { costRule } from '../costAbilities';

export default defineCard('Defiant Mirror Warship', [
  mustCommand('ship', 3, '[AU]'),
  // "When you play this ship, you may discard any number of cards from hand. This ship is cost -1 for each
  // card discarded this way." The requirement of three [AU] personnel is no cost.
  costRule('This ship is cost -1 for each card discarded this way.', {
    label: 'Defiant',
    family: 'ownCost',
    playCost: (play, facts) => {
      const max = facts.hand.filter((c) => c.id !== play.id).length;
      return max > 0
        ? {
            cost: play.printed,
            reason: `you may discard cards from hand, ${MINUS}1 each`,
            choice: { label: 'Cards discarded from hand', step: 1, max },
          }
        : null;
    },
  }),
]);
