import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { killedPersonnelPasses } from '../../triggers/events/personnelRemoved';
import { triggered } from '../actionAbilities';

export default defineCard('Shri-tal', [
  // An interrupt (#2637, batch 13b-2 of #2361), offered from the hand when a dilemma kills a [Car] personnel (of the
  // Cardassian affiliation, read from the printed card in the discard pile). Each [Car] personnel killed is a kill of
  // "your [Car] personnel" of its own, so a use names one (`eventSubject`), the player's pick when a
  // dilemma's action killed more. The draw is that personnel's printed cost; a short draw deck draws what it holds.
  // "you may": the offer is optional, as every interrupt response. Only a dilemma Resolve's `kill` is a kill.
  triggered(
    { when: 'killed' },
    triggerRow(
      "When your [Car] personnel is killed by a dilemma, you may draw cards equal to that personnel's cost.",
      'hand',
      { kind: 'killed', byDilemma: true, where: killedPersonnelPasses([{ types: ['personnel'], affiliations: ['cardassian'] }]) },
      [{ kind: 'draw', count: { kind: 'selectedCost', of: { kind: 'eventSubject' } } }],
      { may: true },
    ),
  ),
]);
