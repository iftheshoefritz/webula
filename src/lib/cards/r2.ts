// The card definitions of R2, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, shipAttributes } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { crewPersonnel, hasSkill, speciesOf } from '../modifiers/words';
import type { TableView } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand } from './modifierAbilities';
import { discardFromHand, discardTopByDownloadedCost, download, drawUpTo, examineReplace, score, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { scoreOnCompletion } from '../triggers/titles/completion';
import { downloadSteps, nonHeadquartersInAlpha, nonHeadquartersRequire } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';

// The personnel of the discard pile with the skill `skill`, a card removed from the game there too.
const discardedWith = ({ discard }: TableView, skill: string) => discard.filter((c) => c.type === 'personnel' && hasSkill(c, skill)).length;

export const R2: CardDefinition[] = [
  defineCard('Odo Curzon Odo', [
    modifier(
      'This personnel is Cunning +1 for each Diplomacy personnel in your discard pile (limit +4). This personnel is Strength +1 for each Security personnel in your discard pile (limit +4).',
      ALWAYS,
      rowAt('self', 'self', {
        cunning: counted(({ view }) => discardedWith(view, 'diplomacy'), 1, 4),
        strength: counted(({ view }) => discardedWith(view, 'security'), 1, 4),
      })
    ),
  ]),
  defineCard('Dominion Battleship', [
    // Each species once.
    modifier(
      "This ship is attributes +1 for each of these species you have aboard it: Changeling, Jem'Hadar, Vorta.",
      ALWAYS,
      rowAt(
        'self',
        'self',
        shipAttributes(({ source }) => ['changeling', "jem'hadar", 'vorta'].filter((species) => crewPersonnel(source).some((p) => speciesOf(p) === species)).length)
      )
    ),
  ]),
  defineCard('Quintessence', [
    mustCommand('event', 3, '[Bor]'),
    // "Plays in your core. … When you do this, discard cards from the top of your deck equal to the cost of that card."
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your turn, you may download a [Bor] personnel or [Bor] ship.',
        'core',
        { kind: 'turnStarted' },
        [
          download(1, 'a [Bor] personnel or [Bor] ship', [
            { types: ['personnel'], icons: ['[bor]'] },
            { types: ['ship'], icons: ['[bor]'] },
          ]),
          shuffle(),
          discardTopByDownloadedCost(),
        ],
        { may: true }
      )
    ),
  ]),
  defineCard('Disadvantage Into Advantage', [mustCommand('event', 3, '[TNG]')]),
  defineCard('Biogenic Weapon', [mustCommand('event', 2, '[Fed][Maq]')]),
  defineCard('Distant Exploration', [
    // "Plays on your headquarters mission."
    scoreOnCompletion(
      'When you complete a mission that has a different quadrant icon than this mission, score 5 points.',
      'missionCard',
      { where: (event, { sourceSlot }) => !!sourceSlot && event.quadrant !== sourceSlot.quadrant },
      5
    ),
  ]),
  defineCard('Annexation Drone', [
    // "When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, score 5 points."
    whenPlayed(
      'When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, score 5 points.',
      {
        steps: [score(5)],
        condition: nonHeadquartersInAlpha,
        text: 'Score 5 points.',
      }
    ),
  ]),
  defineCard('Enabran Tain "Retired" Spymaster', [
    // "When you play this personnel, if each of your non-headquarters missions requires Intelligence, you may
    // draw up to seven cards, then discard two cards from hand."
    whenPlayed(
      'When you play this personnel, if each of your non-headquarters missions requires Intelligence, you may draw up to seven cards, then discard two cards from hand.',
      {
        steps: [drawUpTo(7), discardFromHand(2)],
        condition: nonHeadquartersRequire('Intelligence'),
        text: 'You may draw up to seven cards, then discard two cards from hand.',
      }
    ),
  ]),
  defineCard('Requisitions Drone', [
    // "When you play this personnel, you may examine the top four cards of your deck and take one into hand. Place
    // the remaining cards on the bottom of your deck in any order."
    whenPlayed(
      'When you play this personnel, you may examine the top four cards of your deck and take one into hand. Place the remaining cards on the bottom of your deck in any order.',
      {
        steps: [{ kind: 'examine', count: 4, take: { kind: 'fixed', count: 1 }, mustTake: true, rest: 'bottomOrdered', may: true }],
        text: 'You may examine the top four cards of your deck and take one into hand. Place the remaining cards on the bottom of your deck in any order.',
      }
    ),
  ]),
  defineCard('Jean-Luc Picard Vintner', [
    // "When you play this personnel, if each of your non-headquarters missions requires Biology, you may download up
    // to three [TNG] personnel."
    whenPlayed(
      'When you play this personnel, if each of your non-headquarters missions requires Biology, you may download up to three [TNG] personnel.',
      {
        steps: downloadSteps(3, 'up to three [TNG] personnel', [{ types: ['personnel'], icons: ['[tng]'] }]),
        condition: nonHeadquartersRequire('Biology'),
        text: 'You may download up to three [TNG] personnel.',
      }
    ),
  ]),
  defineCard('Gelnon Aloof Tactician', [
    // "When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, you may download a
    // Jem'Hadar and place it aboard your [Dom] ship."
    whenPlayed(
      "When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, you may download a Jem'Hadar and place it aboard your [Dom] ship.",
      {
        steps: [{ kind: 'download', of: { kind: 'test', test: [{ species: ["jem'hadar"] }], testText: "a Jem'Hadar" }, upTo: 1, to: { kind: 'aboardShip', affiliation: 'dominion', text: 'your [Dom] ship' }, may: true }, shuffle()],
        condition: nonHeadquartersInAlpha,
        text: "You may download a Jem'Hadar and place it aboard your [Dom] ship.",
      }
    ),
  ]),
  defineCard('Foresight', [
    // "Order - Stop your [Bor] personnel to examine the top card of your deck, then place it on the top or bottom of
    // your deck." (#2017) The text names no place, so any unstopped [Bor] personnel of the player pays it.
    ordered({
      text: 'Stop your [Bor] personnel to examine the top card of your deck, then place it on the top or bottom of your deck.',
      cost: { kind: 'stopPersonnel', test: [{ types: ['personnel'], affiliations: ['borg'] }], text: 'one of your [Bor] personnel' },
      steps: [examineReplace(1, 'topOrBottom')],
    }),
  ]),
];
