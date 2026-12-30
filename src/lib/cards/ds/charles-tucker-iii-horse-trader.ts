import { defineCard } from '../model';
import { whenPlayed, ordered } from '../effectAbilities';
import { playDownload } from '../../playModels/rows';
import { draw } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Charles Tucker III Horse Trader', [
  whenPlayed(
    'When you play this personnel, you may download a non-Artifact equipment.',
    playDownload('a non-Artifact equipment', { types: ['equipment'], notKeywords: ['artifact'] }),
  ),
  // "Order - Place your equipment present on the bottom of its owner's deck to draw two cards. You may do this
  // only once each turn."
  ordered({
    text: "Place your equipment present on the bottom of its owner's deck to draw two cards. You may do this only once each turn.",
    cost: [
      { kind: 'place', of: { kind: 'present', types: ['equipment'], text: 'your equipment present' }, to: { kind: 'drawDeckBottom' } },
    ],
    limit: ONCE_EACH_TURN,
    steps: [draw(2)],
  }),
]);
