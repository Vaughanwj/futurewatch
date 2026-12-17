/**
 * Declared re-baselines — pure; no I/O.
 *
 * The >5-pt escalation gate exists so a wild reading is never auto-published.
 * Sometimes a large move is deliberate: inputs were swapped from stale
 * hand-entered values to live feeds (decision D7). Rather than loosening the
 * gate or hand-editing data, such a move is DECLARED in a committed file
 * (backend/config/rebaselines.json — reviewable in git) and the pipeline
 * recognises it exactly once:
 *
 *   - the run must have flagged escalation (an unflagged run doesn't consume it),
 *   - the run date must fall inside the declaration's window
 *     [date, date + windowDays] so a stale declaration can't absorb an
 *     unrelated jump weeks later,
 *   - its id must not already be in the previous snapshot's `rebaselines`
 *     list (single use).
 *
 * A second kind covers a deliberate change of METHOD that moves the headline by
 * less than the gate (`kind: "method-change"`, e.g. an input rebuilt on a new
 * source — decision D12): it needs no escalation, but is otherwise bound the
 * same way (window, single use) and is recorded and labelled identically, so a
 * small step is never left unexplained just because it was small.
 *
 * The applied re-baseline is recorded on the snapshot (`rebaselines`) so the
 * site can label the discontinuity, and persists in later snapshots.
 */
import { DAY_MS } from './epoch-extract.js';

/**
 * @param {{declared?: Array<{id:string, date:string, windowDays?:number, title?:string, note:string, kind?:string}>,
 *          previous?: object|null, escalation: object, generatedAt: string,
 *          previousValue?: number|null, currentValue?: number|null}} input
 * @returns {{escalation: object, rebaselines: Array}}
 */
export function resolveRebaseline({ declared = [], previous = null, escalation, generatedAt, previousValue = null, currentValue = null }) {
  const history = previous?.rebaselines ?? [];
  const flagged = Boolean(escalation?.flagged);

  const runDay = generatedAt.slice(0, 10);
  const applied = new Set(history.map((r) => r.id));
  const match = declared.find((d) => {
    // an unflagged run can only consume a declared method change
    if (!flagged && d.kind !== 'method-change') return false;
    if (applied.has(d.id)) return false;
    const start = Date.parse(d.date);
    const end = start + (d.windowDays ?? 14) * DAY_MS;
    const t = Date.parse(runDay);
    return Number.isFinite(start) && t >= start && t <= end;
  });
  if (!match) return { escalation, rebaselines: history };

  const entry = {
    id: match.id,
    date: runDay,
    title: match.title ?? 'Re-baseline',
    note: match.note,
    from: flagged ? escalation.previous : previousValue,
    to: flagged ? escalation.current : currentValue,
    ...(match.kind === 'method-change' ? { kind: 'method-change' } : {}),
  };
  if (!flagged) return { escalation, rebaselines: [...history, entry] };
  return {
    escalation: {
      flagged: false,
      rebaselined: match.id,
      previous: escalation.previous,
      current: escalation.current,
      note: `Composite moved ${escalation.previous} → ${escalation.current}; accepted as declared re-baseline "${match.id}".`,
    },
    rebaselines: [...history, entry],
  };
}
