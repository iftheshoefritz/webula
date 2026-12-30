import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { shuffleDilemmaPile, maySpendIfCommands } from '../../effectSteps';
import { defineCard } from '../model';

export default defineCard('Temporal Delineation', [
  // Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
  // triggers process." (#2152)
  // The player's own dilemma pile: in a solo game the player draws for the opponent; in a bot game it would be the
  // bot's card, so the row does not listen there.
  // An interrupt, so an optional offer from the hand (Glossary › actions › Response actions, p. 15), with no cost: its
  // use plays it into the resolving zone, where its `played` event stands (#2520). The shuffle runs with the use; the
  // extra spend is a "may" stage of its own, refused with no [Fut] or [Pa] personnel commanded.
  triggered(
    { when: 'attempt.aboutToDrawDilemmas' },
    triggerRow(
      'When you are about to draw dilemmas, shuffle your dilemma pile. If you command a [Fut] or [Pa] personnel, you may also spend one extra in total cost on dilemmas.',
      'hand',
      { kind: 'aboutToDrawDilemmas', where: (event) => event.bot !== true },
      [shuffleDilemmaPile(), maySpendIfCommands(1, [{ icons: ['[fut]', '[pa]'] }])],
      { may: true },
    ),
  ),
]);
