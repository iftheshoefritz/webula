// The card definitions of WNOHGB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { chooseAffiliation, fromDiscardToHand } from '../effectSteps';
import { tableCondition } from '../playModels/rows';
import { allCountersSpent } from '../tableView';
import { killedAtEndOfTurn } from '../triggers/titles/delayed';
import { ONCE_EACH_ATTEMPT, ONCE_EACH_TURN } from '../useLimit';
import { PERSONNEL_PLUS, usedInAttempt } from './actionAbilities';
import { ordered, whenPlayed } from './effectAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, selfGain, WHILE } from './modifierAbilities';
import { rowAt } from '../modifiers/builders';

export const WNOHGB: CardDefinition[] = [
  defineCard('Worf Honorable Explorer', [
    usedInAttempt({
      text: 'While this personnel is attempting a [GQ] mission, you may make him attributes +2 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
      label: 'Attributes +2',
      mission: { quadrant: 'g' },
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }, { kind: 'killAtEndOfTurn' }],
    }),
    {
      ...killedAtEndOfTurn(0),
      rank: 20,
    },
  ]),
  // Mitena Haro (#2025): "If you command three personnel of the same affiliation" is shown, not enforced, as every
  // order's condition; the pick offers only the affiliations that meet it (`chooseAffiliationOptions`). Her new
  // affiliation replaces the printed one and lasts until the order is executed again or she leaves play.
  defineCard('Mitena Haro Planted Observer', [
    ordered({
      text: 'If you command three personnel of the same affiliation, this personnel becomes that affiliation. This effect lasts until this order is executed again.',
      cost: [],
      steps: [chooseAffiliation(3)],
    }),
  ]),
  defineCard('Latara', [
    selfGain('While this personnel is attempting a [GQ] mission, she gains Honor and Security.', {
      span: 'attemptingMission',
      skills: ['Honor', 'Security'],
      mission: { quadrant: 'g' },
    }),
  ]),
  defineCard('Weyoun Faithful Servant', [
    selfGain('While this personnel is present with {Odo}, he is attributes +2 and gains Honor.', {
      span: 'attemptingMission',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      skills: ['Honor'],
      partner: { anyOf: [{ title: 'odo' }], count: 1 },
    }),
  ]),
  defineCard('The Doctor Shmullus', [
    selfGain('While you do not command a completed mission, this personnel gains Medical and Programming.', {
      span: 'attemptingMission',
      skills: ['Medical', 'Programming'],
      table: { count: 'completedMissions', max: 0 },
    }),
  ]),
  defineCard('Nanu Ari', [
    // (#2874) The counters left are read after this personnel's own cost, which the play already charged: "when you play"
    // comes after the cost is paid. The personnel may be any of the discard pile.
    whenPlayed(
      'When you play this personnel, if you have spent all your counters this turn, you may take a personnel from your discard pile into your hand.',
      {
        steps: [{ ...fromDiscardToHand(1, 'personnel', [{ types: ['personnel'] }]), may: true }],
        condition: tableCondition(allCountersSpent()),
        text: 'You may take a personnel from your discard pile into your hand.',
      },
    ),
  ]),
  defineCard('Vulcan Mindmeld', [
    // (#2563) An event of the core, a "While" one. The cost places any card from hand on this event; the gain is
    // Telepathy, a named skill with no pick, and one skill of each personnel on this event, the player's pick per
    // personnel, read once the cost is paid, so a personnel the cost placed counts. With no personnel on it the use still
    // gains Telepathy. Both last until the end of that mission attempt, and the use is once each mission attempt.
    // "{Spock}" is the persona, by title.
    usedInAttempt({
      text: 'While your Vulcan (or {Spock}) is facing a dilemma, you may place a card from hand on this event to make him or her gain Telepathy and a skill from each personnel on this event until the end of that mission attempt. You may do this only once each mission attempt.',
      label: 'Gain Telepathy and a skill from each personnel on it',
      window: 'facingDilemma',
      source: 'core',
      who: [{ species: ['vulcan'] }, { titles: ['spock'] }],
      limit: ONCE_EACH_ATTEMPT,
      cost: [{ kind: 'place', of: { kind: 'fromHand', count: 1, text: 'a card from hand' }, to: { kind: 'onThis' } }],
      steps: [
        { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'namedSkill', skill: 'Telepathy' }, until: 'attempt' },
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: { kind: 'copy', from: [{ of: { kind: 'onThisCard', text: 'each personnel on this event' }, take: { each: 'skill' } }] },
          until: 'attempt',
        },
      ],
    }),
  ]),
  defineCard('Long-Distance Assistance', [
    // An interrupt of the hand (#2598). The source is an unstopped personnel of an away team or crew at one of the
    // player's headquarters missions whose quadrant is not the attempted mission's (`commanded` `on` a headquarters in
    // another quadrant), its
    // skills as the table reads them, until the end of this mission attempt.
    usedInAttempt({
      text: 'When your personnel is facing a dilemma, he or she gains all skills on one of your personnel on a [HQ] mission in a different quadrant until the end of this mission attempt.',
      label: 'Gain skills',
      window: 'facingDilemma',
      source: 'hand',
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              {
                of: {
                  kind: 'commanded',
                  on: 'headquartersInOtherQuadrant',
                  test: [{ types: ['personnel'] }],
                  text: 'one of your personnel on a [HQ] mission in a different quadrant',
                },
                take: { all: ['skills'] },
              },
            ],
          },
          until: 'attempt',
        },
      ],
    }),
  ]),
  defineCard("Miles O'Brien Friendly Repairman", [
    // A counted gain (#2965): "If your unstopped personnel is present with your equipment, he or she is "equipped with"
    // that equipment." (Glossary › equipped with, p. 17): the equipment of his attempting group.
    selfGain('While this personnel is attempting a [GQ] mission, he is Cunning +1 for each equipment he is equipped with (limit +3).', {
      span: 'attemptingMission',
      attrs: { cunning: 1 },
      mission: { quadrant: 'g' },
      per: { count: 'equipment' },
      limit: 3,
    }),
  ]),
  defineCard('Jadzia Dax Exhilarated Explorer', [
    // (#2983, 11b-1 of #2789) A "While … facing a dilemma" action (Glossary › attempting missions, 3.h, p. 17), only at
    // a mission in the Gamma Quadrant, as Worf Honorable Explorer's. The cost discards a card of the player's pick. The
    // skill is one the faced dilemma's requirements name, and it lasts "until the end of this mission attempt".
    usedInAttempt({
      text: 'While this personnel is facing a dilemma at a [GQ] mission, you may discard a card from hand to make her gain a skill required by that dilemma until the end of this mission attempt. You may do this only once each turn.',
      label: 'Gain a skill the dilemma requires',
      window: 'facingDilemma',
      mission: { quadrant: 'g' },
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [{ kind: 'gain', target: 'self', of: { kind: 'skillRequiredByFacedDilemma' }, until: 'attempt' }],
    }),
  ]),
  defineCard('Soto (Klingon)', [
    selfGain('While you command an Assault or Maneuver event, this personnel gains Geology and Treachery.', {
      span: 'attemptingMission',
      skills: ['Geology', 'Treachery'],
      table: { count: 'coreEvents', anyOf: [{ traits: ['assault'] }, { traits: ['maneuver'] }], min: 1 },
    }),
  ]),
  defineCard('Orum Awoken From the Nightmare', [
    // (#2838) "Interlink: <skill>" is a keyword of the card data ("Drone. Interlink: Geology."), so this is a keyword he
    // gains, which a count of Interlink personnel reads. The table does not model the use of an Interlink skill.
    modifier(
      'While you do not command a [Bor] non-Dissident personnel, this personnel gains Interlink: Telepathy.',
      WHILE,
      rowAt('self', 'self', {
        keywords: {
          who: {},
          gain: ['interlink: telepathy'],
          table: { count: 'commanded', anyOf: [{ affiliation: 'borg', notTraits: ['dissident'] }], max: 0 },
        },
      }),
    ),
  ]),
];
