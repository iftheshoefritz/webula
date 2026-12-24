// The card definitions of ID, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, otherCommanded, rowAt, when } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { presentWithEquipment, preventAboutTo, stoppableFacingDilemma } from '../triggers/titles/aboutTo';
import { ONCE_EACH_TURN } from '../useLimit';
import { changeDraw, changeSpend } from '../effectSteps';
import { ATTEMPT_BEGINS, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';

export const ID: CardDefinition[] = [
  defineCard('Doran', [
    // Doran counts the other [Car] personnel: his printed affiliation is not Cardassian, so two Dorans do not
    // satisfy each other. The skill and the icon are not modelled here.
    modifier(
      'While you command three [Car] personnel, this personnel is attributes +1, gains Archaeology, and becomes [Car].',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => otherCommanded(c, (p) => hasAffiliation(p, 'cardassian')) >= 3, 1))),
    ),
  ]),
  defineCard('Alpha 5 Approach Transport Crash Survivor', [
    // Only the player's own attempts: the table has no opponent's attempt. In a bot game the change is to the
    // bot's numbers; the bot always takes it.
    missionAbility(
      'Alpha 5 Approach',
      "When a player's personnel begin a mission attempt with five or less personnel, the player to the left of that player may draw six extra dilemmas and spend six extra on dilemmas.",
      ATTEMPT_BEGINS,
      {
        trigger: 'onAttemptStart',
        condition: { kind: 'attempting', query: { max: 5 } },
        change: { steps: [changeDraw(6), changeSpend(6)] },
        anywhere: true,
      },
    ),
  ]),
  defineCard('Hypospray', [
    // A prevent of the table (#2850), an equipment's, offered on a dilemma's pending kill of an unstopped personnel
    // present with it (`presentWithEquipment`), for that one personnel (`preventsOne`). "Stop that personnel and your
    // Medical personnel present" is the cost: a Medical personnel in the same away team or crew as that personnel, never
    // him (`presentWithSubject`), then that personnel (`instead: 'stop'` with `insteadIsCost`, as Empathic Touch's). One
    // who cannot be stopped cannot pay it (Glossary › actions › Effects, p. 15). The IDR printing shares the title, and
    // the row.
    preventAboutTo(
      'When your personnel present is about to be killed by a dilemma, you may stop that personnel and your Medical personnel present to prevent that. You may do this only once each turn.',
      'table',
      ['kill'],
      (event, { view, source }) => event.cards.some((c) => presentWithEquipment(view, source, c.id) && stoppableFacingDilemma(view, c.id)),
      [
        {
          kind: 'stop',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], skills: ['medical'] }],
            text: 'your Medical personnel present',
            presentWithSubject: true,
          },
        },
      ],
      { preventsOne: true, instead: 'stop', insteadIsCost: true, limit: ONCE_EACH_TURN },
    ),
  ]),
];
