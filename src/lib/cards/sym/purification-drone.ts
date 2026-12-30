import { defineCard } from '../model';
import { drawPerMission } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { firstTurn } from '../../triggers/titles/turnStart';
import { commands } from '../../tableView';

// The first-turn cards of the hand (#2148): each one's use discards it. Unicomplex, Ferenginar and Qo'noS are
// headquarters missions, so "command" reads the missions.
export default defineCard('Purification Drone', [
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your first turn, if you command {Unicomplex}, you may discard this card from hand to draw a card for each of your missions worth 50 or more points.',
      'hand',
      { kind: 'turnStarted', where: firstTurn },
      [drawPerMission({ minPoints: 50 })],
      {
        may: true,
        useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }],
        condition: commands({ of: 'missions', titled: 'Unicomplex' }, '{Unicomplex}'),
      },
    ),
  ),
]);
