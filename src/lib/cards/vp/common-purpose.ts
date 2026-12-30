import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';
import { removeThisFromGame } from '../../effectSteps';
import { costRule } from '../costAbilities';

export default defineCard('Common Purpose', [
  // "Stop any number of your personnel, then count the number of different affiliations among those
  // personnel. Spend that many additional counters this turn." The printed cost, and a choice of the
  // personnel to stop (#1712): the table counts their affiliations and raises this turn's limit by it.
  // Each personnel has one printed affiliation.
  costRule('Spend that many additional counters this turn.', {
    family: 'limit',
    playCost: (play) => ({
      cost: play.printed,
      reason: 'stop personnel: +1 counter per affiliation',
      choice: { label: 'Stop personnel…', personnel: 'stopAffiliations' },
    }),
  }),
  // "Stop any number of your personnel, then count the number of different affiliation among those personnel. Spend
  // that many additional counters this turn. Remove this event from the game." (#2545) The clause quotes the whole text
  // of the VP printing, the first row of the title, since a clause is one run of the card's text; the SB printing says
  // "affiliations", the same rule. The stop, the count and the spend are the play's choice of the cost rule above
  // (`choosePersonnelState`), made while the event is in the resolving zone; "any number" lets the player decline it.
  // The resolve model's one stage is a confirm, Remove, after that choice: the event then leaves the resolving zone
  // removed from the game, "do not place it in any discard pile. Instead, separate it from all other cards in the
  // game." (Glossary › remove from the game, p. 19). Until Remove, Cancel refunds the play; one undo takes the removal
  // back.
  resolvedAs(
    'Stop any number of your personnel, then count the number of different affiliation among those personnel. Spend that many additional counters this turn. Remove this event from the game.',
    [removeThisFromGame()],
  ),
]);
