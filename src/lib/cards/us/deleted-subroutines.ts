import type { Cost } from '../../costSteps';
import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

const DELETED_SUBROUTINES =
  'When your Hologram is facing a dilemma, discard a card from hand to choose one: you may meet Integrity requirements of that dilemma with Cunning; or name a skill that Hologram has to make that Hologram and each Hologram present lose that skill until the end of the dilemma.';

const DELETED_SUBROUTINES_COST: Cost = [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }];

export default defineCard('Deleted Subroutines', [
  // An interrupt of the hand (#2609, #2610): the cost discards a card of the hand. "Choose one" is a choice between two
  // verbs, replace and lose, so it is two rows of the same clause, as Rule of Acquisition #33's: the use of either pays
  // the one discard and plays the interrupt to the discard pile, and the other goes with it. The first, "you may meet
  // Integrity requirements of that dilemma with Cunning", is each Integrity requirement met by the Cunning total until
  // the end of that dilemma (Execute Orders › Checking Mission Requirements, p. 12). "Your Hologram" is a species of
  // the card data.
  usedInAttempt({
    text: DELETED_SUBROUTINES,
    label: 'Meet Integrity with Cunning',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ species: ['hologram'] }],
    cost: DELETED_SUBROUTINES_COST,
    steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementAttributes', attributes: ['Integrity'] }, with: { attribute: 'Cunning' } }],
  }),
  // The second (#2610), the verb lose of a skill the chosen Hologram has on the table, from it and each Hologram
  // present (Other Important Rules › Present, p. 13), every level of it (Glossary › modifications, p. 18: "4) Lose:
  // Any effects that completely remove an aspect of a card without regard to amount occur."). A Hologram present that
  // lacks the skill loses nothing.
  usedInAttempt({
    text: DELETED_SUBROUTINES,
    label: 'Lose a skill',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ species: ['hologram'] }],
    cost: DELETED_SUBROUTINES_COST,
    steps: [{ kind: 'lose', target: 'involved', of: { kind: 'skillItHas' }, until: 'dilemma' }],
  }),
]);
