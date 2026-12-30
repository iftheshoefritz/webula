import { defineCard } from '../model';
import { DISCARDS } from '../../costModels/titles/deckDiscard';
import { MINUS } from '../../costModels/titles/common';
import { costAction } from '../costAbilities';

export default defineCard('Type III Galor', [
  // "When you play this ship, you may discard the top three cards of your deck to make this ship cost -2."
  // Offered only while the draw deck holds three cards or more (the owner's ruling).
  costAction('When you play this ship, you may discard the top three cards of your deck to make this ship cost -2.', {
    family: 'ownCost',
    playCost: (play, facts) =>
      (facts.drawDeckTop ?? []).length >= DISCARDS
        ? {
            cost: play.printed,
            reason: `${MINUS}2 if you discard the top ${DISCARDS} cards of your deck`,
            choice: { label: `Discard the top ${DISCARDS}: ${MINUS}2`, cost: play.printed - 2, discardTop: DISCARDS },
          }
        : null,
  }),
]);
