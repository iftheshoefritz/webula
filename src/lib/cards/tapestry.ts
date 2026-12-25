// The card definitions of Tapestry, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, when } from '../modifiers/builders';
import { hasIcon, isPersonnel, rowIsNamed } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE, borgSkillLoss, selfGain } from './modifierAbilities';
import { playDownload } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { costAction } from './costAbilities';
import { nextPlay, withRows } from '../costModels/rows';

export const Tapestry: CardDefinition[] = [
  defineCard('Beverly Crusher Encouraging Commander', [
    // The group is that ship's crew; in an away team she gives nothing. She is unique, so she never counts herself.
    modifier(
      'While this personnel is aboard your {U.S.S. Enterprise-D}, each of your non-unique [TNG] personnel present is attributes +1.',
      WHILE,
      rowAt(
        'group',
        'group',
        attributes(
          when(
            ({ ship, target }) =>
              !!ship &&
              rowIsNamed(ship.row, 'U.S.S. Enterprise-D') &&
              isPersonnel(target) &&
              String(target.row?.unique ?? '').toLowerCase() === 'n' &&
              hasIcon(target, 'tng'),
            1,
          ),
        ),
      ),
    ),
  ]),
  defineCard('Toral Arrogant Child', [
    whenPlayed(
      'When you play this personnel, you may download a Treachery Klingon.',
      playDownload('a Treachery Klingon', { species: ['klingon'], skills: ['treachery'] }),
    ),
  ]),
  defineCard('Data Proud Father', [
    // "When you play this personnel, the next Android you play this turn is cost -2." Android is a species,
    // "Android/Borg" too.
    costAction(
      'When you play this personnel, the next Android you play this turn is cost -2.',
      withRows(
        { title: 'Data Proud Father', label: 'Data', family: 'pendingDiscount' },
        nextPlay({
          label: 'next Android',
          amount: 2,
          applies: (play) => !!play.species?.includes('android'),
        }),
      ),
    ),
  ]),
  defineCard('Locutus Almost Human', [
    borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.', true),
  ]),
  defineCard("Miles O'Brien Conn Officer", [
    // (#2826) Each attribute +1 for each point of the span.
    selfGain("While this personnel is attempting a mission, add the span of that mission to this personnel's attributes.", {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      per: { count: 'missionSpan' },
    }),
  ]),
];
