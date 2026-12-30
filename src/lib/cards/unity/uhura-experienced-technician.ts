import { defineCard } from '../model';
import { downloadSteps } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';
import { download, shuffle } from '../../effectSteps';

export default defineCard('Uhura Experienced Technician', [
  costAction('You may play this personnel at cost -2 to ignore her next ability.', mayCostModel(-2, 'Ignore her next ability')),
  // (#2848) "and/or": two downloads, each its own "may". A Skip ends the effect, so the first is `andOr`: the player who
  // wants only the [TOS] Commander takes no interrupt. A Commander keyword reads "Commander: <ship>", read by its head.
  whenPlayed('When you play this personnel, you may download an interrupt and/or a [TOS] Commander.', {
    steps: [
      { ...download(1, 'an interrupt', [{ types: ['interrupt'] }]), andOr: true },
      shuffle(),
      ...downloadSteps(1, 'a [TOS] Commander', [{ types: ['personnel'], icons: ['[tos]'], keywords: ['commander'] }]),
    ],
    text: 'You may download an interrupt and/or a [TOS] Commander.',
    ignoredByCostChoice: true,
  }),
]);
