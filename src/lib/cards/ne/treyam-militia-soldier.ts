import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';
import { costAction } from '../costAbilities';
import { forEachEventInDiscard } from '../../costModels/titles/handAndDiscard';
import { withRows, own } from '../../costModels/rows';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';

export default defineCard('Treyam Militia Soldier', [
  // "For each event in your discard pile, he is cost -1."
  costAction(
    'When you play this personnel, for each event in your discard pile, he is cost -1.',
    withRows({ title: 'Treyam Militia Soldier', label: 'Treyam', family: 'ownCost' }, own(forEachEventInDiscard)),
  ),
  selfGain('While you have a Medical personnel in your discard pile, this personnel gains Medical.', {
    span: 'attemptingMission',
    skills: ['Medical'],
    table: { count: 'discardPile', anyOf: [{ personnel: true, skills: [SKILL_INDEX.medical] }], min: 1 },
  }),
]);
