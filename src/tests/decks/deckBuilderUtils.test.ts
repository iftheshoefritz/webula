import {
  aboveMinimumCount,
  belowMaximumCount,
  brokenMissionRules,
  brokenMissionRulesMessage,
  buildBulkImportPayloads,
  cardPileFor,
  deckFromTsv,
  deckFromTsvWithMissing,
  decrementedRow,
  extractDrawDeck,
  extractMissions,
  findExisting,
  findExistingOrUseRow,
  incrementedRow,
  isDeckEmpty,
  mergeDeckPiles,
  missingCardsMessage,
  missingInPiles,
  numericCount,
  titleCountFor,
  titleLimitMessage,
  titlesOverLimit,
  titlesOverLimitMessage,
  parsedDeck,
  shuffleArray,
  withCurrentPiles,
} from '../../app/decks/deckBuilderUtils';
import { CardDef } from '../../types';
import posthog from 'posthog-js';

describe('constructing a deck object based on TSV text and a list of all card data', () => {
  it('creates a deck from TSV with correct piles and counts', () => {
    const tsv = '1\tCard 1\n2\tCard 2\n1\tUnknown card';
    const data = [
      { collectorsinfo: '1R000', originalName: 'Card 1', type: 'mission' },
      { collectorsinfo: '2C001', originalName: 'Card 2', type: 'event' },
    ];
    const deck = deckFromTsv(tsv, data);
    expect(deck['1R000'].row.pile).toEqual('mission');
    expect(deck['2C001'].row.pile).toEqual('drawDeck');
    expect(deck['1R000'].row.count).toEqual(1);
    expect(deck['1R000'].count).toEqual(1);
    expect(deck['2C001'].row.count).toEqual(2);
    expect(deck['2C001'].count).toEqual(2);
    expect(Object.keys(deck).length).toEqual(2);
  });
});

describe('the cards a load drops (#1616)', () => {
  // Invented names only.
  const data = [
    { collectorsinfo: '1R000', originalName: 'Card 1', type: 'mission' },
    { collectorsinfo: '2C001', originalName: 'Card 2', type: 'event' },
    { collectorsinfo: '3C002', originalName: 'Card 3', type: 'dilemma' },
  ];
  const tsv = [
    'Deck:',
    '2\tCard 2',
    '3\tImaginary Card',
    '',
    'Dilemmas:',
    '1\tCard 3',
    '1\tInvented Dilemma',
    '',
    'Missions:',
    '1\tCard 1',
  ].join('\n');

  it('counts the copies of every card line not found, and no header or blank line', () => {
    const parsed = deckFromTsvWithMissing(tsv, data);
    expect(parsed.missing).toBe(4);
    expect(parsed.missingByPile).toEqual({ drawDeck: 3, dilemmaPile: 1 });
    expect(Object.keys(parsed.deck).sort()).toEqual(['1R000', '2C001', '3C002']);
  });

  it('gives 0 for a deck whose every card is found', () => {
    const parsed = deckFromTsvWithMissing('Deck:\n2\tCard 2\n\nMissions:\n1\tCard 1', data);
    expect(parsed.missing).toBe(0);
  });

  it('leaves the deck of deckFromTsv as it was', () => {
    expect(deckFromTsvWithMissing(tsv, data).deck).toEqual(deckFromTsv(tsv, data));
  });

  it('counts only the piles a load takes', () => {
    const parsed = deckFromTsvWithMissing(tsv, data);
    expect(missingInPiles(parsed)).toBe(4);
    expect(missingInPiles(parsed, ['dilemmaPile'])).toBe(1);
    expect(missingInPiles(parsed, ['mission'])).toBe(0);
  });

  it('words the warning for one card and for more', () => {
    expect(missingCardsMessage(1)).toBe('1 card in this deck was not found');
    expect(missingCardsMessage(3)).toBe('3 cards in this deck were not found');
  });
});

