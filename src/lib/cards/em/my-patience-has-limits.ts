import { takeNamedDilemmas } from '../../effectSteps';
import { toPlay, mustCommandPersonnel } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

export default defineCard('My Patience Has Limits', [
  // The play requirement (#2620): the rule check warns on a play without it, and the order shows it as its condition.
  modifier('To play this interrupt, you must command three [Rom] personnel.', PLAYED, toPlay(mustCommandPersonnel(3, '[Rom]'))),
  // An interrupt's order (#2620), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). In a bot
  // game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's. "Lose 5 points" before "to" is
  // the cost (Glossary › actions, p. 15); the name, the reveal of every copy, the removal the player chooses and the
  // shuffle are one stage (`removeChosen`). "Lose 5 points to remove each copy" is 5 points once, for every copy.
  ordered({
    text: 'Lose 5 points to name a dilemma. Choose an opponent to reveal all copies of that dilemma from his or her dilemma pile. You may remove a copy of that dilemma from the game (or lose 5 points to remove each copy of that dilemma from the game). That opponent shuffles and replaces his or her dilemma pile.',
    cost: [{ kind: 'score', points: -5 }],
    condition: { kind: 'table', ...mustCommandPersonnel(3, '[Rom]') },
    steps: [takeNamedDilemmas({ removeChosen: { losePoints: 5 } })],
    needsOpponentDilemmaPile: true,
  }),
]);
