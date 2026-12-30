import { download, shuffle } from '../../effectSteps';
import { missionAbility, ATTEMPT_BEGINS } from '../missionAbilities';
import { defineCard } from '../model';
import { titled } from '../../playModels/rows';

export default defineCard('Caldos IV Upgrade Colony', [
  // The top-most copy of the draw deck, into hand, then the shuffle. "Howard Heirloom Candle" has no card in the card
  // data yet.
  missionAbility(
    'Caldos IV',
    'When you begin a mission attempt here, if no dilemmas are beneath this mission, you may download {Howard Heirloom Candle}.',
    ATTEMPT_BEGINS,
    {
      trigger: 'onAttemptStart',
      condition: { kind: 'noDilemmasBeneath' },
      change: {
        steps: [download(1, 'Howard Heirloom Candle', [titled('Howard Heirloom Candle')]), shuffle()],
        offer: { key: 'caldos-iv', label: 'Download Howard Heirloom Candle' },
      },
    },
  ),
]);
