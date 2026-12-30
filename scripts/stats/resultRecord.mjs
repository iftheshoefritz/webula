// Reads the result record of a Claude Code run out of the text of its workflow log (#1431).
//
// The log is the top-level `*.txt` files of the run's log zip, joined, as
// `scripts/classify_agent_failure.sh` reads them. Each line starts with a timestamp. Claude Code
// prints its records as pretty-printed JSON, so a top-level object starts with a line that is
// `{` alone once the timestamp is gone. The field order of the result record changes between
// runs, so the record is parsed as a whole object, never read field by field.

import { toolCallsFromMessages } from './toolCalls.mjs';

const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z ?/;

/** The log with the timestamp at the start of each line removed. */
export function stripTimestamps(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(TIMESTAMP, ''))
    .join('\n');
}

/**
 * The end of the JSON object that starts at `start`, the index of its `{`, or -1 when the text
 * ends first. A raw line break inside a string is taken as part of the string.
 */
function objectEnd(text, start) {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Escapes the raw line breaks and tabs inside the strings of a JSON text, so it parses. */
function escapeRawControls(json) {
  let out = '';
  let inString = false;
  for (let i = 0; i < json.length; i++) {
    const ch = json[i];
    if (inString) {
      if (ch === '\\') {
        out += ch + (json[i + 1] ?? '');
        i++;
        continue;
      }
      if (ch === '"') inString = false;
      else if (ch === '\n') {
        out += '\\n';
        continue;
      } else if (ch === '\r') {
        out += '\\r';
        continue;
      } else if (ch === '\t') {
        out += '\\t';
        continue;
      }
    } else if (ch === '"') {
      inString = true;
    }
    out += ch;
  }
  return out;
}

/**
 * Every top-level JSON object of the log, in log order. An object that parses is taken whole, so a
 * `{` line inside one of its strings, such as a `result` text or a heredoc, starts no other object.
 */
export function findLogObjects(logText) {
  const text = stripTimestamps(logText);
  const records = [];
  const re = /^\{[ \t]*$/gm;
  let match;
  let parsedUntil = -1;
  while ((match = re.exec(text))) {
    if (match.index <= parsedUntil) continue;
    const end = objectEnd(text, match.index);
    if (end < 0) continue;
    let record;
    try {
      record = JSON.parse(escapeRawControls(text.slice(match.index, end + 1)));
    } catch {
      continue;
    }
    parsedUntil = end;
    if (record && typeof record === 'object') records.push(record);
  }
  return records;
}

/** Every top-level JSON object of the log whose `type` is `result`, in log order. */
export function findResultRecords(logText) {
  return findLogObjects(logText).filter((record) => record.type === 'result');
}

/** The last top-level JSON object of the log whose `type` is `result`, or null. */
export function findResultRecord(logText) {
  const records = findResultRecords(logText);
  return records.length > 0 ? records[records.length - 1] : null;
}

const orNull = (value) => (value === undefined ? null : value);

/**
 * The `claude` field of a run record, from the result record, or undefined when there is no
 * record. The cost is the API-price estimate Claude Code prints: the workflows run on a
 * subscription token. Each model keeps its input, cache creation, cache read and output tokens
 * (#2116): Claude Code's `inputTokens` counts only the uncached input. A short result record, which
 * a workflow without `show_full_output` prints, has none of the four, so each is null.
 */
export function claudeFromRecord(record) {
  if (!record) return undefined;
  const models = {};
  for (const name of Object.keys(record.modelUsage ?? {}).sort()) {
    const usage = record.modelUsage[name] ?? {};
    models[name] = {
      input_tokens: orNull(usage.inputTokens),
      cache_creation_input_tokens: orNull(usage.cacheCreationInputTokens),
      cache_read_input_tokens: orNull(usage.cacheReadInputTokens),
      output_tokens: orNull(usage.outputTokens),
    };
  }
  return {
    subtype: orNull(record.subtype),
    is_error: orNull(record.is_error),
    num_turns: orNull(record.num_turns),
    duration_ms: orNull(record.duration_ms),
    duration_api_ms: orNull(record.duration_api_ms),
    total_cost_usd_estimate: orNull(record.total_cost_usd),
    models,
  };
}

/**
 * Whether a filed run record holds a `claude` field of the format before #2116, with a model entry
 * that lacks the key `cache_read_input_tokens`, so its log is read again. A null value is the new
 * format (a short result record), which must not be fetched again every day.
 */
export function needsCacheTokens(record) {
  const models = record?.claude?.models;
  if (!models || typeof models !== 'object') return false;
  return Object.values(models).some((model) => !model || !('cache_read_input_tokens' in model));
}

/**
 * The result records of the session of the last one (#2385). Before claude-code-action #768 a log
 * often holds the run's record and then one-turn follow-ups with the same `session_id`. A record
 * with no `session_id` stands alone.
 */
function lastSession(records) {
  const last = records[records.length - 1];
  if (!last) return [];
  if (last.session_id === undefined || last.session_id === null) return [last];
  return records.filter((record) => record.session_id === last.session_id);
}

const sumOrNull = (values) => {
  const present = values.filter((value) => typeof value === 'number');
  return present.length > 0 ? present.reduce((a, b) => a + b, 0) : null;
};

/**
 * The `claude` field of a run whose log text this is, or undefined. The cost, `duration_api_ms`
 * and `modelUsage` of a result record are running totals of the session, so they come from its
 * last record; `num_turns` and `duration_ms` count one query, so they are summed (#2385). The run is
 * an error when any record is, and its subtype is the first error subtype: a main query that hit
 * the turn limit and a `success` follow-up is a run that hit the turn limit. `result_records`
 * counts the records combined.
 */
export function claudeFromLog(logText) {
  const objects = findLogObjects(logText);
  const session = lastSession(objects.filter((record) => record.type === 'result'));
  if (session.length === 0) return undefined;
  const claude = claudeFromRecord(session[session.length - 1]);
  const error = session.find((record) => record.is_error === true || /^error/.test(record.subtype ?? ''));
  return {
    ...claude,
    subtype: error && error.subtype !== undefined ? error.subtype : claude.subtype,
    is_error: session.some((record) => record.is_error === true) ? true : claude.is_error,
    num_turns: sumOrNull(session.map((record) => record.num_turns)),
    duration_ms: sumOrNull(session.map((record) => record.duration_ms)),
    result_records: session.length,
    ...withToolCalls(objects, session[session.length - 1].session_id),
  };
}

/**
 * `{tool_calls}` from the assistant messages of the main thread (#3162), or `{}` when the log holds
 * none: a workflow without `show_full_output` prints only the result record. A subagent's message
 * has a `parent_tool_use_id`. Only the messages of the session combined count, so the calls are
 * those of `num_turns`; a session with no `session_id` takes every message with none.
 */
function withToolCalls(objects, sessionId) {
  const id = sessionId ?? null;
  const messages = objects.filter(
    (record) => record.type === 'assistant' && (record.parent_tool_use_id ?? null) === null && (record.session_id ?? null) === id,
  );
  const toolCalls = toolCallsFromMessages(messages);
  return toolCalls ? { tool_calls: toolCalls } : {};
}

/**
 * Whether a filed run record has a `claude` field with no `tool_calls` and a model with all four
 * token counts (#3162), so its log is read again while GitHub keeps it. A short result record, with
 * null counts, comes from a workflow without `show_full_output`, whose log holds no assistant
 * message, so it is not fetched again every day. A full record whose log holds none is read again daily until it expires.
 */
export function needsToolCalls(record) {
  const claude = record?.claude;
  if (!claude || typeof claude !== 'object' || 'tool_calls' in claude) return false;
  return Object.values(claude.models ?? {}).some((model) =>
    ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'].every(
      (key) => typeof model?.[key] === 'number',
    ),
  );
}

/**
 * The merge of claude-code-action #768, the last time a log could hold follow-up result records
 * (#2385).
 */
export const SESSION_TOTALS_CUTOFF = '2026-09-25T16:31:11Z';

/**
 * Whether a filed run record has a `claude` field read before #2385 from a log that can hold
 * follow-ups, so its `num_turns` and `duration_ms` may be the last follow-up's. A record with the
 * key `result_records`, null too, is read already.
 */
export function needsSessionTotals(record) {
  const claude = record?.claude;
  if (!claude || typeof claude !== 'object') return false;
  if ('result_records' in claude) return false;
  return Date.parse(record.created_at) < Date.parse(SESSION_TOTALS_CUTOFF);
}

/**
 * A record of `needsSessionTotals` whose log expired: its `num_turns` and `duration_ms` cannot be
 * told from a follow-up's, so they become null, and `result_records` null marks it done. The
 * cost, tokens and `duration_api_ms` were session totals already, so they stay.
 */
export function withoutSessionTotals(record) {
  return { ...record, claude: { ...record.claude, num_turns: null, duration_ms: null, result_records: null } };
}

/**
 * The issue or PR number a run acted on, from its log, the way `classify_agent_failure.sh` finds
 * `target`: the first `issue #N` or `pull request #N` in the first 800 lines, where the runner
 * echoes the prompt, and then the `issue-<N>-…` branch name. Null when neither is there.
 */
export function targetFromLog(logText) {
  const head = logText.split(/\r?\n/).slice(0, 800).join('\n');
  const hit = head.match(/(?:github issue|pull request|issue|PR) #(\d+)/i);
  if (hit) return Number(hit[1]);
  const branch = logText.match(/issue-(\d+)-[a-z0-9-]+/);
  return branch ? Number(branch[1]) : null;
}
