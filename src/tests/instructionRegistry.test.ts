// The registry of the data halves (#3219): a moved kind answers from its module, and a kind that the code does not know,
// such as one of an old saved game, gets the result of the `switch` as before.

import {
  beginDiscardKeepingAnyHand,
  changeDraw,
  changeSpend,
  drawToSpend,
  endAttemptReturningStack,
  flipDilemmaPile,
  flipThisMission,
  maySpendIfCommands,
  shuffleAndReplaceStack,
  preventAndOvercomeUnrevealed,
  unrevealedToStackBottom,
  type RestoreRangeInstruction,
  destroyEvent,
  destroyThis,
  discardFromHand,
  discardRandomFromHand,
  discardTopByDownloadedCost,
  drawForSetAside,
  drawPerPick,
  drawUpTo,
  draw,
  examineCards,
  examineReplace,
  beginCombat,
  beginEngagement,
  isAutomaticInstruction,
  bottomFromHand,
  placeShip,
  unchosenOnThis,
  facedDilemmaBeneathMission,
  setAsideOnTop,
  topOnThis,
  beneathMission,
  discardAwayTeamHere,
  joinEngagement,
  preventEngagement,
  kill,
  killRandom,
  killThis,
  mayShuffleHandIntoDeckUnless,
  revealCards,
  shuffle,
  shuffleDilemmaPile,
  shuffleHandIntoDeck,
  type Instruction,
} from '../lib/effectSteps';
import { isKnownInstruction } from '../lib/instructions';

describe('isAutomaticInstruction with the registry (#3219)', () => {
  it('answers a draw from its module, as the switch did', () => {
    expect(isAutomaticInstruction(draw(1))).toBe(true);
    expect(isAutomaticInstruction(drawPerPick())).toBe(true);
    expect(isAutomaticInstruction(drawUpTo(2))).toBe(false);
    expect(isAutomaticInstruction(drawForSetAside())).toBe(false);
  });

  it('answers a discard, a kill and a destroy from their modules, as the switch did (#3222)', () => {
    expect(isAutomaticInstruction(discardTopByDownloadedCost())).toBe(true);
    expect(isAutomaticInstruction({ kind: 'discard', of: { kind: 'drawDeckBottom', count: 2 } })).toBe(true);
    expect(isAutomaticInstruction(discardRandomFromHand())).toBe(true);
    expect(isAutomaticInstruction(discardFromHand(1))).toBe(false);
    expect(isAutomaticInstruction(killThis())).toBe(true);
    expect(isAutomaticInstruction(killRandom())).toBe(false);
    expect(isAutomaticInstruction(kill(2, 'personnel', []))).toBe(false);
    expect(isAutomaticInstruction(destroyThis())).toBe(true);
    expect(isAutomaticInstruction(destroyEvent())).toBe(false);
  });

  it('answers an examine, a reveal and a shuffle from their modules, as the switch did (#3225)', () => {
    expect(isAutomaticInstruction(examineReplace(3, 'topOrdered'))).toBe(false);
    expect(isAutomaticInstruction(examineCards({ kind: 'dilemmaStack' }))).toBe(false);
    expect(isAutomaticInstruction(revealCards({ kind: 'hand' }))).toBe(false);
    expect(isAutomaticInstruction(shuffle())).toBe(true);
    expect(isAutomaticInstruction(shuffleHandIntoDeck())).toBe(true);
    expect(isAutomaticInstruction(shuffleDilemmaPile())).toBe(true);
    expect(isAutomaticInstruction(shuffleDilemmaPile({ may: true }))).toBe(false);
    expect(isAutomaticInstruction(mayShuffleHandIntoDeckUnless('interrupt'))).toBe(false);
  });

  it('answers a combat, a join and a prevent of an engagement from their modules, as the switch did (#3226)', () => {
    expect(isAutomaticInstruction(beginCombat('personnel', [], []))).toBe(false);
    expect(isAutomaticInstruction(beginEngagement('ship', [], []))).toBe(false);
    expect(isAutomaticInstruction(joinEngagement('another'))).toBe(false);
    expect(isAutomaticInstruction(joinEngagement('aboard'))).toBe(false);
    expect(isAutomaticInstruction(preventEngagement())).toBe(false);
  });

  it('answers the eight small kinds from their modules, as the switch did (#3227)', () => {
    expect(isAutomaticInstruction(flipThisMission())).toBe(true);
    expect(isAutomaticInstruction(beginDiscardKeepingAnyHand())).toBe(true);
    expect(isAutomaticInstruction(flipDilemmaPile())).toBe(true);
    const restore: RestoreRangeInstruction = { kind: 'restoreRange', of: { kind: 'eventInvolved' } };
    expect(isAutomaticInstruction(restore)).toBe(true);
    expect(isAutomaticInstruction(endAttemptReturningStack())).toBe(true);
    expect(isAutomaticInstruction(preventAndOvercomeUnrevealed())).toBe(false);
    expect(isAutomaticInstruction(unrevealedToStackBottom())).toBe(false);
    expect(isAutomaticInstruction(shuffleAndReplaceStack())).toBe(false);
    const [upTo, perDrawLost] = drawToSpend(3);
    expect(isAutomaticInstruction(changeDraw(-1))).toBe(true);
    expect(isAutomaticInstruction(upTo)).toBe(false);
    expect(isAutomaticInstruction(changeSpend(1))).toBe(true);
    expect(isAutomaticInstruction(perDrawLost)).toBe(true);
    expect(isAutomaticInstruction(maySpendIfCommands(1, []))).toBe(false);
  });

  // `place`, the last kind moved (#3231): a place with no pick follows the instruction before it.
  it('answers for a place as before', () => {
    expect(isAutomaticInstruction(bottomFromHand(1))).toBe(false);
    expect(isAutomaticInstruction(placeShip('a mission'))).toBe(false);
    expect(isAutomaticInstruction(unchosenOnThis(1, 'dilemma'))).toBe(false);
    expect(isAutomaticInstruction(facedDilemmaBeneathMission())).toBe(false);
    expect(isAutomaticInstruction(setAsideOnTop())).toBe(true);
    expect(isAutomaticInstruction(topOnThis(1))).toBe(true);
    expect(isAutomaticInstruction(beneathMission('Invented Mission'))).toBe(true);
    expect(isAutomaticInstruction(discardAwayTeamHere())).toBe(true);
  });

  it.each(['noSuchKind', 'toString', 'constructor', '__proto__'])('gives false for the unknown kind %s', (kind) => {
    const unknown = { kind } as unknown as Instruction;
    expect(isKnownInstruction(unknown)).toBe(false);
    expect(isAutomaticInstruction(unknown)).toBe(false);
  });
});
