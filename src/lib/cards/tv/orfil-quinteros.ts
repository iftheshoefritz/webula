import { chooseOne, download, shuffle, draw, shuffleDilemmaPile } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Orfil Quinteros', [
  // (#2877) The player's half of "each player chooses one": the opponent's is not on the solo table (#2242, #1758).
  // Not a "may": the player picks one option.
  whenPlayed(
    'When you play this personnel, each player chooses one: download a non-unique ship; draw two cards; shuffle his or her deck; or shuffle his or her dilemma pile.',
    {
      steps: [
        chooseOne(
          {
            text: 'download a non-unique ship',
            steps: [download(1, 'a non-unique ship', [{ types: ['ship'], notUnique: true }]), shuffle()],
          },
          { text: 'draw two cards', steps: [draw(2)] },
          { text: 'shuffle your deck', steps: [shuffle()] },
          { text: 'shuffle your dilemma pile', steps: [shuffleDilemmaPile()] },
        ),
      ],
      text: 'Choose one: download a non-unique ship; draw two cards; shuffle your deck; or shuffle your dilemma pile.',
    },
  ),
]);
