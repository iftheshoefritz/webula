import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { isStarfleet, idsAtDestination } from '../../costModels/titles/tableUse';

export default defineCard('Nathan Samuels Earth Minister', [
  // "When you play a non-Human [SF] personnel at this mission, you may stop this personnel to make that
  // personnel cost -2."
  costAction('When you play a non-Human [SF] personnel at this mission, you may stop this personnel to make that personnel cost -2.', {
    label: 'Nathan Samuels',
    family: 'standingRule',
    usesForPlay: (play, facts) =>
      play.type === 'personnel' && isStarfleet(play.affiliation ?? '') && !(play.species ?? []).includes('human')
        ? idsAtDestination('Nathan Samuels Earth Minister', play, facts).map((id) => ({ id, amount: 2, effect: 'stop' as const }))
        : [],
  }),
]);
