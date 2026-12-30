import { shuffle, drawIfPicked } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { isStarfleet } from '../../costModels/titles/tableUse';

export default defineCard('Noble Intentions', [
  mustCommand('event', 6, '[SF]'),
  // "Plays in your core." (#2512) A play of the player's (#1904), "When you play" (Glossary › playing a card, steps
  // 8–9, p. 18). The discard of the top card is the use's cost: "to" separates a cost from its effect (Glossary ›
  // actions, p. 15). "Of a different species" is a download of no species of the played personnel
  // (`notSpeciesOfPlayed`), and a Human [SF] play still offers it, just not the draw. The draw (`ifPicked`,
  // `andPlayed`) needs both personnel non-Human, and none with no card downloaded. It runs with the download, an
  // automatic step: a "may" draw of one card the player would decline only with an empty deck, where it draws none.
  // [SF] is the Starfleet affiliation (`isStarfleet`), not an icon.
  triggered(
    { when: 'play.played' },
    triggerRow(
      'When you play a [SF] personnel, you may discard the top card of your deck to download a personnel of a different species. If neither of those personnel are Human, you may draw a card. You may do this only once each turn.',
      'core',
      { kind: 'played', where: (event) => event.type === 'personnel' && isStarfleet(event.traits?.affiliation ?? '') },
      [
        {
          kind: 'download',
          of: {
            kind: 'test',
            test: [{ types: ['personnel'] }],
            testText: 'a personnel of a different species',
            notSpeciesOfPlayed: true,
          },
          upTo: 1,
          to: { kind: 'hand' },
          may: true,
        },
        shuffle(),
        drawIfPicked([{ notSpecies: ['human'] }], 1, true),
      ],
      { may: true, limit: ONCE_EACH_TURN, useCost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }] },
    ),
  ),
]);
