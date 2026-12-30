import { missionAbility, REVEALED } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Stakoron II Mine Miszinite', [
  missionAbility(
    'Stakoron II',
    'When a dual dilemma is revealed here, it is cost +1.',
    REVEALED,
    { trigger: 'onDilemmaReveal', reveal: { kind: 'cost', change: 1, dilemma: { kind: 'dual' } } },
    'costModifier',
  ),
]);
