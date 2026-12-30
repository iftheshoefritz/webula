import { writeFileSync } from 'fs';
import { resolve } from 'path';
import { cardDefinitionOf } from '../../lib/cards';
import { REGISTRY as DILEMMA_REGISTRY } from '../../lib/dilemmaBot/pile/registry';
import {
  abilityOfClause,
  clausesOf,
  clauseTextsOf,
  coverageMarkdown,
  coverageReport,
  CoverageCard,
  ModelledBy,
  ongoingGroupOf,
  ongoingPermissionOf,
  ongoingSentencesOf,
  SentenceModelledBy,
  shippedDeckTitles,
  TRIGGER_CONCERNS,
  triggerTagsOf,
} from '../../lib/modelCoverage';
import { placeCoverageOf } from '../../lib/playPlaces/coverage';
import { cardRows, shippedDecks } from './backlogData';
import { draftMarkdown, draftReport } from '../../lib/cardDrafts';

// The unified model backlog (#1861, part of #1860): every title the shipped decks play, its text split
// into clauses, each clause filed under a gameplay concern and checked against the abilities of its card's
// definition (#2003). `MODEL_BACKLOG=1 yarn test modelBacklog` prints the report; `MODEL_BACKLOG=<path>.md` writes
// it there. The test is silent otherwise.

/**
 * Whether a clause is modelled today (#2003): an ability of the card's definition quotes it (`abilityOfClause`), so a
 * card with two trigger clauses and one modelled reports one of two. A dilemma is the pile bot's registry's, which
 * holds no definitions; a "you may play" clause the play-place parser reads needs no row.
 */
export const modelledToday: ModelledBy = (concern, title, card, clause) => {
  if (concern === 'dilemma') return DILEMMA_REGISTRY.get(title)?.status === 'play';
  if (abilityOfClause(cardDefinitionOf(title), clause)) return true;
  if (concern === 'place') return !['unread', 'registry'].includes(placeCoverageOf({ ...card }));
  return false;
};

/** Whether one sentence of an `ongoing` clause is modelled (#1915): an ability quotes it, or it is a reminder. */
export const ongoingModelledToday: SentenceModelledBy = (title, _card, { text, group }) =>
  group === 'reminder' || abilityOfClause(cardDefinitionOf(title), text) !== undefined;

const row = (name: string, type: string, gametext: string): CoverageCard => ({ name, type, gametext });

describe('the clauses of a card text', () => {
  it('starts a clause at each trigger or order, and drops where a card plays', () => {
    expect(clauseTextsOf('Plays in your core. While you command a Borg, draw a card. Then shuffle. Order - Stop this personnel.')).toEqual([
      'While you command a Borg, draw a card. Then shuffle.',
      'Order - Stop this personnel.',
    ]);
  });

  it('files each clause of a personnel under its concern', () => {
    const concerns = clausesOf(
      row(
        'Someone',
        'Personnel',
        'When you play this personnel, draw two cards. She is cost -1. Order - Discard a card from hand to stop a personnel. While at a planet, Strength +2. When this personnel is stopped, score 5 points. You may play this personnel aboard your [Kli] ship.',
      ),
    ).map((c) => c.concern);
    expect(concerns).toEqual(['whenPlayed', 'cost', 'order', 'attributes', 'response', 'place']);
  });

  it('keeps a dilemma whole, and splits the cost sentence out of an event that resolves', () => {
    expect(clausesOf(row('Pitfall', 'Dilemma', 'Randomly select a personnel to be killed. Then stop all.'))).toEqual([
      { concern: 'dilemma', text: 'Randomly select a personnel to be killed. Then stop all.' },
    ]);
    expect(clausesOf(row('Boon', 'Event', 'This event is cost -2. Draw three cards.')).map((c) => c.concern)).toEqual([
      'cost',
      'eventResolve',
    ]);
    expect(clausesOf(row('Standing', 'Event', 'Plays in your core. Each of your personnel is Cunning +1.')).map((c) => c.concern)).toEqual([
      'attributes',
    ]);
  });

  it('files a mission text under the mission, its "you may play" under the place', () => {
    expect(clausesOf(row('Base', 'Mission', 'You may play [Kli] personnel here.')).map((c) => c.concern)).toEqual(['place']);
    expect(clausesOf(row('Rock', 'Mission', 'When you complete this mission, score 5 points.')).map((c) => c.concern)).toEqual(['mission']);
  });
});

