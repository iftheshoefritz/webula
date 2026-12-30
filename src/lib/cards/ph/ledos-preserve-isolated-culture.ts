import { defineCard } from '../model';
import { cardTitleOf } from '../../cardTitle';
import { costRule } from '../costAbilities';
import { missionsShareSkill } from '../../costModels/titles/counterLimit';

export default defineCard('Ledos Preserve Isolated Culture', [
  // Ledos (#1755): "At the start of your first turn, if you command fewer than two headquarters missions and
  // none of your missions require the same skill, spend an additional 5 counters that turn." Decided once,
  // at the Draw 7 tap, and kept on the opening hand's log entry.
  costRule(
    'At the start of your first turn, if you command fewer than two headquarters missions and none of your missions require the same skill, spend an additional 5 counters that turn.',
    {
      label: 'Ledos',
      family: 'limit',
      firstTurnGrant: (facts) => {
        const missions = (facts.missions ?? []).filter((m) => m.name);
        if (!missions.some((m) => cardTitleOf(m.name) === 'Ledos Preserve Isolated Culture')) return null;
        if (missions.filter((m) => m.type === 'h').length >= 2) return null;
        if (missionsShareSkill(missions)) return null;
        return { amount: 5, reason: 'fewer than two headquarters, and no two missions require the same skill' };
      },
    },
  ),
]);
