import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';
import { costAction } from '../costAbilities';
import { forEachEventInDiscard } from '../../costModels/titles/handAndDiscard';
import { withRows, own } from '../../costModels/rows';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';

export default defineCard('Kulan Militia Soldier', [
  costAction(
    'When you play this personnel, for each event in your discard pile, he is cost -1.',
    withRows({ title: 'Kulan Militia Soldier', label: 'Kulan', family: 'ownCost' }, own(forEachEventInDiscard)),
  ),
  selfGain('While you have a Navigation personnel in your discard pile, this personnel gains Navigation.', {
    span: 'attemptingMission',
    skills: ['Navigation'],
    table: { count: 'discardPile', anyOf: [{ personnel: true, skills: [SKILL_INDEX.navigation] }], min: 1 },
  }),
]);
