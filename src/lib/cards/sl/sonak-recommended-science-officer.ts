import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Sonak Recommended Science Officer', [
  // (#1904)
  triggered(
    { when: 'killed' },
    triggerRow(
      'When this personnel is killed, you may download a [TOS] personnel.',
      'self',
      { kind: 'killed', self: true },
      [download(1, 'a [TOS] personnel', [{ types: ['personnel'], icons: ['[tos]'] }]), shuffle()],
      { may: true },
    ),
  ),
]);
