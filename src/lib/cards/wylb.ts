// The card definitions of WYLB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, others, qelPohCaptive, qelPohRange, rowAt, weaponsAndShields, when } from '../modifiers/builders';
import { crewPersonnel, hasAffiliation, hasIcon, hasSkill, hereAt, isPersonnel } from '../modifiers/words';
import type { ViewMission } from '../tableView';
import { missionAbility, REVEALED, scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, mustCommand, WHILE } from './modifierAbilities';
import { downloadSteps } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { download, shuffle } from '../effectSteps';
import { ONCE_EACH_TURN } from '../useLimit';

const points = (mission: ViewMission | undefined) => Number(mission?.card?.row?.points) || 0;

export const WYLB: CardDefinition[] = [
  defineCard('Kasidy Yates Conflicted Captain', [
    // Four personnel other than Kasidy; she, [Maq], is +2 herself.
    modifier(
      'While present with four [Maq] personnel, each [Maq] personnel present is Strength +2.',
      WHILE,
      rowAt('group', 'group', {
        strength: when((c) => isPersonnel(c.target) && hasIcon(c.target, 'maq') && others(c, (p) => hasIcon(p, 'maq')) >= 4, 2),
      })
    ),
  ]),
  defineCard('U.S.S. Enterprise-J', [
    modifier(
      'Plays on your mission. While this mission is worth 40 or more points, each of your personnel at this mission is attributes +1.',
      WHILE,
      rowAt('missionCard', 'any', attributes(({ view, slot, target }) => (isPersonnel(target) && points(slot) >= 40 && hereAt(view, slot!.index, target) ? 1 : 0)))
    ),
  ]),
  defineCard('U.S.S. Pasteur Medical Ship', [
    modifier(
      'While your [Fed] Medical personnel is aboard this ship, it is Range +5.',
      WHILE,
      rowAt('self', 'self', {
        range: ({ source }) => (crewPersonnel(source).some((p) => hasAffiliation(p, 'federation') && hasSkill(p, 'medical')) ? 5 : 0),
      })
    ),
  ]),
  defineCard("I.K.S. Qel'Poh H.M.S. Bounty", [
    modifier('While you command two missions that are worth 40 points or more, this ship is Range +2.', WHILE, rowAt('self', 'self', { range: qelPohRange })),
  ]),
  defineCard("I.K.S. Qel'Poh Clandestine Vessel", [
    modifier(
      'While you command two missions that are worth 40 points or more, this ship is Range +2. While you have a captive, this ship is attributes +2.',
      WHILE,
      rowAt('self', 'self', { range: (c) => qelPohRange(c) + qelPohCaptive(c), ...weaponsAndShields(qelPohCaptive) })
    ),
  ]),
  defineCard('Straight and Steady', [mustCommand('event', 3, '[SF]')]),
  defineCard('Near Marva IV Elude Federation Forces', [
    scoreOnComplete('Near Marva IV', 'When you complete this mission, if you command four [Maq] personnel here, score 10 points.', { kind: 'hereAtLeast', icon: '[maq]', count: 4 }, 10),
  ]),
  defineCard('Terlina III Follow Homing Beacon', [
    missionAbility(
      'Terlina III',
      'When {Unscientific Method} is revealed here, it is cost -2.',
      REVEALED,
      { trigger: 'onDilemmaReveal', reveal: { kind: 'cost', change: -2, dilemma: { title: 'Unscientific Method' } } },
      'costModifier'
    ),
  ]),
  defineCard('Harrad-Sar Slave of the Situation', [
    whenPlayed(
      'When you play this personnel, you may download up to three Thief personnel.',
      {
        steps: downloadSteps(3, 'up to three Thief personnel', [{ types: ['personnel'], keywords: ['thief'] }]),
        text: 'You may download up to three Thief personnel.',
      }
    ),
  ]),
  defineCard('Stewart Rivers Patriotic Engineer', [
    // "Order - Discard a Decay event from hand to download an non-Decay event or interrupt. You may do this only once
    // each turn." (#1960) The card data writes the keyword "Decay: 3.", which `downloadTakes` reads as "decay".
    ordered({
      text: 'Discard a Decay event from hand to download an non-Decay event or interrupt. You may do this only once each turn.',
      cost: { kind: 'discardFromHand', count: 1, test: [{ types: ['event'], keywords: ['decay'] }], text: 'a Decay event' },
      limit: ONCE_EACH_TURN,
      steps: [download(1, 'a non-Decay event or interrupt', [{ types: ['event', 'interrupt'], notKeywords: ['decay'] }]), shuffle()],
    }),
  ]),
];
