import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { download, shuffle } from '../../effectSteps';
import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ON_PLACE } from '../modifierAbilities';
import { titled } from '../../playModels/rows';

export default defineCard("Caretaker's Array Protect Ocampa", [
  // The card data spells the clause two ways: "At the start ofyour turn, …" (the CL and Promo rows) and "At the start
  // of your turn, …" (the MAH row). The ability quotes the words both share, so it models the clause of every copy;
  // the row, which the chip and the log show, reads as the MAH row. The discard is the use's cost (#2150); the
  // download goes to the hand.
  {
    ...triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your turn, you may discard a card from hand to download {Finding Our Way}.',
        'mission',
        { kind: 'turnStarted' },
        [download(1, '{Finding Our Way}', [titled('Finding Our Way')]), shuffle()],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
      ),
    ),
    clause: 'you may discard a card from hand to download {Finding Our Way}.',
  },
  // (#2863) Read where a place puts a ship "at your [HQ] mission" (`placeShipMissionsOf`), Enduring Love's today: the
  // player may pick this mission beside each headquarters mission. A place is no play (Glossary › play and place,
  // p. 18), so this offers no place to play a ship; that is the `reportsTo` of the [Voy] ships.
  modifier(
    'When a card instructs you to place a ship at your [H] mission, that ship may be placed here instead.',
    ON_PLACE,
    rowAt('mission', 'self', { hqPlacement: { types: ['ship'], here: true, text: 'here' } }),
  ),
]);
