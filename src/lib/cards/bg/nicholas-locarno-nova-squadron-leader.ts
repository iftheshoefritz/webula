import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Nicholas Locarno Nova Squadron Leader', [
  selfGain(
    'While this personnel is facing a dilemma, he gains Diplomacy, Leadership, Navigation, Officer and Treachery and each Cadet present is attributes +1.',
    { span: 'facingDilemma', skills: ['Diplomacy', 'Leadership', 'Navigation', 'Officer', 'Treachery'] },
  ),
]);
