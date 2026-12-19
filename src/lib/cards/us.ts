// The card definitions of US, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { toPlay } from '../modifiers/builders';
import { allConditions, commands, commandsNone, thisMissionShowsFront } from '../tableView';
import { changeDraw, changeSpend, download, draw, fromDiscardToDeckBottom, shuffle } from '../effectSteps';
import type { Cost } from '../costSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { titled } from '../playModels/rows';
import { ATTEMPT_BEGINS, missionAbility, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { reportsToRule } from './placeAbilities';
import { modifier, PLAYED } from './modifierAbilities';
import { ordered, unmodelledOrder, whenPlayed } from './effectAbilities';
import { costAction, costRule } from './costAbilities';
import { commandingTitled, commandingTitledAt } from '../costModels/titles/namedGroup';
import { withRows } from '../costModels/rows';

// The `{…}` references of the Khan clauses below.
const KHAN = 'Khan Noonien Singh';
const CETI_ALPHA_V = 'Ceti Alpha V';

// Signs of Sentience (#2402): "stop your Android and your non-Android present together".
const SENTIENCE_COST: Cost = [
  { kind: 'stop', of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], species: ['android'] }], text: 'your Android' } },
  { kind: 'stop', of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], notSpecies: ['android'] }], text: 'your non-Android' } },
];

export const US: CardDefinition[] = [
  defineCard('To Rule in Hell', [
    modifier(
      'To play this event, you cannot command a headquarters mission.',
      PLAYED,
      toPlay(commandsNone({ of: 'missions', headquarters: true } as const, { text: 'you cannot command a headquarters mission' })),
    ),
    // The deck builder's `reportsto:` value for a deck with no headquarters (#2107). The event "Plays on your {Ceti
    // Alpha V}", so "this mission" is Ceti Alpha V.
    reportsToRule('You may play [NA] Genetically Enhanced personnel and equipment at this mission.', {
      name: 'Ceti Alpha V Khan',
      label: 'Ceti Alpha V (Khan)',
      at: CETI_ALPHA_V,
    }),
  ]),
  // The MAH copy shares this definition, by its card title. "When you complete this mission, flip it over.": the
  // back's clauses, after the " - ", are not modelled.
  defineCard('Ceti Alpha V Forge Settlement', [
    // The discard is the use's cost: with an empty hand there is no offer. The download goes to the hand ("Download:
    // … place it in your hand, and shuffle the remaining cards in your deck.", Play and Draw Cards › Important Game
    // Terms, p. 9), and the player plays To Rule in Hell on Ceti Alpha V from there.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your turn, you may discard a card from hand to download To Rule in Hell.',
        'mission',
        { kind: 'turnStarted' },
        [download(1, '{To Rule in Hell}', [titled('To Rule in Hell')]), shuffle()],
        {
          may: true,
          useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
          condition: thisMissionShowsFront(),
        },
      ),
    ),
  ]),
  defineCard('Rigel X Locate Mysterious Contact', [
    missionAbility(
      'Rigel X',
      'When six or more personnel begin a mission attempt here, you may draw two cards. If you do, your opponent may draw one extra dilemma and spend one extra in total cost on dilemmas.',
      ATTEMPT_BEGINS,
      {
        trigger: 'onAttemptStart',
        condition: { kind: 'attempting', query: { min: 6 } },
        change: { steps: [draw(2), changeDraw(1), changeSpend(1)], offer: { key: 'rigel-x', label: 'Draw 2 cards' } },
      },
    ),
  ]),
  defineCard('Sobi Felicium Dealer', [
    // "… You may take one card into hand for each different Commodity in your core, then place the remaining cards …"
    whenPlayed(
      'When you play this personnel, you may examine the top four cards of your deck. You may take one card into hand for each different Commodity in your core, then place the remaining cards on the bottom of your deck in any order.',
      {
        steps: [
          {
            kind: 'examine',
            count: 4,
            take: { kind: 'differentCoreKeyword', keyword: 'commodity' },
            mustTake: false,
            rest: 'bottomOrdered',
            may: true,
          },
        ],
        text: 'You may examine the top four cards of your deck. You may take one card into hand for each different Commodity in your core, then place the remaining cards on the bottom of your deck in any order.',
      },
    ),
  ]),
  defineCard('Kati', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, she is cost -2.',
      withRows({ title: 'Kati', family: 'ownCost' }, commandingTitled(KHAN, 2)),
    ),
  ]),
  defineCard('McPherson', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2.',
      withRows({ title: 'McPherson', family: 'ownCost' }, commandingTitled(KHAN, 2)),
    ),
  ]),
  defineCard('Otto', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2.',
      withRows({ title: 'Otto', family: 'ownCost' }, commandingTitled(KHAN, 2)),
    ),
  ]),
  defineCard('Marla McGivers Superior Woman', [
    costRule(
      'While you command {Khan Noonien Singh}, you may play this personnel at cost -1 to {Ceti Alpha V}.',
      withRows(
        { title: 'Marla McGivers Superior Woman', label: 'Marla McGivers', family: 'ownCost' },
        commandingTitledAt(KHAN, CETI_ALPHA_V, (printed) => printed - 1),
      ),
      WHILE_COST,
    ),
  ]),
  defineCard('Signs of Sentience', [
    // "To play this interrupt, stop your Android and your non-Android present together." (#2402) is the cost of each of
    // its orders, before "to" (Glossary › actions, p. 15), which the orders below pay. As a play requirement the rule
    // check warns while the player commands no unstopped Android and unstopped non-Android to stop; that the two are
    // present together is not checked.
    modifier(
      'To play this interrupt, stop your Android and your non-Android present together.',
      PLAYED,
      toPlay(
        allConditions(
          commands({ of: 'personnel', unstopped: true, species: 'android' }, 'an Android', { text: 'you command an unstopped Android' }),
          commands({ of: 'personnel', unstopped: true, where: (p) => !p.species.includes('android') }, 'a non-Android', {
            text: 'you command an unstopped non-Android',
          }),
        ),
      ),
    ),
    // An interrupt's orders (#2402), used from the hand: either use plays it (Rulebook v4, 2. Execute Orders, p. 10:
    // "This includes playing interrupts"), and pays the two stops of the play.
    ordered({
      text: "Take an Android from your discard pile and place it on the bottom of its owner's deck.",
      cost: SENTIENCE_COST,
      steps: [fromDiscardToDeckBottom('an Android', [{ types: ['personnel'], species: ['android'] }])],
    }),
    // The second order destroys "an event that costs less than the number of Androids revealed": no test of a destroy
    // reads a count of the revealed hand, so it stays unmodelled.
    unmodelledOrder('Order - Reveal your hand to destroy an event that costs less than the number of Androids revealed.'),
  ]),
];
