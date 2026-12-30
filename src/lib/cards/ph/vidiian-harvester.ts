import { strengthInCombat } from '../../modifiers/builders';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Vidiian Harvester', [
  // (#2978) An equipment's ability (#2788, source `group`), as Vulcan Tricorder's: offered from the Harvester in the
  // attempting away team or crew, one offer per [Vid] personnel there, "personnel present" (Other Important Rules ›
  // Present, p. 13). The discard is the cost, a non-personnel card as Reconfigure spells it. "A skill on your captive"
  // is one skill of a personnel of the brig, read on its printed card (`captive`, Other Important Rules › Brig and
  // Captives, p. 13); with no captive, only Exobiology and Transporters are offered.
  // (#3066) The [Vid] personnel of its group that a combat in progress involves.
  modifier(
    'While in combat, each of your [Vid] personnel present is Strength +1.',
    WHILE,
    strengthInCombat((p) => hasAffiliation(p, 'vidiian')),
  ),
  usedInAttempt({
    text: 'While facing a dilemma, you may discard a non-personnel card from hand to give one of your [Vid] personnel present Exobiology, Transporters, or a skill on your captive until the end of that dilemma.',
    label: 'Gain Exobiology, Transporters or a skill of your captive',
    window: 'facingDilemma',
    source: 'group',
    who: [{ types: ['personnel'], affiliations: ['vidiian'] }],
    cost: [
      {
        kind: 'discard',
        of: { kind: 'fromHand', count: 1, test: [{ types: ['ship', 'equipment', 'event', 'interrupt'] }], text: 'a non-personnel card' },
      },
    ],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'oneOf',
          of: [
            { kind: 'namedSkill', skill: 'Exobiology' },
            { kind: 'namedSkill', skill: 'Transporters' },
            { kind: 'copy', from: [{ of: { kind: 'captive', text: 'your captive' }, take: { one: 'skill' } }] },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
