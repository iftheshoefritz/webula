import { commands } from '../../tableView';
import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { firstTurn } from '../../triggers/titles/turnStart';
import { triggered } from '../actionAbilities';

export default defineCard('Memad', [
  // A card in the hand (#2148): its use discards it. "{[HQ] Cardassia Prime}" is the headquarters mission.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your first turn, if you command {[HQ] Cardassia Prime}, you may discard this card from hand to download an Assault or Maneuver event.',
      'hand',
      { kind: 'turnStarted', where: firstTurn },
      [download(1, 'an Assault or Maneuver event', [{ types: ['event'], keywords: ['assault', 'maneuver'] }]), shuffle()],
      {
        may: true,
        useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }],
        condition: commands({ of: 'missions', titled: 'Cardassia Prime', headquarters: true }, '{[HQ] Cardassia Prime}'),
      },
    ),
  ),
]);
