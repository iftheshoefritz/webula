import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Untapped Influence', [
  // An interrupt of the hand (#2600), a "While" of the facing of a dilemma, offered for each unstopped [TN] personnel
  // facing it. The pick names a dilemma the bot owns that has been removed from the game and one of its values, a skill
  // its requirements name or its cost added to each attribute (`removedDilemma`); none in a game by hand, where the
  // row is not offered. "Until the end of the mission attempt": the gain outlasts the dilemma.
  usedInAttempt({
    text: "While your [TN] personnel is facing a dilemma, choose a dilemma an opponent owns that has been removed from the game. That personnel may gain a skill required by that dilemma or add that dilemma's cost to his or her attributes until the end of the mission attempt.",
    label: 'Gain from a removed dilemma',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ icons: ['[tn]'] }],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'removedDilemma' }, until: 'attempt' }],
  }),
]);
