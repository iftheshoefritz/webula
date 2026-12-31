// The game half of the instruction kind `exchange` (#3230, #3167): its run (`run.ts`), its prompt (`prompt.ts`), its
// roll, and its records with each record's check and log text. Its data half is `src/lib/instructions/exchange.ts`. It
// is a folder, as the run and the prompt are long.
//
// The record `fromDiscard`, which an exchange of the discard pile with the draw deck writes (#2303, Observation Drone),
// is `take`'s (`game/instructions/take.ts`), whose check and clauses read its `fromDeck`: this half names it in
// `recordName` through the second type parameter of `InstructionRunner`, and does not list it in `records`.

import { exchangeNeedsNoPick, type ExchangeInstruction } from '../../../../../../lib/effectSteps';
import { cardsText } from '../../../logWords';
import { shuffledIds } from '../../../tableReducer';
import { isNames } from '../../record/entries';
import type { EffectStepInput } from '../../state';
import type { InstructionRunner, RecordSpec, StageRun } from '../stage';
import { exchangePrompt } from './prompt';
import { exchangeRecordName, runExchange, type ExchangeRecord } from './run';

export type { ExchangeRecord } from './run';

function runExchangeStage(step: ExchangeInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // The verb exchange (#2302): a pick is always the stage's lead; The Trial Never Ended's exchange, with no pick, may
  // follow another instruction.
  if ((step.original.pick || step.replacement.pick) && !stage.lead) return null;
  const { state, subject } = stage;
  const used = subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined;
  const source = subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined;
  const ran = runExchange(stage.table, state.log, used, step, input, source);
  if (!ran) return null;
  return { ...stage, table: ran.table, ...(stage.lead ? { record: ran.record } : {}) };
}

// The check of `exchangeDilemma`, `exchangeFacedDilemma`, `exchangeBeneath` and `exchangeDiscard` with no `into`: the
// three names, or none of them with no exchange.
const exchangedWithMission = (s: Record<string, unknown>): boolean =>
  s.card === undefined
    ? s.took === undefined && s.mission === undefined
    : typeof s.card === 'string' && typeof s.took === 'string' && typeof s.mission === 'string';

type Specs = { [N in ExchangeRecord['step']]: RecordSpec<Extract<ExchangeRecord, { step: N }>> };