describe('a line whose printing the data lacks falls back to the same card (#1994)', () => {
  // Invented names only.
  const foo = { collectorsinfo: '9C001', originalName: 'Foo', type: 'event' };
  const fooVP = { collectorsinfo: '9C002', originalName: 'Foo *VP', type: 'event' };
  const fooPromo = { collectorsinfo: '9C003', originalName: 'Foo (Promo)', type: 'event' };

  afterEach(() => jest.restoreAllMocks());

  it('loads the exact printing first', () => {
    const parsed = deckFromTsvWithMissing('Deck:\n1\tFoo *VP', [fooVP, foo]);
    expect(Object.keys(parsed.deck)).toEqual(['9C002']);
    expect(parsed.missing).toBe(0);
  });

  it('loads the base printing for a missing printing, and does not count it missing', () => {
    const capture = jest.spyOn(posthog, 'capture').mockImplementation(() => undefined);
    const parsed = deckFromTsvWithMissing('Deck:\n2\tFoo *A', [fooVP, foo, fooPromo]);
    expect(parsed.deck['9C001'].count).toBe(2);
    expect(parsed.deck['9C001'].row.originalName).toBe('Foo');
    expect(parsed.missing).toBe(0);
    expect(parsed.missingByPile).toEqual({});
    expect(capture).not.toHaveBeenCalledWith('deckBuilder.handleFileLoad.unknownCard', { card: 'Foo *A' });
  });

  it('takes the first printing in data order when there is no base printing', () => {
    const parsed = deckFromTsvWithMissing('Deck:\n1\tFoo *A', [fooVP, fooPromo]);
    expect(Object.keys(parsed.deck)).toEqual(['9C002']);
  });

  it('adds the counts of two lines that land on one row', () => {
    const parsed = deckFromTsvWithMissing('Deck:\n1\tFoo\n2\tFoo *A', [foo, fooVP]);
    expect(parsed.deck['9C001'].count).toBe(3);
    expect(parsed.deck['9C001'].row.count).toBe(3);
  });

  it('still counts a line whose base name matches no row', () => {
    const parsed = deckFromTsvWithMissing('Deck:\n2\tBar *A', [foo, fooVP]);
    expect(parsed.deck).toEqual({});
    expect(parsed.missing).toBe(2);
    expect(parsed.missingByPile).toEqual({ drawDeck: 2 });
  });
});

describe('constructing a deck object based on TSV lines and a list of all card data', () => {
  it('returns a deck object with keys for known card names', () => {
    const lines = ['1\tCard 1'];
    const data = [{ collectorsinfo: '1R000', originalName: 'Card 1', type: 'mission' }];
    const deck = parsedDeck(lines, data);
    expect(deck['1R000']).toBeDefined();
  });

  it('returns a deck object with no keys for unknown card names', () => {
    const lines = ['2\tCard 2'];
    const data = [];
    const deck = parsedDeck(lines, data);
    expect(deck['2C001']).toBeUndefined();
  });

  it('has the right count for each card', () => {
    const lines = ['3\tCard 1', '2\tCard 2'];
    const data = [
      { collectorsinfo: '1R000', originalName: 'Card 1', type: 'mission' },
      { collectorsinfo: '2C001', originalName: 'Card 2', type: 'dilemma' },
    ];
    const deck = parsedDeck(lines, data);
    expect(deck['1R000'].count).toEqual(3);
    expect(deck['1R000'].row.count).toEqual(3);
    expect(deck['2C001'].count).toEqual(2);
    expect(deck['2C001'].row.count).toEqual(2);
  });

  it('has the right pile for each card', () => {
    const lines = ['3\tCard 1', '2\tCard 2'];
    const data = [
      { collectorsinfo: '1R000', originalName: 'Card 1', type: 'mission' },
      { collectorsinfo: '2C001', originalName: 'Card 2', type: 'dilemma' },
    ];
    const deck = parsedDeck(lines, data);
    expect(deck['1R000'].row.pile).toEqual('mission');
    expect(deck['2C001'].row.pile).toEqual('dilemmaPile');
  });

  it('returns the right number of rows', () => {
    const lines = ['1\tCard 1', '2\tCard 2'];
    const data = [
      { collectorsinfo: '1R000', originalName: 'Card 1', type: 'mission' },
      { collectorsinfo: '2C001', originalName: 'Card 2', type: 'dilemma' },
    ];
    const deck = parsedDeck(lines, data);
    expect(Object.keys(deck).length).toEqual(2);
  });

  it('does not mutate the original data objects', () => {
    const original = { collectorsinfo: '1R000', originalName: 'Card 1', type: 'mission' };
    const data = [{ ...original }];
    parsedDeck(['2\tCard 1'], data);
    expect((data[0] as any).count).toBeUndefined();
    expect((data[0] as any).pile).toBeUndefined();
  });
});

