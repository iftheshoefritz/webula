// The registry of the game halves (#3217): a stored record of a moved kind loads and reads as before, and a kind or a
// record name that the code does not know, such as one of an old saved game, gets the result it got before the move.

import { isEffectStepRecord, type EffectStepRecord } from '../../../app/decks/practice/game/record/entries';
import { playEffectText } from '../../../app/decks/practice/gameLogText';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { isMovedRecordName, movedRollOf } from '../../../app/decks/practice/game/instructions';
import { draw, type Instruction } from '../../../lib/effectSteps';
import { initialTableState } from '../../../app/decks/practice/tableReducer';

const text = (s: EffectStepRecord) => playEffectText({ steps: [s] });

describe('the records of a moved draw (#3217)', () => {
  it.each<[EffectStepRecord, string]>([
    [{ step: 'draw', count: 3 }, 'Drew 3 cards'],
    [{ step: 'draw', count: 1, personnel: 'Data', personnelCost: 3 }, 'Drew 1 card (Data cost 3)'],
    [{ step: 'draw', count: 0, noneChosen: true }, 'Chose no card'],
    [{ step: 'draw', count: 2, setAside: 2 }, 'Set aside 2 cards, drew 2 cards, put the cards set aside on top of the draw deck'],
    [{ step: 'draw', count: 0, setAside: 0 }, 'Set aside no card'],
    [{ step: 'draw', count: 1, botNoEffect: true }, "Drew 1 card, the bot's draw has no effect"],
    [{ step: 'shuffle', drew: 2 }, 'Drew 2 cards'],
    [{ step: 'draw', skipped: true }, 'Skipped its play text'],
  ])('loads %j and reads it as before', (record, words) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record).toLowerCase()).toContain(words.toLowerCase());
  });

  it.each([{ step: 'draw' }, { step: 'draw', count: -1 }, { step: 'draw', count: 1, setAside: 'two' }])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });
});

describe('a kind the code does not know (#3217)', () => {
  it.each(['noSuchStep', 'toString', 'constructor', '__proto__'])('refuses the record name %s', (step) => {
    expect(isMovedRecordName(step)).toBe(false);
    expect(isEffectStepRecord({ step, count: 1 })).toBe(false);
  });

  it('names the stage by its kind and rolls nothing for it', () => {
    const unknown = { kind: 'noSuchKind' } as unknown as Instruction;
    expect(recordStepName(unknown)).toBe('noSuchKind');
    expect(recordStepName(draw(1))).toBe('draw');
    const action = { type: 'effectStep' as const };
    expect(movedRollOf([unknown, draw(1)], initialTableState, action)).toBeUndefined();
  });
});
