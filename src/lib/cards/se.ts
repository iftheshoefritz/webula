// The card definitions of SE, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { isCommanderOf } from '../commander';
import { discardFromHand, removeDamage } from '../effectSteps';
import { attributes, others, rowAt, shipAttributes, when } from '../modifiers/builders';
import { counted, type MoveContext } from '../modifiers/model';
import { crewPersonnel, hasAffiliation, hasSkill, hasWord, isPersonnel, rowIsNamed, rowQuadrant } from '../modifiers/words';
import { personnel, viewCardTitleOf } from '../tableView';
import { ONCE_EACH_TURN } from '../useLimit';
import { scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, ALWAYS, modifier, WHILE } from './modifierAbilities';
import { triggerRow } from '../triggers/model';
import { atThatMission, scoreOnCompletion } from '../triggers/titles/completion';
import { triggered } from './actionAbilities';

const quadrant = (c: { row: any }) => rowQuadrant(c.row);

export const SE: CardDefinition[] = [
  defineCard('Bareil Antos Esteemed Vedek', [
    // The "facing a dilemma" part is not modelled.
    modifier(
      'Each of your other [Baj] personnel present is Integrity +1 (or +2 while facing a dilemma).',
      ALWAYS,
      rowAt('group', 'group', {
        integrity: when(({ source, target }) => target.id !== source.id && isPersonnel(target) && hasAffiliation(target, 'bajoran'), 1),
      })
    ),
  ]),
  defineCard('Shakaar Edon Resistance Leader', [
    // Combat never happens on the table.
    modifier(
      'Each of your other [Baj] personnel present is Strength +1 (or +2 while in combat).',
      ALWAYS,
      rowAt('group', 'group', {
        strength: when(({ source, target }) => target.id !== source.id && isPersonnel(target) && hasAffiliation(target, 'bajoran'), 1),
      })
    ),
  ]),
  defineCard('Kira Nerys Colonel Kira', [
    modifier(
      'While this personnel is present with your [Fed] personnel, each of your other [Baj] personnel present is attributes +1.',
      WHILE,
      rowAt(
        'group',
        'group',
        attributes(
          when(
            (c) =>
              c.target.id !== c.source.id && isPersonnel(c.target) && hasAffiliation(c.target, 'bajoran') && others(c, (p) => hasAffiliation(p, 'federation')) > 0,
            1
          )
        )
      )
    ),
  ]),
  defineCard('The Reman Mines', [
    modifier(
      'Plays on {Remus}. Each of your [Rom] ships is Range +1 for each Reman you command (limit +3).',
      ALWAYS,
      rowAt('missionCard', 'any', {
        range: counted(
          ({ view, slot, target }) =>
            rowIsNamed(slot?.card?.row, 'Remus') && hasAffiliation(target, 'romulan')
              ? personnel(view, { unstopped: false }).filter((p) => hasWord(p.row?.species, 'reman')).length
              : 0,
          1,
          3
        ),
      })
    ),
  ]),
  defineCard('Inspiring Leader', [
    modifier(
      "While you have this ship's Commander aboard, it is Range +2.",
      WHILE,
      rowAt('placedOnShip', 'itsShip', {
        range: ({ target }) => (crewPersonnel(target).some((p) => isCommanderOf(String(p.row?.keywords ?? ''), viewCardTitleOf(target))) ? 2 : 0),
      })
    ),
  ]),
  defineCard('I.K.S. Rotarran Ship of Tears', [
    // Klingon is the species, as `gains.ts` reads it.
    modifier(
      'For each Honor Klingon aboard this ship, it is Weapons +1 (limit +3).',
      ALWAYS,
      rowAt('self', 'self', {
        weapons: counted(({ source }) => crewPersonnel(source).filter((p) => hasSkill(p, 'honor') && hasWord(p.row?.species, 'klingon')).length, 1, 3),
      })
    ),
  ]),
  defineCard('Keldon Advanced', [
    modifier(
      'While your [Car] Intelligence personnel is aboard this ship, this ship is attributes +2.',
      WHILE,
      rowAt(
        'self',
        'self',
        shipAttributes(({ source }) => (crewPersonnel(source).some((p) => hasAffiliation(p, 'cardassian') && hasSkill(p, 'intelligence')) ? 2 : 0))
      )
    ),
  ]),
  defineCard("I.K.S. Hegh'ta", [
    modifier('While this ship is at a space mission, it is Weapons +2.', WHILE, rowAt('self', 'self', { weapons: ({ slot }) => (slot?.type === 's' ? 2 : 0) })),
  ]),
  defineCard('Mouth of the Wormhole Deep Space 9', [
    modifier(
      'When any player is about to move a ship between this mission and a [GQ] mission, do not add 2 to the span total of those missions.',
      ABOUT_TO_MOVE,
      rowAt('moveMission', 'move', {
        quadrantWaiver: ({ source, from, to }: MoveContext) => quadrant(from.id === source.id ? to : from) === 'g',
      })
    ),
  ]),
  defineCard('Engineering PADD', [
    modifier(
      'Each of your Engineer personnel present gains Astrometrics.',
      ALWAYS,
      rowAt('group', 'group', { skills: { gain: ['Astrometrics'], who: { skill: 'engineer' } } })
    ),
  ]),
  defineCard('Science PADD', [
    modifier('Each of your Science personnel present gains Archaeology.', ALWAYS, rowAt('group', 'group', { skills: { gain: ['Archaeology'], who: { skill: 'science' } } })),
  ]),
  // The condition "If this personnel is aboard your ship" is shown and not enforced, like every order condition;
  // not aboard a ship, the order removes nothing (#2019).
  defineCard("Geordi La Forge Chief Engineer", [
    {
      clause: 'Order - If this personnel is aboard your ship, discard a card from hand to remove a Damage card from that ship. You may only do this once each turn.',
      is: 'action',
      opens: { order: true },
      limit: ONCE_EACH_TURN,
      model: {
        concern: 'order',
        row: {
          text: 'If this personnel is aboard your ship, discard a card from hand to remove a Damage card from that ship. You may only do this once each turn.',
          cost: { kind: 'discardFromHand', count: 1, text: 'a card' },
          limit: ONCE_EACH_TURN,
          steps: [removeDamage()],
        },
      },
    },
  ]),
  defineCard('U.S.S. Enterprise-E Federation Envoy', [
    scoreOnCompletion(
      'When you complete a [Fed] planet mission, if this ship is at that mission, score 5 points.',
      'table',
      { mission: { type: 'p', where: (m) => m.icons.includes('[fed]') }, where: atThatMission },
      5
    ),
  ]),
  defineCard('Li Nalas Legend of Bajor', [
    // "When you play this personnel, you may draw a card." is not modelled here. Only a dilemma Resolve's kill is a kill.
    triggered(
      { when: 'killed' },
      triggerRow('When this personnel is killed, you must discard a card from hand.', 'self', { kind: 'killed', self: true }, [discardFromHand(1)])
    ),
  ]),
  defineCard('Lapideas System Geological Survey', [
    scoreOnComplete(
      'Lapideas System',
      'When you complete this mission, if your personnel completing it have 2 Acquisition or 2 Geology, score 5 points.',
      { kind: 'involvedSkills', anyOf: [{ skill: 'acquisition', count: 2 }, { skill: 'geology', count: 2 }] },
      5
    ),
  ]),
];
