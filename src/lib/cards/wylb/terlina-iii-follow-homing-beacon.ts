import { missionAbility, REVEALED } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Terlina III Follow Homing Beacon', [
  missionAbility(
    'Terlina III',
    'When {Unscientific Method} is revealed here, it is cost -2.',
    REVEALED,
    { trigger: 'onDilemmaReveal', reveal: { kind: 'cost', change: -2, dilemma: { title: 'Unscientific Method' } } },
    'costModifier',
  ),
]);
