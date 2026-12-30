import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';
import { CETI_ALPHA_V } from './shared';

export default defineCard('Joaquin Superhuman Lieutenant', [
  // (#3056) A place of a ship the player picks from the discard pile, none or one, on the ship row of the mission he is
  // at, not a play: "When you "place" a card somewhere in play … you have not "played" that card" (Glossary › play and
  // place, p. 18). The player commands a ship of their own discard pile already ("You command each card you have in
  // play", Play and Draw Cards › Important Game Terms, p. 9); the [NA] is kept on it (`becomes`): "When a card becomes a
  // different affiliation, it loses its previous affiliation." (How the Card Types Fit Together › Affiliations, p. 6).
  // The condition is shown, not checked.
  ordered({
    text: 'If you do not command a ship you own and have completed {Ceti Alpha V}, you may take a ship from your discard pile and place it at this mission. You now command that ship (it becomes [NA]). You may do this only once each turn.',
    condition: {
      kind: 'unchecked',
      needs: 'a check of his ships and of the completed Ceti Alpha V',
      text: `you do not command a ship you own and have completed {${CETI_ALPHA_V}}`,
    },
    cost: [],
    limit: ONCE_EACH_TURN,
    steps: [
      {
        kind: 'place',
        of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 1, test: [{ types: ['ship'] }], testText: 'a ship' },
        to: { kind: 'shipRow', atText: 'this mission', here: true },
        becomes: 'non-aligned',
      },
    ],
  }),
]);
