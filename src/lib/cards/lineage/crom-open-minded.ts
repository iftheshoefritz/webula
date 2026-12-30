import { commands, requiresSkill } from '../../tableView';
import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { whenPlayed } from '../effectAbilities';
import { tableCondition } from '../../playModels/rows';

export default defineCard('Crom Open-minded', [
  // (#2875) A mission "requires Strength" when its requirement text names the skill, either side of an "or"
  // (`requiresSkill`); a headquarters has no requirements. The pick refuses two cards of one species, each card's whole
  // species value, as Respect in Diversity's unstop.
  whenPlayed(
    'When you play this personnel, if you command four missions that require Strength, you may download up to three [Dom] personnel of different species.',
    {
      steps: [
        {
          ...download(3, 'up to three [Dom] personnel of different species', [{ types: ['personnel'], affiliations: ['dominion'] }]),
          pick: { differentSpecies: true },
        },
        shuffle(),
      ],
      condition: tableCondition(
        commands({ of: 'missions', where: (m) => requiresSkill(m, 'Strength') }, 'missions that require Strength', { min: 4 }),
      ),
      text: 'You may download up to three [Dom] personnel of different species.',
    },
  ),
]);
