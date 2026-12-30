import { type TableReader, discardPileHolds } from '../../tableView';
import { rowAt, when } from '../../modifiers/builders';
import { each } from '../../modifiers/model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// "While you have no cards in your discard pile" (Dukat Pah-Wraith Puppet, #2920).
const NO_CARDS_IN_DISCARD = {
  holds: (view: TableReader) => !discardPileHolds(1, { text: '' }).holds(view),
  text: () => 'you have no cards in your discard pile',
};

export default defineCard('Dukat Pah-Wraith Puppet', [
  // The attributes; the protection from dilemmas is its own row, a standing `byDilemmas` (#2920) while the discard pile
  // is empty, read by the dilemma bot as Mullibok's is.
  modifier(
    'While you have no cards in your discard pile, this personnel is Cunning +4, Strength +4, and cannot be killed by dilemmas.',
    WHILE,
    rowAt(
      'self',
      'self',
      each(
        ['cunning', 'strength'],
        when(({ view }) => view.discard.length === 0, 4),
      ),
    ),
  ),
  modifier(
    'While you have no cards in your discard pile, this personnel is Cunning +4, Strength +4, and cannot be killed by dilemmas.',
    { while: NO_CARDS_IN_DISCARD },
    rowAt('self', 'self', { byDilemmas: { kill: true } }, { condition: NO_CARDS_IN_DISCARD }),
  ),
  // (#3044) No cost. "a player's discard pile" is the player's own: the opponent's discard pile is not on the solo table
  // (#2242, #1758). Two cards, or each card when the pile holds fewer (`orEach`): "perform as much as you can"
  // (Glossary › actions › Effects, p. 15). The removed cards stay in the discard pile, flagged (Glossary › remove from
  // the game, p. 19).
  ordered({
    text: "Examine and remove two cards in a player's discard pile from the game. You may do this only once each turn.",
    cost: [],
    limit: ONCE_EACH_TURN,
    steps: [
      { kind: 'removeFromGame', of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 2, atLeast: 2, orEach: true } },
    ],
  }),
]);
