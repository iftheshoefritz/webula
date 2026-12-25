// The card definitions of TUC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { ABOUT_TO_MOVE, groupAttemptGain, modifier } from './modifierAbilities';
import { rowAt, shipsAt, subtractWhen } from '../modifiers/builders';
import { scoreOnCompletion } from '../triggers/titles/completion';
import { COMPLETED, missionAbility, REVEALED } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { cardTitleOf } from '../cardTitle';
import { costAction, costRule } from './costAbilities';
import { discardEquipmentOrEventCost } from '../costModels/titles/ownCost';
import { mayCostModel } from '../costModels/titles/mayCost';
import { withAbility } from '../costModels/titles/counterLimit';
import { PERSONNEL_PLUS, triggered } from './actionAbilities';
import { ownTimedChangeTotal } from '../tableView';
import { unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { ordered, whenPlayed } from './effectAbilities';
import { triggerRow } from '../triggers/model';
import { chooseOne, destroyEvents, downloadWithUsedSkill, fromDiscardToHand, score } from '../effectSteps';

import { wonInvolvingThis } from '../triggers/titles/combat';

const ASSAULT_OR_MANEUVER = ['assault', 'maneuver'];

export const TUC: CardDefinition[] = [
  defineCard('Kerla Military Advisor', [
    // (#3062) A "may" whose use cost places him on the bottom of the draw deck, as Malcolm Reed Weapons Expert's order
    // does (#2841); then the top of the table's dilemma pile, the bot's (#2361) as Ja'chuq's, beneath the
    // non-headquarters mission the player picks. "The player with the higher total is the winner." (Other Important
    // Rules › Combat and Engagements, p. 14.) "A dilemma being placed beneath a mission for any reason is being overcome"
    // (Glossary › dilemmas, p. 17).
    triggered(
      { when: 'engagement.result' },
      triggerRow(
        "When you win an engagement involving this personnel, you may place him on the bottom of his owner's deck to choose one of your non-headquarters missions. The player on your left places the top card of his or her dilemma pile beneath that mission.",
        'table',
        { kind: 'engagementResult', where: wonInvolvingThis },
        [
          {
            kind: 'place',
            of: { kind: 'dilemmaPileTop', count: 1 },
            to: { kind: 'beneathMission', atText: 'one of your non-headquarters missions', notHeadquarters: true },
          },
        ],
        { may: true, useCost: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } }] },
      ),
    ),
  ]),
  defineCard('Kira Nerys Rescuer', [
    // (#2911) "You may choose one" is a "may" choice, whose Skip runs no option. The take is shown to all players
    // (Glossary › discarding, p. 17); with no [Baj] personnel in the discard pile it takes none, and a short deck
    // discards what it holds (Glossary › actions › Effects, p. 15). "Place … in your discard pile" from the deck is a
    // discard: "Discard means that the card comes from a player's hand or deck." (Play and Draw Cards › Important Game
    // Terms, p. 9).
    whenPlayed(
      'When you play this personnel, you may choose one: take up to two of your [Baj] personnel from your discard pile into hand; or place the bottom two cards of your deck in your discard pile.',
      {
        steps: [
          {
            ...chooseOne(
              {
                text: 'take up to two of your [Baj] personnel from your discard pile into hand',
                steps: [fromDiscardToHand(2, '[Baj] personnel', [{ types: ['personnel'], affiliations: ['bajoran'] }])],
              },
              {
                text: 'place the bottom two cards of your deck in your discard pile',
                steps: [{ kind: 'discard', of: { kind: 'drawDeckBottom', count: 2 } }],
              },
            ),
            may: true,
          },
        ],
        text: 'You may choose one: take up to two of your [Baj] personnel from your discard pile into hand; or place the bottom two cards of your deck in your discard pile.',
      },
    ),
  ]),
  defineCard('Hikaru Sulu Loyal Captain', [
    // The play place is not modelled. Another ship of the player's at the destination; the moving ship is not there yet.
    modifier(
      'When your ship this personnel is aboard is about to move to a mission where you command a ship, subtract 2 from the Range required.',
      ABOUT_TO_MOVE,
      rowAt(
        'aboard',
        'move',
        subtractWhen((m) => shipsAt(m, m.to).length > 0, 2),
      ),
    ),
  ]),
  defineCard('Debate Over Dinner', [
    // "Plays on a mission with no dilemmas beneath it (limit one per mission)."
    // (#2485) -1 to the Consume count of a dilemma revealed at the mission it is placed on, read by the bot's Resolve
    // (`consumeOf` of `attempt.ts`), which floors the count at 0. Rulebook v4, Glossary › Consume (p. 17): "X is
    // determined by the number of cards actually placed underneath the mission by this text."
    modifier(
      'When a Consume dilemma is revealed at this mission, place one less dilemma under this mission than that Consume dilemma indicates.',
      REVEALED,
      rowAt('missionCard', 'any', { consume: -1 }),
    ),
    scoreOnCompletion(
      'When a player completes this mission, he or she may score 5 points.',
      'missionCard',
      { where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex },
      5,
      { may: true },
    ),
  ]),
  defineCard('Aldea Aid Legendary Civilization', [
    // The opponents' half of the text is not checked: a solo table has no opponent's personnel.
    missionAbility(
      'Aldea',
      "When you complete this mission, place up to 12 total cost of your personnel involved beneath their owners' decks.",
      COMPLETED,
      { trigger: 'onComplete', completion: { kind: 'toDeckBottom', cap: 12 } },
    ),
  ]),
  defineCard('Gaila Arms Dealer', [
    // "At the start of each of your turns, you may take an equipment from beneath your {Ferenginar} and place it
    // in your discard pile to spend 4 additional counters this turn." A choice of the turn while Gaila is
    // commanded and Ferenginar is one of the missions. The table puts no equipment beneath a mission, so the
    // equipment is the player's word.
    {
      ...costRule(
        'you may take an equipment from beneath your {Ferenginar} and place it in your discard pile to spend 4 additional counters this turn.',
        {
          label: 'Gaila',
          family: 'limit',
          turnChoices: (facts) =>
            withAbility('gaila arms dealer', facts) &&
            (facts.missions ?? []).some((m) => cardTitleOf(m.name) === 'Ferenginar Financial Hub')
              ? [{ label: 'Equipment from Ferenginar: +4', limit: 4 }]
              : [],
        },
      ),
      rank: 10,
    },
  ]),
  defineCard('Kes Experienced Ocampa', [
    // "When you play this personnel, you may discard an equipment or event card from hand to make this
    // personnel cost -2." As Goran.
    costAction('When you play this personnel, you may discard an equipment or event from hand to make this personnel cost -2.', {
      label: 'Kes',
      family: 'ownCost',
      playCost: discardEquipmentOrEventCost,
    }),
    // (#2284) A user of the completion's cover (`cover: 'user'`) at a [DQ] mission. "Each player": the player's own
    // download only. "That skill" is a skill she provided to the cover (`usedSkill`); with two, either.
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete a [DQ] mission, each player may download a personnel with that skill.',
        'table',
        { kind: 'missionCompleted', cover: 'user', mission: { quadrant: 'd' } },
        [downloadWithUsedSkill('personnel with that skill', [{ types: ['personnel'] }])],
        { may: true },
      ),
    ),
  ]),
  defineCard('Laurence T. Stone Portmaster', [
    costAction(
      "You may play this personnel at cost +3 to place up to three of your [TOS] personnel who have a cost of 1 or less on the bottom of their owner's decks.",
      mayCostModel(3, 'Place three personnel'),
    ),
  ]),
  // (#2282) A user of the cover, offered while the player commands three Assault and/or Maneuver events in the core or on
  // a mission card, the events a destroy may take (`destroyEventCandidates`).
  defineCard('Azetbur Visionary Chancellor', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete a mission, you may destroy three of your Assault and/or Maneuver events to score 10 points.',
        'table',
        {
          kind: 'missionCompleted',
          cover: 'user',
          where: (_, { view }) =>
            view.events.filter((e) => e.place !== 'ship' && e.keywords.some((k) => ASSAULT_OR_MANEUVER.includes(k))).length >= 3,
        },
        [destroyEvents(3, 'Assault and/or Maneuver events', [{ types: ['event'], keywords: ASSAULT_OR_MANEUVER }]), score(10)],
        { may: true },
      ),
    ),
  ]),
  defineCard("Warrior's Resolve", [
    // (#2689) An interrupt's order, used from the hand, which plays it (Execute Orders, p. 10). The removal is one card of
    // the discard pile at random, with no pick, the cards removed from the game already left out (Glossary › selections,
    // p. 19: "shuffle together all eligible cards … and let your opponent indicate a single card, at random"); an empty
    // discard pile removes nothing (Glossary › actions › Effects, p. 15). A removed [Kli] personnel's printed cost goes
    // to the Range, Weapons and Shields of each [Kli] ship the player commands at the use, keyed to its ship, until
    // `nextTurn`; any other card gives none. The interrupt leaves the resolving zone for the bottom of the draw deck.
    ordered({
      text: "Randomly select a card in your discard pile to be removed from the game. If that card was a [Kli] personnel, add that personnel's cost to the attributes of each of your [Kli] ships until the end of turn. Place this interrupt on the bottom of your deck.",
      cost: [],
      toDeckBottom: true,
      steps: [
        { kind: 'removeFromGame', of: { kind: 'randomFromSource', source: { kind: 'discardPile' } } },
        {
          kind: 'modify',
          of: { kind: 'commandedShips', test: [{ types: ['ship'], affiliations: ['klingon'] }] },
          changes: {},
          byPickedCost: { test: [{ types: ['personnel'], affiliations: ['klingon'] }], on: ['range', 'weapons', 'shields'] },
          text: "if that card was a [Kli] personnel, add that personnel's cost to the attributes of each of your [Kli] ships until the end of turn",
        },
      ],
    }),
  ]),
  defineCard('Three of Twelve Specialty Drone', [
    // (#2966) Each unique personnel of her attempting group, she too, for the span of the attempt (Glossary › attempting
    // missions, p. 16).
    groupAttemptGain('While this personnel is attempting a mission, each of your unique personnel present is attributes +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      to: { unique: true },
    }),
  ]),
  defineCard('Synergy Drone', [
    // (#2974, 10c-1 of #2844) A mandatory response to a skill he gains (`skillGained`, Play and Draw Cards › Skills,
    // p. 9) that he did not have before the gain (the event's `alreadyHad`). "(limit +4)" bounds the total, not the uses,
    // as Tugat's (titw.ts): each is +1 until the end of the turn, so the row stands while his own changes of the turn and
    // the attempt total less than +4 (`ownTimedChangeTotal`). Not while he is stopped: he cannot use his game text then
    // (Glossary › stopped, p. 20).
    triggered(
      { when: 'skill.gained' },
      triggerRow(
        'When this personnel gains a skill he does not already have, he is attributes +1 until the end of the turn (limit +4).',
        'table',
        {
          kind: 'skillGained',
          self: true,
          where: (event, { view, source }) =>
            !event.alreadyHad && !!unstoppedPersonnel(view, source?.id) && ownTimedChangeTotal(view, source?.id, 'strength') < 4,
        },
        [{ kind: 'modify', of: { kind: 'thisCard' }, changes: PERSONNEL_PLUS(1), text: 'he is attributes +1 until the end of the turn' }],
      ),
    ),
  ]),
];
