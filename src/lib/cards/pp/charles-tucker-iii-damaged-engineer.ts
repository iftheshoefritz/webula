import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { removeDamage } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Charles Tucker III Damaged Engineer', [
  // (#3044) The row of B'Elanna Torres Straightforward Engineer (`cl/belanna-torres-straightforward-engineer.ts`), with the region named in a condition that is
  // shown, not checked. The step offers only the Damage cards on the ship he is aboard (`removeDamageCandidates`).
  ordered({
    text: 'If this personnel is aboard your ship at a Region: Delphic Expanse mission, discard a card from hand to remove a Damage card from that ship. You may only do this once each turn.',
    condition: {
      kind: 'unchecked',
      needs: 'a check of his ship and its mission',
      text: 'this personnel is aboard your ship at a Region: Delphic Expanse mission',
    },
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    limit: ONCE_EACH_TURN,
    steps: [removeDamage()],
  }),
]);
