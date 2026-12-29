// Issue #3117: the button of a "While this personnel is facing a dilemma" ability shows on that personnel's card in the
// attempt row, and the button of any other source, Security Drills, in the dilemma stack.
import { fireEvent, render, screen } from '@testing-library/react';
import AttemptPersonnelRow, { botMarkedFirst, usableFirst } from '../../../app/decks/practice/AttemptPersonnelRow';
import ActionMenu from '../../../app/decks/practice/ActionMenu';
import { TableCardUseProvider } from '../../../app/decks/practice/TableCardUseContext';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { splitFacingAbilities, type FacingAbility } from '../../../app/decks/practice/facingAbilities';
import { initialGameState } from '../../../app/decks/practice/game/state';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string): CardInstance => ({
  id,
  card: { collectorsinfo: `1${id}`, originalName: `Card ${id}`, name: `card ${id}`, type, imagefile: 'x' } as CardInstance['card'],
  face: 'up',
});
const ability = (cardId: string, index = 0): FacingAbility => ({
  key: `${cardId}:${index}`,
  cardId,
  name: `Card ${cardId}`,
  title: `Card ${cardId}: text ${index}`,
  picks: [{ key: 'p', text: 'pick', onPick: () => {} }],
});

describe('splitFacingAbilities', () => {
  const personnel = card('p1', 'personnel');
  const equipment = card('eq', 'equipment');
  const all = [ability('core'), ability('p1'), ability('eq'), ability('p1', 1)];

  it('gives the row the abilities of its personnel, and the stack every other source, equipment too', () => {
    const { row, stack } = splitFacingAbilities(all, [personnel, equipment]);
    expect([...row].map(([id, a]) => [id, a.map((x) => x.key)])).toEqual([['p1', ['p1:0', 'p1:1']]]);
    expect(stack.map((a) => a.key)).toEqual(['core:0', 'eq:0']);
  });

  it('gives the stack every ability while no row shows', () => {
    const { row, stack } = splitFacingAbilities(all, []);
    expect(row.size).toBe(0);
    expect(stack).toEqual(all);
  });

  it("puts Kravin's on his card and Security Drills' in the stack", () => {
    const rowsOf = (name: string) => extractDrawDeck(deckFromTsv(`1\t${name}`, cardData));
    const { table } = dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf('Kravin'), core: rowsOf('Security Drills') });
    const { missionIndex, shipId } = table.attempt!;
    const cards = table.missions[missionIndex].ships.find((s) => s.id === shipId)!.crew!;
    const offers = facingDilemmaOffersOf(initialGameState(table)).map((o) => ({ ...ability(o.id), name: o.name }));
    const { row, stack } = splitFacingAbilities(offers, cards);
    expect([...row.values()].flat().map((a) => a.name)).toContain('Kravin');
    expect(new Set(stack.map((a) => a.name))).toContain('Security Drills');
    expect(stack.map((a) => a.name)).not.toContain('Kravin');
  });
});

describe('the attempt row', () => {
  it('draws the personnel the dilemma selected first, then those with a use, then the rest', () => {
    const cards = ['a', 'b', 'c', 'd'].map((id) => card(id, 'personnel'));
    const order = (uses: string[], selected: string[]) =>
      botMarkedFirst(usableFirst(cards, new Set(uses)), { selected, met: [] })
        .map((c) => c.id)
        .join('');
    expect(order([], [])).toBe('abcd');
    expect(order(['c'], [])).toBe('cabd');
    expect(order(['c'], ['d'])).toBe('dcab');
  });

  it('shows the badge on the card with an ability only, and its tap does not select the card', () => {
    const onUse = jest.fn();
    const onToggleSelect = jest.fn();
    render(
      <TableCardUseProvider value={new Map([['a', { label: 'Card a: text', short: 'Use', onUse }]])}>
        <AttemptPersonnelRow
          dropId="attempt-crew-ship"
          landedKey="crew-ship"
          kind="ship"
          label="Crew"
          cards={[card('a', 'personnel'), card('b', 'personnel')]}
          cardWidth={98}
          columns={3}
          width={310}
          height={200}
          selectedIds={[]}
          onToggleSelect={onToggleSelect}
          onSelectIds={jest.fn()}
          onSetStopped={jest.fn()}
          onShuffle={jest.fn()}
          moveDestinations={[]}
          onMoveSelection={jest.fn()}
        />
      </TableCardUseProvider>,
    );
    expect(screen.getAllByTestId('table-card-use').map((b) => b.getAttribute('data-use-card'))).toEqual(['a']);
    fireEvent.click(screen.getByRole('button', { name: 'Card a: text' }));
    expect(onUse).toHaveBeenCalledTimes(1);
    expect(onToggleSelect).not.toHaveBeenCalled();
  });
});

describe('ActionMenu', () => {
  it('takes one action and closes, and closes with no action on the backdrop and on Escape', () => {
    const onClose = jest.fn();
    const onTake = jest.fn();
    render(
      <ActionMenu
        title="Kravin"
        label="Use Kravin"
        closeLabel="Close"
        testId="menu"
        actions={[{ key: 'a', text: 'Attributes +1', testId: 'pick', onTake }]}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onTake).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('pick'));
    expect(onTake).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
