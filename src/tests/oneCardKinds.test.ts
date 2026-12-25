// One-card step kinds (#2291, part 1 of #2266): a kind of the shared interpreter is a general game action, a verb of
// the rulebook, and not the wording of one card (`docs/practice-table.md` › "The card definitions"). The test walks
// the built rows of `CARD_DEFINITIONS` and of the rules of the table (`RULE_TRIGGER_ROWS`), not the source text, since
// builders such as `drawUpTo` hide the literal, and counts the users of each kind: one user per card title, one per
// rule row. It fails on a kind with fewer than two users that is not on `ALLOWED`, and on an entry of `ALLOWED` that
// is stale: its kind is gone, or two users have it now. So the list only shrinks.
//
// The kinds come from the types, read with the TypeScript compiler (TS 6, the `typescript` package, as
// `noCardLogicOutsideDefinitions.test.ts` does), so a new member of a union is seen with no edit of this test.
//
// Not covered: a `Condition` of `tableView.ts` is an opaque `{ holds, text }` with no kind tag; the body of a trigger
// event's `where` is a function; and the pile models of the bot's dilemmas (`src/lib/dilemmaBot/pile/`) keep their
// behaviour in code (`play`), not in step rows, so a count of their data fields would say nothing of the interpreter.

import { readFileSync } from 'fs';
import { join } from 'path';
import ts from 'typescript';
import { CARD_DEFINITIONS } from '../lib/cards';
import { defineCard, type CardDefinition } from '../lib/cards/model';
import type { AttemptAbility, GainOf } from '../lib/attemptAbilities';
import { changeDraw, drawUpTo, examineCards, examineOf, examinesDrawDeck, revealCards, type EffectStep } from '../lib/effectSteps';
import type { Cost } from '../lib/costSteps';
import type { MissionAbility } from '../lib/missionModels';
import { RULE_TRIGGER_ROWS } from '../lib/triggers/rules';
import type { TriggerRow, TriggerStep } from '../lib/triggers/model';

const ROOT = join(__dirname, '..', '..');

/** The lead of the audit of the allow list in `docs/practice-table.md`, whose tables run to the next heading. */
const AUDIT_HEADING = '**The audit of the allow list.**';

/**
 * The vocabularies, one per union, since one name means different things in two of them (`thisCard` is a selector of
 * place and of destroy). Each reads a type of a module: `kinds`, the `kind` literals of its
 * members; `optional`, its optional fields; `fields`, its fields less `kind`. A selector or source is counted under
 * the step that holds it. `also` names more types read into the same vocabulary: the cost steps (#2296, #2341) are
 * verbs of the effect steps' vocabulary, and their selectors count with the effect verbs' selectors.
 */
const VOCABULARIES = {
  effectStep: {
    file: 'src/lib/triggers/model.ts',
    type: 'TriggerStep',
    read: 'kinds',
    also: [
      { file: 'src/lib/costSteps.ts', type: 'CostStep' },
      { file: 'src/lib/attemptAbilities/index.ts', type: 'AttemptPlaceStep' },
      { file: 'src/lib/attemptAbilities/index.ts', type: 'AttemptScoreStep' },
    ],
  },
  // The kinds only an attempt ability has; its verbs of the effect steps (#2665, place; #2919, score) count with those.
  attemptAbilityStep: {
    file: 'src/lib/attemptAbilities/index.ts',
    type: 'AttemptAbilityOwnStep',
    read: 'kinds',
  },
  attemptAbilityField: {
    file: 'src/lib/attemptAbilities/index.ts',
    type: 'AttemptAbility',
    read: 'optional',
  },
  triggerRowField: {
    file: 'src/lib/triggers/model.ts',
    type: 'TriggerRow',
    read: 'optional',
  },
  triggerEventField: {
    file: 'src/lib/triggers/model.ts',
    type: 'TriggerEvent',
    read: 'fields',
  },
  'draw.count': {
    file: 'src/lib/effectSteps.ts',
    type: 'DrawCount',
    read: 'kinds',
  },
  'download.of': {
    file: 'src/lib/effectSteps.ts',
    type: 'DownloadOf',
    read: 'kinds',
  },
  'download.upTo': {
    file: 'src/lib/effectSteps.ts',
    type: 'DownloadCount',
    read: 'kinds',
  },
  // A download's own destinations; one of the verb place counts under `place.to` (#2320).
  'download.to': {
    file: 'src/lib/effectSteps.ts',
    type: 'DownloadOwnTo',
    read: 'kinds',
  },
  'nameCard.of': {
    file: 'src/lib/effectSteps.ts',
    type: 'NameCardOf',
    read: 'kinds',
  },
  // The selector of the verbs examine and reveal (#2307), of the effect steps and the attempt ability steps alike.
  'examine.of': {
    file: 'src/lib/effectSteps.ts',
    type: 'ExamineOf',
    read: 'kinds',
    also: [{ file: 'src/lib/costSteps.ts', type: 'CostRevealOf' }],
  },
  'examine.take': {
    file: 'src/lib/effectSteps.ts',
    type: 'ExamineTakeCount',
    read: 'kinds',
  },
  'exchange.place': {
    file: 'src/lib/effectSteps.ts',
    type: 'ExchangePlace',
    read: 'kinds',
  },
  // The card selector a row names (#2315): of the verb stop, of a draw count per card and of a score per species.
  'card.selector': {
    file: 'src/lib/effectSteps.ts',
    type: 'CardSelector',
    read: 'kinds',
    also: [
      { file: 'src/lib/costSteps.ts', type: 'CostStopOf' },
      { file: 'src/lib/costSteps.ts', type: 'CostDestroyOf' },
    ],
  },
  // The selector and the destination of the verb place (#2316).
  'place.of': {
    file: 'src/lib/effectSteps.ts',
    type: 'PlaceOf',
    read: 'kinds',
    also: [{ file: 'src/lib/costSteps.ts', type: 'CostPlaceOf' }],
  },
  'place.to': {
    file: 'src/lib/effectSteps.ts',
    type: 'PlaceTo',
    read: 'kinds',
    also: [{ file: 'src/lib/costSteps.ts', type: 'CostPlaceTo' }],
  },
  // The selector of the verb return, a cost's (#2296) and an effect's (#2784).
  'return.of': {
    file: 'src/lib/costSteps.ts',
    type: 'CostReturnOf',
    read: 'kinds',
    also: [{ file: 'src/lib/effectSteps.ts', type: 'ReturnOf' }],
  },
  // The selector and the destination of the verb take (#2360).
  'take.of': {
    file: 'src/lib/effectSteps.ts',
    type: 'TakeOf',
    read: 'kinds',
  },
  'take.to': {
    file: 'src/lib/effectSteps.ts',
    type: 'TakeTo',
    read: 'kinds',
  },
  // The sources of cards (#2318, #2359, #2360): of the verbs take and place.
  'card.source': {
    file: 'src/lib/effectSteps.ts',
    type: 'CardSource',
    read: 'kinds',
  },
  'exchange.filter': {
    file: 'src/lib/effectSteps.ts',
    type: 'ExchangeFilter',
    read: 'kinds',
  },
  // The selectors of the verbs destroy, discard and kill (#2329).
  'destroy.of': {
    file: 'src/lib/effectSteps.ts',
    type: 'DestroyOf',
    read: 'kinds',
  },
  'discard.of': {
    file: 'src/lib/effectSteps.ts',
    type: 'DiscardOf',
    read: 'kinds',
    also: [{ file: 'src/lib/costSteps.ts', type: 'CostDiscardOf' }],
  },
  'kill.of': {
    file: 'src/lib/effectSteps.ts',
    type: 'KillOf',
    read: 'kinds',
    also: [{ file: 'src/lib/costSteps.ts', type: 'CostKillOf' }],
  },
  // The selector of the verb remove from the game (#2297), and a cost's (#2341).
  'remove.of': {
    file: 'src/lib/effectSteps.ts',
    type: 'RemoveOf',
    read: 'kinds',
    also: [{ file: 'src/lib/costSteps.ts', type: 'CostRemoveOf' }],
  },
  // The selector of the shared "choose a value" (#2330).
  'chooseValue.of': {
    file: 'src/lib/effectSteps.ts',
    type: 'ChooseValueOf',
    read: 'kinds',
  },
  // The value of the verb gain that is no "choose a value" (#2398): a copy of another personnel's characteristics, and
  // the selector of the personnel it copies; and (#2399) every skill the target has, a change of numbers as a value of
  // a pick, and "choose one" of several values.
  'gain.of': {
    file: 'src/lib/attemptAbilities/index.ts',
    type: 'CopyOf',
    read: 'kinds',
    also: [{ file: 'src/lib/attemptAbilities/index.ts', type: 'GainValue' }],
  },
  // What the verb replace replaces when it is no personnel (#2400): a skill of the faced dilemma's requirements.
  'replace.of': {
    file: 'src/lib/attemptAbilities/index.ts',
    type: 'ReplaceOf',
    read: 'kinds',
  },
  'gain.from': {
    file: 'src/lib/attemptAbilities/index.ts',
    type: 'GainSource',
    read: 'kinds',
  },
} as const satisfies Record<
  string,
  { file: string; type: string; read: 'kinds' | 'optional' | 'fields'; also?: readonly { file: string; type: string }[] }
