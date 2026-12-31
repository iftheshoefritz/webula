// The values that more than one instruction kind's data half needs (#3219). Each is moved here from
// `src/lib/effectSteps.ts`, which re-exports it, so that a module of `src/lib/instructions/` imports no value from
// `effectSteps.ts`.

import type { CardSelector } from '../effectSteps';

/** The users of a completion's cover (#2315). */
export const coverUsers = (): CardSelector => ({ kind: 'coverUsers' });
