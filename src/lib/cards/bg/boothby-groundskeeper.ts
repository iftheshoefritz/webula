import { defineCard } from '../model';
import { commandedFacingGain } from '../modifierAbilities';

export default defineCard('Boothby Groundskeeper', [
  // (#2972) Each Cadet the player commands, Boothby need not attempt; while Boothby is unstopped (Glossary › stopped,
  // p. 20: "You cannot use the game text … of any of your personnel … that are stopped").
  commandedFacingGain('Each of your Cadets is attributes +1 while he or she is facing a dilemma.', {
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    to: { traits: ['cadet'] },
  }),
]);
