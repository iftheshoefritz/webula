import { defineCard } from '../model';
import { changesFacedSelections } from '../modifierAbilities';

// (#2827) A selection the dilemma's owner or the player makes by choice is no random selection, and is not changed. Not
// modelled: a random selection outside the dilemma's own text (`excludeChosen`).
export default defineCard('Klag Second Officer', [
  changesFacedSelections(
    'While this personnel is facing a dilemma that requires Honor or Officer, he and each Honor personnel present cannot be randomly selected by that dilemma.',
    { requires: ['honor', 'officer'], to: 'excludeChosen', withSkill: 'honor' },
  ),
]);
