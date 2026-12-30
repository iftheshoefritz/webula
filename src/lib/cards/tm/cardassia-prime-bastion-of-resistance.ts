import { missionAt } from '../../tableView';
import { standingCost } from '../missionAbilities';
import { defineCard } from '../model';
import { ALWAYS } from '../modifierAbilities';
import { costRule } from '../costAbilities';
import { costFactsSource } from '../../costModels/factsSource';
import { missionRuleModel, isPersonnelPlay, hasKeyword } from '../../costModels/titles/missionRule';
import { headquartersRule, noOtherHeadquartersRule } from '../placeAbilities';

export default defineCard('Cardassia Prime Bastion of Resistance', [
  // The headquarters' rule, read on either face as `hqPlayability.ts` read it before #2106. The card data names no
  // ships, so a [Car] ship is no longer played here.
  headquartersRule('You may play [Car] Dissidents, [NA] Dissidents at cost +1, and equipment at this mission.'),
  noOtherHeadquartersRule('You cannot command another headquarters mission.'),
  standingCost('Cardassia Prime', 'You may play [Car] Dissidents, [NA] Dissidents at cost +1, and equipment at this mission.', ALWAYS),
  // Its back face: "You may play [Car] Dissidents, [NA] Dissidents at cost +1, and equipment at this
  // mission." A [Car] or [NA] Dissident personnel played at this mission while it is flipped is cost +1.
  costRule(
    'You may play [Car] Dissidents, [NA] Dissidents at cost +1, and equipment at this mission.',
    missionRuleModel('Cardassia Prime Bastion of Resistance', 'Cardassia Prime', (play, facts, slot) =>
      missionAt(costFactsSource(facts), slot)?.flipped &&
      play.missionIndex === slot &&
      isPersonnelPlay(play) &&
      hasKeyword(play, 'dissident') &&
      ['cardassian', 'non-aligned'].includes(play.affiliation ?? '')
        ? { cost: play.printed + 1, reason: 'Dissident played at Cardassia Prime' }
        : null,
    ),
  ),
]);