describe('the sentences of an ongoing clause (#1915)', () => {
  it('names the group of one example sentence per group', () => {
    const examples: [string, string][] = [
      ['To play this event, you must command three [Bor] personnel.', 'playRequirement'],
      ['To play this event, you cannot command a headquarters mission.', 'playRequirement'],
      ["This personnel may (and must) play to {Ba'ku Planet}.", 'playPlace'],
      ['Personnel aboard this ship cannot attempt missions.', 'attempt'],
      ['You cannot begin a mission attempt with fewer than six personnel.', 'attempt'],
      ['You cannot spend counters to draw cards.', 'counterSpend'],
      ['Each player cannot spend more than seven counters during their Play and Draw Cards segments.', 'counterSpend'],
      ['(You do not need to spend all your counters during each of your turns.)', 'reminder'],
      ['You do not need to spend all your counters on your turns.', 'reminder'],
      ["The cost of the event in your core that has the highest cost is added to this personnel's attributes.", 'attributes'],
      ['Each of your Engineer personnel present gains Astrometrics.', 'gain'],
      ['(She becomes [NA].)', 'gain'],
      ['To play this event, your opponent must command a ship at a non-headquarters mission.', 'opponent'],
      ['To command this ship, you must command {To Rule in Hell}.', 'command'],
      ['That personnel cannot be stopped until the end of this turn.', 'stopImmunity'],
      [
        'You may use a card which begins an engagement to begin one involving this ship even if it is at a headquarters mission.',
        'engagement',
      ],
      ['To play this personnel, remove two of your personnel at this mission from the game.', 'playCost'],
      ['Voyager}.', 'fragment'],
      ['You may do this only once each turn.', 'fragment'],
      ['Nothing here matches.', 'unclassified'],
    ];
    for (const [sentence, group] of examples) expect([sentence, ongoingGroupOf(sentence)]).toEqual([sentence, group]);
    expect(ongoingPermissionOf('counterSpend', 'You cannot spend counters to draw cards.')).toBe('spendToDraw');
    expect(ongoingPermissionOf('counterSpend', 'Each player cannot spend more than seven counters.')).toBeNull();
  });

  it('names two groups in Coordinated Counterattack', () => {
    expect(
      ongoingSentencesOf(
        'To play this event, you must command six [TOS] personnel. Personnel an opponent commands cannot gain skills.',
      ).map((s) => s.group),
    ).toEqual(['playRequirement', 'opponent']);
  });

  it('shows the primitives of a missing ongoing clause, and its reach', () => {
    const cards = [
      row(
        'Gated',
        'Event',
        'Plays in your core. To play this event, you must command three [Bor] personnel. (You do not need to spend all your counters during each of your turns.)',
      ),
      row('Hostile', 'Event', 'Plays in your core. Personnel an opponent commands cannot gain skills.'),
      row('Trellium', 'Equipment', 'Plays aboard your ship.'),
    ];
    const decks = ['Deck:\n1\tGated\n1\tHostile\n1\tTrellium\n'];
    const report = coverageReport(
      cards,
      decks,
      () => false,
      (_t, _c, s) => s.group === 'reminder',
    );
    expect(report.rows.map((r) => [r.title, r.missing, r.withinReach])).toEqual([
      ['Gated', ['ongoing'], true],
      ['Hostile', ['ongoing'], false],
      ['Trellium', [], true],
    ]);
    const md = coverageMarkdown(report);
    expect(md).toContain('| 1 | Gated | Event | ongoing (needs: a permission: play) | yes |');
    expect(md).toContain('| 1 | Hostile | Event | ongoing (needs: an opponent) | no |');
    expect(md).toContain('## Ongoing by primitive');
    expect(md).toContain('| reminder | nothing: a reminder | 1 | 1 |');
  });
});

