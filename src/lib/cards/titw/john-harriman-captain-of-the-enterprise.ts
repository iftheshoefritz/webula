import { staffedShipAtThisMission } from '../../tableView';
import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('John Harriman Captain of the Enterprise', [
  // (#2914) "Your staffed ship is at this mission" reads as Soltok IV's, of any ship (`staffedShipAtThisMission`): an
  // unstopped ship of the player's at the attempted mission whose crew holds a personnel. At a space mission the
  // attempting ship is one. The skill comes from a [TOS] personnel of the crew of such a ship, never of an away team
  // (`aboardShip`), and never from him. The random discard from the hand is the cost, what comes before "to"
  // (Glossary › actions, p. 15), rolled on the page as Dimensional Shifting's is.
  usedInAttempt({
    text: 'When this personnel is facing a dilemma, if your staffed ship is at this mission, you may discard a random card from hand to make him gain a skill from a [TOS] personnel aboard that ship until the end of that mission attempt.',
    label: 'Gain a skill',
    window: 'facingDilemma',
    condition: staffedShipAtThisMission(null, ''),
    cost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
    steps: [
      {
        kind: 'gain',
        target: 'self',
        of: { kind: 'skillOfPersonnel', test: [{ types: ['personnel'], icons: ['[tos]'] }], where: 'atMission', aboardShip: true },
        until: 'attempt',
      },
    ],
  }),
]);
