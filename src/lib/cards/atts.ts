// The card definitions of ATtS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { COST_RELATED, keywordEvent, standingCost } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { selfGain } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { CostMission } from '../costModels/model';
import { costAction, costRule } from './costAbilities';
import { costFactsSource } from '../costModels/factsSource';
import { hasIcon, ownModel, plural } from '../costModels/titles/missionCount';
import { preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { hasAffiliation } from '../modifiers/words';
import {
  hasKeyword,
  isCompleted,
  isEvent,
  isPersonnelPlay,
  keywordEventRule,
  minusFor,
  missionRuleModel,
} from '../costModels/titles/missionRule';
import { missions } from '../tableView';
import { printedHeadquartersRule } from './placeAbilities';
import { triggered, usedInAttempt } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { unstop } from '../effectSteps';

export const ATtS: CardDefinition[] = [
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
    // "When you play this personnel, you may choose a [SF] mission you command. If you do, she is cost -1
    // for each dilemma beneath that mission." The table takes the one with the most, the first on a tie.
    costRule(
      'This personnel is cost -1 for each dilemma beneath that mission.',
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
];
