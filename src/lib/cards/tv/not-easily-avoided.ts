import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { searchDilemmaPile } from '../../effectSteps';
import { defineCard } from '../model';

export default defineCard('Not Easily Avoided', [
  // Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
  // triggers process." (#2152)
  // The player's own dilemma pile: in a solo game the player draws for the opponent; in a bot game it would be the
  // bot's card, so the row does not listen there.
  triggered(
    { when: 'attempt.aboutToDrawDilemmas' },
    triggerRow(
      'When you are about to draw dilemmas, you may discard two cards (or an equipment) from hand to search your dilemma pile, choose a dilemma, and place it aside. Then shuffle and replace your dilemma pile and place that dilemma on top of your dilemma pile.',
      'core',
      { kind: 'aboutToDrawDilemmas', where: (event) => event.bot !== true },
      [searchDilemmaPile()],
      {
        may: true,
        useCost: [
          {
            kind: 'discard',
            of: {
              kind: 'fromHandChoice',
              options: [
                { count: 2, text: 'two cards' },
                { count: 1, test: [{ types: ['equipment'] }], text: 'an equipment' },
              ],
            },
          },
        ],
      },
    ),
  ),
]);