describe('incrementedRow', () => {
  it('returns a new row with a count one higher than the input row', () => {
    const row = { count: 2 };
    const incremented = incrementedRow(row);
    expect(incremented.count).toEqual(3);
  });

  it('includes a pile property based on the input row', () => {
    const row = { count: 2, type: 'event' };
    const incremented = incrementedRow(row);
    expect(incremented.pile).toEqual('drawDeck');
  });

  it('returns a row with 1 if the input row has no count', () => {
    const row = {};
    const incremented = incrementedRow(row);
    expect(incremented.count).toEqual(1);
  });

  it('maintains the other properties of the input row', () => {
    const row = { count: 2, type: 'event' };
    const incremented = incrementedRow(row);
    expect(incremented.type).toEqual('event');
  });
});

describe('decrementedRow', () => {
  it('returns a new row with a count one lower than the input row', () => {
    const row = { count: 2 };
    const decremented = decrementedRow(row);
    expect(decremented.count).toEqual(1);
  });

  it('maintains the other properties of the input row', () => {
    const row = { count: 2, type: 'event' };
    const decremented = decrementedRow(row);
    expect(decremented.type).toEqual('event');
  });
});

describe('cardPileFor', () => {
  it('returns "mission" for a mission card', () => {
    const card = cardFixture({ type: 'mission' });
    expect(cardPileFor(card)).toEqual('mission');
  });

  it('returns "dilemmaPile" for a dilemma card', () => {
    const card = cardFixture({ type: 'dilemma' });
    expect(cardPileFor(card)).toEqual('dilemmaPile');
  });

  it('returns "drawDeck" for any other card type', () => {
    const card = cardFixture({ type: 'event' });
    expect(cardPileFor(card)).toEqual('drawDeck');
  });
});

describe('numericCount', () => {
  it('returns the count property of an object', () => {
    const card = { count: 2 };
    expect(numericCount(card)).toEqual(2);
  });

  it('returns 0 if the object has no count property', () => {
    expect(numericCount({})).toEqual(0);
  });

  it('returns 0 if the object is undefined', () => {
    expect(numericCount(undefined)).toEqual(0);
  });
});

describe('belowMaximumCount', () => {
  it('returns true if the count is less than the maximum', () => {
    const card = { count: 2 };
    expect(belowMaximumCount(card, 3)).toEqual(true);
  });

  it('returns false if the count is equal to the maximum', () => {
    const card = { count: 3 };
    expect(belowMaximumCount(card, 3)).toEqual(false);
  });

  it('returns false if the count is greater than the maximum', () => {
    const card = { count: 4 };
    expect(belowMaximumCount(card, 3)).toEqual(false);
  });

  it('returns true if the count is undefined', () => {
    expect(belowMaximumCount({}, 3)).toEqual(true);
  });

  it('returns true if the count is 0', () => {
    const card = { count: 0 };
    expect(belowMaximumCount(card, 3)).toEqual(true);
  });
});

