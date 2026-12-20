// The card definitions of TUC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { ABOUT_TO_MOVE, modifier } from './modifierAbilities';
import { rowAt, shipsAt, subtractWhen } from '../modifiers/builders';
import { scoreOnCompletion } from '../triggers/titles/completion';
import { COMPLETED, missionAbility, REVEALED } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { cardTitleOf } from '../cardTitle';
import { costAction, costRule } from './costAbilities';
import { discardEquipmentOrEventCost } from '../costModels/titles/ownCost';
import { mayCostModel } from '../costModels/titles/mayCost';
import { withAbility } from '../costModels/titles/counterLimit';
import { triggered } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { destroyEvents, downloadWithUsedSkill, score } from '../effectSteps';

const ASSAULT_OR_MANEUVER = ['assault', 'maneuver'];

export const TUC: CardDefinition[] = [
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
];
