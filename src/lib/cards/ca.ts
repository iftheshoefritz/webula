// The card definitions of CA, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, completedCount, others, rowAt, when, inRegion, movesBetween, subtractWhen } from '../modifiers/builders';
import { counted, type AmountContext } from '../modifiers/model';
import { hasWord, isPersonnel } from '../modifiers/words';
import { missionAbility, scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, selfGain, ABOUT_TO_MOVE } from './modifierAbilities';
import { killedAtEndOfTurn } from '../triggers/titles/delayed';
import { ONCE_EACH_TURN } from '../useLimit';
import { PERSONNEL_PLUS, usedInAttempt } from './actionAbilities';
import { discardACard, otherSpeciesHere, playDownload } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { costAction } from './costAbilities';
import { minusPerEvent } from '../costModels/titles/commanded';
import { withRows } from '../costModels/rows';
import { printedHeadquartersRule } from './placeAbilities';

// The non-Bajorans present with Tahna Los.
const nonBajorans = (c: AmountContext) => others(c, (p) => !hasWord(p.row?.species, 'bajoran'));

export const CA: CardDefinition[] = [
  defineCard('Xhosa', [
    modifier(
      'When this ship is about to move between a {Region: Badlands} mission and a non-Region: Badlands mission, subtract 1 from the Range required.',
      ABOUT_TO_MOVE,
      rowAt('moveShip', 'move', subtractWhen((m) => movesBetween(m, (c) => inRegion(c, 'badlands'), (c) => !inRegion(c, 'badlands')), 1))
    ),
  ]),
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
  defineCard("Ikat'ika Honorable Warrior", [
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may make him attributes +2 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
      label: 'Attributes +2',
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }, { kind: 'killAtEndOfTurn' }],
    }),
    killedAtEndOfTurn(0),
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
  defineCard('Kira Nerys Reformed Collaborator', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
  ]),
  defineCard('Odo Wayward Link', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
  ]),
  defineCard('Quark Resistance Informant', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
  ]),
  defineCard('Rom Undercover Spy', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
    // The card data misspells Engineer "Enginner": the clause quotes it as printed, and the row reads Engineer.
    selfGain(
      'While this personnel is present with your Dissident, he gains Astrometrics, Enginner, and Programming.',
      { span: 'attemptingMission', skills: ['Astrometrics', 'Engineer', 'Programming'], partner: { anyOf: [{ traits: ['dissident'] }], count: 1 } }
    ),
  ]),
  defineCard('Tora Ziyal Beloved Daughter', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
  ]),
  defineCard('Mavek Science Officer', [
    // "When you play this personnel, if your non-Cardassian is at this mission, you may download an equipment."
    whenPlayed(
      'When you play this personnel, if your non-Cardassian is at this mission, you may download an equipment.',
      {
        ...playDownload('an equipment', { types: ['equipment'] }),
        condition: otherSpeciesHere('cardassian', 'Cardassian'),
      }
    ),
  ]),
  defineCard('Founder Leader Forbidding Judge', [
    whenPlayed(
      'When you play this personnel, you may download a Changeling.',
      playDownload('a Changeling', { species: ['changeling'] })
    ),
  ]),
  defineCard('Jorem', [
    costAction(
      'When you play this personnel, for each Assault event you command, he is cost -1.',
      withRows({ title: 'Jorem', family: 'ownCost' }, minusPerEvent('assault', 'Assault'))
    ),
  ]),
  defineCard('Mullen', [
    costAction(
      'When you play this personnel, for each Maneuver event you command, he is cost -1.',
      withRows({ title: 'Mullen', family: 'ownCost' }, minusPerEvent('maneuver', 'Maneuver'))
    ),
  ]),
  defineCard('Nerot', [
    costAction(
      'When you play this personnel, for each Punishment event you command, he is cost -1.',
      withRows({ title: 'Nerot', family: 'ownCost' }, minusPerEvent('punishment', 'Punishment'))
    ),
  ]),
  defineCard("Founders' Homeworld Home of the Great Link", [
    printedHeadquartersRule('You may play [Dom] cards, [NA] cards, and equipment at this mission.'),
  ]),
  defineCard('Mouth of the Wormhole Terok Nor', [
    printedHeadquartersRule('You may play [TN] cards, [NA] cards, and equipment at this mission.'),
  ]),
  defineCard('Unicomplex Root of the Hive Mind', [
    printedHeadquartersRule('You may play [Bor] cards and equipment at this mission.'),
  ]),
  defineCard('Seven of Nine Representative of the Hive', [
    selfGain(
      'While this personnel is facing a dilemma, she is Strength +2 and gains Security.',
      { span: 'facingDilemma', attrs: { strength: 2 }, skills: ['Security'] }
    ),
  ]),
  defineCard('Weyoun Instrument of the Founders', [
    selfGain(
      'While this personnel is present with a Founder, he is attributes +2 and gains Security.',
      { span: 'attemptingMission', attrs: { integrity: 2, cunning: 2, strength: 2 }, skills: ['Security'], partner: { anyOf: [{ traits: ['founder'] }], count: 1 } }
    ),
  ]),
];