>;

type Vocabulary = keyof typeof VOCABULARIES;

/** A kind of a vocabulary, as the allow list and the report write it: `effectStep exchangeTop`. */
type KindKey = `${Vocabulary} ${string}`;

/** Every kind of each vocabulary. */
type KindLists = Record<Vocabulary, readonly string[]>;

/** The users of each kind: the card titles, and the rule rows of the table, `rule:<its title>`. */
type Uses = Map<KindKey, Set<string>>;

/** The kinds of each vocabulary, read from its type. */
function kindsFromTypes(): KindLists {
  const config = ts.getParsedCommandLineOfConfigFile(
    join(ROOT, 'tsconfig.json'),
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  );
  const sourcesOf = (v: (typeof VOCABULARIES)[Vocabulary]): { file: string; type: string }[] => [
    { file: v.file, type: v.type },
    ...('also' in v ? v.also : []),
  ];
  const files = [...new Set(Object.values(VOCABULARIES).flatMap((v) => sourcesOf(v).map((t) => join(ROOT, t.file))))];
  const program = ts.createProgram(files, {
    ...config!.options,
    noEmit: true,
    incremental: false,
  });
  const checker = program.getTypeChecker();
  const literals = (type: ts.Type): string[] =>
    (type.isUnion() ? type.types : [type]).flatMap((t) => (t.isStringLiteral() ? [t.value] : []));
  const typeOf = (file: string, name: string): ts.Type => {
    const source = program.getSourceFile(join(ROOT, file));
    const decl = source?.statements.find(
      (s): s is ts.TypeAliasDeclaration | ts.InterfaceDeclaration =>
        (ts.isTypeAliasDeclaration(s) || ts.isInterfaceDeclaration(s)) && s.name.text === name,
    );
    if (!decl) throw new Error(`no type ${name} in ${file}`);
    return checker.getDeclaredTypeOfSymbol(checker.getSymbolAtLocation(decl.name)!);
  };
  const lists = {} as Record<Vocabulary, string[]>;
  for (const [vocabulary, v] of Object.entries(VOCABULARIES) as [Vocabulary, (typeof VOCABULARIES)[Vocabulary]][]) {
    lists[vocabulary] = sourcesOf(v).flatMap(({ file, type: name }) => {
      const type = typeOf(file, name);
      if (v.read === 'kinds') {
        return (type.isUnion() ? type.types : [type]).flatMap((member) => {
          const kind = member.getProperty('kind');
          return kind ? literals(checker.getTypeOfSymbol(kind)) : [];
        });
      }
      return checker
        .getPropertiesOfType(type)
        .filter((p) => (v.read === 'optional' ? (p.flags & ts.SymbolFlags.Optional) !== 0 : p.name !== 'kind'))
        .map((p) => p.name);
    });
    lists[vocabulary] = [...new Set(lists[vocabulary])].sort();
  }
  return lists;
}

/** The fields of a row that hold a value; the guard reads only those its vocabulary lists, the optional ones. */
const presentFields = (row: object): string[] => Object.entries(row).flatMap(([key, value]) => (value === undefined ? [] : [key]));

