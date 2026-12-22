// The card definitions of In, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { commands, missions as viewMissions } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { usedInAttempt } from './actionAbilities';
import { modifier, WHILE } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { removeDilemmaFromGame } from '../effectSteps';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { costAction } from './costAbilities';
import { ownWhen, withRows } from '../costModels/rows';

export const In: CardDefinition[] = [
  defineCard('Pi Off Course', [
    // A solo table has no opponent ship.
    modifier(
      'While an opponent does not command a ship at a Region: Neutral Zone mission, for each Region: Neutral Zone mission you command, this ship is Range +1 (limit +3).',
      WHILE,
      rowAt('self', 'self', {
        range: counted(
          ({ view }) =>
            viewMissions(view).filter((m) =>
              String(m.card?.row?.keywords ?? '')
                .toLowerCase()
                .includes('region: neutral zone'),
            ).length,
          1,
          3,
        ),
      }),
    ),
  ]),
  defineCard('Dulmer Temporal Investigator', [
    whenPlayed('When you play this personnel, you may download {Lucsly}.', playDownload('Lucsly', titled('Lucsly'))),
  ]),
  defineCard('Lucsly Temporal Investigator', [
    whenPlayed('When you play this personnel, you may download {Dulmer}.', playDownload('Dulmer', titled('Dulmer'))),
  ]),
  defineCard('Borg Nanoprobes', [
    // "Order - Destroy this equipment to choose a dilemma with no cards on it in your core or on your mission and remove
    // it from the game." (#2013) "Your mission" is any mission of the player's, not only the one where the equipment
    // stands: the Glossary defines "this mission" by location (p. 19), and the text says "your". Its other clauses, the
    // play discount and the prevention of a lost command, are not modelled.
    ordered({
      text: 'Destroy this equipment to choose a dilemma with no cards on it in your core or on your mission and remove it from the game.',
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [removeDilemmaFromGame()],
    }),
    // "When you play this equipment, if you command a Borg personnel, it is cost -2." The table checks it.
    costAction(
      'When you play this equipment, if you command a Borg personnel, it is cost -2.',
      withRows({ title: 'Borg Nanoprobes', family: 'ownCost' }, ownWhen(commands(commandedPersonnel({ species: 'borg' }), 'a Borg'), 2)),
    ),
  ]),
  defineCard("I'm a Doctor, Not a Bricklayer", [
    // Only the first clause (#2598), an interrupt of the hand, a "While" one with no limit: two levels of Geology
    // (Play and Draw Cards › Skills, p. 9: "If a personnel gains a skill he or she already has, it increases his or her
    // level of that skill"), until the end of that dilemma. Its Order's "Unless you choose to stop your Medical personnel
    // and Officer personnel, remove this interrupt from the game" is a choice between a stop and a removal of the played
    // interrupt from the discard pile, which the engine does not have: it stays unmodelled.
    usedInAttempt({
      text: 'While your [TOS] Medical personnel is facing a dilemma, he or she gains 2 Geology until the end of that dilemma.',
      label: 'Gain 2 Geology',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ icons: ['[tos]'], skills: ['medical'] }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'namedSkill', skill: 'Geology', level: 2 }, until: 'dilemma' }],
    }),
  ]),
];
