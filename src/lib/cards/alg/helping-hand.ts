import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Helping Hand', [
  // (#2563) An event of the core, a "While" one, the facing-a-dilemma half only: "or are involved in an engagement"
  // waits for combat, which the table does not model. "The ship he or she is aboard" is the attempting ship, so a
  // personnel of an away team at a planet mission is aboard no ship and is not offered. The cost discards a ship of
  // that ship's class (`sameClassAsTargetShip`); the change lasts until the end of the turn (`turnTimed`).
  usedInAttempt({
    text: 'While your personnel is facing a dilemma or are involved in an engagement, you may discard a ship that is the same class as the ship he or she is aboard from hand to make it Weapons +4 and Shields +4 until the end of the turn.',
    label: 'Weapons +4 and Shields +4',
    window: 'facingDilemma',
    source: 'core',
    cost: [
      {
        kind: 'discard',
        of: { kind: 'fromHand', count: 1, test: [{ types: ['ship'] }], text: 'a ship of the same class', sameClassAsTargetShip: true },
      },
    ],
    steps: [{ kind: 'modify', target: 'chosenPersonnelShip', changes: { weapons: 4, shields: 4 }, until: 'turn' }],
  }),
]);
