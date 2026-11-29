// The card definitions of CA, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, completedCount, others, rowAt, when } from '../modifiers/builders';
import { counted, type AmountContext } from '../modifiers/model';
import { hasWord, isPersonnel } from '../modifiers/words';
import { missionAbility, scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier } from './modifierAbilities';

// The non-Bajorans present with Tahna Los.
const nonBajorans = (c: AmountContext) => others(c, (p) => !hasWord(p.row?.species, 'bajoran'));

export const CA: CardDefinition[] = [
  defineCard('Computation Drone', [
    modifier(
      'Each of your other Borg present is Cunning +1.',
      ALWAYS,
      rowAt('group', 'group', {
        cunning: when(({ source, target }) => target.id !== source.id && isPersonnel(target) && hasWord(target.row?.species, 'borg'), 1),
      })
    ),
  ]),
  defineCard('Tahna Los Voice of the Kohn-Ma', [
    // Bajoran is the species.
    modifier(
      'This personnel is Integrity -1 and Strength +1 for each non-Bajoran present (limit -3/+3).',
      ALWAYS,
      rowAt('self', 'self', {
        integrity: counted(nonBajorans, -1, -3),
        strength: counted(nonBajorans, 1, 3),
      })
    ),
  ]),
  defineCard('Norah Satie Starfleet Investigator', [
    modifier('For each mission you have completed, this personnel is attributes +1.', ALWAYS, rowAt('self', 'self', attributes(({ view }) => completedCount(view)))),
  ]),
  defineCard('Idran System Survey Star System', [
    scoreOnComplete(
      'Idran System',
      'When you complete this mission, if your personnel completing it have Acquisition, Diplomacy, or Treachery, score 5 points.',
      { kind: 'involvedSkills', anyOf: [{ skill: 'acquisition', count: 1 }, { skill: 'diplomacy', count: 1 }, { skill: 'treachery', count: 1 }] },
      5
    ),
  ]),
  defineCard('Gelyan Moon Harness Omega Particle', [
    missionAbility(
      'Gelyan Moon',
      'Your [Fed] personnel may attempt this mission, replacing its requirements during that attempt with Engineer, Medical, Officer, Physics, Science, Security, Transporters, and Cunning>48.',
      ALWAYS,
      {
        trigger: 'requirements',
        requirements: {
          kind: 'replace',
          icon: '[fed]',
          affiliation: 'federation',
          skills: 'Engineer, Medical, Officer, Physics, Science, Security, Transporters, and Cunning>48',
        },
      }
    ),
  ]),
];
