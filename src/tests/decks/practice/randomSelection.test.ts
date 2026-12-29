// Issue #3118: Select at random of the crew's and the away team's carousel. "When a card is to be chosen by random
// selection, shuffle together all eligible cards" (Rulebook v4, Glossary › selections, p. 19).
import { randomSelection, randomlySelectable } from '../../../app/decks/practice/stopRules';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';

const card = (id: string, type = 'personnel', stopped = false): CardInstance => ({
  id,
  card: { collectorsinfo: `1${id}`, originalName: id, name: id, type, imagefile: 'x' } as CardInstance['card'],
  face: 'down',
  ...(stopped ? { stopped } : {}),
});
const cards = [card('a'), card('gone', 'personnel', true), card('phaser', 'equipment'), card('b'), card('c')];

it('takes only a personnel that is not stopped and not selected yet', () => {
  expect(randomlySelectable(cards, ['b']).map((c) => c.id)).toEqual(['a', 'c']);
  expect(randomSelection(cards, ['b'], () => 0)).toBe('a');
  expect(randomSelection(cards, ['b'], () => 0.999)).toBe('c');
});

it('gives each eligible personnel an equal part of the roll', () => {
  const counts: Record<string, number> = {};
  for (let i = 0; i < 300; i++) {
    const id = randomSelection(cards, [], () => i / 300)!;
    counts[id] = (counts[id] ?? 0) + 1;
  }
  expect(counts).toEqual({ a: 100, b: 100, c: 100 });
});

it('gives none once every eligible personnel is selected', () => {
  expect(randomSelection(cards, ['a', 'b', 'c'])).toBeNull();
  expect(randomSelection([], [])).toBeNull();
});