/** The uses of the rows of the card definitions, each by its title, and of the rule rows of the table. */
function usesOf(definitions: readonly CardDefinition[], ruleRows: readonly TriggerRow[] = []): Uses {
  const uses: Uses = new Map();
  const add = (vocabulary: Vocabulary, kind: string, user: string) => {
    const key: KindKey = `${vocabulary} ${kind}`;
    uses.set(key, (uses.get(key) ?? new Set()).add(user));
  };
  const steps = (list: readonly (EffectStep | TriggerStep)[], user: string): void => {
    for (const step of list) {
      add('effectStep', step.kind, user);
      if (step.kind === 'draw') add('draw.count', step.count.kind, user);
      // The source of a draw's count per card of a source (#2856), as a take's.
      if (step.kind === 'draw' && step.count.kind === 'perSourceCard') add('card.source', step.count.source.kind, user);
      if (step.kind === 'draw' && step.count.kind === 'perUser') add('card.selector', step.count.of.kind, user);
      if (step.kind === 'stop') add('card.selector', step.of.kind, user);
      if (step.kind === 'lose' && 'target' in step) add('card.selector', step.target.kind, user);
      if (step.kind === 'forbid') add('card.selector', step.of.kind, user);
      // The personnel present a modify changes, or whose skill it gains (#2949).
      if (step.kind === 'modify' && step.of.kind === 'presentSubject') add('card.selector', step.of.kind, user);
      if (step.kind === 'modify' && step.gainsSkillOf?.kind === 'presentSubject') add('card.selector', step.gainsSkillOf.kind, user);
      if (step.kind === 'destroy') add('destroy.of', step.of.kind, user);
      if (step.kind === 'return') add('return.of', step.of.kind, user);
      if (step.kind === 'discard') add('discard.of', step.of.kind, user);
      if (step.kind === 'kill') add('kill.of', step.of.kind, user);
      if (step.kind === 'removeFromGame') {
        add('remove.of', step.of.kind, user);
        // The source of a removal's pick (#2657), as a place's or a take's.
        if (step.of.kind === 'pickedFromSource') add('card.source', step.of.source.kind, user);
      }
      if (step.kind === 'chooseValue') add('chooseValue.of', step.of.kind, user);
      if (step.kind === 'score' && step.perSpeciesOf) add('card.selector', step.perSpeciesOf.kind, user);
      if (step.kind === 'score' && step.perPersonnelOf) add('card.selector', step.perPersonnelOf.kind, user);
      if (step.kind === 'download') {
        add('download.of', step.of.kind, user);
        if (typeof step.upTo === 'object') add('download.upTo', step.upTo.kind, user);
        // A place destination, or each route's (#2320), counts under `place.to`, as the verb place's does.
        if (step.to.kind === 'hand' || step.to.kind === 'thisAwayTeam' || step.to.kind === 'each') add('download.to', step.to.kind, user);
        else add('place.to', step.to.kind, user);
        if (step.to.kind === 'each') for (const route of step.to.to) add('place.to', route.to.kind, user);
      }
      if (step.kind === 'nameCard') add('nameCard.of', step.of.kind, user);
      if (step.kind === 'examine') {
        add('examine.of', examineOf(step).kind, user);
        // Its test is the shared card test of a download (#2309), `DownloadTest[]`, which has no kinds.
        if (examinesDrawDeck(step)) add('examine.take', step.take.kind, user);
      }
      if (step.kind === 'reveal') add('examine.of', step.of.kind, user);
      if (step.kind === 'exchange') {
        add('exchange.place', step.original.place.kind, user);
        add('exchange.place', step.replacement.place.kind, user);
        for (const filter of step.filter ?? []) add('exchange.filter', filter.kind, user);
      }
      if (step.kind === 'take') {
        add('take.of', step.of.kind, user);
        add('take.to', step.to.kind, user);
        add('card.source', step.of.source.kind, user);
        if (step.of.kind === 'pickedFromSource' && step.of.orFrom) add('card.source', step.of.orFrom.kind, user);
      }
      if (step.kind === 'place') {
        add('place.of', step.of.kind, user);
        add('place.to', step.to.kind, user);
        if (step.of.kind === 'fromSource') {
          add('card.source', step.of.source.kind, user);
          if (step.of.onePer) add('card.selector', step.of.onePer.kind, user);
        }
        // The cards of a source the player picks (#2359).
        if (step.of.kind === 'pickedFromSource') {
          add('card.source', step.of.source.kind, user);
          if (step.of.orFrom) add('card.source', step.of.orFrom.kind, user);
        }
        if (step.to.kind === 'aboardShipHere') add('card.selector', step.to.prefer.kind, user);
        // Each card of a selector (#2696).
        if (step.of.kind === 'selected') add('card.selector', step.of.of.kind, user);
        // A place of the unchosen dilemmas reads the selector of examine (`unchosenCandidatesOf`, #2317).
        if (step.of.kind === 'unchosenDilemmas') add('examine.of', 'unchosenDilemmas', user);
      }
      if (step.kind === 'chooseOne') for (const option of step.options) steps(option.steps, user);
    }
  };
  // A cost step (#2296) counts as the verb of an effect step, its selector with the effect verbs' selectors.
  const cost = (list: Cost | undefined, user: string) => {
    for (const step of list ?? []) {
      add('effectStep', step.kind, user);
      if (step.kind === 'discard') add('discard.of', step.of.kind, user);
      // A cost's destroy of a card the player commands (#2403) reads the card selector `commanded`.
      if (step.kind === 'destroy') add(step.of.kind === 'commanded' ? 'card.selector' : 'destroy.of', step.of.kind, user);
      if (step.kind === 'stop') add('card.selector', step.of.kind, user);
      if (step.kind === 'return') add('return.of', step.of.kind, user);
      if (step.kind === 'kill') add('kill.of', step.of.kind, user);
      if (step.kind === 'remove') add('remove.of', step.of.kind, user);
      if (step.kind === 'reveal') add('examine.of', step.of.kind, user);
      if (step.kind === 'place') {
        add('place.of', step.of.kind, user);
        add('place.to', step.to.kind, user);
      }
    }
  };
  const trigger = (row: TriggerRow, user: string) => {
    steps(row.steps, user);
    cost(row.useCost, user);
    for (const field of presentFields(row)) add('triggerRowField', field, user);
    for (const field of presentFields(row.event)) if (field !== 'kind') add('triggerEventField', field, user);
  };
  // The value of a gain (#2398, #2399): a copy and its sources, a value of `GainValue`, each value of a "choose one" in
  // turn, or a value of the shared "choose a value".
  const gainOf = (of: GainOf, user: string): void => {
    if (of.kind === 'copy') {
      add('gain.of', of.kind, user);
      for (const from of of.from) add('gain.from', from.of.kind, user);
    } else if (
      of.kind === 'everySkillItHas' ||
      of.kind === 'attributes' ||
      of.kind === 'oneOf' ||
      of.kind === 'namedSkill' ||
      of.kind === 'skillRequiredByCompletedMission' ||
      of.kind === 'skillRequiredByAttemptedMission' ||
      of.kind === 'skillRequiredByFacedDilemma' ||
      of.kind === 'addAttribute' ||
      of.kind === 'removedDilemma'
    ) {
      add('gain.of', of.kind, user);
      if (of.kind === 'oneOf') for (const value of of.of) gainOf(value, user);
    } else {
      add('chooseValue.of', of.kind, user);
      // A skill of another personnel (#2401) reads its personnel as a copy's source of its `where` does.
      if (of.kind === 'skillOfPersonnel') add('gain.from', of.where, user);
    }
  };
  const attemptAbility = (row: AttemptAbility, user: string) => {
    for (const step of row.steps) {
      // A verb of the effect steps (#2665): the place, its selector and its destination, as an effect step's.
      if (step.kind === 'place') {
        add('effectStep', step.kind, user);
        add('place.of', step.of.kind, user);
        add('place.to', step.to.kind, user);
        continue;
      }
      add('attemptAbilityStep', step.kind, user);
      if (step.kind === 'examine') add('examine.of', step.of.kind, user);
      if (step.kind === 'gain') gainOf(step.of, user);
      if (step.kind === 'replace' && 'of' in step) add('replace.of', step.of.kind, user);
      // The places and filters of the verb exchange (#2980), as an effect step's.
      if (step.kind === 'exchange') {
        add('exchange.place', step.original.place.kind, user);
        add('exchange.place', step.replacement.place.kind, user);
        for (const filter of step.filter ?? []) add('exchange.filter', filter.kind, user);
      }
    }
    cost(row.cost, user);
    for (const field of presentFields(row)) add('attemptAbilityField', field, user);
  };
  const mission = (row: MissionAbility, user: string) => {
    if (row.trigger === 'onComplete' && 'steps' in row.completion) steps(row.completion.steps, user);
    if (row.trigger === 'onAttemptStart') steps(row.change.steps, user);
    if (row.trigger === 'spend') steps(row.spend.steps, user);
  };
  for (const definition of definitions) {
    for (const { model } of definition.abilities) {
      if (!model) continue;
      const user = definition.title;
      if (model.concern === 'play' || model.concern === 'resolve') steps(model.row.steps, user);
      if (model.concern === 'order') {
        steps(model.row.steps, user);
        cost(model.row.cost, user);
      }
      if (model.concern === 'trigger') trigger(model.row, user);
      if (model.concern === 'attemptAbility') attemptAbility(model.row, user);
      if (model.concern === 'mission') mission(model.row, user);
    }
  }
  for (const row of ruleRows) trigger(row, `rule:${row.title}`);
  return uses;
}

