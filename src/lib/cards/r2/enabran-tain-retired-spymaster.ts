import { defineCard } from '../model';
import { drawUpTo, discardFromHand } from '../../effectSteps';
import { nonHeadquartersRequire } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Enabran Tain "Retired" Spymaster', [
  // "When you play this personnel, if each of your non-headquarters missions requires Intelligence, you may
  // draw up to seven cards, then discard two cards from hand."
  whenPlayed(
    'When you play this personnel, if each of your non-headquarters missions requires Intelligence, you may draw up to seven cards, then discard two cards from hand.',
    {
      steps: [drawUpTo(7), discardFromHand(2)],
      condition: nonHeadquartersRequire('Intelligence'),
      text: 'You may draw up to seven cards, then discard two cards from hand.',
    },
  ),
]);
