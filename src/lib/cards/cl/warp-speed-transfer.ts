import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { personnel } from '../../tableView';
import { defineCard } from '../model';

export default defineCard('Warp Speed Transfer', [
  // An interrupt of the hand (#2674) at the moments of the facing of a dilemma, a "While": "the word "while" (meaning
  // the interrupt can be played any time the indicated condition is true)" (Play and Draw Cards, p. 8), offered only
  // while the personnel facing it are aboard a ship, the crew of the attempting ship. The first place moves a staffed
  // ship of the player's (a personnel aboard) from another mission to the attempted one, with no pick of the mission:
  // "This movement requires that the ship be staffed, but neither requires adequate range remaining nor does it use up
  // a portion of the ship's remaining range" (2. Execute Orders › Order – Move a Ship, p. 10), so a place to the ship
  // row, which uses no Range. The second takes one unstopped personnel the player picks from that ship's crew into the
  // crew of the attempting ship, so "That personnel joins the mission attempt"; the rest of the crew stays aboard. With
  // no such ship, nothing happens.
  triggered(
    { while: 'personnelFacing', during: 'facingDilemma' },
    triggerRow(
      'While your personnel aboard a ship are facing a dilemma, move your staffed ship to that mission from a different mission and place one of your personnel aboard that ship aboard the ship attempting the mission. That personnel joins the mission attempt.',
      'hand',
      {
        kind: 'facingDilemma',
        where: (event, { view }) =>
          personnel(view, { unstopped: true, where: (p) => p.shipId !== undefined && event.personnel.some((c) => c.id === p.id) }).length >
          0,
      },
      [
        {
          kind: 'place',
          of: { kind: 'yourShip', crewTest: [{ types: ['personnel'] }], notAtAttemptedMission: true, text: 'your staffed ship' },
          to: { kind: 'shipRow', atText: 'that mission', attempted: true },
        },
        { kind: 'place', of: { kind: 'placedShipCrew' }, to: { kind: 'joinsAttempt' } },
      ],
      { may: true },
    ),
  ),
]);