interface Violation {
  key: string;
  problem: 'fewer than two users' | 'stale: no such kind' | 'stale: two users or more';
  users: string[];
}

/**
 * The kinds that break the rule: a kind with fewer than two users and not on `allowed`, and an entry of `allowed`
 * whose kind no longer exists or has two users or more.
 */
function oneCardKindViolations(uses: Uses, kinds: KindLists, allowed: ReadonlyMap<string, string>): Violation[] {
  const violations: Violation[] = [];
  const known = new Set<string>();
  for (const [vocabulary, list] of Object.entries(kinds)) {
    for (const kind of list) {
      const key = `${vocabulary} ${kind}`;
      known.add(key);
      const users = [...(uses.get(key as KindKey) ?? [])].sort();
      if (users.length < 2 && !allowed.has(key)) violations.push({ key, problem: 'fewer than two users', users });
      if (users.length >= 2 && allowed.has(key)) violations.push({ key, problem: 'stale: two users or more', users });
    }
  }
  for (const key of allowed.keys()) if (!known.has(key)) violations.push({ key, problem: 'stale: no such kind', users: [] });
  return violations;
}

/**
 * The kinds with fewer than two users, each with the reason it is kept: a verb, a field or a selector of a rulebook
 * term that a second card of the data needs too, named in the entry's comment after the card that uses it today. The
 * sub-issues of #2266 (#2292 to #2297, `SUB_ISSUES`) decided every entry; the audit table of
 * `docs/practice-table.md` › "Verbs, not one card's wording" lists each entry and each kind they recomposed, and a test
 * below keeps its kept rows equal to this list. No string here may be a card title
 * (`noCardLogicOutsideDefinitions.test.ts`). Delete an entry, and its row of the table, when a second card uses the
 * kind or the kind is gone; the test fails until you do.
 */
