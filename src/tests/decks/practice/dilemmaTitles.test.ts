import { nameableCardTitles, nameableCardWhat, nameableDilemmaTitles } from '../../../app/decks/practice/dilemmaTitles';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';

// Issue #1761: the titles a dilemma is named from. The cards are invented.

const card = (id: string, type: string, title: string): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, type, name: title.toLowerCase(), originalName: title } as CardInstance['card'],
  face: 'down',
});

describe('the titles a dilemma is named from (#1761)', () => {
  it("lists the bot's dilemmas in a bot game, and every dilemma title otherwise", () => {
    const table: TableState = {
      ...initialTableState,
      opponent: 'bot',
      dilemmaStack: [card('d1', 'dilemma', 'Wall of Fire')],
      dilemmaPile: [
        card('d2', 'dilemma', 'Racial Tension'),
        card('d3', 'dilemma', 'Racial Tension'),
        card('d4', 'dilemma', 'Environmental Contaminants'),
      ],
    };
    expect(nameableDilemmaTitles(table, [])).toEqual(['Environmental Contaminants', 'Racial Tension', 'Wall of Fire']);
    const all = [
      card('x', 'dilemma', 'Zeta Dilemma').card,
      card('y', 'personnel', 'Alpha').card,
      card('z', 'dilemma', 'Alpha Dilemma').card,
    ];
    expect(nameableDilemmaTitles({ ...table, opponent: undefined }, all)).toEqual(['Alpha Dilemma', 'Zeta Dilemma']);
  });
});

describe('the titles of the `cardTitle` selector of naming a card (#2321)', () => {
  const all = [card('p', 'personnel', 'Zed').card, card('e', 'event', 'Bolt').card, card('d', 'dilemma', 'Snag').card];
  const bot: TableState = { ...initialTableState, opponent: 'bot', dilemmaPile: [card('b', 'dilemma', 'Wall of Fire')] };

  it("filters on the card types in turn, with the bot's dilemmas first unless the types leave dilemmas out", () => {
    expect(nameableCardTitles(bot, all)).toEqual(['Wall of Fire', 'Bolt', 'Snag', 'Zed']);
    expect(nameableCardTitles(bot, all, ['dilemma', 'event'])).toEqual(['Wall of Fire', 'Snag', 'Bolt']);
    expect(nameableCardTitles(bot, all, ['personnel'])).toEqual(['Zed']);
  });

  it('names what the picker asks for', () => {
    expect(nameableCardWhat()).toBe('a card');
    expect(nameableCardWhat(['personnel'])).toBe('a personnel');
    expect(nameableCardWhat(['dilemma', 'event'])).toBe('a dilemma or an event');
  });
});
