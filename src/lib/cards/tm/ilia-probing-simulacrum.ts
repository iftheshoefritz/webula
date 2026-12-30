import { shuffle } from '../../effectSteps';
import { commands } from '../../tableView';
import { defineCard } from '../model';
import { tableCondition } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Ilia Probing Simulacrum', [
  // (#2872) "Shuffle two personnel from your discard pile into your deck": the take of exactly two the player picks,
  // or each one when the discard pile holds fewer ("perform as much of the effect as you can", Glossary › actions ›
  // Effects, p. 15), then the shuffle. Skip takes none and shuffles nothing.
  whenPlayed(
    'When you play this personnel, if you command three [Pa] Androids, you may shuffle two personnel from your discard pile into your deck.',
    {
      steps: [
        {
          kind: 'take',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'discardPile' },
            upTo: 2,
            exactly: true,
            test: [{ types: ['personnel'] }],
            testText: 'personnel',
          },
          to: { kind: 'drawDeck' },
          may: true,
        },
        shuffle(),
      ],
      condition: tableCondition(
        commands({ of: 'personnel', unstopped: true, icon: '[pa]', species: 'android' }, '[Pa] Androids', {
          min: 3,
          text: 'you command three [Pa] Androids',
        }),
      ),
      text: 'You may shuffle two personnel from your discard pile into your deck.',
    },
  ),
]);
