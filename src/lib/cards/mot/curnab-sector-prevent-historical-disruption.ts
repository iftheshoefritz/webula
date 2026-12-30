import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { reportsToRule, NO_HEADQUARTERS } from '../placeAbilities';

export default defineCard('Curnab Sector Prevent Historical Disruption', [
  // The four discards are the use's cost (#2150); the download goes to the hand.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your turn, you may discard four cards from hand to download a Temporal ship.',
      'mission',
      { kind: 'turnStarted' },
      [download(1, 'a Temporal ship', [{ types: ['ship'], keywords: ['temporal'] }]), shuffle()],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 4, text: 'four cards' } }] },
    ),
  ),
  // Its ships, in U.S.S. Relativity's `reportsto:` value (#2107).
  reportsToRule(
    'While you do not command a [H] mission, you may play Temporal ships here.',
    { name: 'Prevent Historical Disruption Relativity' },
    NO_HEADQUARTERS,
  ),
]);
