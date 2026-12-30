import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { facedDilemmaOvercome } from '../../effectSteps';

export default defineCard('Essential Regrets', [
  // An interrupt (#2621, batch 13a of #2361), offered from the hand while the faced dilemma's Resolve is about to
  // return it to the dilemma pile (`aboutToReturn`, a bot game only, as Playing by the Rules') and one of the personnel
  // facing it has an Integrity above 6. "Integrity>6" is the current attribute, as the attempt modifies it
  // (`attributeAbove`, read with `attributeOf`), not the printed one. The cost stops one of those personnel, the
  // player's pick (`present` reads the facing personnel, `triggerCostGroupOf`); the offer stands only while the cost has
  // a candidate (`triggerCostPayable`), so the cost is the row's filter too. "overcome that dilemma": the place beneath the attempted mission, with no
  // pick, which ends the dilemma's Resolve, so the return does not follow. "A dilemma being placed beneath a mission
  // for any reason is being overcome" (Glossary › dilemmas, p. 17).
  triggered(
    { when: 'dilemma.aboutToReturn' },
    triggerRow(
      "When your personnel with Integrity>6 is facing a dilemma that is about to return to its owner's dilemma pile, stop that personnel to overcome that dilemma.",
      'hand',
      { kind: 'aboutToReturn' },
      [facedDilemmaOvercome()],
      {
        may: true,
        useCost: [
          {
            kind: 'stop',
            of: {
              kind: 'yourPersonnel',
              test: [{ types: ['personnel'] }],
              text: 'your personnel with Integrity>6 facing the dilemma',
              present: true,
              attributeAbove: { quantity: 'integrity', value: 6 },
            },
          },
        ],
      },
    ),
  ),
]);
