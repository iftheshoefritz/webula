// The card definitions of ATtS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, completedCount, rowAt, when } from '../modifiers/builders';
import { COST_RELATED, keywordEvent, standingCost } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE, selfGain } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { CostMission } from '../costModels/model';
import { costAction, costRule } from './costAbilities';
import { costFactsSource } from '../costModels/factsSource';
import { hasIcon, ownModel, plural } from '../costModels/titles/missionCount';
import { hasKeyword, isCompleted, isEvent, isPersonnelPlay, keywordEventRule, minusFor, missionRuleModel } from '../costModels/titles/missionRule';
import { missions } from '../tableView';
import { printedHeadquartersRule } from './placeAbilities';

export const ATtS: CardDefinition[] = [
  defineCard('Nadia Myers', [
    modifier(
      'While you command two completed space missions, this personnel is attributes +2.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => completedCount(view, 's') >= 2, 2)))
    ),
    // The bot's gain of the same clause as the row above (#2109). Part 2 of #2103 replaces that function row with
    // this one; until then `BotTableFacts.attributeTitles` keeps the bot from counting its attributes twice.
    selfGain(
      'While you command a completed space mission, this personnel gains Navigation.',
      { span: 'attemptingMission', skills: ['Navigation'], table: { count: 'completedMissions', missiontype: 's', min: 1 } }
    ),
    selfGain(
      'While you command two completed space missions, this personnel is attributes +2.',
      { span: 'attemptingMission', attrs: { integrity: 2, cunning: 2, strength: 2 }, table: { count: 'completedMissions', missiontype: 's', min: 2 } }
    ),
  ]),
  defineCard("B'hava'el Prevent Systemic Annihilation", [
    keywordEvent("B'hava'el", 'When you play a Paranoia event, if this mission is complete, that event is cost -1.'),
    costAction(
      'When you play a Paranoia event, if this mission is complete, that event is cost -1.',
      keywordEventRule("B'hava'el Prevent Systemic Annihilation", "B'hava'el", 'paranoia')
    ),
  ]),
  defineCard('Deep Space Station K-7 Monitor Federation Commerce', [
    // The placement on an opponent's mission or ship is not checked: the table has none.
    standingCost(
      'Deep Space Station K-7',
      "When you play an Infiltrator, if this mission is complete, that personnel is cost -1 and you may place him or her on an opponent's planet mission or aboard an opponent's ship.",
      COST_RELATED
    ),
    // "When you play an Infiltrator, if this mission is complete, that personnel is cost -1 and you may place
    // him or her on an opponent's planet mission or aboard an opponent's ship." The table has no opponent's
    // mission, so only the cost counts.
    costAction(
      "When you play an Infiltrator, if this mission is complete, that personnel is cost -1 and you may place him or her on an opponent's planet mission or aboard an opponent's ship.",
      missionRuleModel('Deep Space Station K-7 Monitor Federation Commerce', 'Deep Space Station K-7', (play, facts, slot) =>
        isCompleted(facts, slot) && isPersonnelPlay(play) && hasKeyword(play, 'infiltrator')
          ? minusFor(play, 1, 'Infiltrator, mission completed')
          : null)
    ),
  ]),
  defineCard('Quatal Prime Quiet Mining Colony', [
    printedHeadquartersRule('You may play [Maq] cards and equipment at this mission.'),
    standingCost('Quatal Prime', 'When you play an event on a mission, if each of your missions is Region: Demilitarized Zone, it is cost -1.', COST_RELATED),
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
      })
    ),
  ]),
  defineCard('Vance Sympathetic Pilot', [
    whenPlayed(
      'When you play this personnel, you may download {Not Easily Taken}.',
      playDownload('Not Easily Taken', titled('Not Easily Taken'))
    ),
  ]),
  defineCard('Accumulated Knowledge', [
    costAction(
      'When you play this event, it is cost -1 for each dilemma beneath your [SF] missions.',
      ownModel('Accumulated Knowledge', undefined, ({ play, facts }) => {
        const n = (facts.missions ?? []).filter(hasIcon('[sf]')).reduce((sum, m) => sum + m.dilemmasUnder, 0);
        return n > 0 ? { cost: play.printed - n, reason: `${plural(n, 'dilemma', 'dilemmas')} beneath your [SF] missions` } : null;
      })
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
      })
    ),
  ]),
  defineCard('Grid 296 Holographic Training Facility', [
    printedHeadquartersRule('You may play Holograms, equipment, and [NA] ships at this mission.'),
  ]),
];
