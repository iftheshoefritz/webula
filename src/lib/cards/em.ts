// The card definitions of EM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { score, unstop } from '../effectSteps';
import { rowAt, shipAttributes } from '../modifiers/builders';
import { crewPersonnel } from '../modifiers/words';
import { ONCE_EACH_TURN } from '../useLimit';
import { preventRevealed } from '../triggers/titles/aboutTo';
import { firstRevealedHere } from '../triggers/titles/reveal';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';
import { commandsA, playDownload, tableCondition, threeFerengi, titled } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { missions } from '../tableView';

const ORDER = 'Lose 5 points to unstop up to two stopped Bajoran Resistance personnel present. You may do this only once each turn.';

export const EM: CardDefinition[] = [
  defineCard('Quinn', [
    // (#2638) "Order - Lose 5 points to make each player choose two events in play. All other events are destroyed." An
    // interrupt's order, used from the hand (Rulebook v4, 2. Execute Orders, p. 10). "Lose 5 points to …" is the cost:
    // "If the cost to play a card or perform an action requires the player to lose points and that player does not have
    // any points, that card cannot be played or that action cannot be taken." (Glossary › lose points, p. 17), so the
    // order is offered only while the score is above 0. The player keeps the two events picked, in the core or placed on
    // a mission card (`eventsInPlay`), and the rest are destroyed; with two or fewer every one is kept, as Desperate
    // Sacrifice's. At the solo table every event in play is the player's; the opponent's choice is not modelled (#2443).
    ordered({
      text: 'Lose 5 points to make each player choose two events in play. All other events are destroyed.',
      cost: [{ kind: 'score', points: -5 }],
      steps: [{ kind: 'destroy', of: { kind: 'eventsInPlay', keep: 2 } }],
    }),
  ]),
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
];
