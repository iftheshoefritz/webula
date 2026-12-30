import { readFileSync } from 'fs';
import { join } from 'path';
import { choiceOptionClassName } from '../../../components/ChoiceOption';

// Issue #2362: the chips of the resolving panel's choices (a cost option, a skill, an affiliation, a title to
// name, a ship of a download) have the corners and the height of the panel's secondary buttons, not a pill's.
// #3131: they are the `chip` variant of `ChoiceOption`.

describe('the choice chip of the resolving panel', () => {
  it.each([true, false])('has the corners and the height of a secondary button (chosen: %s)', (chosen) => {
    const classes = choiceOptionClassName('chip', chosen).split(' ');
    expect(classes).toEqual(expect.arrayContaining(['rounded', 'min-h-11', 'border', 'text-2xs']));
    expect(classes).not.toContain('rounded-full');
  });

  it('marks the chosen chip', () => {
    expect(choiceOptionClassName('chip', true)).toContain('bg-accent');
    expect(choiceOptionClassName('chip', false)).not.toContain('bg-accent');
  });

  it('is the look of every chip picker of the panel', () => {
    const source = readFileSync(join(__dirname, '../../../app/decks/practice/ResolvingPanel.tsx'), 'utf8');
    expect(source).not.toMatch(/rounded-full border/);
    expect(source.match(/variant="chip"/g)).toHaveLength(5);
  });
});
