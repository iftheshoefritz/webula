import { defineCard } from '../model';
import { immuneToDilemmas } from '../modifierAbilities';
import { nameCard } from '../../effectSteps';

// The order (#2024) keeps the dilemma's title on Data, shown on the card and in the log, until it is executed again; his
// protection (#2824) holds while the dilemma he faces has that title.
export default defineCard('Data From the City of Rateg', [
  {
    clause: 'Order - Name a dilemma.',
    is: 'action',
    opens: { order: true },
    model: { concern: 'order', row: { text: 'Name a dilemma.', cost: [], steps: [nameCard({ kind: 'dilemma' })] } },
  },
  immuneToDilemmas(
    'While this personnel is facing that dilemma, he cannot be killed or stopped. This effect lasts until this order is executed again.',
    { stop: true, kill: true, when: { named: true } },
  ),
]);
