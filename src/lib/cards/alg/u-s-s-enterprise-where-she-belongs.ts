import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { shuffle } from '../../effectSteps';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('U.S.S. Enterprise Where She Belongs', [
  // "When you play this ship, you may download a [TOS] personnel who has a cost of 4 or more and play him or her at
  // cost -4 aboard this ship." Its "may play at cost -4 to ignore its next ability" is a cost model (`mayCost.ts`):
  // once the player takes that choice, the download is no longer pending.
  whenPlayed(
    'When you play this ship, you may download a [TOS] personnel who has a cost of 4 or more and play him or her at cost -4 aboard this ship.',
    {
      steps: [
        {
          kind: 'download',
          of: {
            kind: 'test',
            test: [{ types: ['personnel'], icons: ['[tos]'], costAtLeast: 4 }],
            testText: 'a [TOS] personnel who has a cost of 4 or more',
          },
          upTo: 1,
          to: { kind: 'aboardThis' },
          play: { discount: 4 },
          may: true,
        },
        shuffle(),
      ],
      ignoredByCostChoice: true,
      text: 'You may download a [TOS] personnel who has a cost of 4 or more and play him or her at cost -4 aboard this ship.',
    },
  ),
  // Its second clause, a downloaded [TOS] personnel played at cost −4 aboard it, prices a download, not
  // the ship's own play: it is left to the batch of downloads with a cost.
  costAction('You may play this ship at cost -4 to ignore its next ability.', mayCostModel(-4, 'Ignore its next ability')),
]);
