import { firstThisTurn, missionAt } from '../../tableView';
import { costFactsSource } from '../factsSource';
import { CostFacts, CostModel, CostPlay, CostTurnPlay, ModelCost } from '../model';
import { atMission, withRows } from '../rows';

// The helpers of the cost models of the missions whose text prices the play of another card (#1752), each one cost row of the mission (#1888). The
// registry asks the mission of each of the player's slots, once per title (`missionCostsOf`). The facts are the table before the move, so
// "the first … each turn" reads the cards played earlier this turn (`CostFacts.plays`), whatever they
// cost, and a cancelled play is no play. A play the log recorded before #1752 has no species, skills or
// quadrant, and passes no test that reads them.
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

export const isEvent = (play: Pick<CostPlay, 'type'>): boolean => play.type === 'event';

export const hasKeyword = (play: CostPlay, ...keywords: string[]): boolean => (play.keywords ?? []).some((k) => keywords.includes(k));

export const isCompleted = (facts: CostFacts, slot: number): boolean => missionAt(costFactsSource(facts), slot)?.completed === true;

export const minusFor = (play: CostPlay, amount: number, reason: string): ModelCost => ({ cost: play.printed - amount, reason });

/** The mission rule of `title`: the cost `cost` sets on a play while the mission is in the player's slot `slot`. */
export const missionRuleModel = (
  title: string,
  label: string,
  cost: (play: CostPlay, facts: CostFacts, slot: number) => ModelCost | null,
): CostModel =>
  withRows(
    { title, label, family: 'missionRule' },
    atMission(({ play, facts, slot }) => cost(play, facts, slot ?? 0)),
  );

/** "When you play a <keyword> event, if this mission is complete, that event is cost -1." */
export const keywordEventRule = (title: string, label: string, ...keywords: string[]): CostModel =>
  missionRuleModel(title, label, (play, facts, slot) =>
    isCompleted(facts, slot) && isEvent(play) && hasKeyword(play, ...keywords)
      ? minusFor(play, 1, `${keywords.join(' or ')} event, mission completed`)
      : null,
  );

export const isPersonnelPlay = (play: Pick<CostPlay, 'type'>): boolean => play.type === 'personnel';

export const isAndroid = (play: Pick<CostPlay, 'type' | 'species'>): boolean => (play.species ?? []).includes('android');

export const isDiplomacyPersonnel = (play: Pick<CostPlay, 'type' | 'skills'>): boolean =>
  isPersonnelPlay(play) && (play.skills ?? []).includes('diplomacy');

/** The quadrant of the slot a play lands at, lowercased, or ''. */
export const landingQuadrant = (play: CostPlay, facts: CostFacts): string =>
  missionAt(costFactsSource(facts), play.missionIndex)?.quadrant ?? '';

const isDeltaPersonnel = (play: Pick<CostTurnPlay, 'type' | 'quadrant'>): boolean => isPersonnelPlay(play) && play.quadrant === 'd';

export const isVidiianPersonnel = (play: Pick<CostTurnPlay, 'type' | 'affiliation'>): boolean =>
  isPersonnelPlay(play) && play.affiliation === 'vidiian';

// "The first … each turn" (`firstThisTurn`), with the words of each reason.
export const firstDeltaPersonnel = firstThisTurn(isDeltaPersonnel, 'personnel at a [DQ] mission');
export const firstAndroid = firstThisTurn(isAndroid, 'Android');
export const firstDiplomacyPersonnel = firstThisTurn(isDiplomacyPersonnel, 'Diplomacy personnel');
export const firstVidiianPersonnel = firstThisTurn(isVidiianPersonnel, '[Vid] personnel');
