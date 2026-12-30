import { chooseOne, beginCombat, beginEngagement, type DownloadTest } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

// The Will of the Collective's group (#2654): "your [Bor] personnel", and its part of "If you win" done by hand.
const BORG_PERSONNEL: DownloadTest[] = [{ types: ['personnel'], affiliations: ['borg'] }];

const WILL_OF_THE_COLLECTIVE_BY_HAND =
  "randomly select an opponent's personnel involved, take command of that personnel, and place him or her aboard your [Bor] ship at that mission";

export default defineCard('The Will of the Collective', [
  // "Plays in your core."
  ordered({
    text: `Destroy this event to begin combat or an engagement involving your [Bor] personnel. If you win, ${WILL_OF_THE_COLLECTIVE_BY_HAND}.`,
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [
      chooseOne(
        {
          text: 'begin combat',
          steps: [beginCombat('[Bor] personnel', BORG_PERSONNEL, [], { byHand: WILL_OF_THE_COLLECTIVE_BY_HAND })],
        },
        {
          text: 'begin an engagement',
          steps: [beginEngagement('[Bor] personnel', BORG_PERSONNEL, [], { byHand: WILL_OF_THE_COLLECTIVE_BY_HAND })],
        },
      ),
    ],
  }),
]);