describe('the tags of a trigger or a "While" clause (#2003)', () => {
  const rows = cardRows();
  const textOf = (title: string) => rows.find((r) => r.name === title)!.gametext;

  it('classifies the sample clauses of the shipped decks by their text', () => {
    const rifle = textOf('Resistance Rifle');
    const samples: [string, string, ReturnType<typeof triggerTagsOf>][] = [
      ['Relam', textOf('Relam'), { concern: 'response', response: 'prevent' }],
      ["Shran In Archer's Debt", textOf("Shran In Archer's Debt"), { concern: 'response', response: 'other' }],
      ['Mardel Overseer', textOf('Mardel Overseer'), { concern: 'whileAction', span: 'facingDilemma' }],
      // No cost before "to": "you may replace your Drone present …".
      ['Borg Queen Guardian of the Hive', textOf('Borg Queen Guardian of the Hive'), { concern: 'whileAction', span: 'facingDilemma' }],
      ['Lore The One', textOf('Lore The One'), { concern: 'whileContinuous', span: 'facingDilemma' }],
      // A permission to play; `clausesOf` files it under `place`, the classifier names its tags.
      [
        'U.S.S. Voyager Home Away From Home',
        'While this ship is at a [DQ] mission, you may play [Voy] personnel, [NA] personnel, and equipment aboard this ship.',
        { concern: 'whileContinuous' },
      ],
      ['Quintessence', clauseTextsOf(textOf('Quintessence')).find((c) => c.startsWith('At the start'))!, { concern: 'turnAction' }],
      // The rulebook's own example (Types of Cards › Equipment, p. 4): "While in combat, …" is continuous, "While your
      // Bajoran Resistance personnel present is facing a dilemma, you may add …" an action.
      ['Resistance Rifle, 1', clauseTextsOf(rifle)[0], { concern: 'whileContinuous', span: 'inCombat' }],
      ['Resistance Rifle, 2', clauseTextsOf(rifle)[1], { concern: 'whileAction', span: 'facingDilemma' }],
    ];
    for (const [name, clause, tags] of samples) expect([name, triggerTagsOf(clause)]).toEqual([name, tags]);
    expect(textOf('U.S.S. Voyager Home Away From Home')).toContain(samples[5][1]);
  });

  it('reads a modelled clause from its ability: Security Drills', () => {
    const card = rows.find((r) => r.name === 'Security Drills')!;
    expect(clausesOf(card, cardDefinitionOf('Security Drills')).map((c) => [c.concern, c.span])).toEqual([
      ['whileAction', 'facingDilemma'],
    ]);
  });

  // Self-Replicating Roadblock's clauses are a play row and a trigger row since #2114; Tristan Adams keeps a module.
  it('counts the clauses Self-Replicating Roadblock and Tristan Adams model, which were `BESPOKE`', () => {
    const modelledOf = (title: string) => {
      const card = rows.find((r) => r.name === title)!;
      return clausesOf(card, cardDefinitionOf(title)).map((c) => [
        c.concern,
        c.concern === 'ongoing'
          ? ongoingModelledToday(title, card, { text: c.text, group: ongoingGroupOf(c.text) })
          : modelledToday(c.concern, title, card, c.text),
      ]);
    };
    expect(modelledOf('Self-Replicating Roadblock')).toEqual([
      ['response', true],
      ['response', true],
    ]);
    // His second cost sentence, "When you play this personnel, if you command a completed mission …, he is cost -4.", is
    // part of his one cost model, which quotes the first: by clause it reads as missing.
    // "You may play this personnel at cost +2 to name a dilemma." reads as a play place, and his cost ability quotes it.
    expect(modelledOf('Tristan Adams Deranged Psychiatrist')).toEqual([
      ['place', true],
      ['ongoing', true],
      ['cost', false],
    ]);
  });
});