const records: Specs = {
  exchange: {
    isValid: (s) => typeof s.fromHand === 'string' && typeof s.fromTable === 'string',
    // The Crossing (#1826): "Replaced Archer with Reed, Archer went to the discard pile".
    clauses: (s) =>
      s.replaced === true
        ? [`replaced ${s.fromTable} with ${s.fromHand}`, `${s.fromTable} went to the discard pile`]
        : [`exchanged ${s.fromHand} for ${s.fromTable}`],
  },
  exchangeTop: {
    isValid: (s) =>
      s.hand !== undefined
        ? s.card === undefined && isNames(s.hand)
        : s.card === undefined || (typeof s.card === 'string' && s.card !== ''),
    clauses: (s) => {
      if (s.hand)
        return [
          s.hand.length
            ? `shuffled the hand and put ${cardsText(s.hand)} on the bottom of the draw deck for as many cards from its bottom`
            : 'exchanged no card',
        ];
      return [s.card ? `put ${s.card} on top of the draw deck and took the top card into hand` : 'exchanged no card'];
    },
  },
  exchangeDilemma: {
    isValid: exchangedWithMission,
    // "exchanged Command Decisions with Pinned Down from the top of the dilemma pile; Pinned Down is overcome beneath Bilana System"
    clauses: (s) => [
      s.card
        ? `exchanged ${s.card} with ${s.took} from the top of the dilemma pile; ${s.took} is overcome beneath ${s.mission}`
        : 'exchanged no dilemma',
    ],
  },
  exchangeFacedDilemma: {
    isValid: exchangedWithMission,
    // "exchanged Pinned Down with Wavefront from beneath Bilana System; Pinned Down goes beneath it"
    clauses: (s) => [
      s.card ? `exchanged ${s.card} with ${s.took} from beneath ${s.mission}; ${s.card} goes beneath it` : 'exchanged no dilemma',
    ],
  },
  exchangeBeneath: {
    isValid: (s) => (s.from === undefined || s.from === 'drawDeckTop') && exchangedWithMission(s),
    clauses: (s) => {
      // Ishka Moogie (#3042): "exchanged Quark from the top of the draw deck with Rom from beneath Ferenginar; Rom goes on
      // top of the draw deck"
      if (s.from === 'drawDeckTop')
        return [
          s.card
            ? `exchanged ${s.card} from the top of the draw deck with ${s.took} from beneath ${s.mission}; ${s.took} goes on top of the draw deck`
            : 'exchanged no card',
        ];
      // "exchanged Rule B from beneath Ferenginar with Rule A from the core; Rule A goes beneath it"
      return [
        s.card
          ? `exchanged ${s.card} from beneath ${s.mission} with ${s.took} from the core; ${s.took} goes beneath it`
          : 'exchanged no card',
      ];
    },
  },
  exchangeDiscard: {
    isValid: (s) => {
      if (s.into !== undefined) {
        if (s.into !== 'hand' && s.into !== 'play') return false;
        // `removed`, which `removeFromGame` adds after the lead (#3043, Borum Selfless Hero).
        if (s.removed !== undefined && (s.into !== 'play' || !isNames(s.removed))) return false;
        return s.card === undefined
          ? s.took === undefined && s.mission === undefined
          : typeof s.card === 'string' &&
              typeof s.took === 'string' &&
              (s.into === 'hand' ? s.mission === undefined : typeof s.mission === 'string');
      }
      return exchangedWithMission(s);
    },
    clauses: (s) => {
      // Ke Hovath The Sirah (#3043): "exchanged Orb of Time from hand with Kira Nerys from the discard pile; Kira Nerys
      // goes into hand".
      if (s.into === 'hand')
        return [
          s.card ? `exchanged ${s.card} from hand with ${s.took} from the discard pile; ${s.took} goes into hand` : 'exchanged no card',
        ];
      // Borum Selfless Hero (#3043): "exchanged Borum with Kira Nerys from the discard pile; Kira Nerys takes his place
      // at Moab IV".
      if (s.into === 'play')
        return [
          s.card
            ? `exchanged ${s.card} with ${s.took} from the discard pile; ${s.took} takes that place at ${s.mission}`
            : 'exchanged no personnel',
          ...(s.removed?.length ? [`removed ${cardsText(s.removed)} from the game`] : []),
        ];
      // "exchanged Worf with Kurn from the discard pile; Kurn joins the attempt at Moab IV" (#2955)
      return [
        s.card
          ? `exchanged ${s.card} with ${s.took} from the discard pile; ${s.took} joins the attempt at ${s.mission}`
          : 'exchanged no personnel',
      ];
    },
  },
};

/** The game half of `exchange`. */
export const exchangeRunner: InstructionRunner<ExchangeInstruction, ExchangeRecord, 'fromDiscard'> = {
  // Called, not referenced: `run.ts` may still be loading when the registry loads this module (a test that imports it first).
  recordName: (step) => exchangeRecordName(step),
  // The Trial Never Ended (#2302): an exchange with a pick on neither side runs at once.
  leadsWithoutInput: exchangeNeedsNoPick,
  run: runExchangeStage,
  prompt: exchangePrompt,
  // Yelgrun Blunt Negotiator's exchange of the whole hand (#3055) carries the order the hand is shuffled in, unless the
  // action holds one already. That order is the stage's and ends its rolls (`rollEnds`); the shuffle's roll defers to it.
  roll: (step, table, action) =>
    !action.order && step.original.place.kind === 'hand' && step.original.all ? { ...action, order: shuffledIds(table.hand) } : undefined,
  rollEnds: (step) => step.original.place.kind === 'hand' && !!step.original.all,
  records,
};
