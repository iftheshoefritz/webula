import { playedThisTurn } from '../../tableView';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { topOnThis } from '../../effectSteps';

// "At the end of your turn" (#2190), mandatory: with two [Maq] personnel played this turn (the log's plays), the top two
// cards of the draw deck onto the event. Not modelled: "You may play cards from this event as though there were in
// your hand."
export default defineCard('Learning Curve', [
  triggered(
    { turn: 'end' },
    triggerRow(
      'At the end of your turn, if you played two or more [Maq] personnel this turn, place the top two cards of your deck on this event.',
      'core',
      { kind: 'turnEnding' },
      [topOnThis(2)],
      { condition: playedThisTurn((p) => p.type === 'personnel' && p.icons.includes('[maq]'), 2, 'two or more [Maq] personnel') },
    ),
  ),
]);
