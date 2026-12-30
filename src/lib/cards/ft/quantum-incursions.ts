import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { drawForSetAside, setAsideOnTop } from '../../effectSteps';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { triggerRow } from '../../triggers/model';

export default defineCard('Quantum Incursions', [
  // (#2569) "Plays in your core." The row offers while the player commands an [AU] personnel. Its one stage picks any
  // number of cards of the hand, none included, in the order they go on top: the draw takes as many from the top of
  // the deck, which they are not in, and the place puts them on top, the first picked on top. The table has no place
  // aside, so the cards wait in the hand; the end state is the card's.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of each of your turns, if you command an [AU] personnel, you may choose any number of cards in your hand and set them aside face down. Draw an equal number of cards, then put the cards you set aside on top of your deck in any order.',
      'core',
      { kind: 'turnStarted' },
      [drawForSetAside(), setAsideOnTop()],
      { may: true, condition: commands(commandedPersonnel({ icon: '[au]' }), 'an [AU] personnel') },
    ),
  ),
]);
