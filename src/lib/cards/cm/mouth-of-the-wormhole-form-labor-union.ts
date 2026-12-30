import { changeSpend } from '../../effectSteps';
import { missionAbility, ATTEMPT_BEGINS } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Mouth of the Wormhole Form Labor Union', [
  // The bare "Mouth of the Wormhole" of the two headquarters is another title, and gets nothing.
  missionAbility(
    'Mouth of the Wormhole',
    'When you begin a mission attempt here involving six or more Dabo Girl and/or Waiter personnel, you may subtract one from the total cost your opponent may spend on dilemmas.',
    ATTEMPT_BEGINS,
    {
      trigger: 'onAttemptStart',
      condition: { kind: 'attempting', query: { min: 6, keywords: ['dabo girl', 'waiter'] } },
      change: { steps: [changeSpend(-1)], offer: { key: 'mouth-of-the-wormhole', label: 'Spend −1' } },
    },
  ),
]);
