// The card definitions of ND, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, strengthInCombat, when } from '../modifiers/builders';
import { hasAffiliation, hasKeyword, hasSkill, hasWholeIcon, isEquipment } from '../modifiers/words';
import { preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { ONCE_EACH_TURN, ONCE_PER_DILEMMA } from '../useLimit';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, WHILE, borgSkillLoss } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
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
  defineCard('TR-116 Rifle', [
    // (#3066) As Vidiian Harvester's: the [Fed] Treachery personnel of its group that a combat in progress involves. Not
    // modelled: the order, which kills an opponent's personnel present; the opponent's personnel are not on the solo
    // table (#2242, #1758), left to #2759.
    modifier(
      'While in combat, each of your [Fed] Treachery personnel present is Strength +1.',
      WHILE,
      strengthInCombat((p) => hasAffiliation(p, 'federation') && hasSkill(p, 'treachery')),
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
  defineCard('Agonizer', [
    // A prevent of the table (#2846, part 5a-1 of #2764), its source an equipment, offered on a dilemma's pending stop
    // of an unstopped personnel with both [AU] and [Pa] (`hasWholeIcon`), for the one the use names (`preventsOne`).
    // The text asks for no personnel present with the equipment. The cost stops another [AU][Pa] personnel of the
    // player's in the same away team or crew as that one, never him and never one who cannot be stopped
    // (`presentWithSubject`), as Precautionary Measures' does; once each dilemma (`ONCE_PER_DILEMMA`). "In the case of
    // dilemmas, "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions
    // › Response actions, p. 15)
    preventAboutTo(
      'When your [AU][Pa] personnel is about to be stopped by a dilemma, you may stop another [AU][Pa] personnel present to prevent that. You may do this only once each dilemma.',
      'table',
      ['stop'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasWholeIcon(p, '[au]') && hasWholeIcon(p, '[pa]');
        }),
      [
        {
          kind: 'stop',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], allIcons: ['[au]', '[pa]'] }],
            text: 'another [AU][Pa] personnel present',
            presentWithSubject: true,
          },
        },
      ],
      { preventsOne: true, limit: ONCE_PER_DILEMMA },
    ),
  ]),
  defineCard('Nog Drill Instructor', [
    // (#3042, 18a-1 of #2834) The cost discards one of the player's own equipment beneath their Ferenginar. "A captive you
    // command" is a personnel in the player's brig, as Ambitious Intellect's (#2637): the table reads every card there as
    // the player's captive, though "You do not command a personnel in your brig" (Other Important Rules › Brig and
    // Captives, p. 14). The player picks it, and it joins the away team of a headquarters mission they command, the first
    // by default. With no captive, the place has no effect (Glossary › actions › Effects, p. 15).
    ordered({
      text: 'Discard an equipment from beneath your {Ferenginar} to place a captive you command at your headquarters mission. You may do this only once each turn.',
      cost: [
        {
          kind: 'discard',
          of: {
            kind: 'beneathMission',
            title: 'Ferenginar',
            test: [{ types: ['equipment'] }],
            text: 'an equipment from beneath your Ferenginar',
          },
        },
      ],
      limit: ONCE_EACH_TURN,
      steps: [
        {
          kind: 'place',
          of: { kind: 'pickedFromSource', source: { kind: 'brig' }, upTo: 1, test: [{ types: ['personnel'] }], testText: 'a captive' },
          to: { kind: 'headquarters' },
        },
      ],
    }),
  ]),
];
