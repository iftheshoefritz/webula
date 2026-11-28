// Issue #2000: the modifier rows moved from `modifiers/titles/` into the card definitions. `MODIFIER_ROWS` holds the
// rows it held before, each with the outputs it gave (`modifierRowShapes.json`, recorded on `main` before the move).
// The tables are built from the card data, so an update of `cards_with_processed_columns.txt` changes them: check
// the change, then record the shapes again with `MODIFIER_ROW_SHAPES=record yarn test modifierDefinitions`.
import { writeFileSync } from 'fs';
import { join } from 'path';
import recorded from '../fixtures/modifierRowShapes.json';
import { rowShapesOf, shapeContexts } from '../fixtures/modifierRowShapes';
import { expectSameRegistry } from '../fixtures/registryEquality';
import { MODIFIER_ROWS } from '../../lib/modifiers';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ORDER_FREE =
  'the amounts are summed and then floored, a permission is read on the play of its own card (`forbiddenBy`), ' +
  '`modifierTitles` builds a map, and `spanOf` applies the set values of the core in core order, then the rows of each card in row order';

if (process.env.MODIFIER_ROW_SHAPES === 'record') {
  const titles = [...new Set(MODIFIER_ROWS.map((r) => r.title.toLowerCase()))];
  const rows = rowShapesOf(MODIFIER_ROWS, shapeContexts(titles));
  const text = `{\n "titles": ${JSON.stringify(titles)},\n "rows": [\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}\n ]\n}\n`;
  writeFileSync(join(process.cwd(), 'src/tests/fixtures/modifierRowShapes.json'), text);
}

describe('the modifier rows after their move into the card definitions (#2000)', () => {
  it('hold the rows of before, each with the outputs it gave', () => {
    const now = rowShapesOf(MODIFIER_ROWS, shapeContexts(recorded.titles));
    expectSameRegistry(recorded.rows, now, { orderFree: ORDER_FREE });
  });
});