const ALLOWED = new Map<string, string>([
  // The places and filters of the verb exchange (#2302, Glossary › exchange, p. 17), each with one user today and a card
  // of the data whose text needs it too.
  ['exchange.place dilemmaPileTop', 'the top of a dilemma pile, exchanged with a dilemma beneath a mission'], // The Trial Never Ended; Antarian Sector Host Trans-stellar Rally
  ['exchange.place drawDeckTop', 'the top of the deck, exchanged with another card'], // Seven of Nine Efficient Analyst; Khazara, Ishka Moogie
  ['exchange.place drawDeck', 'cards of the deck, exchanged with other cards'], // Observation Drone; Quark Cordial Host
  [
    'exchange.filter sameHeadquarters',
    'two personnel that could both be played at one headquarters mission, the play rule a place to a headquarters reads too',
  ], // Orb of Prophecy and Change: no second card in the data yet
  ['exchange.filter dual', 'a dual dilemma, the filter of an exchange of dilemmas'], // Telle Macet's Aide: no second card in the data yet
  ['exchange.filter notFacedThisTurn', 'a dilemma not faced this turn'], // Telle Macet's Aide: no second card in the data yet
  // Rule of Acquisition #141 (#2568): no other card of the data exchanges itself where it lies, or with a card of the
  // core of a keyword; the beneath-Ferenginar sides of Ishka Moogie and Rom Professional Soldier pick a card there.
  ['exchange.place sourceCard', "the ability's own card where it lies, beneath one of your missions (#2568)"], // Rule of Acquisition #141: no second card in the data yet
  ['exchange.place core', "a card of the player's core, the player's pick (#2568)"], // Rule of Acquisition #141: no second card in the data yet
  ['exchange.filter keyword', 'a card with a keyword, "a Rule" (#2568)'], // Rule of Acquisition #141: no second card in the data yet
  // Borum Selfless Hero (#3043): "Exchange this personnel with …", the card itself in play.
  ['exchange.place thisCard', "the ability's own card in play, exchanged with another card"], // Borum Selfless Hero: no second card in the data yet
  // The verbs examine and reveal on the show primitive (#2307, Glossary › examine, p. 17, › reveal, p. 19), and their
  // selector, each with one user today and a card of the data whose text needs it too.
  // A search of the dilemma pile (#2308): "place it aside" is no verb of the Glossary, and the place on top is #2294's.
  ['examine.take differentCoreKeyword', 'a count of each different card you command with a keyword'], // Sobi Felicium Dealer; Historical Monitor, Tessa Omond Temporal Conspirator
  // A draw count over a card selector (#2315), with one user today and a card of the data whose text needs it too.
  ['draw.count selectedCost', 'the cost of the card a selector names (#2637)'], // Shri-tal; Ru'afo Once Called Ro'tin
  // The selectors and destinations of the verb place on the move primitive (#2316, #2318, Glossary › play and place, p. 18),
  // each with one user today and a card of the data whose text needs it too.
  ['place.to aboardShipHere', 'aboard your ship at the mission of the ability'], // Akritirian Detention Facility; Lambda Oros Runabout Search
  // The selector, the destination and the source of the verb take (#2360), each with one user today and a card of the
  // data whose text needs it too.
  ['card.source eventsInPlay', 'the events in play, a source the player picks from'], // Lustful Distraction; Firestorm
  ['take.to discardPile', 'the cards removed from the game, back in the discard pile (#2879)'], // Benjamin Sisko Man of Two Worlds: no second card in the data yet
  // Ambitious Intellect (#2637): the player's brig, a source of the verb place.
  // Surprise Audit (#2600): the player's own cards beneath their mission of a title, a source of the verb place.
  ['card.source beneathMission', "the player's own cards beneath their mission of a title (#2600)"], // Surprise Audit; Rule of Acquisition #144
  // Sarek Logical Being (#2912): the dilemmas beneath any of the player's missions, a source of the verb place.
  ['card.source beneathYourMissions', "the cards beneath each of the player's missions (#2912)"], // Sarek Logical Being; The Waters Aid Maritime Sovereignty
  // Untapped Influence (#2600): the value of a removed dilemma of an opponent's, a value of the verb gain.
  ['gain.of removedDilemma', "a skill required by, or the cost of, an opponent's dilemma removed from the game (#2600)"], // Untapped Influence; Dukat Dominion Puppet
  // Juliana Tainer Unknowing Automaton (#2945): a species the player names, the value of "become a species of your choice".
  ['chooseValue.of species', 'a species of the card data, named by the player (#2945)'], // Juliana Tainer Unknowing Automaton; Disarming Dream
  // Symbol of Devotion (#2619): no other card of the data places a personnel the player commands from play; the plan of
  // the issue chose a source of the existing place over a new selector.
  ['card.source commandedPersonnel', 'the personnel the player commands, stopped ones too, a source the player picks from (#2619)'], // Symbol of Devotion: no second card in the data yet
  // Northwest Passage (#2856): "draw a card for each dilemma in your core", a source of a draw's count.
  ['card.source core', "the player's core, the events and dilemmas there (#2856)"], // Northwest Passage Resist Extradimensional Invasion; Sobi Felicium Dealer
  // The selectors of the verb kill (#2329), each with one user today and a card of the data whose text needs it too.
  // Holding Cell (#2696): "each player places each copy of that personnel they command on this event", each card of a
  // selector placed with no pick.
  ['place.of placedShipCrew', 'one personnel picked from the crew of the ship the effect placed (#2674)'], // Warp Speed Transfer; none in the data yet
  // Exceed Engine Output (#2559): its "then place this event on that ship".
  ['place.to onPlacedShip', '"then place this event on that ship", the ship the place before it placed (#2559)'], // Exceed Engine Output; Disable Shields
  // A British Tar (#2644): "place the top two cards of the opponent on your left's dilemma pile face up beneath that
  // mission", the mission of the failed attempt.
  ['place.to beneathEventMission', 'beneath the mission of the trigger\'s event, "that mission" (#2644)'], // A British Tar; U.S.S. Sutherland
  // Opportunity Seized (#2624): "discard a card from beneath your {Ferenginar}", a cost's pick of the player's own cards
  // beneath a mission of a title.
  ['discard.of beneathMission', "a card of the player's own beneath their mission of a title, the player's pick (#2624)"], // Opportunity Seized; Nog Drill Instructor
  [
    'remove.of beneathMission',
    "cards of the player's own that pass a test beneath their mission of a title, removed from the game as a cost, the player's pick (#3024)",
  ], // Reyga Young Scientist; Farek Distrusting Doctor
  ['kill.of captive', '"your captive", a personnel in the brig, the player\'s pick (#2557)'], // Face Off; Corbin Entek Undercover Operations Supervisor
  [
    'return.of yourPersonnel',
    "one of the player's personnel that passes a test, returned to the hand as a cost, the player's pick (#2975)",
  ], // Umat'Adan Eager Fifth; Locutus' Borg Cube, Pseudopod, Assassination Plot
  // The selectors of the verb remove from the game (#2297, Glossary › remove from the game, p. 19), each with one user
  // today and a card of the data whose text needs it too.
  ['remove.of dilemmaPileTop', 'the top cards of the dilemma pile, with no pick'], // Rayva Bureaucratic Ally; War of Attrition, Weyoun Shrewd Strategist
  ['remove.of revealedThisWay', 'the cards a reveal revealed that pass a filter, with no pick'], // Joachim Sensible Challenger; Helen Noel Enterprise Psychiatrist
  ['remove.of randomFromSource', 'one card of a source at random, rolled by the page, with no pick (#2689)'], // Warrior's Resolve; none in the data yet
  // The verb replace (#2335, Glossary › replace, p. 19): "When one card replaces another, any effects that were about
  // to happen to the original card are transferred to the replacement." A verb of its own beside exchange, not one
  // card's wording, with one user today and a card of the data whose text needs it too.
  // Julian Bashir Displaced Doctor's ban (#2312), with a card of the data whose text needs it too. His "present with"
  // left the list when Overrun's count of [Bor] personnel facing a dilemma used it (#2528).
  ['attemptAbilityStep cannotUseAbilities', '"your cards cannot use their abilities" for a scope'], // Julian Bashir Displaced Doctor; Isabella, Upstaged, Dereliction of Duty
  // A change of who makes the faced dilemma's selections (#2528) left the list when Rousing Reminiscence used its other
  // mode (#2524).
  // #2294, the shared selectors and sources: the destinations of download and the selectors of name.
  // The counts and sources of draw and download (#2319), each with a card of the data whose text needs it too.
  ['draw.count perAffiliation', 'a count of the different affiliations among personnel'], // Common Cause; Common Purpose (#2542 part 2)
  ['draw.count pickedCost', 'a count equal to the cost of the card the step before picked (#2547)'], // Worth the Price; Defragmentation Drone, Lon Suder Casual Killer
  ['draw.count setAsideFromHand', 'a count equal to the cards of the hand set aside before the draw (#2569)'], // Quantum Incursions: no second card in the data yet
  ['place.of onYourEvents', "a card placed on one of the player's events of a test, placed"], // Doctor Chaotica (#2865); Lonzak Loyal Henchman
  ['place.of setAside', 'the cards an effect set aside, put back where the card says (#2569)'], // Quantum Incursions; Ajur Temporal Thief, Falow Gamemaster
  ['download.of copyOfCommanded', 'a download of a copy of a personnel you command'], // Second Edition; Mariposa Aid Clone Colony
  ['download.upTo perDiscarded', "a count equal to the cards the effect's discard from the hand took (#2877)"], // Amaros Freedom Fighter; Boheeka Clandestine Connection, Hollister (a draw of an equal number)
  // The destinations of download (#2320): the place destinations a download shares with the verb place, and one of its
  // own, each with one user today and a card of the data whose text needs it too.
  ['download.to thisAwayTeam', 'a download onto the planet of the mission whose text it is'], // Nimbus III; Bellum II Retrieve Materiel
  // The selectors of naming a card (#2321, Glossary › naming cards, p. 18), each with a card of the data whose text
  // needs it too. "Name a card", "a personnel" and "a dilemma or an event" are the one `cardTitle` selector.
  ['nameCard.of commandedPersonnel', 'the card title of a personnel the player commands that passes a test'], // Roger Korby; Personal Forcefield
  // Two of Two Adaptation Drone (#2920): the plan of the issue chose a selector of naming a card over a one-card step.
  ['nameCard.of beneathYourMissions', "the card title of a dilemma beneath one of the player's missions (#2920)"], // Two of Two Adaptation Drone: no second card in the data yet
  ['nameCard.of region', 'a region of the card data (#2954)'], // Wixiban Old Friend: no second card in the data yet
  // The bot's dilemma pile (#2332), each with one user today and a card of the data whose text needs it too. None is a
  // verb on the move primitive: a redraw returns the drawn dilemmas face up to the bottom of the pile and draws again
  // (Glossary › attempting missions, 2.c, p. 16); a revealed dilemma returned "face up to the bottom of its owner's
  // dilemma pile" (Damage, p. 14) is the move of the bot's Resolve, with no effect, not a stage. A take of the named
  // copies is one stage with its name and its shuffle, one `takeDilemmas` record a save replays; it has two users since
  // #2513 (Krim Thoughtful Tactician, Ohhhh! Nothing Happened!).
  ['effectStep botRedrawDilemmas', 'the drawn dilemmas returned to the dilemma pile, and as many drawn again'], // Unexpected Difficulties; Second Breakfast
  ['triggerRowField botPolicy', 'when the bot uses a row of its deck on its drawn dilemmas'], // Unexpected Difficulties; Second Breakfast
  // Kes Getting Back (#2982): the end of the attempt in progress, its dilemma stack back in the dilemma pile.
  ['effectStep endAttempt', 'the mission attempt ended, its dilemmas returned to their dilemma pile'], // Kes Getting Back: no second card in the data yet
  ['card.selector thisAndPresent', 'the card of the ability and each unstopped personnel present, stopped as a cost'], // Kes Getting Back: no second card in the data yet
  ['effectStep returnRevealedDilemma', 'the revealed dilemma returned to the bottom of its dilemma pile, with no effect'], // Self-Replicating Roadblock; Tormented Dreams
  // #2295, the remaining effect and attempt kinds, the control flow and the trigger row fields.
  // Control flow (#2330): "choose one", beside "may", "if you do" and "if you cannot", and the values of the shared
  // "choose a value", each with one user today and a card of the data whose text needs it too.
  ['chooseValue.of affiliation', 'an affiliation of which the player commands N personnel'], // Mitena Haro Planted Observer; U.S.S. Dauntless False Hope
  // The verb gain on the set primitive (#2331, Play and Draw Cards › Skills, p. 9), its values and the personnel a copy
  // reads (#2398), each with one user today and a card of the data whose text needs it too.
  ['chooseValue.of skillItHas', 'a skill the target personnel already has, gained again'], // Security Drills; Leeta Dabo Girl
  // The values of a gain of #2399 and the verb lose, each with one user today and a card of the data whose text needs it too.
  ['gain.of attributes', 'a change of numbers as one value of a gain\'s pick, "he or she is attributes +5"'], // Driven: no second card in the data yet; Melora Pazlar Independent Personality copies an attribute (#2985)
  // The personnel placed on the ability's card (#2563), with one user today and a card of the data whose text needs it too.
  ['gain.from onThisCard', "the personnel placed on the ability's own card, whose skills a gain copies"], // Vulcan Mindmeld; Renewal Scroll
  // A skill a mission's requirements name (#2564), with one user today and a card of the data whose text needs it too.
  ['gain.of skillRequiredByCompletedMission', "a skill the requirements of a completed mission name, the player's pick"], // Interlink Module; U.S.S. Pasteur Medical Ship
  // A skill the attempted mission's requirements name (#2985), with one user today and a card of the data whose text needs
  // it too.
  // A personnel's own attribute added to another of its attributes (#2984), with one user today and a card of the data
  // whose text needs it too.
  [
    'gain.of addAttribute',
    'the target\'s own attribute added to another of its attributes, "add that personnel\'s Strength to his or her Cunning"',
  ], // Resistance Rifle; Korinas Observer from the Obsidian Order
  // The part of a trigger row's effect the player does by hand (#2735), on an opponent's cards, which are not on the
  // table (#2242), the twin of `CombatStep.ifWinByHand`.
  ['triggerRowField byHand', "a trigger row's effect on an opponent's cards, which the log tells the player to do by hand"], // Ferocity; Kurn Bajoran Security Officer
  // The selectors of the cost steps (#2296, #2341, Play and Draw Cards › Paying Costs, p. 8), counted with the effect
  // verbs', each with one user today and a card of the data whose text needs it too.
  ['place.of present', 'a card of a type present with the card of the ability, placed'], // Charles Tucker III Horse Trader; Devinoni Ral Hired Gun
  ['place.of fromDiscardPile', 'a card of the discard pile that passes a test, placed'], // Renewal Scroll; Curious Companion
  ['place.of randomInvolved', 'a personnel involved in the failing attempt at random, placed'], // Archer IV Survey New World; Implant Neural Interface
  ['examine.of thisCard', 'the card of the ability, revealed from the hand as a cost'], // U.S.S. Oberth: no second card in the data yet
  // "a personnel you command but do not own" (#2449): "You command each card you have in play … You remain the owner of
  // a card for the entire game, even if an opponent takes command of that card" (Play and Draw Cards › Important Game
  // Terms, p. 9). Biological Distinctiveness's order (#2448) places one; Grid 532 Assimilate Species 10026 places them too.
  // One With the Borg's order (#2461) counts them; Borg Queen Perfectionist ("each personnel you command but do not own
  // cannot be stopped") is the selector's second candidate.
  ['return.of eventsInPlay', 'an event in play, returned by an effect (Glossary › return, #2553)'], // Rule of Acquisition #76; Turan'Ekan
  ['return.of randomPresent', 'one other personnel present at random, rolled by the page (#2784)'], // Rachel Garrett Displaced Captain; none in the data yet
  ['discard.of drawDeckBottom', 'the bottom of the draw deck, discarded (#2911)'], // Kira Nerys Rescuer; none in the data yet
  ['return.of commandedPersonnel', 'a personnel the player commands, picked, returned to the hand (#2910)'], // Willard Decker Recommended Replacement; Rinax Salvage Devastated Colony
  ['card.selector commandedNotOwned', 'a card you command but do not own (p. 9, command and owner)'], // One With the Borg; Borg Queen Perfectionist
  ['card.selector staffedShipsHere', "the staffed ships at the source's mission (#2857)"], // Sherman's Planet Agricultural Assessment; Tash's Station Repair Null Space Catapult
  ['card.selector awayTeamHere', "the personnel and equipment on the source's planet (#2857)"], // Genesis Planet Analyze Unstable World; Torman V Conduct "Legitimate" Commerce
  ['card.selector wasOnThis', 'the cards that were on an event when it was destroyed (#2959)'], // Medical Teams; Good Shepherd "place each personnel here aboard your [Voy] ship"
  ['place.of commandedNotOwned', 'a card you command but do not own (p. 9, command and owner), placed'], // Biological Distinctiveness; Grid 532 Assimilate Species 10026
  // A segment of the turn begun, and a dilemma pile flipped over (#2640). The Clown: Celebration ("begin your Discard
  // Excess Cards segment", the bot's pile model today) and Damar Resourceful Supervisor ("flip any player's dilemma pile
  // over") are their second candidates.
  ['effectStep beginSegment', 'a segment of the turn begun, with a hand limit for the rest of the turn (Discard Excess Cards, p. 13)'], // Quick Trip; The Clown: Celebration
  ['effectStep flipPile', 'a dilemma pile turned over, its bottom card on top'], // Quick Trip; Damar Resourceful Supervisor
]);

