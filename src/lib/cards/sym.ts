// The card definitions of Sym, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, otherCommanded, rowAt, when } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import type { PartnerRequirement } from '../dilemmaBot/gains';
import { defineCard, type CardDefinition } from './model';
import { modifier, selfGain, WHILE, immuneToDilemmas } from './modifierAbilities';
import { costAction } from './costAbilities';
import { commandingTitled } from '../costModels/titles/namedGroup';
import { withRows } from '../costModels/rows';
import { download, drawPerMission, eachPlayerDraws, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { allOf, movesFromHere, movesToDifferentQuadrant } from '../triggers/titles/move';
import { triggered } from './actionAbilities';
import { firstTurn } from '../triggers/titles/turnStart';
import { commands } from '../tableView';

// "A [Fed] personnel, a [Kli] personnel, and a [Rom] personnel" (Sfreett Deadly Flower, #2824).
const FED_KLI_AND_ROM: PartnerRequirement = {
  anyOf: [{ affiliation: 'federation' }],
  count: 1,
  and: [
    { anyOf: [{ affiliation: 'klingon' }], count: 1 },
    { anyOf: [{ affiliation: 'romulan' }], count: 1 },
  ],
};

export const Sym: CardDefinition[] = [
  // The BP copy shares this definition, by its card title. The card stays in the hand; in a bot game the bot's draw has
  // no effect, as the bot has no hand or draw deck. "You may play this ship at your {Earth}" is read from the text.
  defineCard('U.S.S. Oberth', [
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your first turn, if you command Earth, you may reveal this card from hand to make each player draw a card.',
        'hand',
        { kind: 'turnStarted', where: firstTurn },
        [eachPlayerDraws(1)],
        {
          may: true,
          useCost: [{ kind: 'reveal', of: { kind: 'thisCard' } }],
          condition: commands({ of: 'missions', titled: 'Earth' }, 'Earth'),
        },
      ),
    ),
  ]),
  // The first-turn cards of the hand (#2148): each one's use discards it. Unicomplex, Ferenginar and Qo'noS are
  // headquarters missions, so "command" reads the missions.
  defineCard('Purification Drone', [
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your first turn, if you command {Unicomplex}, you may discard this card from hand to draw a card for each of your missions worth 50 or more points.',
        'hand',
        { kind: 'turnStarted', where: firstTurn },
        [drawPerMission({ minPoints: 50 })],
        {
          may: true,
          useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }],
          condition: commands({ of: 'missions', titled: 'Unicomplex' }, '{Unicomplex}'),
        },
      ),
    ),
  ]),
  defineCard('Levin', [
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your first turn, if you command {Ferenginar}, you may discard this card from hand to download a non-Artifact Commodity event.',
        'hand',
        { kind: 'turnStarted', where: firstTurn },
        [
          download(1, 'a non-Artifact Commodity event', [{ types: ['event'], keywords: ['commodity'], notKeywords: ['artifact'] }]),
          shuffle(),
        ],
        {
          may: true,
          useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }],
          condition: commands({ of: 'missions', titled: 'Ferenginar' }, '{Ferenginar}'),
        },
      ),
    ),
  ]),
  defineCard('Ortakin', [
    triggered(
      { turn: 'start' },
      triggerRow(
        "At the start of your first turn, if you command {Qo'noS}, you may discard this card from hand to draw a card for each non-headquarters mission you command that requires Treachery.",
        'hand',
        { kind: 'turnStarted', where: firstTurn },
        [drawPerMission({ nonHeadquarters: true, requires: 'treachery' })],
        {
          may: true,
          useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }],
          condition: commands({ of: 'missions', titled: "Qo'noS" }, "{Qo'noS}"),
        },
      ),
    ),
  ]),
  defineCard('Olamu', [
    // The others: the skill and the "becomes [Baj]" part are not modelled here.
    modifier(
      'While you command three [Baj] personnel, this personnel is attributes +1, gains Diplomacy, and becomes [Baj].',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => otherCommanded(c, (p) => hasAffiliation(p, 'bajoran')) >= 3, 1))),
    ),
  ]),
  defineCard('Rodriguez', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2.',
      withRows({ title: 'Rodriguez', family: 'ownCost' }, commandingTitled('Khan Noonien Singh', 2)),
    ),
  ]),
  // (#2153) Not modelled: the play requirement, "limit one per mission", and "While your opponent commands a Commodity,
  // your ships are Range +2."
  defineCard('The Stars Are Made of Latinum', [
    triggered(
      { when: 'ship.moved' },
      triggerRow(
        'When your ship here moves to a mission in a different quadrant, you may download a Commodity.',
        'missionCard',
        { kind: 'shipMoved', where: allOf(movesFromHere, movesToDifferentQuadrant) },
        [download(1, 'a Commodity', [{ keywords: ['commodity'] }]), shuffle()],
        { may: true },
      ),
    ),
  ]),
  defineCard('Sfreett Deadly Flower', [
    // (#2824) One clause with two rows: the gain and the protection hold on the same three partners.
    selfGain(
      'While this personnel is present with a [Fed] personnel, a [Kli] personnel, and a [Rom] personnel, she gains Diplomacy, Security, and Treachery and cannot be stopped by dilemmas.',
      { span: 'attemptingMission', skills: ['Diplomacy', 'Security', 'Treachery'], partner: FED_KLI_AND_ROM },
    ),
    immuneToDilemmas(
      'While this personnel is present with a [Fed] personnel, a [Kli] personnel, and a [Rom] personnel, she gains Diplomacy, Security, and Treachery and cannot be stopped by dilemmas.',
      { stop: true, when: { present: [FED_KLI_AND_ROM] } },
    ),
  ]),
];
