import { draw, changeDraw, changeSpend } from '../../effectSteps';
import { missionAbility, ATTEMPT_BEGINS } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Rigel X Locate Mysterious Contact', [
  missionAbility(
    'Rigel X',
    'When six or more personnel begin a mission attempt here, you may draw two cards. If you do, your opponent may draw one extra dilemma and spend one extra in total cost on dilemmas.',
    ATTEMPT_BEGINS,
    {
      trigger: 'onAttemptStart',
      condition: { kind: 'attempting', query: { min: 6 } },
      change: { steps: [draw(2), changeDraw(1), changeSpend(1)], offer: { key: 'rigel-x', label: 'Draw 2 cards' } },
    },
  ),
]);