describe('aboveMinimumCount', () => {
  it('returns true if the count is greater than the minimum', () => {
    const card = { count: 2 };
    expect(aboveMinimumCount(card, 1)).toEqual(true);
  });

  it('returns false if the count is equal to the minimum', () => {
    const card = { count: 1 };
    expect(aboveMinimumCount(card, 1)).toEqual(false);
  });

  it('returns false if the count is less than the minimum', () => {
    const card = { count: 0 };
    expect(aboveMinimumCount(card, 1)).toEqual(false);
  });
});

describe('findExisting', () => {
  it('returns the existing row if it exists', () => {
    const deck = { '1R000': { row: { collectorsinfo: '1R000' } } };
    const row = { collectorsinfo: '1R000' };
    expect(findExisting(deck, row)).toEqual(deck['1R000'].row);
  });

  it('returns undefined if the existing row does not exist', () => {
    expect(findExisting({}, { collectorsinfo: '1R000' })).toBeUndefined();
  });
});

describe('findExistingOrUseRow', () => {
  it('returns the existing row if it exists', () => {
    const deck = { '1R000': { row: { collectorsinfo: '1R000' } } };
    const row = { collectorsinfo: '1R000' };
    expect(findExistingOrUseRow(deck, row)).toEqual(deck['1R000'].row);
  });

  it('returns the input row if the existing row does not exist', () => {
    const row = { collectorsinfo: '1R000' };
    expect(findExistingOrUseRow({}, row)).toEqual(row);
  });
});

describe('extractDrawDeck', () => {
  it('expands draw cards by their count', () => {
    const deck = {
      '2C001': { row: { collectorsinfo: '2C001', type: 'event', pile: 'drawDeck' }, count: 2 },
    };
    expect(extractDrawDeck(deck).length).toEqual(2);
  });

  it('excludes mission cards', () => {
    const deck = {
      '1R000': { row: { collectorsinfo: '1R000', type: 'mission', pile: 'mission' }, count: 1 },
    };
    expect(extractDrawDeck(deck).length).toEqual(0);
  });

  it('excludes dilemma cards', () => {
    const deck = {
      '3R001': { row: { collectorsinfo: '3R001', type: 'dilemma', pile: 'dilemmaPile' }, count: 3 },
    };
    expect(extractDrawDeck(deck).length).toEqual(0);
  });

  it('expands multiple draw cards', () => {
    const deck = {
      '2C001': { row: { collectorsinfo: '2C001', type: 'event' }, count: 2 },
      '2C002': { row: { collectorsinfo: '2C002', type: 'personnel' }, count: 3 },
    };
    expect(extractDrawDeck(deck).length).toEqual(5);
  });

  it('returns each copy as an independent object with the same data', () => {
    const row = { collectorsinfo: '2C001', type: 'event', name: 'My Card' };
    const deck = { '2C001': { row, count: 2 } };
    const result = extractDrawDeck(deck);
    expect(result[0]).toEqual(row);
    expect(result[1]).toEqual(row);
    expect(result[0]).not.toBe(row);
    expect(result[1]).not.toBe(row);
    expect(result[0]).not.toBe(result[1]);
  });

  it('returns an empty array for an empty deck', () => {
    expect(extractDrawDeck({})).toEqual([]);
  });
});

describe('extractMissions', () => {
  it('extracts mission cards in deck order', () => {
    const deck = {
      '1R000': { row: { collectorsinfo: '1R000', type: 'mission', pile: 'mission', name: 'Mission A' }, count: 1 },
      '2C001': { row: { collectorsinfo: '2C001', type: 'event', pile: 'drawDeck', name: 'Event' }, count: 2 },
      '1R001': { row: { collectorsinfo: '1R001', type: 'mission', pile: 'mission', name: 'Mission B' }, count: 1 },
    };
    expect(extractMissions(deck).map((c) => c.name)).toEqual(['Mission A', 'Mission B']);
  });

  it('excludes dilemma and draw cards', () => {
    const deck = {
      '2C001': { row: { collectorsinfo: '2C001', type: 'event', pile: 'drawDeck' }, count: 2 },
      '3R001': { row: { collectorsinfo: '3R001', type: 'dilemma', pile: 'dilemmaPile' }, count: 3 },
    };
    expect(extractMissions(deck)).toEqual([]);
  });

  it('returns an empty array for an empty deck', () => {
    expect(extractMissions({})).toEqual([]);
  });
});

