import { revealCards } from '../../effectSteps';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { allOf, movesTo, movesFrom } from '../../triggers/events/shipMoved';
import { triggered } from '../actionAbilities';

export default defineCard('Where My Heart Will Take Me', [
  // (#2645) "When your [SF] ship moves …": the Move a Ship order, once the ship is at its destination (2. Execute
  // Orders › Order – Move a Ship, p. 10), `shipMoved`. [SF] is the Starfleet affiliation, which the card data writes as
  // the affiliation. "[HQ] Earth" is a headquarters mission of the card title Earth; "a non-Region: Sector 001
  // mission" one whose keywords name no such region. "An opponent's dilemma pile" is the bot's, so the row listens in
  // a bot game only. An interrupt, so an optional offer from the hand (Glossary › actions › Response actions, p. 15),
  // played to the discard pile by its use. A reveal moves no card: "If you are not told where to place the card
  // afterward, return it to where it came from." (Glossary › reveal, p. 19)
  triggered(
    { when: 'ship.moved' },
    triggerRow(
      "When your [SF] ship moves from [HQ] Earth to a non-Region: Sector 001 mission, reveal the top card of an opponent's dilemma pile.",
      'hand',
      {
        kind: 'shipMoved',
        where: allOf(
          (_event, { view }) => view.dilemmaPileIsBot,
          movesTo(
            (m, event) =>
              !m.regions.includes('sector 001') && m.ships.some((s) => s.id === event.ship.id && s.affiliation.includes('starfleet')),
          ),
          movesFrom((m) => m.type === 'h' && m.cardTitle === 'earth'),
        ),
      },
      [revealCards({ kind: 'dilemmaPileTop', count: 1 })],
      { may: true },
    ),
  ),
]);
