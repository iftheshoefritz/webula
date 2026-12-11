import { readFileSync } from 'fs';
import { join } from 'path';
import { choiceChipClassName } from '../../../app/decks/practice/ResolvingPanel';

// Issue #2362: the chips of the resolving panel's choices (a cost option, a skill, an affiliation, a title to
// name) have the corners and the height of the panel's secondary buttons, not a pill's.

describe('the choice chip of the resolving panel', () => {
  it.each([true, false])('has the corners and the height of a secondary button (chosen: %s)', (chosen) => {
    const classes = choiceChipClassName(chosen).split(' ');
    expect(classes).toEqual(expect.arrayContaining(['rounded', 'min-h-11', 'border', 'text-sm']));
    expect(classes).not.toContain('rounded-full');
  });

  it('marks the chosen chip', () => {
    expect(choiceChipClassName(true)).toContain('bg-accent');
    expect(choiceChipClassName(false)).not.toContain('bg-accent');
  });

  it('is the class of every chip picker of the panel', () => {
    const source = readFileSync(join(__dirname, '../../../app/decks/practice/ResolvingPanel.tsx'), 'utf8');
    expect(source).not.toMatch(/rounded-full border/);
    expect(source.match(/className=\{choiceChipClassName\(/g)).toHaveLength(4);
  });
});
