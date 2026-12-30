// The card definitions of ALPU, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, others, rowAt, when } from '../modifiers/builders';
import { each } from '../modifiers/model';
import { commanded, hasAffiliation, hasKeyword, isPersonnel } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE, immuneToDilemmas } from './modifierAbilities';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { commands, commandsNone, playedAboardShip } from '../tableView';
import { costAction } from './costAbilities';
import { ownWhen, withRows } from '../costModels/rows';
import { noOtherHeadquartersRule, printedHeadquartersRule } from './placeAbilities';
import { scoreOnCompletion } from '../triggers/titles/completion';
import { ONCE_EACH_TURN } from '../useLimit';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { chooseOne, download, removeDamage, shuffle, topOnThis } from '../effectSteps';
import { ordered, whenPlayed } from './effectAbilities';

export const ALPU: CardDefinition[] = [
  defineCard('Leonardo da Vinci Renaissance Man', [
    // (#2878) The condition reads where he was played: in the crew of a ship, not at a mission or a headquarters. "You may
    // choose one" is a "may" choice, whose Skip runs no option. "That ship" is the ship he is aboard (`removeDamage` of a
    // play reads the played card's ship); its Damage card goes to its owner's discard pile, a dilemma to the bottom of the
    // dilemma pile (Other Important Rules › Damage, p. 14). With no Damage card the option has no effect (Glossary ›
    // actions › Effects, p. 15). The download goes into the hand (Play and Draw Cards › Important Game Terms, p. 9).
    whenPlayed(
      'When you play this personnel aboard your ship, you may choose one: remove a Damage card from that ship; or download a non-Hand Weapon equipment.',
      {
        steps: [
          {
            ...chooseOne(
              { text: 'remove a Damage card from that ship', steps: [removeDamage()] },
              {
                text: 'download a non-Hand Weapon equipment',
                steps: [download(1, 'a non-Hand Weapon equipment', [{ types: ['equipment'], notKeywords: ['hand weapon'] }]), shuffle()],
              },
            ),
            may: true,
          },
        ],
        condition: { kind: 'table', ...playedAboardShip() },
        text: 'You may choose one: remove a Damage card from that ship; or download a non-Hand Weapon equipment.',
      },
    ),
  ]),
  defineCard('Emanuel Stevens', [
    // He is an [SF] Dissident himself, and is not present with himself. The skill is not modelled here.
    modifier(
      'While this personnel is present with a stopped [SF] Dissident personnel, he is attributes +1 and gains Geology.',
      WHILE,
      rowAt(
        'self',
        'self',
        attributes(when((c) => others(c, (p) => p.stopped && hasAffiliation(p, 'starfleet') && hasKeyword(p, 'dissident')) > 0, 1)),
      ),
    ),
  ]),
  defineCard("Humanity's Worst Enemy", [
    // (#2566) A mandatory start-of-turn trigger of the event in the core, as Energize's: "When your turn begins, you may
    // complete any actions that happen "at the start of each of your turns."" (Turn Sequence, p. 8).
    triggered(
      { turn: 'start' },
      triggerRow('At the start of your turn, place the top card of your deck on this event.', 'core', { kind: 'turnStarted' }, [
        topOnThis(1),
      ]),
    ),
    // A solo table has no opponent ship, as Pi Off Course reads it.
    modifier(
      'Plays in your core. While no opponent commands a ship at a Region: Sector 001 mission, each of your [SF] Dissident personnel is Cunning +1 and Strength +1.',
      WHILE,
      rowAt(
        'core',
        'any',
        each(['cunning', 'strength'], ({ view, target }) =>
          isPersonnel(target) && hasAffiliation(target, 'starfleet') && hasKeyword(target, 'dissident') && commanded(view, target) ? 1 : 0,
        ),
      ),
    ),
  ]),
  defineCard('Paul Mayweather Burdened with Command', [
    costAction(
      'When you play this personnel, if you command three [SF] Dissident personnel, he is cost -3.',
      withRows(
        { title: 'Paul Mayweather Burdened with Command', label: 'Paul Mayweather', family: 'ownCost' },
        ownWhen(
          commands(commandedPersonnel({ affiliation: 'starfleet', keyword: 'dissident' }), '[SF] Dissident personnel', { min: 3 }),
          3,
        ),
      ),
    ),
    // (#2264) A user of the completion's cover (`cover: 'user'`); the score is mandatory.
    scoreOnCompletion(
      'When this personnel uses a skill to complete a space mission, score 5 points. You may do this only once each turn.',
      'table',
      { cover: 'user', mission: { type: 's' } },
      5,
      { limit: ONCE_EACH_TURN },
    ),
  ]),
  defineCard('Luna Orpheus Mining Facility', [
    printedHeadquartersRule('You may play [SF] ships, [SF] Dissident personnel, [Non] Human personnel, and equipment at this mission.'),
    noOtherHeadquartersRule('You cannot command another headquarters mission.'),
  ]),
  defineCard('Vorik Unflappable', [
    // (#2799, 9d of #2768) A "While … attempting a mission" action, the whole attempt (Glossary › attempting missions,
    // p. 16). The destroy of the player's event with the keyword Decay ("Decay: 3." counts) is the cost, what comes before
    // "to" (Glossary › actions, p. 15); the change counts the cards that were on that event, read at the payment
    // (`cardsOnPaid`), as Straight and Steady counts the cards on its own event. "Destroy … means that the card comes from
    // in play" (Play and Draw Cards › Important Game Terms, p. 9): the event and the cards on it go to the discard pile.
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may destroy your Decay event to make him attributes +1 for each card that was on that event until the end of the mission attempt (limit +4).',
      label: 'Attributes +1 per card on a Decay event',
      cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'], keywords: ['decay'] }], text: 'your Decay event' } }],
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1), by: { cardsOnPaid: true, max: 4 }, until: 'attempt' }],
    }),
  ]),
  defineCard('John Frederick Paxton Man of His Word', [
    // (#3023, 12b-1-1 of #2979) A "While … facing a dilemma" action of his own, the verb replace on one skill of the faced
    // dilemma's requirements (`facedDilemma.requiresSkill`), as Perilous Proposal's. "If you do not command a [SF] Officer
    // personnel" counts only an unstopped one: "When your card is stopped, you do not "lose command" of that card.
    // However, you cannot use stopped cards to satisfy a command requirement." (Glossary › stopped, pp. 19-20) The cost
    // kills a [SF] Dissident of his away team or crew (`present`); the text has no "another", so he may kill himself, and
    // the replace still happens: the cost is paid first.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma that requires a skill, if you do not command a [SF] Officer personnel, you may kill your [SF] Dissident personnel present to replace all levels of that skill with 2 Geology.',
      label: 'Replace a skill with 2 Geology',
      window: 'facingDilemma',
      facedDilemma: { requiresSkill: true },
      condition: commandsNone(
        { of: 'personnel', unstopped: true, affiliation: 'starfleet', skill: 'officer' },
        { text: 'you do not command a [SF] Officer personnel' },
      ),
      cost: [
        {
          kind: 'kill',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], affiliations: ['starfleet'], keywords: ['dissident'] }],
            present: true,
            text: 'your [SF] Dissident personnel present',
          },
        },
      ],
      steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Geology', level: 2 } }],
    }),
  ]),
  defineCard("V'Las Treacherous Administrator", [
    immuneToDilemmas(
      'While present with two [Rom] personnel or two Vulcans, this personnel cannot be stopped or killed by dilemmas that cost 3 or less.',
      {
        stop: true,
        kill: true,
        when: {
          maxCost: 3,
          present: [
            { anyOf: [{ affiliation: 'romulan' }], count: 2 },
            { anyOf: [{ traits: ['vulcan'] }], count: 2 },
          ],
        },
      },
    ),
  ]),
  defineCard('Susan Khouri Humane Caregiver', [
    // (#3053) The card data prints "retun", quoted as printed. The cost stops her (`stop` `thisCard`). The cards on the
    // player's {Humanity's Worst Enemy} are those placed on it in the core (`onYourEvents`, the source of the cost's place
    // of Doctor Chaotica), which its start-of-turn trigger puts there; a dilemma among them is not offered. The hand is
    // not in play, so the card is taken there, not placed (Glossary › play and place, p. 18). With no such card, the effect
    // does nothing (Glossary › actions › Effects, p. 15).
    ordered({
      text: "Stop this personnel to retun a non-dilemma card on your {Humanity's Worst Enemy} to its owner's hand.",
      cost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
      steps: [
        {
          kind: 'take',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'onYourEvents', test: [{ titles: ["humanity's worst enemy"] }], text: "your {Humanity's Worst Enemy}" },
            upTo: 1,
            test: [{ notTypes: ['dilemma'] }],
            testText: 'non-dilemma card',
          },
          to: { kind: 'hand' },
        },
      ],
    }),
  ]),
  defineCard('Edward Jellico Brusque Martinet', [
    // (#3053) "This mission" is the mission he is at, and a skill "required by" it is one its requirements name
    // (`skillRequiredHere`); he may be the personnel stopped. "Each player": the opponent's draw deck is not on the solo
    // table (#2242, #1758), so only the player reveals. The cards that are not interrupts stay on top in the same order
    // (Glossary › reveal, p. 19).
    ordered({
      text: 'Stop your personnel present with a skill required by this mission to make each player reveal the top three cards of their deck. Discard all interrupts revealed this way. You may do this only once each turn.',
      cost: [
        {
          kind: 'stop',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'] }],
            text: 'your personnel present with a skill required by this mission',
            present: true,
            skillRequiredHere: true,
          },
        },
      ],
      limit: ONCE_EACH_TURN,
      steps: [
        {
          kind: 'reveal',
          of: { kind: 'drawDeckTop', count: 3 },
          discardEach: { test: [{ types: ['interrupt'] }], testText: 'interrupt' },
        },
      ],
    }),
  ]),
];
