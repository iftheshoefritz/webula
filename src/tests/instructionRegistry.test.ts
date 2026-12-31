// The registry of the data halves (#3219): a moved kind answers from its module, and a kind that the code does not know,
// such as one of an old saved game, gets the result of the `switch` as before.

import { drawForSetAside, drawPerPick, drawUpTo, draw, isAutomaticInstruction, type Instruction } from '../lib/effectSteps';
import { isMovedInstruction } from '../lib/instructions';

describe('isAutomaticInstruction with the registry (#3219)', () => {
  it('answers a draw from its module, as the switch did', () => {
    expect(isAutomaticInstruction(draw(1))).toBe(true);
    expect(isAutomaticInstruction(drawPerPick())).toBe(true);
    expect(isAutomaticInstruction(drawUpTo(2))).toBe(false);
    expect(isAutomaticInstruction(drawForSetAside())).toBe(false);
  });

  it.each(['noSuchKind', 'toString', 'constructor', '__proto__'])('gives false for the unknown kind %s', (kind) => {
    const unknown = { kind } as unknown as Instruction;
    expect(isMovedInstruction(unknown)).toBe(false);
    expect(isAutomaticInstruction(unknown)).toBe(false);
  });
});
