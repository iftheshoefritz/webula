import { firstTurn } from '../../triggers/titles/turnStart';
import { nameCard } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Sendrii System Seek Savior', [
  // Mandatory, with no "may": the chip stands in the mandatory stage, with Skip, and Pass leaves it (#2149). The name
  // is kept on the mission card. Its completion clause reads an opponent's personnel, which the solo table has none of.
  triggered(
    { turn: 'start' },
    triggerRow('At the start of your first turn, name a personnel.', 'mission', { kind: 'turnStarted', where: firstTurn }, [
      nameCard({ kind: 'cardTitle', types: ['personnel'] }),
    ]),
  ),
]);
