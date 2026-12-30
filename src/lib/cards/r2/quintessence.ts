import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { download, shuffle, discardTopByDownloadedCost } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Quintessence', [
  mustCommand('event', 3, '[Bor]'),
  // "Plays in your core." The row quotes both sentences (#2568): "When you do this" is the discard after the download,
  // counted by the printed cost of the card it took.
  {
    ...triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your turn, you may download a [Bor] personnel or [Bor] ship. When you do this, discard cards from the top of your deck equal to the cost of that card.',
        'core',
        { kind: 'turnStarted' },
        [
          download(1, 'a [Bor] personnel or [Bor] ship', [
            { types: ['personnel'], affiliations: ['borg'] },
            { types: ['ship'], affiliations: ['borg'] },
          ]),
          shuffle(),
          discardTopByDownloadedCost(),
        ],
        { may: true },
      ),
    ),
    rank: 10,
  },
]);
