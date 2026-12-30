import { usedInAttempt } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

export default defineCard('Rousing Reminiscence', [
  // An event of the core (#2524, part 3 of #2435), a "When … is facing a dilemma" response at `dilemma.action`, the
  // other mode of Overrun's change. "Requires an opponent to choose any number of your personnel": a choice of the bot
  // the faced dilemma has still to make, `botChoice` or `botChooses` (He Wasn't Nice's naming pick too), offered while
  // its pool holds three Dissidents, which the cost reveals. The use makes that choice a random selection (Glossary ›
  // selections, p. 19: "When a card is to be chosen by random selection, shuffle together all eligible cards …"), keyed
  // to the dilemma until it ends; the bot's play takes it as a select with its own roll (`botChoiceIsRandom`). "You
  // may do this only once each turn", and once each dilemma as a "When" response is (Glossary › actions, p. 15).
  usedInAttempt({
    text: 'When a dilemma your Dissident with 2 Leadership is facing requires an opponent to choose any number of your personnel, you may reveal three Dissidents among the eligible personnel to make the selection random instead. You may do this only once each turn.',
    label: "Opponent's choice is random",
    window: 'facingDilemma',
    source: 'core',
    limit: ONCE_EACH_TURN,
    steps: [
      {
        kind: 'changeSelection',
        to: 'botChoiceIsRandom',
        facedBy: { keyword: 'Dissident', skill: 'Leadership', level: 2 },
        reveal: { count: 3, keyword: 'Dissident' },
        until: 'dilemma',
      },
    ],
  }),
]);
