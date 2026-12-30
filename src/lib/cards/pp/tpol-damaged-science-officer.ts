import { type TableReader, missionAt } from '../../tableView';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

// T'Pol's "While this personnel is at a Region: Delphic Expanse mission, ignore her next ability" (#2185): her 3.g row
// holds only at a mission of another region.
const NOT_IN_DELPHIC_EXPANSE = {
  holds: (view: TableReader, at?: { missionIndex?: number }) =>
    !(missionAt(view, at?.missionIndex)?.regions ?? []).includes('delphic expanse'),
  text: () => 'she is not at a Region: Delphic Expanse mission',
};

export default defineCard("T'Pol Damaged Science Officer", [
  // Step 3.g of a bot attempt (#2185): `faced` counts the dilemmas the attempt faced, this one included. "Stop her"
  // is the stop of her own card, as the cost step `stop` of `thisCard` does it; the row has no step of its own.
  triggered(
    { when: 'dilemma.aboutToFace' },
    triggerRow(
      'When this personnel is about to face the third dilemma of a mission attempt, stop her.',
      'self',
      { kind: 'aboutToFaceDilemma', self: true, where: (event) => event.faced === 3 },
      [],
      { useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }], condition: NOT_IN_DELPHIC_EXPANSE },
    ),
  ),
]);
