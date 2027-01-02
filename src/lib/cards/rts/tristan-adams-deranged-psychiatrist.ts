import { defineCard } from '../model';
import { tristanAdams } from '../../costModels/titles/completedMission';
import { costAction } from '../costAbilities';
import { preventRevealed } from '../../triggers/titles/aboutTo';
import { namedFacedThisTurn } from '../../triggers/events/dilemmaRevealed';

export default defineCard('Tristan Adams Deranged Psychiatrist', [
  // "…if you command a completed mission requiring Anthropology or Treachery, he is cost -4." (#1749)
  costAction(
    'You may play this personnel at cost +2 to name a dilemma.',
    tristanAdams('Tristan Adams Deranged Psychiatrist', 'Tristan Adams', 'Anthropology', 'Treachery'),
  ),
  // The prevention of the named dilemma (#1761, #2141): his `nameDilemma` choice keeps the name and its turn on his
  // card, so a copy that named nothing prevents nothing. Mandatory, with no limit: "each copy".
  preventRevealed('Each copy of that dilemma this personnel faces this turn is prevented and overcome.', 'self', namedFacedThisTurn),
]);
