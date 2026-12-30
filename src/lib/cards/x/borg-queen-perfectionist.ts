import { defineCard } from '../model';
import { notOwnedCannotBeStoppedFacingDilemma } from '../modifierAbilities';

export default defineCard('Borg Queen Perfectionist', [
  notOwnedCannotBeStoppedFacingDilemma(
    'While this personnel is facing a dilemma, each personnel you command but do not own cannot be stopped.',
  ),
]);
