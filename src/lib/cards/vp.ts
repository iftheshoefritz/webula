// The card definitions of VP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, others, rowAt, when } from '../modifiers/builders';
import { hasAffiliation, hasIcon, hasKeyword, hasSkill, isPersonnel } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, WHILE } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { discardFromHand, draw } from '../effectSteps';
import { ONCE_EACH_TURN } from '../useLimit';
import { commandedPersonnel, minusPerCommanded } from '../costModels/titles/commanded';
import { costAction, costRule } from './costAbilities';
import { nextPlay, onLimit, withRows } from '../costModels/rows';
import { personnelWith } from '../costModels/titles/nextOfKind';

export const VP: CardDefinition[] = [
  defineCard('Elim Garak Federation Agent', [
    modifier(
      'Your Intelligence personnel present are each attributes +1.',
      ALWAYS,
      rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && hasSkill(target, 'intelligence'), 1)))
    ),
  ]),
  defineCard("S'rrel", [
    modifier(
      'While this personnel is present with your Honor personnel, he is Integrity +2. While this personnel is present with your Treachery personnel, he is Strength +2.',
      WHILE,
      rowAt('self', 'self', {
        integrity: when((c) => others(c, (p) => hasSkill(p, 'honor')) > 0, 2),
        strength: when((c) => others(c, (p) => hasSkill(p, 'treachery')) > 0, 2),
      })
    ),
  ]),
  defineCard('Stefan DeSeve Disillusioned Expatriate', [
    // He is a Dissident himself, and is not present with himself.
    modifier(
      'While this personnel is present with a {Dissident} or a [Fed][Cmd] personnel, he is attributes +1.',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => others(c, (p) => hasKeyword(p, 'dissident') || (hasAffiliation(p, 'federation') && hasIcon(p, 'cmd'))) > 0, 1)))
    ),
  ]),
  defineCard('Jean-Luc Picard Genial Captain', [
    whenPlayed(
      'When you play this personnel, you may download {U.S.S. Enterprise-D}.',
      playDownload('U.S.S. Enterprise-D', titled('U.S.S. Enterprise-D'))
    ),
  ]),
  defineCard('Indebtedness', [
    // "Order - Draw a card and then discard a card from hand. You may do this only once each turn."
    ordered({
      text: 'Draw a card and then discard a card from hand. You may do this only once each turn.',
      cost: { kind: 'none' },
      limit: ONCE_EACH_TURN,
      steps: [draw(1), discardFromHand(1)],
    }),
  ]),
  defineCard('Assimilator Rogue Borg Vessel', [
    costAction(
      'When you play this ship, it is cost -1 for each Borg you command (limit 5).',
      withRows({ title: 'Assimilator Rogue Borg Vessel', label: 'Assimilator', family: 'ownCost' }, minusPerCommanded(commandedPersonnel({ species: 'borg' }), 'Borg', 5))
    ),
  ]),
  defineCard('Surprise Party', [
    // "Plays in your core. You may spend an additional counter each turn." The table checks it: +1 to the
    // limit of the turn while a copy is in the core, one grant however many copies.
    {
      ...costRule(
        'You may spend an additional counter each turn.',
        withRows({ title: 'Surprise Party', family: 'limit' }, onLimit('core', { grant: () => ({ amount: 1, reason: 'in your core' }) }))
      ),
      rank: 10,
    },
  ]),
  defineCard('Common Purpose', [
    // "Stop any number of your personnel, then count the number of different affiliations among those
    // personnel. Spend that many additional counters this turn." The printed cost, and a choice of the
    // personnel to stop (#1712): the table counts their affiliations and raises this turn's limit by it.
    // Each personnel has one printed affiliation. "Remove this event from the game" stays with the player.
    costRule(
      'Spend that many additional counters this turn.',
      {
        family: 'limit',
        playCost: (play) => ({
          cost: play.printed,
          reason: 'stop personnel: +1 counter per affiliation',
          choice: { label: 'Stop personnel…', personnel: 'stopAffiliations' },
        }),
      }
    ),
  ]),
  defineCard('Shelley', [
    costAction(
      'When you play this personnel, the next [AU][TNG] or [Pa][TNG] personnel you play this turn is cost -3.',
      withRows(
        { title: 'Shelley', family: 'pendingDiscount' },
        nextPlay({
        label: 'next [AU][TNG] or [Pa][TNG] personnel',
        amount: 3,
        applies: (play) => personnelWith(play, '[au]', '[tng]') || personnelWith(play, '[pa]', '[tng]'),
        })
      )
    ),
  ]),
];
