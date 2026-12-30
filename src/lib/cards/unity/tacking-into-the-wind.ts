import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';
import { MINUS } from '../../costModels/titles/common';
import { costRule } from '../costAbilities';
import { forEachChosen } from '../../costModels/titles/opponentCost';
import { chooseOne, download, shuffle, destroyEvent, fromDiscardIntoDeck } from '../../effectSteps';

export default defineCard('Tacking Into the Wind', [
  costRule('This event is cost -2 for each completed mission the opponent on your left commands.', {
    family: 'ownCost',
    playCost: forEachChosen(2, 5, 'Completed missions of the opponent', `${MINUS}2 for each completed mission the opponent commands`),
  }),
  // "Choose one: download a ship; destroy an event; or shuffle up to ten cards that are personnel or ships from your
  // discard pile into your deck. Remove this event from the game." (#2530) The player picks the option as the event
  // resolves (#2018). A download goes to the hand and shuffles the rest of the deck (Play and Draw Cards › Download,
  // p. 9: "place it in your hand, and shuffle the remaining cards in your deck"). The take into the deck lets the
  // player pick 0 to ten personnel or ships. "Remove this event from the game" needs no step: `removesItselfFromGame`
  // reads it from the game text (#1730).
  resolvedAs(
    'Choose one: download a ship; destroy an event; or shuffle up to ten cards that are personnel or ships from your discard pile into your deck. Remove this event from the game.',
    [
      chooseOne(
        { text: 'download a ship', steps: [download(1, 'a ship', [{ types: ['ship'] }]), shuffle()] },
        { text: 'destroy an event', steps: [destroyEvent()] },
        {
          text: 'shuffle up to ten cards that are personnel or ships from your discard pile into your deck',
          steps: [fromDiscardIntoDeck(10, 'personnel or ships', [{ types: ['personnel'] }, { types: ['ship'] }]), shuffle()],
        },
      ),
    ],
  ),
]);
