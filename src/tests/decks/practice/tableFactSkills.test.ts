// Issue #2838 (batch 15b of #2774, of #2758): a personnel's skills or keywords that depend on a fact of the player's
// table (the cards in hand, the captives, the events in the core, the personnel commanded) or on a personnel present.
import { attemptAbilitiesOf } from '../../../app/decks/practice/attemptAbilities';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { skillLevelsOnTableOf } from '../../../app/decks/practice/orders';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import type { DilemmaModel } from '../../../lib/dilemmaBot/pile/model';
import { playPileStack } from '../../../lib/dilemmaBot/pile/play';
import { BOT_SKILLS } from '../../../lib/dilemmaBot/requirements';
import { requirementProfileOf, seededRandom } from '../../../lib/dilemmaBot/simulator';
import { keywordChangesInForce, keywordsOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const inst = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const card = cardData.find((r) => r.originalName === name);
  if (!card) throw new Error(`no row ${name}`);
  return { id, card, face: 'up', ...extra };
};
const mission = {
  id: 'm0',
  face: 'up' as const,
  card: { ...inst('m', 'Moab IV Avert Danger').card, name: 'invented mission', originalName: 'Invented Mission' },
};
const tableOf = (team: CardInstance[], extra: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  missions: initialTableState.missions.map((m, i) => (i === 0 ? { ...m, mission, awayTeam: team } : m)),
  ...extra,
});
const words = (text: string) => text.toLowerCase().split(' ').filter(Boolean).sort();
// The skills on the table and those the bot counts, against a dilemma and for the mission's requirements.
const skillsOf = (t: TableState, id = 'x') => {
  const { attempt, personnelIds } = pileAttemptOf(pileTableInputOf(t, 0, undefined, true));
  const p = attempt.personnel[personnelIds.indexOf(id)];
  const named = (skills: ArrayLike<number>) => Array.from(skills).flatMap((n, i) => Array<string>(n).fill(BOT_SKILLS[i]));
  const table = skillLevelsOnTableOf(t, id)
    .map((s) => s.toLowerCase())
    .sort();
  expect(named(p.skills).sort()).toEqual(table);
  expect(named(requirementProfileOf(p).skills).sort()).toEqual(table);
  return table;
};

describe('Soval Idealist (#2838)', () => {
  const team = [inst('x', 'Soval Idealist')];
  it('gains three skills only with no card in hand', () => {
    expect(skillsOf(tableOf(team))).toEqual(words('Biology Exobiology Geology Programming Science'));
    expect(skillsOf(tableOf(team, { hand: [inst('h', 'Volnoth')] }))).toEqual(words('Programming Science'));
  });
});

describe('Evek Harsh Interrogator (#2838)', () => {
  const team = [inst('x', 'Evek Harsh Interrogator')];
  const printed = 'Diplomacy Leadership Officer Security';
  it('gains Biology and Law with a personnel in the brig, and not with another card', () => {
    expect(skillsOf(tableOf(team))).toEqual(words(printed));
    expect(skillsOf(tableOf(team, { brig: [inst('b', 'Tricorder')] }))).toEqual(words(printed));
    expect(skillsOf(tableOf(team, { brig: [inst('b', 'Volnoth')] }))).toEqual(words(`${printed} Biology Law`));
  });
});

describe('Soto (Klingon) (#2838)', () => {
  const team = [inst('x', 'Soto (Klingon)')];
  const event = (keyword: string, type = 'event') => {
    const card = inst('e', 'Tricorder');
    return { ...card, card: { ...card.card, name: 'invented card', originalName: 'Invented Card', gametext: '', type, keywords: keyword } };
  };
  it.each(['assault.', 'capture. maneuver.'])('gains Geology and Treachery with an event of keywords "%s"', (k) => {
    expect(skillsOf(tableOf(team, { core: [event(k)] }))).toEqual(words('Geology Security Telepathy Treachery'));
  });
  it('gains nothing with another event, with an equipment, or with none', () => {
    for (const core of [[event('decay: 3.')], [event('assault.', 'equipment')], []])
      expect(skillsOf(tableOf(team, { core }))).toEqual(words('Security Telepathy'));
  });
});

