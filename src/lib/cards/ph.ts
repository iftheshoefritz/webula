// The card definitions of Ph, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { changeDraw, changeSpend, discardFromHand, download, draw, shuffle } from '../effectSteps';
import { attributes, completedCount, incompleteNonHeadquarters, rowAt, vidiian, when } from '../modifiers/builders';
import { each } from '../modifiers/model';
import { hasAffiliation, isPersonnel } from '../modifiers/words';
import { titleMatches } from '../playPlaces/words';
import { ATTEMPT_BEGINS, missionAbility, scoreOnComplete, standingCost, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, ALWAYS, modifier, mustCommand, WHILE, selfGain } from './modifierAbilities';
import { resolvedAs } from './effectAbilities';
import { cardTitleOf } from '../cardTitle';
import { costFactsSource } from '../costModels/factsSource';
import { costRule } from './costAbilities';
import { count } from '../tableView';
import { firstVidiianPersonnel, isVidiianPersonnel, minusFor, missionRuleModel } from '../costModels/titles/missionRule';
import { missionsShareSkill } from '../costModels/titles/counterLimit';
import { printedHeadquartersRule } from './placeAbilities';

const VIDIIAN_SHIP = 'This ship is Range -1 and Weapons +1 for each completed mission you command.';

export const Ph: CardDefinition[] = [
  defineCard('Bridon', [
    // Bridon, [Vid], is +1 himself.
    modifier(
      'While you do not command a completed mission, each of your [Vid] personnel present is attributes +1.',
      WHILE,
      rowAt('group', 'group', attributes(when(({ view, target }) => isPersonnel(target) && hasAffiliation(target, 'vidiian') && completedCount(view) === 0, 1)))
    ),
  ]),
  defineCard('Drenol', [
    modifier(
      'This personnel is Cunning +1 and Strength +1 for each incomplete non-headquarters mission you command.',
      ALWAYS,
      rowAt('self', 'self', each(['cunning', 'strength'], ({ view }) => incompleteNonHeadquarters(view)))
    ),
  ]),
  defineCard('Motura Eminent Sculptor', [
    modifier(
      'While you command fewer than two completed missions, this personnel is attributes +1.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => completedCount(view) < 2, 1)))
    ),
    // The bot's gain of the same clause as the row above (#2109). Part 2 of #2103 replaces that function row with
    // this one; until then `BotTableFacts.attributeTitles` keeps the bot from counting its attributes twice.
    selfGain(
      'While you command fewer than two completed missions, this personnel is attributes +1.',
      { span: 'attemptingMission', attrs: { integrity: 1, cunning: 1, strength: 1 }, table: { count: 'completedMissions', max: 1 } }
    ),
  ]),
  defineCard('Nirata', [
    // Read as Drenol.
    modifier(
      'This personnel is Integrity +1 and Cunning +1 for each incomplete non-headquarters mission you command.',
      ALWAYS,
      rowAt('self', 'self', each(['integrity', 'cunning'], ({ view }) => incompleteNonHeadquarters(view)))
    ),
  ]),
  defineCard('Vidiian Cruiser', [modifier(VIDIIAN_SHIP, ALWAYS, rowAt('self', 'self', vidiian))]),
  defineCard('Vidiian Interceptor', [modifier(VIDIIAN_SHIP, ALWAYS, rowAt('self', 'self', vidiian))]),
  defineCard('Redemption Medical Vessel', [
    // The clause on an opponent's cards is not modelled.
    modifier(
      'When this ship is about to move between two missions, those missions are considered to be in the same quadrant and cards an opponent owns cannot increase their span total.',
      ABOUT_TO_MOVE,
      rowAt('moveShip', 'move', { quadrantWaiver: () => true })
    ),
  ]),
  defineCard('Face Off', [mustCommand('event', 3, '[Vid]')]),
  // #2022: the cost places two cards of the hand on the bottom of the draw deck in the order picked; the download
  // takes one card for each of the player's mission slots marked completed, none with no mission completed. The card
  // data writes the keywords "Capture." and "Punishment.".
  defineCard('Sulan Chief Surgeon', [
    {
      clause: 'Order - Place two cards from hand on the bottom of your deck to download a Capture or Punishment card for each completed mission you command.',
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: 'Place two cards from hand on the bottom of your deck to download a Capture or Punishment card for each completed mission you command.',
          cost: { kind: 'placeFromHandOnBottom', count: 2, text: 'two cards' },
          steps: [download({ kind: 'perCompletedMission', each: 1 }, 'a Capture or Punishment card', [{ keywords: ['capture', 'punishment'] }]), shuffle()],
        },
      },
    },
  ]),
  defineCard('Ilari Oust Warlord', [
    scoreOnComplete('Ilari', 'When you complete this mission, if each of your personnel here is of the same affiliation, score 5 points.', { kind: 'hereOneAffiliation' }, 5),
  ]),
  defineCard('Class 9 Nebula Bypass Disputed Region', [
    missionAbility(
      'Class 9 Nebula',
      'When you begin a mission attempt here, if all of your personnel involved are of the same affiliation, subtract one from the number of dilemmas your opponent may draw and one from the total cost they may spend on dilemmas.',
      ATTEMPT_BEGINS,
      { trigger: 'onAttemptStart', condition: { kind: 'attempting', query: { oneAffiliation: true } }, change: { steps: [changeDraw(-1), changeSpend(-1)] } }
    ),
  ]),
  defineCard('Vidiia Locus of Infection', [
    printedHeadquartersRule('You may play [Vid] cards, [NA] cards, and equipment at this mission.'),
    standingCost('Vidiia', 'While you command fewer than seven personnel, the first [Vid] personnel you play each turn is cost -2.', WHILE_COST),
    // "While you command fewer than seven personnel, the first [Vid] personnel you play each turn is cost -2."
    // (#1750) The count is the unstopped personnel of every away team and crew before the play, never the
    // brig (`CostFacts.commanded`).
    costRule(
      'While you command fewer than seven personnel, the first [Vid] personnel you play each turn is cost -2.',
      missionRuleModel('Vidiia Locus of Infection', 'Vidiia', (play, facts) => {
        const source = costFactsSource(facts);
        const n = count(source, { of: 'personnel', unstopped: true });
        return isVidiianPersonnel(play) && n < 7 && firstVidiianPersonnel.holds(source)
          ? minusFor(play, 2, `${firstVidiianPersonnel.text(source)}, ${n} personnel commanded`)
          : null;
      }),
      WHILE_COST
    ),
  ]),
  defineCard('Danara Pel Loving Life', [
    {
      clause: 'You may play this personnel aboard the same ship or on the same planet where you command The Doctor.',
      is: 'continuous',
      opens: { play: true },
      model: {
        concern: 'place',
        row: {
          places: (_card, table, add) =>
            table.slots.forEach((s, i) => {
              if (s.awayTeam.some((c) => titleMatches(c, 'the doctor'))) add.slot(i);
              for (const ship of s.ships) if (ship.crew.some((c) => titleMatches(c, 'the doctor'))) add.crew(ship.id);
            }),
        },
      },
    },
  ]),
  defineCard('Downfallen Civilization', [
    // "To play this event, you must command a Medical Vidiian. Discard a card from hand to draw two cards (or
    // draw three cards if you do not command a completed mission). Destroy this event."
    resolvedAs('To play this event, you must command a Medical Vidiian. Discard a card from hand to draw two cards (or draw three cards if you do not command a completed mission). Destroy this event.', [discardFromHand(1), draw(2, { withoutCompleted: 3 })]),
  ]),
  defineCard('Vidiian Organ Bank', [
    resolvedAs('To play this event, you must command three [Vid] personnel. Exchange a [Vid] personnel in hand with a [Vid] personnel you command and own. Destroy this event. While you command two completed missions, this card gains Recall: 1. <i>(While this event is in your discard pile, you may play it from your discard pile at cost +1, then remove it from the game.)</i>', [{ kind: 'exchange', affiliation: 'vidiian', replacedTo: 'hand' }]),
    costRule(
      'While you command two completed missions, this card gains Recall: 1. <i>(While this event is in your discard pile, you may play it from your discard pile at cost +1, then remove it from the game.)</i>',
      {
        // "While you command two completed missions, this event gains Recall: 1."
        family: 'ownCost',
        recall: (facts) => ((facts.missions ?? []).filter((m) => m.completed).length >= 2 ? 1 : null),
      },
      WHILE_COST
    ),
  ]),
  defineCard('Ledos Preserve Isolated Culture', [
    // Ledos (#1755): "At the start of your first turn, if you command fewer than two headquarters missions and
    // none of your missions require the same skill, spend an additional 5 counters that turn." Decided once,
    // at the Draw 7 tap, and kept on the opening hand's log entry.
    costRule(
      'At the start of your first turn, if you command fewer than two headquarters missions and none of your missions require the same skill, spend an additional 5 counters that turn.',
      {
        label: 'Ledos',
        family: 'limit',
        firstTurnGrant: (facts) => {
          const missions = (facts.missions ?? []).filter((m) => m.name);
          if (!missions.some((m) => cardTitleOf(m.name) === 'Ledos Preserve Isolated Culture')) return null;
          if (missions.filter((m) => m.type === 'h').length >= 2) return null;
          if (missionsShareSkill(missions)) return null;
          return { amount: 5, reason: 'fewer than two headquarters, and no two missions require the same skill' };
        },
      }
    ),
  ]),
];
