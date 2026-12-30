import { download, shuffle } from '../../effectSteps';
import { toPlay, rowAt } from '../../modifiers/builders';
import { commandsNone } from '../../tableView';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';
import { modifier, PLAYED, ON_PLACE } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

export default defineCard('Finding Our Way', [
  modifier(
    'To play this event, you must not command a headquarters mission.',
    PLAYED,
    toPlay(commandsNone({ of: 'missions', headquarters: true } as const, { text: 'you must not command a headquarters mission' })),
  ),
  // Read where a place goes to "your headquarters mission" (`headquartersDestinationsOf`), Starbase 718's today: the
  // player may pick a [Voy] ship of theirs beside any headquarters. "Cards an opponent owns cannot prevent or destroy
  // this event." is an opponent clause, not modelled (#1758).
  modifier(
    'When a card instructs you to place a personnel on your headquarters mission, that personnel may be placed aboard your [Voy] ship instead.',
    ON_PLACE,
    rowAt('missionCard', 'any', {
      hqPlacement: { types: ['personnel'], aboard: [{ types: ['ship'], icons: ['[voy]'] }], text: 'your [Voy] ship' },
    }),
  ),
  // "Order - Discard a card from hand to download a [Voy] ship. You may do this only once each turn."
  ordered({
    text: 'Discard a card from hand to download a [Voy] ship. You may do this only once each turn.',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    limit: ONCE_EACH_TURN,
    steps: [download(1, 'a [Voy] ship', [{ types: ['ship'], icons: ['[voy]'] }]), shuffle()],
  }),
]);
