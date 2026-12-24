// The card definitions of QP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';
import { triggered } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { stopEachUser } from '../effectSteps';
import { atThatMission } from '../triggers/titles/completion';
import { presentWithPersonnel, preventAboutTo } from '../triggers/titles/aboutTo';
import { rowIsNamed } from '../modifiers/words';

export const QP: CardDefinition[] = [
  defineCard('Christine Chapel Clandestine Vessel', [
    costAction(
      'You may play this personnel at cost +2 to make her gain all skills on a [TOS] personnel at this mission until the end of this turn.',
      mayCostModel(2, 'Gain skills'),
    ),
  ]),
  // (#2263) A bot dilemma placed on the mission (its pile model, `titles/completionCover.ts`): the completion half is
  // this row, from the mission card's placed cards, at the completed mission only. Mandatory, so no "may". It reads the
  // cover (`cover: 'any'`), so the completion asks for one whenever it lies on that mission.
  defineCard('Hostile Takeover', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When you complete this mission, stop each personnel that used a skill to complete that mission.',
        'missionCard',
        { kind: 'missionCompleted', cover: 'any', where: atThatMission },
        [stopEachUser()],
      ),
    ),
  ]),
  defineCard('Vash Duplicitous Damsel', [
    // "This personnel" (#2851): a prevent of her own pending kill or capture by a dilemma, the `brig` op (Other Important
    // Rules › Brig and Captives, p. 13), offered while an unstopped personnel titled Jean-Luc Picard is present with her
    // (`presentWithPersonnel`). "When you name a card, you do so by card title only, not subtitle." (Glossary › naming
    // cards, p. 18) The cost loses 5 points. The only "about to be killed" the table emits is a dilemma's pending kill,
    // so the row listens to that one. "When you play this personnel, each player may download {Jean-Luc Picard}." is not
    // modelled here.
    preventAboutTo(
      'When this personnel is about to be captured or killed, if Jean-Luc Picard is present, you may lose 5 points to prevent that.',
      'self',
      ['kill', 'brig'],
      (_event, { view, source }) => presentWithPersonnel(view, source?.id, (p) => rowIsNamed(p.row, 'Jean-Luc Picard')),
      [{ kind: 'score', points: -5 }],
      { self: true },
    ),
  ]),
];
