import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { discardFromHand, draw } from '../../effectSteps';
import { costAction } from '../costAbilities';
import { ownModel, perMission, inRegion, plural } from '../../costModels/titles/missionCount';

export default defineCard('Trellium-D', [
  costAction(
    'When you play this equipment, it is cost -1 for each Region: Delphic Expanse mission you command.',
    ownModel(
      'Trellium-D',
      undefined,
      perMission(-1, inRegion('delphic expanse'), (n) => `you command ${plural(n, 'Delphic Expanse mission', 'Delphic Expanse missions')}`),
    ),
  ),
  // (#2872) No "may": the discard is the cost of the draw, before the word "to" (Glossary › actions, p. 15), so with no
  // non-personnel card in the hand nothing is discarded and nothing is drawn.
  whenPlayed('When you play this equipment, discard a non-personnel card from hand to draw two cards.', {
    steps: [discardFromHand(1, false, [{ notTypes: ['personnel'] }]), draw(2)],
    text: 'Discard a non-personnel card from hand to draw two cards.',
  }),
]);