describe('Zayra Bigoted Witness (#2838)', () => {
  const zayra = inst('x', 'Zayra Bigoted Witness');
  const printed = 'Anthropology Archaeology Physics Transporters Treachery';
  it('has no skill with a non-[Baj] personnel present', () => {
    expect(skillsOf(tableOf([zayra, inst('c', 'Volnoth')]))).toEqual([]);
  });
  it('keeps his skills alone, and with a [Baj] personnel', () => {
    expect(skillsOf(tableOf([zayra]))).toEqual(words(printed));
    expect(skillsOf(tableOf([zayra, inst('c', 'Odo Curzon Odo')]))).toEqual(words(printed));
  });
});

describe('Zayra Bigoted Witness in an attempt (#2838)', () => {
  it('has his skills again once a dilemma stops the other personnel', () => {
    const { attempt } = pileAttemptOf(
      pileTableInputOf(tableOf([inst('x', 'Zayra Bigoted Witness'), inst('c', 'Volnoth')]), 0, undefined, true),
    );
    const physics = BOT_SKILLS.indexOf('physics');
    const seen: number[] = [];
    const dilemma = (title: string, play: DilemmaModel['play']): DilemmaModel => ({
      title,
      kind: 'dual',
      printedCost: 1,
      goesUnder: true,
      status: 'play',
      family: 'invented',
      play,
    });
    const stopOther = dilemma('Invented Stop', (s) => {
      seen.push(s.skill(0, physics));
      s.stop([1]);
    });
    const read = dilemma('Invented Read', (s) => void seen.push(s.skill(0, physics)));
    playPileStack(attempt, [stopOther, read], seededRandom(1));
    expect(seen).toEqual([0, 1]);
  });
});

describe('Orum Awoken From the Nightmare (#2838)', () => {
  const orum = 'Orum Awoken From the Nightmare';
  const drone = 'Seven of Nine Annika'; // [Bor], Dissident
  const keywords = (t: TableState) => {
    const { view } = tableReadOf(t);
    return keywordsOf(view, view.missions[0].awayTeam[0]);
  };
  it('gains Interlink: Telepathy while no [Bor] non-Dissident personnel is commanded', () => {
    expect(keywords(tableOf([inst('x', orum)]))).toEqual(['dissident', 'interlink: telepathy']);
    expect(keywords(tableOf([inst('x', orum), inst('c', drone)]))).toEqual(['dissident', 'interlink: telepathy']);
    expect(keywords(tableOf([inst('x', orum), inst('c', 'Annexation Drone')]))).toEqual(['dissident']);
    expect(keywords(tableOf([inst('x', orum, { stopped: true })]))).toEqual(['dissident']);
  });
  it('is read of a table only, never of a list of a deck', () => {
    expect(keywordChangesInForce([orum], [])).toEqual([]);
  });
  it('makes one of the three Interlink personnel of Interlink Module, by the keyword he gains', () => {
    const rows = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
    const offered = (second: string) => {
      const { table } = dealRevealFixtureWithDeck('bot-drills', false, { crew: rows(orum, second), core: rows('Interlink Module') });
      // Two personnel of the crew print the keyword; the rest of the deal is no [Bor] personnel.
      let marked = 0;
      const missions = table.missions.map((m) => ({
        ...m,
        completed: m === table.missions[0] || m.completed,
        ships: m.ships.map((s) => ({
          ...s,
          crew: s.crew?.map((c) =>
            c.card?.type === 'personnel' && ![orum, second].includes(c.card.originalName) && marked++ < 2
              ? { ...c, card: { ...c.card, keywords: 'interlink: geology.' } }
              : c,
          ),
        })),
      }));
      return attemptAbilitiesOf(initialGameState({ ...table, missions })).some((o) => o.name.startsWith('Interlink Module'));
    };
    expect(offered(drone)).toBe(true);
    expect(offered('Annexation Drone')).toBe(false);
  });
});
