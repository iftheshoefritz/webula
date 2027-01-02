import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { killedPersonnelPasses } from '../../triggers/events/personnelRemoved';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('William T. Riker Skilled Commander', [
  // (#2882, part 4b-3 of #2803) An optional response of the table to a dilemma's kill of the player's personnel with
  // Leadership, read from its printed card in the discard pile (`killedPersonnelPasses`). "Present" is one away team or
  // crew at one mission (Other Important Rules › Present, p. 13); the killed personnel is no longer on the table, so it
  // is read from the attempt the kill came from (`attempt`): Riker, unstopped, is in that group. The cost discards two
  // cards from the hand (Play and Draw Cards › Paying Costs, p. 8); the download goes to the hand and shuffles the deck
  // (Play and Draw Cards › Download, p. 9).
  triggered(
    { when: 'killed' },
    triggerRow(
      'When your Leadership personnel present is killed by a dilemma, you may discard two cards from your hand to download a [TNG] personnel.',
      'table',
      {
        kind: 'killed',
        byDilemma: true,
        where: (event, context) => {
          const riker = unstoppedPersonnel(context.view, context.source?.id);
          return (
            !!riker &&
            !!event.attempt &&
            riker.missionIndex === event.attempt.missionIndex &&
            riker.shipId === event.attempt.shipId &&
            killedPersonnelPasses([{ types: ['personnel'], skills: ['leadership'] }])(event, context)
          );
        },
      },
      [download(1, 'a [TNG] personnel', [{ types: ['personnel'], icons: ['[tng]'] }]), shuffle()],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 2, text: 'two cards' } }] },
    ),
  ),
]);
