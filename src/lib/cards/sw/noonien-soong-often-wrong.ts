import { download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { WHILE } from '../modifierAbilities';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Noonien Soong Often-Wrong', [
  // (#3075) The first clause: the away team he is in, at a planet mission, or the crew he is aboard. An Android is the
  // species or the keyword, as in the second clause. The played card pays its cost as always.
  {
    clause: 'While this personnel is on a planet or aboard a ship, you may play Androids on that planet or ship.',
    is: 'continuous',
    opens: WHILE,
    model: {
      concern: 'place',
      row: { besideThis: (card) => ['species', 'keywords'].some((f) => /\bandroid\b/i.test(String(card[f] ?? ''))) },
    },
  },
  // (#2956, 8a-1 of #2767) The second clause. "When you play" is step 8 of Glossary › playing a card (p. 18), the
  // `played` event of an Android: the species or the keyword, as `hasTrait` reads it. The discard is the use's cost,
  // what comes before "to" (Glossary › actions, p. 15); the download shuffles the rest of the deck (Play and Draw
  // Cards › Download, p. 9).
  triggered(
    { when: 'play.played' },
    triggerRow(
      'When you play an Android, you may discard a card from hand to download an Android.',
      'table',
      {
        kind: 'played',
        where: (event) =>
          event.type === 'personnel' && (!!event.traits?.species?.includes('android') || !!event.traits?.keywords?.includes('android')),
      },
      [
        download(1, 'an Android', [
          { types: ['personnel'], species: ['android'] },
          { types: ['personnel'], keywords: ['android'] },
        ]),
        shuffle(),
      ],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
    ),
  ),
]);
