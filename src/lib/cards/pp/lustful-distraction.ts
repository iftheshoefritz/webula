import { toPlay, rowAt } from '../../modifiers/builders';
import { commands, noCardsInHand } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED, WHILE } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { eventInPlayToDeck, shuffle } from '../../effectSteps';
import type { CostStep } from '../../costSteps';
import { commandedPersonnel } from '../../costModels/titles/commanded';

// Lustful Distraction's "stop two of your [AU][SF] personnel" (#2403): one stop step for each. [SF] is the Starfleet
// affiliation icon, which the card data writes as the affiliation, not in the icons; [AU] is in the icons.
const STOP_AU_SF: CostStep = {
  kind: 'stop',
  of: {
    kind: 'yourPersonnel',
    test: [{ types: ['personnel'], affiliations: ['starfleet'], allIcons: ['[au]'] }],
    text: 'one of your [AU][SF] personnel',
  },
};

export default defineCard('Lustful Distraction', [
  // "To play this interrupt, stop two of your [AU][SF] personnel." (#2403) is the cost of its order, which the order
  // pays. As a play requirement the rule check warns while the player commands fewer than two unstopped [AU][SF]
  // personnel to stop.
  modifier(
    'To play this interrupt, stop two of your [AU][SF] personnel.',
    PLAYED,
    toPlay(
      commands(
        commandedPersonnel({ where: (p) => p.icons.includes('[au]') && p.affiliation.includes('starfleet') }),
        '[AU][SF] personnel',
        {
          min: 2,
          text: 'you command two unstopped [AU][SF] personnel',
        },
      ),
    ),
  ),
  // (#2518, part 3 of #2433) A play source beside the hand (`asIfInHandOf`): while the hand is empty, this card placed
  // on one of the player's Watch Dogs in the core is offered as it would be from the hand, today its order, and its use
  // plays it from on Watch Dog to the discard pile. Watch Dog is named by card title: "When you name a card, you do so
  // by card title only, not subtitle." (Glossary › naming cards, p. 18) The facing-a-dilemma span does not matter:
  // Watch Dog's own clause opens a source of its own. The hand stays the hand: "no cards in hand" never counts this card.
  modifier(
    'While you have no cards in hand, you may play this interrupt from on your {Watch Dog}.',
    WHILE,
    rowAt('placedOnCore', 'self', { playFrom: 'allow' }, { onTitle: 'Watch Dog', condition: noCardsInHand() }),
  ),
  // Its "When an interrupt is played, prevent that interrupt" waits for an opponent who plays (#1758, #2440),
  // an opponent's clause; the table prevents a play since #2592 and #2057. An interrupt's order is used from the hand, or from on Watch Dog as above: its use plays it
  // ("This includes playing interrupts", Rulebook v4, 2. Execute Orders, p. 10). A game by hand holds only the player's
  // own events, so the owner's deck is the draw deck.
  ordered({
    text: 'Choose an event. The owner of that event shuffles it into his or her deck.',
    cost: [STOP_AU_SF, STOP_AU_SF],
    steps: [eventInPlayToDeck(), shuffle()],
  }),
]);
