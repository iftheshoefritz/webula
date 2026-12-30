// The helpers that more than one card of SOA uses. A helper of one card is in that card's file.

import type { CostStep } from '../../costSteps';

// "Stop your Leadership personnel" (#2402): one Leadership personnel the player commands, unstopped.
export const LEADERSHIP_STOP: CostStep = {
  kind: 'stop',
  of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], skills: ['leadership'] }], text: 'one of your Leadership personnel' },
};
