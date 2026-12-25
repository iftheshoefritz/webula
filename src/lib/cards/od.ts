// The card definitions of OD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { ATTEMPT_BEGINS, COMPLETED, missionAbility, standingCost, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, selfGain, immuneToDilemmas } from './modifierAbilities';
import { costFactsSource } from '../costModels/factsSource';
import { costRule } from './costAbilities';
import { differentAffiliations } from '../costModels/model';
import { firstDiplomacyPersonnel, isDiplomacyPersonnel, minusFor, missionRuleModel } from '../costModels/titles/missionRule';
import { commandsNone, personnel } from '../tableView';
import { titleMatches } from '../playPlaces/words';
import { hostRule } from './placeAbilities';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';

export const OD: CardDefinition[] = [
  defineCard('Think Tank Ship Ivory Tower', [
    // (#3075) "A mission": any of the player's, completed too, by its printed points; a headquarters mission has none.
    // The table is the player's alone, so an opponent's mission is not reached (#2242).
    {
      clause: 'While you do not command {Unicomplex}, you may play this ship at a mission worth 50 or more points.',
      is: 'continuous',
      opens: { while: commandsNone({ of: 'missions', titled: 'Unicomplex' }, { text: 'you do not command {Unicomplex}' }) },
      model: {
        concern: 'place',
        row: {
          places: (_card, table, add) => {
            if (table.slots.some((s) => titleMatches(s.mission, 'Unicomplex'))) return;
            table.slots.forEach((s, i) => {
              if (Number(s.mission?.points) >= 50) add.slot(i);
            });
          },
        },
      },
    },
    hostRule('You may play Think Tank personnel aboard this ship.', ALWAYS),
    modifier(
      'Each Think Tank personnel aboard this ship gains Telepathy.',
      ALWAYS,
      rowAt('shipRow', 'crew', { skills: { gain: ['Telepathy'], who: { keyword: 'think tank' } } }),
    ),
  ]),
  defineCard('Bassen Rift Interdict Genocidal Praetor', [
    missionAbility(
      'Bassen Rift',
      "When you complete this mission, each ship here is destroyed unless you place a personnel involved who costs 4 or more in their owner's discard pile.",
      COMPLETED,
      { trigger: 'onComplete', completion: { kind: 'discardOrDestroy', min: 4 } },
    ),
  ]),
  // "When ten or more of your [Bor] personnel attempt this mission" (attempting missions, 1.b): the unstopped attempting
  // personnel of the Borg affiliation, counted as the attempt begins. "You may draw": an offer of the attempt popup. The
  // dilemmas of the core are counted then too, and with none the draw is not offered.
  defineCard('Northwest Passage Resist Extradimensional Invasion', [
    missionAbility(
      'Northwest Passage',
      'When ten or more of your [Bor] personnel attempt this mission, you may draw a card for each dilemma in your core (limit 3).',
      ATTEMPT_BEGINS,
      {
        trigger: 'onAttemptStart',
        condition: { kind: 'attempting', query: { min: 10, affiliation: 'borg' } },
        change: {
          steps: [{ kind: 'draw', count: { kind: 'perSourceCard', source: { kind: 'core' }, test: [{ types: ['dilemma'] }], limit: 3 } }],
          offer: { key: 'northwest-passage', label: 'Draw a card for each dilemma in your core' },
        },
      },
    ),
  ]),
  defineCard('Parliament Attend Diplomatic Conference', [
    standingCost(
      'Parliament',
      'While there are three personnel of different affiliations on this planet, the first Diplomacy personnel played each turn is cost -2.',
      WHILE_COST,
    ),
    // "While there are three personnel of different affiliations on this planet, the first Diplomacy
    // personnel played each turn is cost -2." The personnel on the planet are the unstopped personnel of the
    // slot: its away team and the crews of its ship row.
    costRule(
      'While there are three personnel of different affiliations on this planet, the first Diplomacy personnel played each turn is cost -2.',
      missionRuleModel('Parliament Attend Diplomatic Conference', 'Parliament', (play, facts, slot) => {
        const here = personnel(costFactsSource(facts), { unstopped: true, at: slot });
        return differentAffiliations(here.map((p) => p.affiliation)) >= 3 &&
          isDiplomacyPersonnel(play) &&
          firstDiplomacyPersonnel.holds(costFactsSource(facts))
          ? minusFor(play, 2, `${firstDiplomacyPersonnel.text(costFactsSource(facts))}, 3 affiliations at Parliament`)
          : null;
      }),
      WHILE_COST,
    ),
  ]),
  defineCard('Bevvox Ancient Intellect', [
    selfGain('While this personnel is attempting a mission worth 50 or more points, he is Cunning +1 and gains 2 Anthropology.', {
      span: 'attemptingMission',
      attrs: { cunning: 1 },
      skills: ['Anthropology', 'Anthropology'],
      mission: { minPoints: 50 },
    }),
  ]),
  defineCard('Kurros Brilliant Tactician', [
    selfGain('While this personnel is attempting a mission worth 50 or more points, he is Cunning +1 and gains 2 Leadership.', {
      span: 'attemptingMission',
      attrs: { cunning: 1 },
      skills: ['Leadership', 'Leadership'],
      mission: { minPoints: 50 },
    }),
  ]),
  defineCard('Sullin Gifted Researcher', [
    selfGain('While this personnel is attempting a mission worth 50 or more points, she is Cunning +1 and gains 2 Transporters.', {
      span: 'attemptingMission',
      attrs: { cunning: 1 },
      skills: ['Transporters', 'Transporters'],
      mission: { minPoints: 50 },
    }),
  ]),
  defineCard('Fennim Incisive Physician', [
    // (#2950, 7b-2 of #2791) "When this personnel attempts a mission" is step 1.b of Glossary › attempting missions (p. 16),
    // the `attemptStarted` event with him among its personnel, at a mission worth 50 or more points. The use names a
    // personnel present, himself too (`presentSubject`), whom the attempt leaves out of every random selection to its
    // end: "When a card is to be chosen by random selection, shuffle together all eligible cards" (Glossary › selections,
    // p. 19), and an excluded personnel is no eligible card. The bot's play of each dilemma of the attempt reads it.
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        'When this personnel attempts a mission worth 50 or more points, you may exclude a personnel present from random selections until the end of the mission attempt.',
        'table',
        {
          kind: 'attemptStarted',
          mission: { where: (m) => m.points >= 50 },
          where: (event, { source }) => !!source && event.personnel.includes(source.id),
        },
        [{ kind: 'forbid', verb: 'randomSelection', of: { kind: 'presentSubject' }, until: 'attempt' }],
        { may: true },
      ),
    ),
  ]),
  defineCard('The Artificial Intelligence Soul of an Artist', [
    // (#2824) "Cannot be stopped", by anything: while he faces a dilemma the bot stops him only by a dilemma, and a cost of the
    // player that stops a personnel facing one reads it too (`stoppableFacingDilemma`).
    immuneToDilemmas('While this personnel is facing a non-Consume dilemma at a mission worth 50 or more points, he cannot be stopped.', {
      stop: true,
      when: { notConsume: true, mission: { minPoints: 50 } },
    }),
  ]),
];
