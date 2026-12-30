import { missionAbility, REVEALED } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Wadi Homeworld Dominate Gaming Championship', [
  missionAbility(
    'Wadi Homeworld',
    'Each dilemma whose title begins with "Chula" revealed here is cost -1.',
    REVEALED,
    { trigger: 'onDilemmaReveal', reveal: { kind: 'cost', change: -1, dilemma: { titleStartsWith: 'Chula' } } },
    'costModifier',
  ),
]);
