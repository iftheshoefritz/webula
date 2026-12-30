import { defineCard } from '../model';
import { changesFacedSelections } from '../modifierAbilities';

export default defineCard('Jonathan Archer Novice Mediator', [
  // (#2827) Overrun's change (#2435), standing: "your [SF] mission" prints the [SF] icon. A random order is not a selection
  // the player can make, so the Resolve of such a dilemma is made by hand, as with Overrun.
  changesFacedSelections(
    'While this personnel is facing a dilemma at your [SF] mission, if there is a dilemma beneath this mission, each random selection made by the faced dilemma is your choice.',
    { mission: { missionIcons: ['[sf]'], minBeneath: 1 }, to: 'randomIsPlayerChoice' },
  ),
]);
