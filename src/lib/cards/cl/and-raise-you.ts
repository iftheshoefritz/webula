import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { revealCards, shuffleDilemmaPile } from '../../effectSteps';
import { toPlay } from '../../modifiers/builders';
import { type Condition, commands } from '../../tableView';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';

// And Raise You's play requirement (#2645): three unstopped [Voy] personnel.
const AND_RAISE_YOU_REQUIREMENT: Condition = commands(commandedPersonnel({ icon: '[voy]' }), '[Voy] personnel', {
  min: 3,
  text: 'you must command three [Voy] personnel',
});

export default defineCard('And Raise You', [
  // The play requirement (#2645): the rule check warns on a play without it, and it gates the offer below.
  modifier('To play this interrupt, you must command three [Voy] personnel.', PLAYED, toPlay(AND_RAISE_YOU_REQUIREMENT)),
  // Step 1.b of the attempt, "When your personnel begin a mission attempt" (Glossary › attempting missions, p. 16),
  // `attemptStarted`. "An opponent's dilemma pile" is the bot's, so the row listens in a bot game only. An interrupt, so
  // an optional offer from the hand (Glossary › actions › Response actions, p. 15), played to the discard pile by its
  // use. A reveal moves no card: "If you are not told where to place the card afterward, return it to where it came
  // from." (Glossary › reveal, p. 19), so "Then replace those dilemmas in the same order" needs no step: the three stay
  // on top as they were. The shuffle after it is the player's choice, a stage of its own.
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      'When your personnel begin a mission attempt, make an opponent reveal the top three cards of his or her dilemma pile. Then replace those dilemmas in the same order. You may then make that opponent shuffle his or her dilemma pile.',
      'hand',
      { kind: 'attemptStarted', where: (_event, { view }) => view.dilemmaPileIsBot },
      [revealCards({ kind: 'dilemmaPileTop', count: 3 }), shuffleDilemmaPile({ may: true })],
      { may: true, condition: AND_RAISE_YOU_REQUIREMENT },
    ),
  ),
]);
