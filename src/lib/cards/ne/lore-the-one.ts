import { defineCard } from '../model';
import { cannotBeStoppedFacingDilemma } from '../modifierAbilities';

export default defineCard('Lore The One', [
  cannotBeStoppedFacingDilemma('While this personnel is facing a dilemma, he cannot be stopped.'),
]);
