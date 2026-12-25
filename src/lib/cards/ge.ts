// The card definitions of Ge, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, shipAttributes, movesBetween, subtractWhen } from '../modifiers/builders';
import { hasAffiliation, hasWord, isPersonnel, rowIsNamed } from '../modifiers/words';
import {
  allConditions,
  distinctTitleCount,
  keywordCards,
  playedThisTurn,
  thisMissionComplete,
  thisMissionShowsFront,
  type TableView,
} from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE, selfGain, ABOUT_TO_MOVE } from './modifierAbilities';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { ordered } from './effectAbilities';
import {
  chooseOne,
  discardAwayTeamHere,
  draw,
  flipThisMission,
  fromDiscardToHand,
  preventAndOvercomeUnrevealed,
  topOnThis,
} from '../effectSteps';

// The cards the player commands with the keyword `word`, by distinct title (#1683, `keywordCards`).
const titlesWith = (view: TableView, keyword: string): number => distinctTitleCount(keywordCards(view, { keyword }));

export const Ge: CardDefinition[] = [
  // "At the end of your turn" (#2190), mandatory: with two [Maq] personnel played this turn (the log's plays), the top two
  // cards of the draw deck onto the event. Not modelled: "You may play cards from this event as though there were in
  // your hand."
  defineCard('Learning Curve', [
    triggered(
      { turn: 'end' },
      triggerRow(
        'At the end of your turn, if you played two or more [Maq] personnel this turn, place the top two cards of your deck on this event.',
        'core',
        { kind: 'turnEnding' },
        [topOnThis(2)],
        { condition: playedThisTurn((p) => p.type === 'personnel' && p.icons.includes('[maq]'), 2, 'two or more [Maq] personnel') },
      ),
    ),
  ]),
  defineCard('Tom Paris "Starfleet Observer"', [
    // (#2784, part 5c of #2764) A response to his stop by a dilemma, not a prevent: the stop stands, as Shran In
    // Archer's Debt's. Optional; the discard is the use's cost, then the player chooses one of the two effects.
    triggered(
      { when: 'stopped' },
      triggerRow(
        'When this personnel is stopped by a dilemma, you may discard a card from hand to choose one: draw two cards; or take a [Maq] personnel from your discard pile into your hand.',
        'self',
        { kind: 'stopped', self: true, byDilemma: true },
        [
          chooseOne(
            { text: 'draw two cards', steps: [draw(2)] },
            {
              text: 'take a [Maq] personnel from your discard pile into your hand',
              steps: [fromDiscardToHand(1, '[Maq] personnel', [{ types: ['personnel'], icons: ['[maq]'] }])],
            },
          ),
        ],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
      ),
    ),
  ]),
  defineCard('James T. Kirk Original Thinker', [
    // Step 3.b of a bot attempt (#2186): "if this personnel is attempting a mission" is the event's own subjects, the
    // unstopped attempting personnel. The dilemma is overcome face down, never revealed, so no reveal snapshot is taken.
    triggered(
      { when: 'dilemma.aboutToReveal' },
      triggerRow(
        'When a dilemma is about to be revealed, if this personnel is attempting a mission, you may remove him from the game to prevent and overcome that dilemma.',
        'self',
        { kind: 'aboutToRevealDilemma', self: true },
        [preventAndOvercomeUnrevealed()],
        { may: true, useCost: [{ kind: 'remove', of: { kind: 'thisCard' } }] },
      ),
      'prevent',
    ),
  ]),
  defineCard("U.S.S. Enterprise Earth's Savior", [
    // The play place is not modelled.
    modifier(
      'When this ship is about to move between Earth and another mission, subtract 1 from the Range required.',
      ABOUT_TO_MOVE,
      rowAt(
        'moveShip',
        'move',
        subtractWhen(
          (m) =>
            movesBetween(
              m,
              (c) => rowIsNamed(c.row, 'earth'),
              () => true,
            ),
          1,
        ),
      ),
    ),
  ]),
  defineCard('Jasad', [
    // Each keyword counts its own titles, so a card with both counts twice.
    modifier(
      'While this personnel is aboard your [Car] ship, that ship is attributes +1 for each of your different Capture cards and each of your different Punishment cards.',
      WHILE,
      rowAt(
        'aboard',
        'itsShip',
        shipAttributes(({ view, target }) =>
          hasAffiliation(target, 'cardassian') ? titlesWith(view, 'capture') + titlesWith(view, 'punishment') : 0,
        ),
      ),
    ),
  ]),
  defineCard("Queen's Borg Sphere Contingency Vessel", [
    modifier(
      'While this ship is at a [Bor] mission, personnel aboard it are attributes +1.',
      WHILE,
      rowAt(
        'shipRow',
        'crew',
        attributes(({ slot, target }) => (isPersonnel(target) && hasWord(slot?.card?.row?.affiliation, 'bor') ? 1 : 0)),
      ),
    ),
    // (#2840) Whatever its staffing requirements: {Borg Queen} by card title.
    modifier('While your Borg Queen is aboard this ship, it is staffed.', WHILE, rowAt('self', 'self', { staffedByTitle: 'borg queen' })),
  ]),
  defineCard('Tuvok Undercover', [
    selfGain(
      'While this personnel is facing a dilemma and you have a [Maq] personnel present, this personnel is attributes +1 and gains Intelligence.',
      {
        span: 'facingDilemma',
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        skills: ['Intelligence'],
        partner: { anyOf: [{ icons: ['[maq]'] }], count: 1 },
      },
    ),
  ]),
  defineCard('Genesis Planet Analyze Unstable World', [
    // (#2857) The order of the mission card, on its front face only. "Lose 5 points to …" is the cost: "that action
    // cannot be taken" with no points (Glossary › lose points, p. 17). The table knows whether the mission is complete,
    // so the order is not offered before. "On this planet" is the away team here; the ships and their crews stay.
    ordered({
      text: "If this mission is complete, lose 5 points to place each personnel and equipment on this planet into their owner's discard pile. Then, flip this mission.",
      cost: [{ kind: 'score', points: -5 }],
      offeredWhile: allConditions(thisMissionShowsFront(), thisMissionComplete()),
      steps: [discardAwayTeamHere(), flipThisMission()],
    }),
  ]),
];
