import { removeEachFromDiscard } from '../../effectSteps';
import { type Condition, commands } from '../../tableView';
import { toPlay } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { commandedPersonnel } from '../../costModels/titles/commanded';

// Cultist Attack's play requirement (#2639): an unstopped [Baj] personnel with the skill Treachery. [Baj] is the
// affiliation, which the card data's Icons column does not hold.
const CULTIST_ATTACK_REQUIREMENT: Condition = commands(
  commandedPersonnel({ affiliation: 'bajoran', skill: 'treachery' }),
  '[Baj] Treachery personnel',
  {
    text: 'you must command a [Baj] Treachery personnel',
  },
);

export default defineCard('Cultist Attack', [
  // The play requirement (#2639), as Coordinated Attack's (#2403): the rule check warns on a play without it, and the
  // order shows it as its condition.
  modifier('To play this interrupt, you must command a [Baj] Treachery personnel.', PLAYED, toPlay(CULTIST_ATTACK_REQUIREMENT)),
  // The order (#2639), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This includes
  // playing interrupts"). Every interrupt of the discard pile leaves the game, with no pick: "do not place it in any
  // discard pile. Instead, separate it from all other cards in the game." (Glossary › remove from the game, p. 19).
  // Cultist Attack stays in the resolving zone while its step runs (#2595), so it does not remove itself; it goes to the
  // discard pile after. "Each player": only the player's own discard pile, since the bot has none (#2242, #2443).
  ordered({
    text: 'Each player removes all interrupts in his or her discard pile from the game.',
    cost: [],
    condition: { kind: 'table', ...CULTIST_ATTACK_REQUIREMENT },
    steps: [removeEachFromDiscard('interrupt', [{ types: ['interrupt'] }])],
  }),
]);
