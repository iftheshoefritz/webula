import { fromDiscardIntoDeck, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

// (#2943) Any completion. The [Vid] personnel goes from the discard pile into the draw deck, which the step after
// shuffles, as Elder T'Pol Displaced Survivor's. A game by hand holds only the player's own cards, so "their owner's
// deck" is the player's.
export default defineCard('Danara Pel Ethical Hematologist', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      "When a mission is completed, you may choose a [Vid] personnel in your discard pile to be shuffled into their owner's deck.",
      'table',
      { kind: 'missionCompleted' },
      [fromDiscardIntoDeck(1, '[Vid] personnel', [{ types: ['personnel'], affiliations: ['vidiian'] }]), shuffle()],
      { may: true },
    ),
  ),
]);
