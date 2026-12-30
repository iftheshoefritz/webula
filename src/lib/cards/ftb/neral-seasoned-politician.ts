import { defineCard } from '../model';
import { changesFacedSelections } from '../modifierAbilities';

// (#2827) As Klag Second Officer.
export default defineCard('Neral Seasoned Politician', [
  changesFacedSelections(
    'While this personnel is facing a dilemma that requires Leadership or Treachery, he and each Treachery personnel present cannot be randomly selected by that dilemma.',
    { requires: ['leadership', 'treachery'], to: 'excludeChosen', withSkill: 'treachery' },
  ),
]);
