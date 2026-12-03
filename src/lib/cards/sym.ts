// The card definitions of Sym, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, otherCommanded, rowAt, when } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';
import { costAction } from './costAbilities';
import { commandingTitled } from '../costModels/titles/namedGroup';
import { withRows } from '../costModels/rows';
import { download, drawPerMission, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { allOf, movesFromHere, movesToDifferentQuadrant } from '../triggers/titles/move';
import { triggered } from './actionAbilities';
import { firstTurn } from '../triggers/titles/turnStart';
import { commands } from '../tableView';

export const Sym: CardDefinition[] = [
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
        { may: true, useCost: { kind: 'discardSelf' }, condition: commands({ of: 'missions', titled: 'Unicomplex' }, '{Unicomplex}') }
      )
    ),
  ]),
  defineCard('Levin', [
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your first turn, if you command {Ferenginar}, you may discard this card from hand to download a non-Artifact Commodity event.',
        'hand',
        { kind: 'turnStarted', where: firstTurn },
        [download(1, 'a non-Artifact Commodity event', [{ types: ['event'], keywords: ['commodity'], notKeywords: ['artifact'] }]), shuffle()],
        { may: true, useCost: { kind: 'discardSelf' }, condition: commands({ of: 'missions', titled: 'Ferenginar' }, '{Ferenginar}') }
      )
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
        { may: true, useCost: { kind: 'discardSelf' }, condition: commands({ of: 'missions', titled: "Qo'noS" }, "{Qo'noS}") }
      )
    ),
  ]),
  defineCard('Olamu', [
    // The others: the skill and the "becomes [Baj]" part are not modelled here.
    modifier(
      'While you command three [Baj] personnel, this personnel is attributes +1, gains Diplomacy, and becomes [Baj].',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => otherCommanded(c, (p) => hasAffiliation(p, 'bajoran')) >= 3, 1)))
    ),
  ]),
  defineCard('Rodriguez', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2.',
      withRows({ title: 'Rodriguez', family: 'ownCost' }, commandingTitled('Khan Noonien Singh', 2))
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
        { may: true }
      )
    ),
  ]),
];
