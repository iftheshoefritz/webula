import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { firstTurn } from '../../triggers/titles/turnStart';
import { commands } from '../../tableView';

export default defineCard('Levin', [
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your first turn, if you command {Ferenginar}, you may discard this card from hand to download a non-Artifact Commodity event.',
      'hand',
      { kind: 'turnStarted', where: firstTurn },
      [
        download(1, 'a non-Artifact Commodity event', [{ types: ['event'], keywords: ['commodity'], notKeywords: ['artifact'] }]),
        shuffle(),
      ],
      {
        may: true,
        useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }],
        condition: commands({ of: 'missions', titled: 'Ferenginar' }, '{Ferenginar}'),
      },
    ),
  ),
]);
