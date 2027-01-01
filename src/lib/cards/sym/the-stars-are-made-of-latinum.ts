import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { allOf, movesFromHere, movesToDifferentQuadrant } from '../../triggers/events/shipMoved';
import { triggered } from '../actionAbilities';

// (#2153) Not modelled: the play requirement, "limit one per mission", and "While your opponent commands a Commodity,
// your ships are Range +2."
export default defineCard('The Stars Are Made of Latinum', [
  triggered(
    { when: 'ship.moved' },
    triggerRow(
      'When your ship here moves to a mission in a different quadrant, you may download a Commodity.',
      'missionCard',
      { kind: 'shipMoved', where: allOf(movesFromHere, movesToDifferentQuadrant) },
      [download(1, 'a Commodity', [{ keywords: ['commodity'] }]), shuffle()],
      { may: true },
    ),
  ),
]);
