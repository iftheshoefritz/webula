import { toPlay } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { examineCards } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { type Condition, commands } from '../../tableView';

// Cold Calculations' play requirement (#2645): three unstopped [Voy] personnel with the skill Treachery.
const COLD_CALCULATIONS_REQUIREMENT: Condition = commands(
  { of: 'personnel', unstopped: true, icon: '[voy]', skill: 'treachery' },
  '[Voy] Treachery personnel',
  { min: 3, text: 'you must command three [Voy] Treachery personnel' },
);

export default defineCard('Cold Calculations', [
  // The play requirement (#2645): the rule check warns on a play without it, and it gates the offer below.
  modifier('To play this interrupt, you must command three [Voy] Treachery personnel.', PLAYED, toPlay(COLD_CALCULATIONS_REQUIREMENT)),
  // Rulebook v4, Glossary › attempting missions, p. 16: "d. Opponent selects any number (0 or more) of dilemmas from
  // those drawn, uses them to form the dilemma stack, and places the rest face up on the bottom of the dilemma pile.
  // e. "When . . . (choose/chosen) dilemmas" triggers process." (#2177)
  // "an opponent": the bot, in a bot game. An interrupt, so an optional offer from the hand (Glossary › actions ›
  // Response actions, p. 15), played to the discard pile by its use. Its play requirement gates the offer.
  triggered(
    { when: 'attempt.chosenDilemmas' },
    triggerRow(
      'When an opponent has chosen dilemmas, you may examine each of the unchosen dilemmas.',
      'hand',
      { kind: 'dilemmasChosen', where: (event) => event.bot === true && event.unchosen.length > 0 },
      [examineCards({ kind: 'unchosenDilemmas' })],
      { may: true, condition: COLD_CALCULATIONS_REQUIREMENT },
    ),
  ),
]);
