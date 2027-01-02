// Issue #3290 (part 2 of #3269): the bot's choice of the dilemma Unwinnable Duel returns. "When you place a dilemma
// beneath your mission (except during a mission attempt), the dilemma's owner returns another dilemma beneath your mission
// to their dilemma pile." The owner's ruling on #3269: "Highest cost among those that have the most copies in the
// opponent dilemma pile", and a tie left is broken at random. The dilemmas beneath the mission are invented.
import { placedBeneathHooked, placedBeneathReturnsOf } from '../../../../lib/dilemmaBot/pile/placedBeneath';
import { modelOf } from '../../../../lib/dilemmaBot/pile/registry';

const DUEL = { id: 'duel', name: 'Unwinnable Duel' };
const d = (id: string, title: string, cost: number) => ({ id, title, cost });
const PLACED = d('placed', 'Snare Placed', 6);
const returnsOf = (beneath: ReturnType<typeof d>[], pile: string[], roll = () => 0, core = [DUEL]) =>
  placedBeneathReturnsOf(core, 'Rock', PLACED, [PLACED, ...beneath], pile, roll);

describe('Unwinnable Duel, the bot returns a dilemma from beneath the mission (#3290)', () => {
  it('has no gap left, and its hook is on the model', () => {
    const model = modelOf('Unwinnable Duel')!;
    expect(model.gap).toBeUndefined();
    expect(model.placed?.['cards.placed']).toBeDefined();
    expect(placedBeneathHooked([DUEL])).toBe(true);
    expect(placedBeneathHooked([{ id: 'x', name: 'Inferiority' }])).toBe(false);
  });

  it('1. keeps the titles with the most copies in its dilemma pile, over a dilemma that costs more', () => {
    const beneath = [d('a', 'Snare A', 5), d('b', 'Snare B', 1)];
    expect(returnsOf(beneath, ['Snare B', 'Snare B', 'Snare A'])).toEqual([{ id: 'b', by: 'Unwinnable Duel' }]);
  });

  it('2. of those with as many copies, returns the highest cost', () => {
    const beneath = [d('a', 'Snare A', 2), d('b', 'Snare B', 4), d('c', 'Snare C', 5)];
    // A and B have one copy each, C none: C costs most but has fewer copies.
    expect(returnsOf(beneath, ['Snare A', 'Snare B'])).toEqual([{ id: 'b', by: 'Unwinnable Duel' }]);
  });

  it('3. breaks a tie that is left with the roll', () => {
    const beneath = [d('a', 'Snare A', 3), d('b', 'Snare B', 3)];
    expect(returnsOf(beneath, [], () => 0)[0].id).toBe('a');
    expect(returnsOf(beneath, [], () => 0.99)[0].id).toBe('b');
  });

  it('never returns the dilemma just placed, and returns none with no other beneath', () => {
    expect(returnsOf([], ['Snare Placed'])).toEqual([]);
  });

  it('two copies each return one, the second from what the first left', () => {
    const beneath = [d('a', 'Snare A', 3), d('b', 'Snare B', 2)];
    const core = [DUEL, { id: 'duel2', name: 'Unwinnable Duel' }];
    expect(returnsOf(beneath, [], () => 0, core).map((r) => r.id)).toEqual(['a', 'b']);
    expect(returnsOf([beneath[0]], [], () => 0, core).map((r) => r.id)).toEqual(['a']);
  });
});