/**
 * The sub-issues of #2266 still open, which an entry could name to defer its decision with a TODO of #2266. #2292 the
 * exchange family, #2293 examine and reveal, #2294 the shared selectors and sources, #2295 the rest of the effect and
 * attempt kinds, #2296 the costs and #2297 the remaining verbs are all closed, and #2335 decided the last deferred
 * entry, so none is open: every entry gives the reason it is kept.
 */
const SUB_ISSUES: readonly string[] = [];

/** A reason that defers its decision to a sub-issue of #2266. */
const DEFERRED = /TODO\(#2266\)/;

const formatted = (violations: Violation[]): string => violations.map((v) => `${v.key}: ${v.problem} [${v.users.join(', ')}]`).join('\n');

describe('one-card step kinds (#2291)', () => {
  const kinds = kindsFromTypes();

  it('reads the kinds of each vocabulary from its type', () => {
    expect(kinds.effectStep).toEqual(expect.arrayContaining(['draw', 'chooseOne', 'selectAgain', 'replacePick', 'botRedrawDilemmas']));
    expect(kinds).not.toHaveProperty('triggerUseCost');
    expect(kinds.effectStep).toEqual(expect.arrayContaining(['discard', 'return']));
    expect(kinds['discard.of']).toEqual(
      expect.arrayContaining(['drawDeckTop', 'fromHand', 'fromHandChoice', 'thisCard', 'randomFromHand']),
    );
    expect(kinds.attemptAbilityField).toEqual(expect.arrayContaining(['presentWith', 'cost']));
    expect(kinds.attemptAbilityField).not.toContain('steps');
    expect(kinds.triggerEventField).toEqual(['byDilemma', 'cover', 'mission', 'self', 'where']);
    expect(kinds['draw.count']).toEqual(expect.arrayContaining(['fixed', 'perMission']));
  });

  describe('the guard, on invented cards', () => {
    const step = (kind: string) => ({ kind }) as unknown as EffectStep;
    const card = (title: string, ...steps: EffectStep[]) =>
      defineCard(title, [
        {
          clause: 'Order - Invented.',
          is: 'action',
          opens: { order: true },
          model: {
            concern: 'order',
            row: { text: 'Invented.', cost: [], steps },
          },
        },
      ]);
    const withNew: KindLists = {
      ...kinds,
      effectStep: [...kinds.effectStep, 'inventedVerb'],
    };
    const newKind = (violations: Violation[]) => violations.filter((v) => v.key === 'effectStep inventedVerb');

    it('reports a kind one card uses, and passes once a second card uses it or the allow list holds it', () => {
      const one = usesOf([card('Invented One', step('inventedVerb'))]);
      expect(newKind(oneCardKindViolations(one, withNew, new Map()))).toEqual([
        {
          key: 'effectStep inventedVerb',
          problem: 'fewer than two users',
          users: ['Invented One'],
        },
      ]);
      const two = usesOf([card('Invented One', step('inventedVerb')), card('Invented Two', step('inventedVerb'))]);
      expect(newKind(oneCardKindViolations(two, withNew, new Map()))).toEqual([]);
      expect(newKind(oneCardKindViolations(one, withNew, new Map([['effectStep inventedVerb', 'TODO(#2266) #2295']])))).toEqual([]);
    });

    it('counts one card that uses a kind in two abilities as one user', () => {
      const twice = defineCard('Invented Twice', [
        ...card('x', step('inventedVerb')).abilities,
        ...card('x', step('inventedVerb')).abilities,
      ]);
      expect(newKind(oneCardKindViolations(usesOf([twice]), withNew, new Map()))[0].users).toEqual(['Invented Twice']);
    });

    it('counts a kind nested in the options of a chooseOne', () => {
      const chooser = card('Invented Chooser', {
        kind: 'chooseOne',
        options: [
          {
            text: 'invent',
            steps: [step('inventedVerb') as Exclude<EffectStep, { kind: 'chooseOne' }>],
          },
        ],
      });
      expect(usesOf([chooser]).get('effectStep inventedVerb')).toEqual(new Set(['Invented Chooser']));
    });

    it('counts a selector under the step that holds it, through the builders', () => {
      const uses = usesOf([card('Invented Drawer', drawUpTo(2), changeDraw(1))]);
      expect(uses.get('draw.count upTo')).toEqual(new Set(['Invented Drawer']));
      expect(uses.get('effectStep changeDraw')).toEqual(new Set(['Invented Drawer']));
    });

    it('counts the selector of examine and reveal (#2307), the draw deck when an examine names none', () => {
      const drawDeck = {
        kind: 'examine',
        count: 3,
        take: { kind: 'fixed', count: 1 },
        mustTake: false,
        rest: 'bottomOrdered',
      } as EffectStep;
      const uses = usesOf([card('Invented Seer', examineCards({ kind: 'dilemmaStack' }), revealCards({ kind: 'hand' }), drawDeck)]);
      expect(uses.get('examine.of dilemmaStack')).toEqual(new Set(['Invented Seer']));
      expect(uses.get('examine.of hand')).toEqual(new Set(['Invented Seer']));
      expect(uses.get('examine.of drawDeckTop')).toEqual(new Set(['Invented Seer']));
      expect(uses.get('effectStep reveal')).toEqual(new Set(['Invented Seer']));
    });

    it('counts a rule row of the table as a user of its own', () => {
      const rule = {
        title: 'Invented Rule',
        text: '',
        source: 'core',
        event: { kind: 'turnEnding' },
        may: true,
        steps: [step('inventedVerb')],
      } as TriggerRow;
      const uses = usesOf([card('Invented One', step('inventedVerb'))], [rule]);
      expect(newKind(oneCardKindViolations(uses, withNew, new Map()))).toEqual([]);
      expect(uses.get('effectStep inventedVerb')).toEqual(new Set(['Invented One', 'rule:Invented Rule']));
    });

    it('fails on a stale entry: a kind with two users, or a kind that no longer exists', () => {
      const two = usesOf([card('Invented One', step('inventedVerb')), card('Invented Two', step('inventedVerb'))]);
      const allowed = new Map([
        ['effectStep inventedVerb', 'TODO(#2266) #2295'],
        ['effectStep goneVerb', 'TODO(#2266) #2295'],
      ]);
      expect(oneCardKindViolations(two, withNew, allowed).filter((v) => v.problem !== 'fewer than two users')).toEqual([
        {
          key: 'effectStep inventedVerb',
          problem: 'stale: two users or more',
          users: ['Invented One', 'Invented Two'],
        },
        {
          key: 'effectStep goneVerb',
          problem: 'stale: no such kind',
          users: [],
        },
      ]);
    });

    it("counts a cost step of an order and of a trigger as the verb of an effect step, its selector with the effect verbs' (#2296, #2341)", () => {
      const discarder = defineCard('Invented Discarder', [
        {
          clause: 'Order - Invented.',
          is: 'action',
          opens: { order: true },
          model: {
            concern: 'order',
            row: {
              text: 'Invented.',
              cost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }],
              steps: [],
            },
          },
        },
      ]);
      const rule = {
        title: 'Invented Rule',
        text: '',
        source: 'core',
        event: { kind: 'turnEnding' },
        may: true,
        steps: [],
        useCost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 3 } }],
      } as TriggerRow;
      const uses = usesOf([discarder], [rule]);
      expect(uses.get('effectStep discard')).toEqual(new Set(['Invented Discarder', 'rule:Invented Rule']));
      expect(uses.get('discard.of drawDeckTop')).toEqual(new Set(['Invented Discarder', 'rule:Invented Rule']));
    });

    it('reports a selector of a cost that one card uses (#2296)', () => {
      const withCostSelector: KindLists = { ...kinds, 'discard.of': [...kinds['discard.of'], 'inventedPile'] };
      const of = { kind: 'inventedPile' } as unknown as Extract<Cost[number], { kind: 'discard' }>['of'];
      const discarder = defineCard('Invented Discarder', [
        {
          clause: 'Order - Invented.',
          is: 'action',
          opens: { order: true },
          model: { concern: 'order', row: { text: 'Invented.', cost: [{ kind: 'discard', of }], steps: [] } },
        },
      ]);
      expect(
        oneCardKindViolations(usesOf([discarder]), withCostSelector, new Map()).filter((v) => v.key === 'discard.of inventedPile'),
      ).toEqual([{ key: 'discard.of inventedPile', problem: 'fewer than two users', users: ['Invented Discarder'] }]);
    });
  });

  describe('the real registry', () => {
    const uses = usesOf(CARD_DEFINITIONS, RULE_TRIGGER_ROWS);

    it('has no kind with fewer than two users off the allow list, and no stale entry', () => {
      expect(formatted(oneCardKindViolations(uses, kinds, ALLOWED))).toBe('');
    });

    it('gives each entry of the allow list a reason, and defers none but to an open sub-issue', () => {
      for (const [key, reason] of ALLOWED) {
        expect(`${key}: ${reason.trim()}`).not.toBe(`${key}: `);
        if (DEFERRED.test(reason)) expect([key, SUB_ISSUES.some((issue) => reason.includes(issue))]).toEqual([key, true]);
      }
    });

    it('lists each entry of the allow list as a kept row of the audit table (#2335), and no other', () => {
      const doc = readFileSync(join(ROOT, 'docs/practice-table.md'), 'utf8');
      const start = doc.indexOf(AUDIT_HEADING);
      expect(start).toBeGreaterThan(-1);
      const section = doc.slice(start + AUDIT_HEADING.length).split(/\n#{1,5} /)[0];
      const kept = [...section.matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]);
      expect([...kept].sort()).toEqual([...ALLOWED.keys()].sort());
    });
  });
});
