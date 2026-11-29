// The card definitions of EM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { score, unstop } from '../effectSteps';
import { rowAt, shipAttributes } from '../modifiers/builders';
import { crewPersonnel } from '../modifiers/words';
import { ONCE_EACH_TURN } from '../useLimit';
import { missionAbility, REVEALED } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';
import { commandsA, playDownload, tableCondition, threeFerengi, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { missions } from '../tableView';

const ORDER = 'Lose 5 points to unstop up to two stopped Bajoran Resistance personnel present. You may do this only once each turn.';

export const EM: CardDefinition[] = [
  defineCard("Te'nari Resistance Flagship", [
    // The keyword "Bajoran Resistance".
    modifier(
      'While you command three Bajoran Resistance personnel aboard this ship, it is attributes +2.',
      WHILE,
      rowAt(
        'self',
        'self',
        shipAttributes(({ source }) => (crewPersonnel(source).filter((p) => String(p.row?.keywords ?? '').toLowerCase().includes('bajoran resistance')).length >= 3 ? 2 : 0))
      )
    ),
  ]),
  // "Order - Lose 5 points to unstop up to two stopped Bajoran Resistance personnel present. You may do this only once
  // each turn." (#2020) Present: in his away team or crew. He is never one: only an unstopped card uses an order.
  defineCard('Furel Resistance Scout', [
    {
      clause: `Order - ${ORDER}`,
      is: 'action',
      opens: { order: true },
      limit: ONCE_EACH_TURN,
      model: {
        concern: 'order',
        row: {
          text: ORDER,
          cost: { kind: 'losePoints', count: 5 },
          limit: ONCE_EACH_TURN,
          steps: [unstop(2, 'stopped Bajoran Resistance personnel present', [{ types: ['personnel'], keywords: ['bajoran resistance'] }], { present: true })],
        },
      },
    },
  ]),
  defineCard('Sigma Iotia II Assess Contamination', [
    missionAbility(
      'Sigma Iotia II',
      'The first dilemma your personnel face here each turn that has a cost of 1 or more and does not require a skill is prevented and overcome.',
      REVEALED,
      { trigger: 'onDilemmaReveal', reveal: { kind: 'prevent', minCost: 1, requiresNoSkill: true, limit: ONCE_EACH_TURN } },
      'prevent'
    ),
  ]),
  defineCard('DaiMon Solok Cargo Runner', [
    // "When you play this personnel, if you command three [Fer] personnel, score 5 points."
    whenPlayed(
      'When you play this personnel, if you command three [Fer] personnel, score 5 points.',
      {
        steps: [score(5)],
        condition: tableCondition(threeFerengi),
        text: 'Score 5 points.',
      }
    ),
  ]),
  defineCard('Opaka Collaborator', [
    // "When you play this personnel, if you command {Bajor} and no other headquarters mission, you may score 5 points."
    whenPlayed(
      'When you play this personnel, if you command {Bajor} and no other headquarters mission, you may score 5 points.',
      {
        steps: [score(5)],
        condition: {
          kind: 'table',
          holds: (r) => missions(r, { headquarters: true }).length === 1 && missions(r, { headquarters: true, titled: 'Bajor' }).length === 1,
          text: () => 'you command Bajor and no other headquarters mission',
        },
        text: 'You may score 5 points.',
      }
    ),
  ]),
  defineCard('Eris Harbinger of the Dominion', [
    // "When you play this personnel, if you command a Founder and a Vorta, you may score 5 points."
    whenPlayed(
      'When you play this personnel, if you command a Founder and a Vorta, you may score 5 points.',
      {
        steps: [score(5)],
        condition: {
          kind: 'table',
          holds: (r) => commandsA('founder').holds(r) && commandsA('vorta').holds(r),
          text: () => 'you command a Founder and a Vorta',
        },
        text: 'You may score 5 points.',
      }
    ),
  ]),
  defineCard('Richard Galen Legendary Archaeologist', [
    whenPlayed(
      'When you play this personnel, you may download an Artifact.',
      playDownload('an Artifact', { keywords: ['artifact'] })
    ),
  ]),
  defineCard('Halb Daier Resistance Contact', [
    whenPlayed(
      'When you play this personnel, you may download {No Love For the Spoon Heads}.',
      playDownload('No Love For the Spoon Heads', titled('No Love For the Spoon Heads'))
    ),
  ]),
];
