import { fromDiscardToHand } from '../../effectSteps';
import { tableCondition } from '../../playModels/rows';
import { allCountersSpent } from '../../tableView';
import { whenPlayed } from '../effectAbilities';
import { defineCard } from '../model';

export default defineCard('Nanu Ari', [
  // (#2874) The counters left are read after this personnel's own cost, which the play already charged: "when you play"
  // comes after the cost is paid. The personnel may be any of the discard pile.
  whenPlayed(
    'When you play this personnel, if you have spent all your counters this turn, you may take a personnel from your discard pile into your hand.',
    {
      steps: [{ ...fromDiscardToHand(1, 'personnel', [{ types: ['personnel'] }]), may: true }],
      condition: tableCondition(allCountersSpent()),
      text: 'You may take a personnel from your discard pile into your hand.',
    },
  ),
]);
