// The card definitions of ATtS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { ATTEMPT_BEGINS, COST_RELATED, keywordEvent, standingCost } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { changesFacedSelections, modifier, PLAYED, selfGain, WHILE } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { ordered, unmodelledOrder, whenPlayed } from './effectAbilities';
import { CostMission } from '../costModels/model';
import { costAction } from './costAbilities';
import { costFactsSource } from '../costModels/factsSource';
import { hasIcon, ownModel, plural } from '../costModels/titles/missionCount';
import { presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { hasAffiliation, hasWord } from '../modifiers/words';
import { counted } from '../modifiers/model';
import {
  hasKeyword,
  isCompleted,
  isEvent,
  isPersonnelPlay,
  keywordEventRule,
  minusFor,
  missionRuleModel,
} from '../costModels/titles/missionRule';
import { missionAt, missions, personnel, ships, thisMissionComplete, type Condition } from '../tableView';
import { rowAt, toPlay } from '../modifiers/builders';
import type { YourShipOf } from '../effectSteps';
import { printedHeadquartersRule } from './placeAbilities';
import { triggered, usedInAttempt } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { downloadEach, nameCard, shuffle, unstop } from '../effectSteps';

// Emergency Repairs (#2623): "a ship at a mission with span 4 or more", the printed span of the mission card.
const EMERGENCY_REPAIRS_REQUIREMENT: Condition = {
  holds: (reader) => ships(reader).some((s) => (missionAt(reader, s.missionIndex)?.span ?? 0) >= 4),
  text: () => 'you must command a ship at a mission with span 4 or more',
};
const SHIP_AT_SPAN_4: YourShipOf = { kind: 'yourShip', atMissionMinSpan: 4, text: 'your ship at a mission with span 4 or more' };

export const ATtS: CardDefinition[] = [
  defineCard('Jupiter Test Experimental Engine', [
    // (#2839, 20a of #2779) A mission row at the start of each of the player's turns ("1. Start of Turn", Turn Sequence,
    // p. 8), with the condition at its use, as Tellarite Cargo Lane's at the end of the turn. "The opponent on your
    // left's dilemma pile" is the table's, the bot's (#2361), as A British Tar's is. The top card goes face up beneath
    // the mission of this card title, with no pick; a placed dilemma is overcome ("A dilemma being placed beneath a
    // mission for any reason is being overcome", Glossary › dilemmas, p. 17). An empty pile places none. Not a "may",
    // so the trigger is mandatory.
    triggered(
      { turn: 'start' },
      triggerRow(
        "At the start of each of your turns, if this mission is complete, place the top card of the opponent on your left's dilemma pile beneath this mission.",
        'mission',
        { kind: 'turnStarted' },
        [{ kind: 'place', of: { kind: 'dilemmaPileTop', count: 1 }, to: { kind: 'beneathMission', title: 'Jupiter' } }],
        { condition: thisMissionComplete() },
      ),
    ),
  ]),
  // (#2928) "When you begin a mission attempt here" (Glossary › attempting missions, p. 16, 1.b: "\"When . . . begins a
  // mission attempt\" triggers process."), as it opens: the dilemmas beneath the player's missions counted as the attempt
  // began (`Attempt.beganBeneath`), so one overcome later changes nothing. Read where the practice attempt builds the
  // attempted mission's row (`requirementAttributesReductionOf`), so the bot's search and the cover step read the reduced
  // numbers after each `>`; it ends with the attempt, as the view's `attempt` does.
  defineCard('Terra Nova Reestablish Communications', [
    modifier(
      'When you begin a mission attempt here, reduce the attribute requirements of this mission by 1 (limit 10) for each dilemma beneath your missions until the end of the mission attempt.',
      ATTEMPT_BEGINS,
      rowAt('mission', 'self', {
        requirementAttributes: counted(
          ({ view, slot }) => (view.attempt?.missionIndex === slot.index ? (view.attempt.beganBeneath ?? 0) : 0),
          1,
          10,
        ),
      }),
    ),
  ]),
  defineCard('Regula Exact Vengeance', [
    // (#2926) Read where the table view builds its missions (`pointsChangeOf`): while this mission is complete, each
    // mission in the player's slots with a printed span of 4 or more, this one too, is worth 5 more, so the point box and
    // every "worth 40 or more" reader read the current points. A headquarters mission is worth no points, so it gains
    // none. Scoring stays manual.
    modifier(
      'While this mission is complete, each of your missions with span 4 or more is worth 5 more points.',
      WHILE,
      rowAt('mission', 'any', { points: ({ slot, mission }) => (slot.completed && (mission.span ?? 0) >= 4 ? 5 : 0) }),
    ),
  ]),
  defineCard('Khan Noonien Singh Superior Sleeper', [
    // (#2873) "If each of your missions is a planet mission": a headquarters mission is no planet mission, so it fails the
    // condition. A download goes to the hand (Play and Draw Cards › Important Game Terms, p. 9); "then place one of those
    // cards in your discard pile": the first card the player picks goes to the discard pile and the second stays in the
    // hand (`each`, #2320), so a download of one card discards it, as Kreetassa's routes do.
    whenPlayed(
      'When you play this personnel, if each of your missions is a planet mission, you may download two cards, then place one of those cards in your discard pile.',
      {
        steps: [
          downloadEach(
            2,
            'two cards',
            [{}],
            [{ to: { kind: 'discardPile' } }, { to: { kind: 'hand' } }],
            'then place the first you pick in your discard pile',
          ),
          shuffle(),
        ],
        condition: {
          kind: 'table',
          holds: (r) => missions(r).every((m) => m.type === 'p'),
          text: () => 'each of your missions is a planet mission',
        },
        text: 'You may download two cards, then place one of those cards in your discard pile.',
      },
    ),
  ]),
  defineCard('Emergency Repairs', [
    // (#2623) The play requirement: the rule check warns on a play without it, and each order shows it as its condition.
    modifier(
      'To play this interrupt, you must command a ship at a mission with span 4 or more.',
      PLAYED,
      toPlay(EMERGENCY_REPAIRS_REQUIREMENT),
    ),
    // Three orders of an interrupt, each used from the hand, which plays it (Execute Orders, p. 10). "That ship" of each is
    // the player's pick at that order's use, among their ships at a mission of span 4 or more; the ship the requirement
    // found is not recorded. The first is not modelled: the table holds no personnel on a dilemma.
    unmodelledOrder('Order - Place your personnel on a dilemma aboard that ship. (Remove that dilemma from the game.)'),
    // Out of the game (Glossary › remove from the game, p. 19), not to the discard pile as a removed Damage card goes.
    ordered({
      text: 'Remove a Damage card on that ship from the game.',
      cost: [],
      condition: { kind: 'table', ...EMERGENCY_REPAIRS_REQUIREMENT },
      steps: [{ kind: 'removeDamage', ship: SHIP_AT_SPAN_4, removeFromGame: true }],
    }),
    // Kept until `nextTurn` (the table's `turnTimed`), as Full Throttle's.
    ordered({
      text: 'Make that ship Range +4 until the end of this turn.',
      cost: [],
      condition: { kind: 'table', ...EMERGENCY_REPAIRS_REQUIREMENT },
      steps: [{ kind: 'modify', of: SHIP_AT_SPAN_4, changes: { range: 4 }, text: 'make that ship Range +4 until the end of this turn' }],
    }),
  ]),
  defineCard('Nadia Myers', [
    selfGain('While you command a completed space mission, this personnel gains Navigation.', {
      span: 'attemptingMission',
      skills: ['Navigation'],
      table: { count: 'completedMissions', missiontype: 's', min: 1 },
    }),
    selfGain('While you command two completed space missions, this personnel is attributes +2.', {
      span: 'attemptingMission',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      table: { count: 'completedMissions', missiontype: 's', min: 2 },
    }),
  ]),
  defineCard("B'hava'el Prevent Systemic Annihilation", [
    keywordEvent("B'hava'el", 'When you play a Paranoia event, if this mission is complete, that event is cost -1.'),
    costAction(
      'When you play a Paranoia event, if this mission is complete, that event is cost -1.',
      keywordEventRule("B'hava'el Prevent Systemic Annihilation", "B'hava'el", 'paranoia'),
    ),
  ]),
  defineCard('Deep Space Station K-7 Monitor Federation Commerce', [
    // The placement on an opponent's mission or ship is not checked: the table has none.
    standingCost(
      'Deep Space Station K-7',
      "When you play an Infiltrator, if this mission is complete, that personnel is cost -1 and you may place him or her on an opponent's planet mission or aboard an opponent's ship.",
      COST_RELATED,
    ),
    // "When you play an Infiltrator, if this mission is complete, that personnel is cost -1 and you may place
    // him or her on an opponent's planet mission or aboard an opponent's ship." The table has no opponent's
    // mission, so only the cost counts.
    costAction(
      "When you play an Infiltrator, if this mission is complete, that personnel is cost -1 and you may place him or her on an opponent's planet mission or aboard an opponent's ship.",
      missionRuleModel('Deep Space Station K-7 Monitor Federation Commerce', 'Deep Space Station K-7', (play, facts, slot) =>
        isCompleted(facts, slot) && isPersonnelPlay(play) && hasKeyword(play, 'infiltrator')
          ? minusFor(play, 1, 'Infiltrator, mission completed')
          : null,
      ),
    ),
  ]),
  defineCard('Quatal Prime Quiet Mining Colony', [
    printedHeadquartersRule('You may play [Maq] cards and equipment at this mission.'),
    standingCost(
      'Quatal Prime',
      'When you play an event on a mission, if each of your missions is Region: Demilitarized Zone, it is cost -1.',
      COST_RELATED,
    ),
    // "When you play an event on a mission, if each of your missions is Region: Demilitarized Zone, it is
    // cost -1." An event placed on a mission card.
    costAction(
      'When you play an event on a mission, if each of your missions is Region: Demilitarized Zone, it is cost -1.',
      missionRuleModel('Quatal Prime Quiet Mining Colony', 'Quatal Prime', (play, facts) => {
        const slots = missions(costFactsSource(facts));
        return isEvent(play) &&
          play.onMissionIndex !== undefined &&
          slots.length > 0 &&
          slots.every((m) => m.regions.includes('demilitarized zone'))
          ? minusFor(play, 1, 'event on a mission, every mission in the Demilitarized Zone')
          : null;
      }),
    ),
  ]),
  defineCard('Vance Sympathetic Pilot', [
    whenPlayed(
      'When you play this personnel, you may download {Not Easily Taken}.',
      playDownload('Not Easily Taken', titled('Not Easily Taken')),
    ),
  ]),
  defineCard('Accumulated Knowledge', [
    costAction(
      'When you play this event, it is cost -1 for each dilemma beneath your [SF] missions.',
      ownModel('Accumulated Knowledge', undefined, ({ play, facts }) => {
        const n = (facts.missions ?? []).filter(hasIcon('[sf]')).reduce((sum, m) => sum + m.dilemmasUnder, 0);
        return n > 0 ? { cost: play.printed - n, reason: `${plural(n, 'dilemma', 'dilemmas')} beneath your [SF] missions` } : null;
      }),
    ),
    // A response of the core (#2499, part A of #2474), offered on a dilemma's pending stop that takes at least one
    // unstopped [SF] personnel. "Prevent that" is the stop of the [SF] personnel alone (`preventsEach`): the others of
    // the action are still stopped. The cost destroys the event. "In the case of dilemmas, "prevent" response actions
    // can be taken before or after any action of the dilemma." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When any number of your [SF] personnel are about to be stopped by a dilemma, you may destroy this event to prevent that.',
      'core',
      ['stop'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasAffiliation(p, 'starfleet');
        }),
      [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      { preventsEach: true },
    ),
  ]),
  defineCard('Danica Erickson Well Read', [
    // The table chooses the [SF] mission with the most dilemmas beneath it, the first on a tie: always the player's
    // best choice (#2904).
    costAction(
      'When you play this personnel, choose a [SF] mission you command. This personnel is cost -1 for each dilemma beneath that mission.',
      ownModel('Danica Erickson Well Read', 'Danica Erickson', ({ play, facts }) => {
        const best = (facts.missions ?? [])
          .filter(hasIcon('[sf]'))
          .reduce<CostMission | null>((top, m) => (!top || m.dilemmasUnder > top.dilemmasUnder ? m : top), null);
        return best && best.dilemmasUnder > 0
          ? { cost: play.printed - best.dilemmasUnder, reason: `${plural(best.dilemmasUnder, 'dilemma', 'dilemmas')} beneath ${best.name}` }
          : null;
      }),
    ),
  ]),
  defineCard('Grid 296 Holographic Training Facility', [
    printedHeadquartersRule('You may play Holograms, equipment, and [NA] ships at this mission.'),
  ]),
  // (#2507) A core row on the completion (attempting missions 5.d), as Building a Bridge's. "At that mission" is the
  // event's mission, as Krem Unidentified Pirate's unstop. Glossary › stopped (p. 19–20) bars a stopped card's use for a
  // requirement, but the card text itself names the species of the stopped personnel, so the pick reads it.
  defineCard('Respect in Diversity', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When you complete a mission, you may unstop any number of your stopped [SF] personnel at that mission. They must each be a different species.',
        'core',
        { kind: 'missionCompleted' },
        [
          unstop(0, 'stopped [SF] personnel at that mission', [{ types: ['personnel'], affiliations: ['starfleet'] }], {
            at: 'eventMission',
            anyNumber: true,
            differentSpecies: true,
          }),
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Perilous Proposal', [
    // An interrupt of the hand (#2599), a "While" one, with no cost: the verb replace on the faced dilemma's
    // requirements, as Ascertain's, at a mission of printed span 4 or more (`minSpan`).
    usedInAttempt({
      text: "While your [Fed] personnel is facing a dilemma at a mission with span 4 or more, replace all levels of any one skill in that dilemma's requirements with 2 Astrometrics.",
      label: 'Replace a skill with 2 Astrometrics',
      window: 'facingDilemma',
      source: 'hand',
      mission: { minSpan: 4 },
      who: [{ types: ['personnel'], affiliations: ['federation'] }],
      steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Astrometrics', level: 2 } }],
    }),
  ]),
  defineCard("T'Pol Overbearing Observer", [
    // A prevent of the table (#2846, part 5a-1 of #2764), offered on a dilemma's pending stop of an unstopped [SF]
    // personnel present with her (`presentWithSource`), for the one the use names (`preventsOne`). "This mission" is
    // the mission of the attempt, where she is: an [SF] mission (its affiliation icons), with a dilemma beneath it of
    // the printed cost of the dilemma that acts (`dilemmaCost` of the event). The cost discards a card of the hand. "In
    // the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
    // (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When your [SF] personnel present is about to be stopped by a dilemma at a [SF] mission, if a dilemma beneath this mission has the same cost as that dilemma, you may discard a card from hand to prevent that.',
      'table',
      ['stop'],
      (event, { view, source }) => {
        const mission = view.missions[event.missionIndex];
        return (
          !!mission?.icons.includes('[sf]') &&
          mission.underMission.some((d) => d.type === 'dilemma' && d.cost === event.dilemmaCost) &&
          event.cards.some((c) => {
            const p = unstoppedPersonnel(view, c.id);
            return !!p && presentWithSource(view, source, p.id) && hasAffiliation(p, 'starfleet');
          })
        );
      },
      [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Hoshi Sato Damaged Linguist', [
    // (#2949) Step 1.b of the attempt, "your personnel begin a mission attempt" (Glossary › attempting missions, p. 16):
    // offered while she is among the attempting personnel at a mission whose regions hold Delphic Expanse, with a
    // non-Human present with her (Other Important Rules › Present, p. 13). The use names that personnel
    // (`presentSubject` of `notSpecies`), and she gains one of his or her skills, the player's pick, until the end of the
    // attempt (`Attempt.timed`).
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        'When this personnel begins a mission attempt at a Region: Delphic Expanse mission, she may gain a skill from a non-Human present until the end of the mission attempt.',
        'table',
        {
          kind: 'attemptStarted',
          where: (event, { view, source }) =>
            !!source &&
            event.personnel.includes(source.id) &&
            !!view.missions[event.missionIndex]?.regions.includes('delphic expanse') &&
            personnel(view, { unstopped: true }).some((p) => presentWithSource(view, source, p.id) && !hasWord(p.row?.species, 'human')),
        },
        [
          {
            kind: 'modify',
            of: { kind: 'thisCard' },
            changes: {},
            gainsSkillOf: { kind: 'presentSubject', test: [{ types: ['personnel'], notSpecies: ['human'] }] },
            until: 'attempt',
            text: 'gain a skill from a non-Human present until the end of the mission attempt',
          },
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Wixiban Old Friend', [
    // (#2954, 7c-1 of #2792) The region he names as he is played is kept on his card while he stays in play
    // (`CardInstance.namedInPlay`). "When this personnel attempts a mission in that region" is step 1.b of Glossary ›
    // attempting missions (p. 16), the `attemptStarted` event with him among its personnel, at a mission whose regions hold
    // the named one. Not a "may", so the trigger is mandatory. The gained skill he has already is one more level
    // ("Important Game Terms" › Skills, p. 9). Both changes are on `Attempt.timed`, which the end of the attempt clears.
    whenPlayed('When you play this personnel, name a region.', {
      text: 'When you play this personnel, name a region.',
      steps: [nameCard({ kind: 'region' }, 'inPlay')],
    }),
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        "When this personnel attempts a mission in that region, add the span of that mission to his Cunning and he gains one level of each skill in that mission's requirements. These effects last until the end of the mission attempt.",
        'table',
        {
          kind: 'attemptStarted',
          where: (event, { view, source }) =>
            !!source?.named &&
            event.personnel.includes(source.id) &&
            !!view.missions[event.missionIndex]?.regions.includes(source.named.toLowerCase()),
        },
        [
          {
            kind: 'modify',
            of: { kind: 'thisCard' },
            changes: {},
            bySpanOfAttemptedMission: ['cunning'],
            gainsRequirementSkillsOfAttemptedMission: true,
            until: 'attempt',
            text: "add the span of that mission to his Cunning and he gains one level of each skill in that mission's requirements",
          },
        ],
      ),
    ),
  ]),
  defineCard('Rossi', [
    // A counted gain (#2965) at a mission that prints the [SF] icon: the dilemmas beneath it as the attempt starts.
    selfGain('While attempting a [SF] mission, this personnel is attributes +1 for each dilemma beneath this mission (limit +5).', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      mission: { missionIcons: ['[sf]'] },
      per: { count: 'dilemmasBeneath' },
      limit: 5,
    }),
  ]),
  defineCard('Jonathan Archer Novice Mediator', [
    // (#2827) Overrun's change (#2435), standing: "your [SF] mission" prints the [SF] icon. A random order is not a selection
    // the player can make, so the Resolve of such a dilemma is made by hand, as with Overrun.
    changesFacedSelections(
      'While this personnel is facing a dilemma at your [SF] mission, if there is a dilemma beneath this mission, each random selection made by the faced dilemma is your choice.',
      { mission: { missionIcons: ['[sf]'], minBeneath: 1 }, to: 'randomIsPlayerChoice' },
    ),
  ]),
];
