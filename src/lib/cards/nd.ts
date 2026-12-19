// The card definitions of ND, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, when } from '../modifiers/builders';
import { hasKeyword, isEquipment } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, WHILE, borgSkillLoss } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { commands } from '../tableView';
import { costAction } from './costAbilities';
import { ownWhen, withRows } from '../costModels/rows';

export const ND: CardDefinition[] = [
  defineCard("Miles O'Brien Ill-Equipped Storyteller", [
    // An equipment with the Orb keyword in his group. The skill is not modelled here.
    modifier(
      'While this personnel is equipped with an Orb, he is Integrity +2 and gains Anthropology.',
      WHILE,
      rowAt('self', 'self', { integrity: when(({ group }) => (group ?? []).some((c) => isEquipment(c) && hasKeyword(c, 'orb')), 2) }),
    ),
  ]),
  defineCard('Universal Translator', [
    modifier(
      'Each of your Officer personnel present gains Diplomacy.',
      ALWAYS,
      rowAt('group', 'group', { skills: { gain: ['Diplomacy'], who: { skill: 'officer' } } }),
    ),
  ]),
  defineCard("Chu'lak Calculating Killer", [
    whenPlayed(
      'When you play this personnel, you may download a Hand Weapon.',
      playDownload('a Hand Weapon', { keywords: ['hand weapon'] }),
    ),
  ]),
  defineCard('Ekoor', [
    whenPlayed('When you play this personnel, you may download {Arrest Order}.', playDownload('Arrest Order', titled('Arrest Order'))),
  ]),
  defineCard('Keevan', [
    // "When you play this equipment, if you command a Ferengi Engineer personnel, it is cost -1."
    costAction(
      'When you play this equipment, if you command a Ferengi Engineer personnel, it is cost &ndash;1.',
      withRows(
        { title: 'Keevan', family: 'ownCost' },
        ownWhen(commands(commandedPersonnel({ species: 'ferengi', skill: 'engineer' }), 'a Ferengi Engineer personnel'), 1),
      ),
    ),
  ]),
  defineCard('One Peerless', [
    borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills.', false),
  ]),
];
