import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { chooseOne, examineDilemmaPileReplace, type StopOneCost } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';

// "stop one of your [Fut] personnel" (#2567): the cost of one option of Tampering With Time.
const stopOneWith = (icon: string, text: string): StopOneCost => ({
  kind: 'stop',
  of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], icons: [icon] }], text },
});

export default defineCard('Tampering With Time', [
  // (#2567) "Plays in your core." "You may choose one": each option's stop is its cost, paid when it is chosen
  // (Glossary › actions › Costs, p. 15), and an option is offered only while the player commands an unstopped
  // personnel with its icon; with neither, the row is not offered. "An opponent's dilemma pile" is the bot's, the
  // table's dilemma pile, so the row is offered only in a bot game; in a solo game the pile is the player's own.
  // The examined dilemmas go back to the top or the bottom in the player's order, and the log counts them and names
  // none (#1561). With fewer than three in the pile, it examines those there are.
  triggered(
    { turn: 'start' },
    triggerRow(
      "At the start of each of your turns, you may choose one: stop one of your [Fut] personnel to examine the top three cards of an opponent's dilemma pile; or stop one of your [Pa] personnel to examine the bottom three cards of an opponent's dilemma pile. Place those cards on the top and/or bottom of that dilemma pile in any order.",
      'core',
      { kind: 'turnStarted', where: (_event, context) => context.view.dilemmaPileIsBot },
      [
        chooseOne(
          {
            text: "stop one of your [Fut] personnel to examine the top three cards of an opponent's dilemma pile",
            cost: [stopOneWith('[fut]', 'one of your [Fut] personnel')],
            steps: [examineDilemmaPileReplace(3, 'top')],
          },
          {
            text: "stop one of your [Pa] personnel to examine the bottom three cards of an opponent's dilemma pile",
            cost: [stopOneWith('[pa]', 'one of your [Pa] personnel')],
            steps: [examineDilemmaPileReplace(3, 'bottom')],
          },
        ),
      ],
      { may: true },
    ),
  ),
]);
