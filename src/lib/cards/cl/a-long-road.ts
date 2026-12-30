import { fromDiscardToHand } from '../../effectSteps';
import { toPlay } from '../../modifiers/builders';
import { type Condition, commands } from '../../tableView';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// A Long Road's play requirement (#2603): an unstopped personnel with the skill Navigation.
const A_LONG_ROAD_REQUIREMENT: Condition = commands(commandedPersonnel({ skill: 'navigation' }), 'a Navigation personnel', {
  text: 'you must command a Navigation personnel',
});

export default defineCard('A Long Road', [
  // The play requirement (#2603): the rule check warns on a play without it, and the order shows it as its condition.
  modifier('To play this interrupt, you must command a Navigation personnel.', PLAYED, toPlay(A_LONG_ROAD_REQUIREMENT)),
  // An interrupt's order (#2603), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
  // includes playing interrupts"). The discard before "to" is the cost (Glossary › actions, p. 15), never the
  // interrupt itself; it is in the discard pile when the take runs, so a Pursuit card discarded this way may be taken
  // back. The take shows the cards it takes (Glossary › discarding, p. 17).
  ordered({
    text: 'Discard a card from hand to take up to two Pursuit cards from your discard pile into hand.',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    condition: { kind: 'table', ...A_LONG_ROAD_REQUIREMENT },
    steps: [fromDiscardToHand(2, 'Pursuit cards', [{ keywords: ['pursuit'] }])],
  }),
]);