describe('isDeckEmpty', () => {
  it('returns true for a deck with zero entries', () => {
    expect(isDeckEmpty({})).toEqual(true);
  });

  it('returns false for a deck with only mission and dilemma entries (no draw cards)', () => {
    const deck = {
      '1R000': { row: { collectorsinfo: '1R000', type: 'mission', pile: 'mission' }, count: 1 },
      '3R001': { row: { collectorsinfo: '3R001', type: 'dilemma', pile: 'dilemmaPile' }, count: 2 },
    };
    expect(isDeckEmpty(deck)).toEqual(false);
  });

  it('returns false for a deck with only draw cards', () => {
    const deck = {
      '2C001': { row: { collectorsinfo: '2C001', type: 'event', pile: 'drawDeck' }, count: 2 },
    };
    expect(isDeckEmpty(deck)).toEqual(false);
  });
});

describe('shuffleArray', () => {
  it('returns an array of the same length', () => {
    const arr = [1, 2, 3, 4, 5];
    expect(shuffleArray(arr).length).toEqual(5);
  });

  it('contains the same elements as the input', () => {
    const arr = [1, 2, 3, 4, 5];
    expect(shuffleArray(arr).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('does not mutate the original array', () => {
    const arr = [1, 2, 3, 4, 5];
    shuffleArray(arr);
    expect(arr).toEqual([1, 2, 3, 4, 5]);
  });

  it('returns an empty array when given an empty array', () => {
    expect(shuffleArray([])).toEqual([]);
  });
});

describe('mergeDeckPiles', () => {
  const missionCard = {
    collectorsinfo: 'M1',
    type: 'mission',
    originalName: 'Mission 1',
    pile: 'mission',
    count: 1,
    name: 'Mission 1',
    dilemmatype: '',
    imagefile: '',
    unique: 'n',
    mission: 'S',
  };
  const dilemmaCard = {
    collectorsinfo: 'D1',
    type: 'dilemma',
    originalName: 'Dilemma 1',
    pile: 'dilemmaPile',
    count: 2,
    name: 'Dilemma 1',
    dilemmatype: 'planet',
    imagefile: '',
    unique: 'n',
    mission: '',
  };
  const drawCard = {
    collectorsinfo: 'P1',
    type: 'personnel',
    originalName: 'Personnel 1',
    pile: 'drawDeck',
    count: 3,
    name: 'Personnel 1',
    dilemmatype: '',
    imagefile: '',
    unique: 'n',
    mission: '',
  };

  const currentDeck = {
    M1: { count: 1, row: missionCard },
    D1: { count: 2, row: dilemmaCard },
    P1: { count: 3, row: drawCard },
  };

  const newMission = { ...missionCard, collectorsinfo: 'M2', originalName: 'Mission 2', name: 'Mission 2' };
  const newDilemma = { ...dilemmaCard, collectorsinfo: 'D2', originalName: 'Dilemma 2', name: 'Dilemma 2' };
  const newDraw = { ...drawCard, collectorsinfo: 'P2', originalName: 'Personnel 2', name: 'Personnel 2' };

  const incomingDeck = {
    M2: { count: 1, row: newMission },
    D2: { count: 1, row: newDilemma },
    P2: { count: 2, row: newDraw },
  };

  it('loading only dilemmas replaces dilemmas and keeps missions + draw', () => {
    const result = mergeDeckPiles(currentDeck, incomingDeck, ['dilemmaPile']);
    expect(result['M1']).toBeDefined();
    expect(result['P1']).toBeDefined();
    expect(result['D2']).toBeDefined();
    expect(result['D1']).toBeUndefined();
    expect(result['M2']).toBeUndefined();
    expect(result['P2']).toBeUndefined();
  });

  it('loading only draw replaces draw and keeps missions + dilemmas', () => {
    const result = mergeDeckPiles(currentDeck, incomingDeck, ['drawDeck']);
    expect(result['M1']).toBeDefined();
    expect(result['D1']).toBeDefined();
    expect(result['P2']).toBeDefined();
    expect(result['P1']).toBeUndefined();
    expect(result['M2']).toBeUndefined();
    expect(result['D2']).toBeUndefined();
  });

  it('loading only missions replaces missions and keeps dilemmas + draw', () => {
    const result = mergeDeckPiles(currentDeck, incomingDeck, ['mission']);
    expect(result['D1']).toBeDefined();
    expect(result['P1']).toBeDefined();
    expect(result['M2']).toBeDefined();
    expect(result['M1']).toBeUndefined();
    expect(result['D2']).toBeUndefined();
    expect(result['P2']).toBeUndefined();
  });

  it('loading multiple piles replaces those piles and keeps the rest', () => {
    const result = mergeDeckPiles(currentDeck, incomingDeck, ['mission', 'dilemmaPile']);
    expect(result['P1']).toBeDefined();
    expect(result['M2']).toBeDefined();
    expect(result['D2']).toBeDefined();
    expect(result['M1']).toBeUndefined();
    expect(result['D1']).toBeUndefined();
    expect(result['P2']).toBeUndefined();
  });
});

const cardFixture = (overrides = {}): CardDef => ({
  collectorsinfo: '1R000',
  dilemmatype: 'planet',
  imagefile: '1r000.jpg',
  name: 'Card 1',
  type: 'mission',
  count: 1,
  originalName: 'Card 1',
  missiontype: 'S',
  backimagefile: '',
  unique: 'n',
  ...overrides,
});

describe('building bulk-import payloads from locally selected LackeyCCG files', () => {
  const data = [
    { collectorsinfo: '1R000', originalName: 'Card 1', type: 'mission' },
    { collectorsinfo: '2C001', originalName: 'Card 2', type: 'event' },
  ];

  it('builds a payload per recognized file, stripping the .txt extension for the title', () => {
    const files = [
      { name: 'Deck A.txt', content: '1\tCard 1' },
      { name: 'Deck B.txt', content: '2\tCard 2' },
    ];
    const { payloads, failures } = buildBulkImportPayloads(files, data);

    expect(failures).toEqual([]);
    expect(payloads).toEqual([
      { title: 'Deck A', content: '1\tCard 1' },
      { title: 'Deck B', content: '2\tCard 2' },
    ]);
  });

  it('reports a file that parses to zero recognized cards as a failure instead of an empty payload', () => {
    const files = [
      { name: 'Deck A.txt', content: '1\tCard 1' },
      { name: 'Not A Deck.txt', content: 'this is not a lackey export' },
    ];
    const { payloads, failures } = buildBulkImportPayloads(files, data);

    expect(payloads).toEqual([{ title: 'Deck A', content: '1\tCard 1' }]);
    expect(failures).toEqual([{ name: 'Not A Deck.txt', error: 'Not a recognized LackeyCCG deck file' }]);
  });

  it('de-duplicates titles that collide after stripping the extension', () => {
    const files = [
      { name: 'Deck A.txt', content: '1\tCard 1' },
      { name: 'Deck A.txt', content: '2\tCard 2' },
    ];
    const { payloads } = buildBulkImportPayloads(files, data);

    expect(payloads.map((p) => p.title)).toEqual(['Deck A', 'Deck A (2)']);
  });
});

describe('withCurrentPiles', () => {
  it('computes the pile again for a deck saved with the old values "draw" and "dilemma" (#837)', () => {
    const saved = {
      '1R000': { row: { collectorsinfo: '1R000', type: 'mission', pile: 'mission' }, count: 1 },
      '2C001': { row: { collectorsinfo: '2C001', type: 'dilemma', pile: 'dilemma' }, count: 2 },
      '3C002': { row: { collectorsinfo: '3C002', type: 'personnel', pile: 'draw' }, count: 3 },
    };
    const deck = withCurrentPiles(saved);
    expect(deck['1R000'].row.pile).toEqual('mission');
    expect(deck['2C001'].row.pile).toEqual('dilemmaPile');
    expect(deck['3C002'].row.pile).toEqual('drawDeck');
    expect(deck['2C001'].count).toEqual(2);
  });

  it('returns the same deck when every pile is current', () => {
    const current = {
      '2C001': { row: { collectorsinfo: '2C001', type: 'event', pile: 'drawDeck' }, count: 2 },
    };
    expect(withCurrentPiles(current)).toBe(current);
  });
});

describe('three copies of each card title, in all piles (#1972)', () => {
  // Invented cards only. Two versions of one title, a reprint with a version suffix, a dilemma of the
  // same title, and a title that starts with the other.
  const card = (collectorsinfo: string, originalName: string, title: string, type = 'personnel') => ({
    collectorsinfo,
    originalName,
    name: originalName.toLowerCase(),
    title: title.toLowerCase(),
    originalTitle: title,
    type,
  });
  const data = [
    card('90P1', 'Vexa Morn, Explorer', 'Vexa Morn'),
    card('90P2', 'Vexa Morn, Pilot', 'Vexa Morn'),
    card('90P3', 'Vexa Morn, Explorer *VP', 'Vexa Morn'),
    card('90D4', 'Vexa Morn', 'Vexa Morn', 'dilemma'),
    card('90P5', 'Vexa Morn Elder', 'Vexa Morn Elder'),
  ];
  const deckOf = (tsv: string) => deckFromTsv(tsv, data);

  it('counts two versions of a title together', () => {
    const deck = deckOf('2\tVexa Morn, Explorer\n1\tVexa Morn, Pilot');
    expect(titleCountFor(deck, data[0], data)).toEqual(3);
    expect(titleCountFor(deck, data[1], data)).toEqual(3);
    expect(titlesOverLimit(deck, data)).toEqual([]);
  });

  it('counts a reprint with a version suffix with its original', () => {
    const deck = deckOf('2\tVexa Morn, Explorer\n2\tVexa Morn, Explorer *VP');
    expect(titleCountFor(deck, data[2], data)).toEqual(4);
    expect(titlesOverLimit(deck, data)).toEqual([{ title: 'Vexa Morn', count: 4 }]);
  });

  it('counts a dilemma and a draw deck card of one title together', () => {
    const deck = deckOf('Dilemmas:\n2\tVexa Morn\nDeck:\n2\tVexa Morn, Pilot');
    expect(titleCountFor(deck, data[3], data)).toEqual(4);
  });

  it('keeps apart a title that starts with another', () => {
    const deck = deckOf('3\tVexa Morn, Explorer\n3\tVexa Morn Elder');
    expect(titleCountFor(deck, data[4], data)).toEqual(3);
    expect(titlesOverLimit(deck, data)).toEqual([]);
  });

  it('counts a stored row with no title by the title of its card in the data', () => {
    const deck = deckOf('2\tVexa Morn, Explorer\n2\tVexa Morn, Pilot');
    const { title, originalTitle, ...stale } = deck['90P2'].row;
    deck['90P2'] = { count: 2, row: stale };
    expect(titleCountFor(deck, data[0], data)).toEqual(4);
    expect(titlesOverLimit(deck, data)).toEqual([{ title: 'Vexa Morn', count: 4 }]);
  });

  it('loads a deck over the limit unchanged', () => {
    const deck = deckOf('4\tVexa Morn, Pilot');
    expect(deck['90P2'].count).toEqual(4);
    expect(titlesOverLimitMessage(titlesOverLimit(deck, data))).toEqual('More than three copies of a card title: Vexa Morn (4)');
  });

  it('names the title in the message', () => {
    expect(titleLimitMessage('Vexa Morn')).toEqual('Vexa Morn: no more than three copies of a card title');
  });
});

// "You cannot command another headquarters mission" (#3098): a warning of the mission pile, read from the card definitions.
describe('the missions that break a mission\'s "You cannot command another headquarters mission"', () => {
  const mission = (collectorsinfo: string, originalName: string, missiontype: 'H' | 'P' | 'S') => ({
    collectorsinfo,
    originalName,
    name: originalName.toLowerCase(),
    type: 'mission',
    missiontype,
  });
  const data = [
    mission('EN03110', 'Unicomplex Root of the Hive Mind', 'H'),
    mission('EN54025', 'Unicomplex Root of the Hive Mind (MAH)', 'H'),
    mission('EN01001', 'Bajor Blessed of the Prophets', 'H'),
    mission('EN46014', 'Bajor Terok Nor', 'H'),
    mission('EN63032', 'Vidiia Locus of Infection', 'H'),
    mission('EN63099', 'Terrasphere 8 Starfleet Command Re-creation *VP', 'P'),
    mission('EN01002', "Founders' Homeworld Home of the Great Link", 'H'),
    mission('EN01003', 'Cardassia Prime Subjugated Planet', 'H'),
    mission('EN01004', 'Investigate Rogue Comet', 'S'),
    mission('EN01005', 'Excavation', 'P'),
  ];
  const deckOf = (...names: string[]) => deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), data);

  it('names Unicomplex and another headquarters mission', () => {
    const broken = brokenMissionRules(deckOf('Unicomplex Root of the Hive Mind', 'Bajor Blessed of the Prophets', 'Excavation'));
    expect(brokenMissionRulesMessage(broken)).toEqual(
      'Unicomplex Root of the Hive Mind: you cannot command another Headquarters mission (Bajor Blessed of the Prophets)',
    );
  });

  it('warns of nothing for Unicomplex with planet and space missions only', () => {
    expect(brokenMissionRules(deckOf('Unicomplex Root of the Hive Mind', 'Excavation', 'Investigate Rogue Comet'))).toEqual([]);
  });

  it('reads a printing variant as its base title, and two printings of one title break nothing', () => {
    expect(brokenMissionRules(deckOf('Unicomplex Root of the Hive Mind (MAH)', 'Unicomplex Root of the Hive Mind'))).toEqual([]);
    expect(brokenMissionRules(deckOf('Unicomplex Root of the Hive Mind (MAH)', 'Bajor Terok Nor'))).toHaveLength(2);
  });

  it('names Terrasphere 8 for Vidiia, a planet mission of the clause', () => {
    const broken = brokenMissionRules(deckOf('Vidiia Locus of Infection', 'Terrasphere 8 Starfleet Command Re-creation *VP'));
    expect(broken).toEqual([
      expect.objectContaining({ mission: 'Vidiia Locus of Infection', breakers: ['Terrasphere 8 Starfleet Command Re-creation'] }),
    ]);
    expect(brokenMissionRulesMessage(broken)).toEqual(
      'Vidiia Locus of Infection: you cannot command another headquarters mission or Terrasphere 8 (Terrasphere 8 Starfleet Command Re-creation)',
    );
  });

  it("keeps apart two headquarters of one card title, Bajor, and warns of nothing for Founders' Homeworld", () => {
    expect(brokenMissionRules(deckOf('Bajor Terok Nor', 'Bajor Blessed of the Prophets'))).toEqual([
      expect.objectContaining({ mission: 'Bajor Terok Nor', breakers: ['Bajor Blessed of the Prophets'] }),
    ]);
    expect(brokenMissionRules(deckOf("Founders' Homeworld Home of the Great Link", 'Bajor Blessed of the Prophets'))).toEqual([]);
  });

  it('gives one line per rule mission', () => {
    const broken = brokenMissionRules(deckOf('Bajor Terok Nor', 'Cardassia Prime Subjugated Planet'));
    expect(broken.map((b) => b.mission)).toEqual(['Bajor Terok Nor', 'Cardassia Prime Subjugated Planet']);
    expect(brokenMissionRulesMessage(broken).split('\n')).toHaveLength(2);
  });
});
