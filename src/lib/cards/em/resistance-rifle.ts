import { usedInAttempt } from '../actionAbilities';
import { strengthInCombat } from '../../modifiers/builders';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

// (#2984, 11b-2 of #2789) A `group` row of an equipment of the attempting group (#2788), to a chosen personnel of it
// that passes `who`: "your Bajoran Resistance personnel present". "Add that personnel's Strength to his or her Cunning
// or Integrity" is a `oneOf` of two `addAttribute` values, the Strength read on the table when it is used. It ends
// with the dilemma, the default of the window. Not modelled: "While in combat, each of your Bajoran Resistance
// personnel present is Strength +1", a modifier of combat, which no row of the table reads yet.
export default defineCard('Resistance Rifle', [
  // (#3066) As Vidiian Harvester's: the Bajoran Resistance personnel of its group that a combat in progress involves.
  modifier(
    'While in combat, each of your Bajoran Resistance personnel present is Strength +1.',
    WHILE,
    strengthInCombat((p) =>
      String(p.row?.keywords ?? '')
        .toLowerCase()
        .includes('bajoran resistance'),
    ),
  ),
  usedInAttempt({
    text: "While your Bajoran Resistance personnel present is facing a dilemma, you may add that personnel's Strength to his or her Cunning or Integrity until the end of that dilemma. You may do this only once each turn.",
    label: 'Add Strength to Cunning or Integrity',
    window: 'facingDilemma',
    source: 'group',
    who: [{ types: ['personnel'], keywords: ['bajoran resistance'] }],
    limit: ONCE_EACH_TURN,
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'oneOf',
          of: [
            { kind: 'addAttribute', attribute: 'strength', to: 'cunning' },
            { kind: 'addAttribute', attribute: 'strength', to: 'integrity' },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