describe('the coverage report', () => {
  it('reads every card section of a deck', () => {
    const deck = 'Deck:\n2\tBeta *VP\nDilemmas:\n1\tDelta\nMissions:\n1\tAlpha\nSideboard:\n1\tOmega\n';
    expect([...shippedDeckTitles(deck)].sort()).toEqual(['Alpha', 'Beta', 'Delta']);
  });

  it('ranks by decks, marks each clause, and says which titles are within reach', () => {
    const cards = [
      row('Common', 'Personnel', 'When you play this personnel, draw a card. When this personnel is stopped, score 5 points.'),
      row('Modelled', 'Event', 'Draw two cards.'),
      row('Rare', 'Event', 'Draw two cards.'),
    ];
    const decks = ['Deck:\n1\tCommon\n1\tModelled\n', 'Deck:\n1\tCommon\n1\tRare\n'];
    const report = coverageReport(cards, decks, (concern, title) => title === 'Modelled' || concern === 'whenPlayed');
    expect(report.rows.map((r) => [r.title, r.decks, r.missing, r.withinReach])).toEqual([
      // A response has a registry since #1903, so a missing response clause is within reach.
      ['Common', 2, ['response'], true],
      ['Modelled', 1, [], true],
      ['Rare', 1, ['eventResolve'], true],
    ]);
    const md = coverageMarkdown(report);
    expect(md).toContain('| 2 | Common | Personnel | response | yes |');
    expect(md).not.toContain('| Modelled | Event');
  });

  it('marks an order modelled by the ability that quotes it (#1866, #2003): Damar whole, Optimism each of its three (#2553)', () => {
    const rows = cardRows();
    const of = (title: string) => rows.find((r) => r.name === title)!;
    const orders = (title: string) =>
      clausesOf(of(title))
        .filter((c) => c.concern === 'order')
        .map((c) => modelledToday('order', title, of(title), c.text));
    expect(orders('Damar Ambitious Glinn')).toEqual([true]);
    expect(orders('Optimism')).toEqual([true, true, true]);
  });

  it('marks a trigger clause modelled when an ability of the card quotes it (#1903, #2003)', () => {
    const rows = cardRows();
    const of = (title: string) => rows.find((r) => r.name === title)!;
    const triggers = (title: string) =>
      clausesOf(of(title), cardDefinitionOf(title))
        .filter((c) => TRIGGER_CONCERNS.has(c.concern))
        .map((c) => modelledToday(c.concern, title, of(title), c.text));
    expect(triggers('Distant Exploration')).toEqual([true]);
    expect(triggers('Li Nalas Legend of Bajor')).toEqual([true]);
    // A `botDeck` row since #1906.
    expect(triggers('Unexpected Difficulties')).toEqual([true]);
    // A "While … facing a dilemma" row of the attempt abilities since #1959.
    expect(triggers('Security Drills')).toEqual([true]);
  });

  it('finds the shipped models in the shipped decks', () => {
    const report = coverageReport(cardRows(), shippedDecks(), modelledToday, ongoingModelledToday, cardDefinitionOf);
    const of = (title: string) => report.rows.find((r) => r.title === title);
    expect(of('These Are The Voyages')?.clauses.find((c) => c.concern === 'eventResolve')?.modelled).toBe(true);
    // A state effect (#3099): Kes Curious Ocampa's "While …, place this personnel …" is modelled, so the backlog lists
    // no missing clause of hers.
    expect([of('Kes Curious Ocampa')?.missing, of('Kes Curious Ocampa')?.clauses.every((c) => c.modelled)]).toEqual([[], true]);
    expect(report.rows.filter((r) => r.type === 'Dilemma' && !r.missing.length).length).toBeGreaterThan(200);
    for (let i = 1; i < report.rows.length; i++) expect(report.rows[i - 1].decks).toBeGreaterThanOrEqual(report.rows[i].decks);
    const out = process.env.MODEL_BACKLOG;
    if (out) {
      const md = coverageMarkdown(report);
      if (out.endsWith('.md')) writeFileSync(resolve(process.cwd(), out), md);
      else console.log(md);
    }
    // The drafts of #1869: `CARD_DRAFTS=<path>.md` writes the review file, `CARD_DRAFTS=1` prints it; with
    // `CARD_DRAFTS_SCOPE=all` it reads every title of the card data, one deck each, not only the shipped decks.
    const drafts = process.env.CARD_DRAFTS;
    if (drafts) {
      const all = process.env.CARD_DRAFTS_SCOPE === 'all';
      const scope = all
        ? coverageReport(
            cardRows(),
            [
              `Deck:\n${cardRows()
                .map((r) => `1\t${r.name}`)
                .join('\n')}\n`,
            ],
            modelledToday,
            ongoingModelledToday,
            cardDefinitionOf,
          )
        : report;
      const md = draftMarkdown(draftReport(scope));
      if (drafts.endsWith('.md')) writeFileSync(resolve(process.cwd(), drafts), md);
      else console.log(md);
    }
  });
});
