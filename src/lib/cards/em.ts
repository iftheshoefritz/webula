// The card definitions of EM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { downloadTakes, score, unstop } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { rowAt, shipAttributes } from '../modifiers/builders';
import { crewPersonnel } from '../modifiers/words';
import { ONCE_EACH_TURN } from '../useLimit';
import { preventRevealed } from '../triggers/titles/aboutTo';
import { firstRevealedHere } from '../triggers/titles/reveal';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';
import { commandsA, playDownload, tableCondition, threeFerengi, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { missions, personnel } from '../tableView';

const ORDER = 'Lose 5 points to unstop up to two stopped Bajoran Resistance personnel present. You may do this only once each turn.';

// Surprise Audit (#2600): "a [Fer] personnel".
const FER_PERSONNEL = [{ types: ['personnel'], affiliations: ['ferengi'] }];

export const EM: CardDefinition[] = [
  defineCard("Te'nari Resistance Flagship", [
    // The keyword "Bajoran Resistance".
    modifier(
      'While you command three Bajoran Resistance personnel aboard this ship, it is attributes +2.',
      WHILE,
      rowAt(
        'self',
        'self',
        shipAttributes(({ source }) =>
          crewPersonnel(source).filter((p) =>
            String(p.row?.keywords ?? '')
              .toLowerCase()
              .includes('bajoran resistance'),
          ).length >= 3
            ? 2
            : 0,
        ),
      ),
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
          cost: [{ kind: 'score', points: -5 }],
          limit: ONCE_EACH_TURN,
          steps: [
            unstop(2, 'stopped Bajoran Resistance personnel present', [{ types: ['personnel'], keywords: ['bajoran resistance'] }], {
              present: true,
            }),
          ],
        },
      },
    },
  ]),
  // A mandatory prevent of the whole dilemma (#2140): in a bot game, the Resolve of the first revealed dilemma of the
  // attempt here that costs 1 or more (printed) and requires no skill has no effect and puts it beneath the mission,
  // once each turn. The offer chip's Skip lets it resolve as usual.
  defineCard('Sigma Iotia II Assess Contamination', [
    preventRevealed(
      'The first dilemma your personnel face here each turn that has a cost of 1 or more and does not require a skill is prevented and overcome.',
      'mission',
      firstRevealedHere(1),
      { limit: ONCE_EACH_TURN },
    ),
  ]),
  defineCard('DaiMon Solok Cargo Runner', [
    // "When you play this personnel, if you command three [Fer] personnel, score 5 points."
    whenPlayed('When you play this personnel, if you command three [Fer] personnel, score 5 points.', {
      steps: [score(5)],
      condition: tableCondition(threeFerengi),
      text: 'Score 5 points.',
    }),
  ]),
  defineCard('Opaka Collaborator', [
    // "When you play this personnel, if you command {Bajor} and no other headquarters mission, you may score 5 points."
    whenPlayed('When you play this personnel, if you command {Bajor} and no other headquarters mission, you may score 5 points.', {
      steps: [score(5)],
      condition: {
        kind: 'table',
        holds: (r) => missions(r, { headquarters: true }).length === 1 && missions(r, { headquarters: true, titled: 'Bajor' }).length === 1,
        text: () => 'you command Bajor and no other headquarters mission',
      },
      text: 'You may score 5 points.',
    }),
  ]),
  defineCard('Eris Harbinger of the Dominion', [
    // "When you play this personnel, if you command a Founder and a Vorta, you may score 5 points."
    whenPlayed('When you play this personnel, if you command a Founder and a Vorta, you may score 5 points.', {
      steps: [score(5)],
      condition: {
        kind: 'table',
        holds: (r) => commandsA('founder').holds(r) && commandsA('vorta').holds(r),
        text: () => 'you command a Founder and a Vorta',
      },
      text: 'You may score 5 points.',
    }),
  ]),
  defineCard('Richard Galen Legendary Archaeologist', [
    whenPlayed('When you play this personnel, you may download an Artifact.', playDownload('an Artifact', { keywords: ['artifact'] })),
  ]),
  defineCard('Halb Daier Resistance Contact', [
    whenPlayed(
      'When you play this personnel, you may download {No Love For the Spoon Heads}.',
      playDownload('No Love For the Spoon Heads', titled('No Love For the Spoon Heads')),
    ),
  ]),
  defineCard('Surprise Audit', [
    // An interrupt of the hand (#2600), a "When … facing a dilemma" response, once per dilemma by the rule (Glossary ›
    // actions › Response actions, p. 15), at the moments of the facing of a space mission's dilemma: the personnel
    // facing it are the attempting ship's crew. The cost loses 5 points (Play and Draw Cards › Paying Costs, p. 8), as
    // every trigger's lost points are paid. The place takes the player's own [Fer] personnel from beneath their
    // Ferenginar into the attempting group, the crew of that ship, so he or she is aboard it and "joins the mission
    // attempt"; the dilemma's later selections read him or her. Offered only while such a personnel is there.
    triggered(
      { when: 'dilemma.action' },
      triggerRow(
        'When your personnel aboard a ship is facing a dilemma, lose 5 points to take a [Fer] personnel from beneath your {Ferenginar} and place him or her aboard that ship. That personnel joins the mission attempt.',
        'hand',
        {
          kind: 'facingDilemma',
          where: (event, { view }) =>
            personnel(view, { unstopped: true, where: (p) => p.shipId !== undefined && event.personnel.some((c) => c.id === p.id) })
              .length > 0 &&
            view.missions.some(
              (m) =>
                m.cardTitle === 'ferenginar' && m.underMission.some((c) => !c.notOwned && downloadTakes({ test: FER_PERSONNEL }, c.row)),
            ),
        },
        [
          {
            kind: 'place',
            of: {
              kind: 'pickedFromSource',
              source: { kind: 'beneathMission', title: 'Ferenginar' },
              upTo: 1,
              test: FER_PERSONNEL,
              testText: 'a [Fer] personnel',
            },
            to: { kind: 'joinsAttempt' },
          },
        ],
        { may: true, useCost: [{ kind: 'score', points: -5 }] },
      ),
    ),
  ]),
];
