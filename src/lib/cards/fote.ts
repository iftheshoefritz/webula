// The card definitions of FotE, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, when } from '../modifiers/builders';
import { COST_RELATED, standingCost } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, mustCommand, WHILE } from './modifierAbilities';
import { downloadSteps, playDownload, titled } from '../playModels/rows';
import { resolvedAs, whenPlayed } from './effectAbilities';
import { bottomFromHand, draw } from '../effectSteps';
import { costAction } from './costAbilities';
import { minusFor, missionRuleModel } from '../costModels/titles/missionRule';
import { noOtherHeadquartersRule, printedHeadquartersRule } from './placeAbilities';
import { triggered } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { PERSONNEL_PLUS, usedInAttempt } from './actionAbilities';

export const FotE: CardDefinition[] = [
  defineCard('Lwaxana Troi Psychic Tutor', [
    whenPlayed(
      'When you play this personnel, you may download up to two cards. Those cards must be {Common Ground}, {Disadvantage Into Advantage}, or {New Life}.',
      {
        steps: downloadSteps(2, 'Common Ground, Disadvantage Into Advantage, or New Life', [
          titled('Common Ground', 'Disadvantage Into Advantage', 'New Life'),
        ]),
        text: 'You may download up to two cards: Common Ground, Disadvantage Into Advantage, or New Life.',
      },
    ),
  ]),
  defineCard('Martinez', [
    // In a solo game the player is each player: the score counter. The skills are not modelled here.
    modifier(
      'While each player has 40 or more points, this personnel is attributes +1 and gains Diplomacy and Security.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => view.score >= 40, 1))),
    ),
  ]),
  defineCard('Garvey', [
    // In a solo game the player is each player, as Martinez reads it. The skills are not modelled here.
    modifier(
      'While each player has four or more cards in hand, this personnel is attributes +1 and gains Intelligence and Officer.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => view.hand.length >= 4, 1))),
    ),
  ]),
  defineCard('New Life', [
    mustCommand('event', 3, '[TNG]'),
    // (#2560) "When a player attempts a mission with six or more personnel, he or she draws a card. Then, you draw a
    // card." Step 1.b of the attempt (Glossary › attempting missions, p. 16: "your personnel begin a mission attempt"),
    // `attemptStarted`, with six or more unstopped personnel attempting at that moment; one who joins later does not
    // count (#2475). The bot never attempts a mission, so the attempt is the player's, who draws both cards.
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        'When a player attempts a mission with six or more personnel, he or she draws a card. Then, you draw a card.',
        'core',
        { kind: 'attemptStarted', where: (event) => event.personnel.length >= 6 },
        [draw(1), draw(1)],
      ),
    ),
  ]),
  defineCard('Romulus Patient Stronghold', [
    printedHeadquartersRule('You may play [Rom] cards and equipment at this mission.'),
    noOtherHeadquartersRule('You cannot command another headquarters mission.'),
    standingCost('Romulus', "When you play a {D'deridex-class ship}, it is cost -1.", COST_RELATED),
    costAction(
      "When you play a {D'deridex-class ship}, it is cost -1.",
      missionRuleModel('Romulus Patient Stronghold', 'Romulus', (play) =>
        play.type === 'ship' && play.shipClass === "d'deridex class" ? minusFor(play, 1, "D'deridex-class ship") : null,
      ),
    ),
  ]),
  defineCard('Varel', [
    whenPlayed(
      'When you play this personnel, you may download {Escaping Detection}.',
      playDownload('Escaping Detection', titled('Escaping Detection')),
    ),
  ]),
  defineCard('Miracle Working', [
    // "Draw four cards, then place three cards from hand on the bottom of your deck. Destroy this event."
    resolvedAs(
      'To play this event, you must command a ship with four or more staffing icons. Draw four cards, then place three cards from hand on the bottom of your deck. Destroy this event.',
      [draw(4), bottomFromHand(3)],
      // Both steps on the prompt (#2463): the fixed draw as a bar with only a confirm, then the bottom in the hand arc.
      { prompt: 'inPlace' },
    ),
  ]),
  defineCard('Relative Dimensions', [
    // An interrupt of the hand (#2399), a "While" one. At a space mission the attempting group is the crew of the
    // attempting ship, "aboard your ship". The ship's Shields are read on the table at the use.
    usedInAttempt({
      text: "While your [SF] Engineer aboard your ship is facing a dilemma at a space mission, discard a card from hand to add that ship's Shields to his or her attributes until the end of the mission attempt.",
      label: "Add the ship's Shields",
      window: 'facingDilemma',
      source: 'hand',
      mission: { type: 's' },
      who: [{ affiliations: ['starfleet'], skills: ['engineer'] }],
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [
        { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(1), by: { shipAttribute: 'shields' }, until: 'attempt' },
      ],
    }),
  ]),
];
