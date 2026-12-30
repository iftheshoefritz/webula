import { exchangeWithPileTop } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';

export default defineCard('The Trial Never Ended', [
  // "Plays in your core." (#2170, part C of #2087) Rulebook v4, Glossary › attempting missions, p. 16: "4. Overcoming Dilemmas a. After all
  // dilemma actions are processed, if the Active Player has not been instructed to place it somewhere, it is
  // overcome." The row answers that overcome before it happens, at its own step, so no "when overcome" row hears it.
  // Not a prevent: the exchange replaces the overcome. "Only the word "prevent" will prevent a dilemma effect from
  // occurring in the first place" (Glossary › instead, p. 17). The destroy is the use's cost. In a bot game the faced
  // dilemma is the bot's, and the table's dilemma pile its owner's; in a solo game the player draws the opponent's
  // dilemmas from the table's dilemma pile. The new dilemma is overcome with no offer of its own (#2087, answer 5).
  triggered(
    { when: 'dilemma.aboutToOvercome' },
    triggerRow(
      "When a dilemma is about to be overcome, you may destroy this event to exchange that dilemma with the top card of its owner's dilemma pile. (The new dilemma is overcome.)",
      'core',
      { kind: 'aboutToOvercome' },
      [exchangeWithPileTop()],
      { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
