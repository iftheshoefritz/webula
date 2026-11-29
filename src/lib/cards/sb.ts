// The card definitions of SB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, others, rowAt, when } from '../modifiers/builders';
import { hasAffiliation, isPersonnel } from '../modifiers/words';
import { missionAbility, REVEALED } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, modifier, mustCommand, WHILE } from './modifierAbilities';

export const SB: CardDefinition[] = [
  defineCard('Benjamin Sisko Enlightened Supervisor', [
    // Sisko, [Fed], is +1 himself.
    modifier(
      'While this personnel is present with your [Baj] personnel, each of your [Fed] personnel present is attributes +1.',
      WHILE,
      rowAt(
        'group',
        'group',
        attributes(when((c) => isPersonnel(c.target) && hasAffiliation(c.target, 'federation') && others(c, (p) => hasAffiliation(p, 'bajoran')) > 0, 1))
      )
    ),
  ]),
  defineCard('Expedient Opportunity', [
    modifier(
      'Plays in your core. When a ship is about to move between missions in different quadrants, do not add 2 to the span total of those missions.',
      ABOUT_TO_MOVE,
      rowAt('core', 'move', { quadrantWaiver: () => true })
    ),
  ]),
  defineCard('Spiteful Strategy', [mustCommand('event', 3, '[Dom]')]),
  defineCard('Hyperspanner', [
    modifier(
      'While at a [GQ] planet mission, each of your Engineer personnel present gain Anthropology and Geology.',
      WHILE,
      rowAt('group', 'group', {
        skills: { gain: ['Anthropology', 'Geology'], who: { skill: 'engineer' }, where: (c) => c.slot?.quadrant === 'g' && c.slot.type === 'p' },
      })
    ),
  ]),
  defineCard('Stakoron II Mine Miszinite', [
    missionAbility('Stakoron II', 'When a dual dilemma is revealed here, it is cost +1.', REVEALED, { trigger: 'onDilemmaReveal', reveal: { kind: 'cost', change: 1, dilemma: { kind: 'dual' } } }, 'costModifier'),
  ]),
  defineCard('Stakoron Strait Patrol Shipping Lane', [
    missionAbility('Stakoron Strait', 'When a dual dilemma is revealed here, it is cost +1.', REVEALED, { trigger: 'onDilemmaReveal', reveal: { kind: 'cost', change: 1, dilemma: { kind: 'dual' } } }, 'costModifier'),
  ]),
];
