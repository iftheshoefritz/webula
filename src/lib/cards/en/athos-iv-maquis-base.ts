import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { download, shuffle } from '../../effectSteps';
import { titled } from '../../playModels/rows';
import { printedHeadquartersRule } from '../placeAbilities';

export default defineCard('Athos IV Maquis Base', [
  // The discard is the use's cost (#2150); the download goes to the hand (Play and Draw Cards › Important Game Terms, p. 9).
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of each of your turns, you may discard a card from hand to download {For the Cause}.',
      'mission',
      { kind: 'turnStarted' },
      [download(1, '{For the Cause}', [titled('For the Cause')]), shuffle()],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
    ),
  ),
  printedHeadquartersRule('You may play [Maq] cards, [NA] cards, and equipment at this mission.'),
]);
