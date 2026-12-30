// #3132: the one list of card actions of the grid panel and the carousel. Invented cards.
import { cardActions, CardActionsInput } from '../../../app/decks/practice/CardActions';

const card = (id: string, type: string, stopped = false) =>
  ({
    id,
    face: 'up',
    stopped,
    card: { collectorsinfo: id, originalName: `Invented ${id}`, name: `invented ${id}`, type, imagefile: id, pile: 'draw', count: 1 },
  }) as any;

const crew = [card('p1', 'personnel'), card('p2', 'personnel'), card('e1', 'equipment')];

const handlers = () => ({
  onSelectIds: jest.fn(),
  onAttempt: jest.fn(),
  onSetStopped: jest.fn(),
  onFlip: jest.fn(),
  onDiscard: jest.fn(),
  onShuffle: jest.fn(),
});

const run = (selectedIds: string[], extra: Partial<CardActionsInput> = {}) => {
  const input = { view: 'grid' as const, place: 'awayTeam', cards: crew, selectedIds, ...handlers(), ...extra };
  return { input, actions: cardActions(input) };
};

const states = (selectedIds: string[], extra: Partial<CardActionsInput> = {}) =>
  Object.fromEntries(run(selectedIds, extra).actions.map((action) => [action.key, `${action.label}${action.disabled ? ' (off)' : ''}`]));

describe('cardActions (#3132)', () => {
  it('lists the actions of an away team in one order, Shuffle last', () => {
    expect(run([]).actions.map((action) => action.key)).toEqual([
      'attempt',
      'stop',
      'stopAll',
      'selectAll',
      'selectAtRandom',
      'flip',
      'discard',
      'shuffle',
    ]);
  });

  it('adds the count and Clear in the carousel only', () => {
    const keys = run([], { view: 'carousel' }).actions.map((action) => action.key);
    expect(keys.slice(0, 2)).toEqual(['count', 'clear']);
  });

  it('shows Stop all, Select all and Select at random in a crew or an away team only', () => {
    const keys = run([], { place: 'core' }).actions.map((action) => action.key);
    expect(keys).not.toContain('stopAll');
    expect(keys).not.toContain('selectAll');
    expect(keys).not.toContain('selectAtRandom');
    expect(keys).toContain('stop');
  });

  it('disables what cannot act on an empty selection', () => {
    expect(states([])).toEqual({
      attempt: 'Attempt',
      stop: 'Stop (off)',
      stopAll: 'Stop all',
      selectAll: 'Select all',
      selectAtRandom: 'Select at random',
      flip: 'Flip (off)',
      discard: 'Discard (off)',
      shuffle: 'Shuffle',
    });
  });

  it('keeps Stop disabled for a selection with no personnel', () => {
    expect(states(['e1']).stop).toBe('Stop (off)');
    expect(states(['e1']).flip).toBe('Flip');
  });

  it('reads Unstop and Unstop all once every personnel is stopped, with nothing left at random', () => {
    const stopped = [card('p1', 'personnel', true), card('p2', 'personnel', true), card('e1', 'equipment')];
    expect(states(['p1'], { cards: stopped })).toMatchObject({
      stop: 'Unstop',
      stopAll: 'Unstop all',
      selectAtRandom: 'Select at random (off)',
    });
  });

  it('reads Select none once every card is selected, with nothing left at random', () => {
    expect(states(['p1', 'p2', 'e1'])).toMatchObject({ selectAll: 'Select none', selectAtRandom: 'Select at random (off)' });
  });

  it('passes the selection in the order of the cards', () => {
    const { input, actions } = run(['e1', 'p1']);
    actions.find((action) => action.key === 'discard')!.onClick();
    expect(input.onDiscard).toHaveBeenCalledWith(['p1', 'e1']);
  });

  it('adds one unstopped personnel that is not selected yet at random, and reports the pick', () => {
    const onRandomPick = jest.fn();
    const cards = [card('p1', 'personnel'), card('p2', 'personnel', true), card('p3', 'personnel'), card('e1', 'equipment')];
    const random = jest.spyOn(Math, 'random').mockReturnValue(0.99);
    const { input, actions } = run(['p1'], { cards, onRandomPick });
    actions.find((action) => action.key === 'selectAtRandom')!.onClick();
    random.mockRestore();
    expect(input.onSelectIds).toHaveBeenCalledWith(['p1', 'p3']);
    expect(onRandomPick).toHaveBeenCalledWith('p3');
  });
});
