/**
 * FutureWatch Meter — front page.
 * Triptych: how far / what's left / how fast, per methodology-draft.md §5.
 * Reads /data/futurewatch.json (weekly pipeline output).
 */
import { useMemo, useState, useRef, useLayoutEffect } from 'react';

// ── Palette (Frokkle-adjacent dark terminal) ─────────────────────────────────
export const C = {
  bg: '#0b0e14',
  panel: '#11151f',
  panelEdge: '#1c2230',
  text: '#d7dce6',
  textDim: '#8a93a6',
  textLow: '#5a6375',
  orange: '#f5923e',
  red: '#e5484d',
  yellow: '#e2b93d',
  green: '#46a758',
  blue: '#4e9cf5',
  track: '#1a2030',
};

export const mono = "'IBM Plex Mono', ui-monospace, monospace";
export const sans = "'Inter', system-ui, sans-serif";

const PLAIN = {
  selfLearning: 'Learning on the fly from experience',
  realTimeEngagement: 'Holding its own in live group conversation',
  arcGap: 'Handling truly novel situations',
  eciCapability: 'Matching a well-educated adult across the board',
  epochBenchmarks: 'Expert-level scores on the hardest benchmarks',
  metrTimeHorizon: 'Working unsupervised for long stretches',
  agenticAutonomyLevel: 'Acting independently on open-ended goals',
  anthropicEconIndex: 'Doing real economic work at scale',
  aiIndexEconomy: 'Showing up across the wider economy',
};

// Concise labels for compact rows (pillar detail cards) — PLAIN above is the
// longer narrative phrasing used in the "what's missing" triptych panel.
const INDICATOR_LABELS = {
  eciCapability: 'Epoch Capabilities Index',
  epochBenchmarks: 'Epoch Benchmarks',
  arcGap: 'ARC-AGI Gap',
  selfLearning: 'Self-Learning Gain',
  realTimeEngagement: 'Real-Time Engagement',
  metrTimeHorizon: 'METR Time Horizon',
  agenticAutonomyLevel: 'Agentic Autonomy',
  anthropicEconIndex: 'Anthropic Econ Index',
  aiIndexEconomy: 'AI Index Economy',
};

const PILLAR_LABELS = { capability: 'Capability', autonomy: 'Autonomy', deployment: 'Deployment' };

// Single decimal everywhere a score is displayed, so the page never mixes
// "12", "12.75", and "30" in the same list.
export function fmt1(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(1) : (v ?? '—');
}

// ── Tooltips — every measure explains itself ─────────────────────────────────

const TIPS = {
  composite:
    'A weighted blend of three evidence pillars: Capability 45%, Autonomy 35%, Deployment 20%. 0 is the 2019 frontier (GPT-2); 100 is the AGI line — the cognitive versatility and proficiency of a well-educated adult, with the ASI zone beyond. Forecasts and safety grades are shown separately and never counted in this number.',
  whatsLeft:
    'The three lowest-scoring capability measures right now — the plainest statement of what separates today’s AI from the AGI line. These update automatically as the data moves.',
  howFast:
    'How quickly the unsupervised-work horizon doubles, as published by METR for its frontier models, with METR’s own 95% interval. The horizon is the longest task (in human working time) the best AI completes with 50% reliability.',
  forecasters:
    'Median predictions from the Forecasting Research Institute’s LEAP panel of experts and superforecasters. This is expectation, not measurement — it never enters the meter.',
  road:
    'Each dot is a new record: the longest task, measured in the time it takes a skilled human, that the best AI of the day could complete unsupervised at 50% reliability. Log scale — each gridline is a multiple of the one below. METR retired its original task suite in 2026 because models had saturated it; from the dashed line on, the points come from its November 2026 report, which pools those tasks with a harder suite. The two agree where they meet.',
  trend:
    'The composite reading day by day since launch. Dashed = reconstructed: on 2 October several inputs were switched from hand-entered values to live feeds, so earlier days were recomputed from results dated on or before each day, on the same basis. The faint grey line is what was actually published back then. Hand-scored inputs are held at their current values.',
  divergence:
    'The meter reading (capability) beside how seriously frontier labs take existential safety — the best grade any lab earned in the Future of Life Institute’s independent Safety Index, converted to 0–100. The gap is the point.',
  sourceHealth:
    'How many of the meter’s data sources responded in the latest run. This only measures whether fetches succeeded — not whether the data is current. Input freshness is tracked separately, just below.',
  range:
    'A sensitivity range, not a statistical confidence interval. It uses the published uncertainty where the source gives one (Epoch’s interval for the Capabilities Index, METR’s interval on the time horizon) and allows the hand-scored inputs to be off by ±10 points, weights each by its share of the headline, and combines them as independent errors. It does not include the risk that a method choice (which benchmarks, where the 100 anchor sits) is itself wrong — those are documented in the repo.',
  judgmentShare:
    'Some inputs have no instrument behind them yet — they are scored by hand against a written rubric (self-learning, real-time engagement, agentic autonomy, and the economy-wide adoption measure) and labelled “judgment” below. This is how much of the headline’s weight sits on them. Their rubrics and sign-off history are public in the repo; the measured inputs are the ones labelled “verified”.',
  freshness:
    'Every input has a review date set from its own update cadence. “Due” means up to 30 days past it; “stale” means more than 30. Overdue inputs are still counted in the score, but the value may no longer reflect the field — treat the reading as lower-confidence until they are refreshed. A meter that hides its own staleness isn’t worth trusting.',
  capability:
    'What frontier AI can do cognitively — knowledge, reasoning, novel problem-solving, learning, social interaction. Averaged over five measures. 45% of the composite.',
  autonomy:
    'How long and how independently AI works without a human — the time horizon of unsupervised work, plus how much real deployments trust it. 35% of the composite.',
  deployment:
    'Whether AI is doing real economic work in the wild, not just passing tests. Deliberately the smallest weight — it confirms progress rather than predicts it. 20% of the composite.',
  eciCapability:
    'Epoch AI’s Capabilities Index for the strongest model today — one number combining its results across dozens of benchmarks. We map it onto a 0–100 scale with a straight line through two points: GPT-4 (2023) ≈ 27 and GPT-5 (2025) ≈ 57, the AGI scores Hendrycks et al. (“A Definition of AGI”) published for those models. Beyond GPT-5 the line is extrapolated, and the index shares some benchmarks with the Epoch Benchmarks measure below, so the two partly overlap. 100 would mean fully matching a well-educated adult across the board. Updates automatically.',
  epochBenchmarks:
    'The best published score on each of a basket of hard benchmarks, averaged, where 100 is a perfect score: expert-level exam questions (Humanity’s Last Exam, in the cleaned HLE-Diamond edition its authors now report), scientific coding (SciCode), real-world coding agents (CursorBench) and professional documents (GDP.pdf). A benchmark drops out once the best model passes 90% on it (graduate science and research-level math already have), since it can no longer tell models apart — or once nobody has tested a new model on it for four months (real software fixes, SWE-bench Verified, which labs stopped reporting). Data: Epoch AI and the HLE team. Updates automatically.',
  arcGap:
    'How close AI comes to ordinary humans on ARC-AGI puzzles: tasks built to be unlike anything in training data. A version counts until AI reaches 85% of human performance on it (ARC-AGI-2 now has), then it drops out; ARC-AGI-3, the interactive version, is scored on the standard setup every model gets — results from labs’ own tuned harnesses run far higher and are shown beside it, not scored. Updates automatically.',
  selfLearning:
    'Whether AI improves from its own accumulated experience, measured against the same system running with no memory (CL-Bench). Near zero today: models don’t yet learn on the job.',
  realTimeEngagement:
    'Our own five-milestone rubric for live, multi-person interaction: real-time voice, group conversation, unprompted contributions, remembering people across sessions, and holding a valued role in a human group for weeks. Criteria published in the repo.',
  metrTimeHorizon:
    'The longest task — in human working time — the best AI completes unsupervised with 50% reliability (METR). Log scale from ~4 seconds (GPT-2, 2019) to one working month, the point we treat as the autonomy Rubicon. The reading is from METR’s November 2026 capability update, which pools its original tasks with a newer, harder suite (the old one was saturated). Most task times in the new suite are estimates rather than timed human attempts, and METR’s own interval around the top reading is very wide, so it is marked provisional. METR has not measured the newest models yet.',
  agenticAutonomyLevel:
    'How independently AI routinely operates in real deployments, on DeepMind’s published ladder: tool → consultant → collaborator → expert → autonomous agent.',
  anthropicEconIndex:
    'How much real economic work AI performs: the breadth of occupations using it materially, combined with the share of total work it does. From Anthropic’s Economic Index.',
  aiIndexEconomy:
    'A cross-check from Stanford’s AI Index: business adoption of AI and AI’s share of job postings, scaled so 2019 counts as zero.',
};

const CONFIDENCE_TIPS = {
  provisional: 'From a published source we haven’t re-verified this cycle.',
  judgment: 'Scored by our published rubric — a documented judgment call, not a measured feed.',
};

const TOOLTIP_WIDTH = 250;
const TOOLTIP_GUTTER = 10;

// Positioned in viewport (fixed) coordinates computed from the button's own
// getBoundingClientRect, then clamped to stay fully on-screen — a binary
// left/right anchor choice isn't enough, since several Info dots sit on
// dynamic content (e.g. WhatsLeft's lowest-scoring indicators) whose on-screen
// position varies with the data, and a button near the middle of a narrow
// viewport can be too far from *both* edges for either fixed anchor to fit.
export function Info({ tip }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const anchorRef = useRef(null);

  useLayoutEffect(() => {
    if (!open) return;
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect) return;
    const viewportWidth = document.documentElement.clientWidth;
    const left = Math.max(
      TOOLTIP_GUTTER,
      Math.min(rect.left, viewportWidth - TOOLTIP_WIDTH - TOOLTIP_GUTTER)
    );
    setPos({ top: rect.bottom + 7, left });
  }, [open]);

  if (!tip) return null;
  return (
    <span
      ref={anchorRef}
      style={{ position: 'relative', display: 'inline-block', marginLeft: 6, verticalAlign: 'middle' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label="About this measure"
        onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)}
        style={{
          all: 'unset', boxSizing: 'border-box', cursor: 'help', width: 14, height: 14,
          borderRadius: '50%', border: `1px solid ${C.textLow}`, color: C.textLow,
          fontSize: '0.58rem', fontFamily: sans, fontStyle: 'italic', fontWeight: 600,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
        }}
      >
        i
      </button>
      {open && pos && (
        <span
          role="tooltip"
          style={{
            position: 'fixed', zIndex: 30, top: pos.top, left: pos.left, boxSizing: 'border-box',
            width: TOOLTIP_WIDTH, maxWidth: `calc(100vw - ${TOOLTIP_GUTTER * 2}px)`, background: '#161b28',
            border: `1px solid ${C.panelEdge}`, borderRadius: 8, padding: '10px 12px',
            fontFamily: sans, fontSize: '0.75rem', fontWeight: 400, fontStyle: 'normal',
            lineHeight: 1.55, color: C.text,
            textTransform: 'none', letterSpacing: 'normal', whiteSpace: 'normal',
            boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
          }}
        >
          {tip}
        </span>
      )}
    </span>
  );
}

export function scoreColor(v) {
  if (v === null || v === undefined) return C.textLow;
  if (v < 25) return C.red;
  if (v < 50) return C.yellow;
  if (v < 75) return C.orange;
  return C.green;
}

const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;

const fmtDay = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

export function humanizeMinutes(min) {
  if (!Number.isFinite(min)) return '—';
  if (min < 1) return plural(Math.round(min * 60), 'second');
  if (min < 90) return plural(Math.round(min), 'minute');
  const hours = min / 60;
  if (hours < 7) return `${hours.toFixed(1)} hours`;
  if (hours < 10) return 'most of a working day';
  const days = hours / 8;
  // Half-day precision under 3 days: rounding 12 hours (1.5 working days)
  // to a whole "1 working day" would throw away a third of the value.
  if (days < 3) return plural(Math.round(days * 2) / 2, 'working day');
  if (days < 15) return plural(Math.round(days), 'working day');
  return plural(Math.round(days / 21), 'working month');
}

// "2026-03-31" -> "Mar 2026" (UTC, so the date never shifts with the viewer's timezone)
export function fmtAsOf(iso) {
  if (typeof iso !== 'string') return null;
  const m = iso.match(/^(\d{4})-(\d{2})/);
  if (!m) return null;
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = names[Number(m[2]) - 1];
  return month ? `${month} ${m[1]}` : null;
}

const FRESHNESS_COLOR = (status) => (status === 'stale' ? C.red : status === 'due' ? C.yellow : C.textLow);

function freshnessTitle(f) {
  if (!f) return undefined;
  if (f.status === 'fresh') return `Within its review date (${f.reviewBy}).`;
  if (f.status === 'unknown') return 'No review date recorded for this input.';
  const label = f.status === 'stale' ? 'Stale' : 'Due for review';
  return `${label}: review was due ${f.reviewBy} (${f.daysOverdue} days ago). The value shown may no longer reflect the current state of the field.`;
}

function fmtDoubling(days) {
  if (!Number.isFinite(days)) return null;
  const months = days / 30.44;
  return months < 1.5 ? `~${Math.round(days)} days` : `~${Math.round(months)} months`;
}

// ── Building blocks ──────────────────────────────────────────────────────────

export function Panel({ children, style }) {
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.panelEdge}`, borderRadius: 10, padding: '18px 20px', ...style }}>
      {children}
    </div>
  );
}

export function PanelTitle({ children, tip }) {
  return (
    <div style={{ fontFamily: sans, fontSize: '0.72rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: C.textDim, marginBottom: 12 }}>
      {children}
      {tip && <Info tip={tip} />}
    </div>
  );
}

export function Bar({ value, color, height = 8 }) {
  return (
    <div style={{ background: C.track, borderRadius: height / 2, height, overflow: 'hidden' }}>
      <div style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%`, height, background: color, borderRadius: height / 2 }} />
    </div>
  );
}

// ── Hero: HOW FAR ────────────────────────────────────────────────────────────

function Hero({ snapshot }) {
  const v = snapshot.composite?.value;
  const coverage = snapshot.composite?.coverage;
  const judgmentShare = snapshot.composite?.weightByConfidence?.judgment ?? 0;
  const range = snapshot.composite?.range;
  const fr = snapshot.freshness?.scored ?? { total: 0, due: 0, stale: 0 };
  const overdueScored = (fr.due ?? 0) + (fr.stale ?? 0);
  // The visual track runs 0..120: AGI line at 100, ASI zone beyond.
  const AGI_AT = 100 / 120;
  return (
    <Panel style={{ padding: '26px 26px 20px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, flexWrap: 'wrap' }}>
        <span style={{ fontFamily: mono, fontSize: '3.6rem', fontWeight: 600, color: C.orange, lineHeight: 1 }}>
          {fmt1(v)}
        </span>
        <span style={{ fontFamily: sans, color: C.textDim, fontSize: '1rem' }}>
          of 100 on the road to AGI
          <Info tip={TIPS.composite} />
        </span>
        <span style={{ fontFamily: mono, fontSize: '0.72rem', color: C.textLow, marginLeft: 'auto' }}>
          scored on {Math.round((coverage ?? 0) * 100)}% of indicators · v0.1 provisional
        </span>
        {range && Number.isFinite(range.low) && Number.isFinite(range.high) && (
          <span style={{ flexBasis: '100%', fontFamily: mono, fontSize: '0.78rem', color: C.textDim, lineHeight: 1.5 }}>
            plausible range {Math.round(range.low)}–{Math.round(range.high)}
            <Info tip={TIPS.range} />
          </span>
        )}
        {judgmentShare > 0 && (
          <span style={{ flexBasis: '100%', fontFamily: mono, fontSize: '0.7rem', color: C.yellow, lineHeight: 1.5 }}>
            {Math.round(judgmentShare * 100)}% of this score rests on analyst-judgment inputs
            <Info tip={TIPS.judgmentShare} />
          </span>
        )}
      </div>
      <div style={{ position: 'relative', marginTop: 18, height: 14 }}>
        <div style={{ position: 'absolute', inset: 0, background: C.track, borderRadius: 7 }} />
        <div style={{ position: 'absolute', left: `${AGI_AT * 100}%`, right: 0, top: 0, bottom: 0, background: 'repeating-linear-gradient(45deg, #232b3d 0 6px, transparent 6px 12px)', borderRadius: '0 7px 7px 0' }} />
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${((v ?? 0) / 120) * 100}%`, background: `linear-gradient(90deg, ${C.blue}, ${C.orange})`, borderRadius: 7 }} />
        <div style={{ position: 'absolute', left: `calc(${AGI_AT * 100}% - 1px)`, top: -5, bottom: -5, width: 2, background: C.text }} />
      </div>
      <div style={{ display: 'flex', fontFamily: mono, fontSize: '0.7rem', color: C.textLow, marginTop: 8 }}>
        <span>2019 · GPT-2 era</span>
        <span style={{ marginLeft: 'auto', marginRight: '8%' }}>AGI line</span>
        <span>ASI zone →</span>
      </div>
      {overdueScored > 0 && (
        <div style={{ fontFamily: mono, fontSize: '0.7rem', color: fr.stale > 0 ? C.red : C.yellow, marginTop: 12, lineHeight: 1.5 }}>
          ▲ {overdueScored} of {fr.total} scored inputs are past their review date — this reading may lag current progress
          <Info tip={TIPS.freshness} />
        </div>
      )}
      <RebaselineNote rebaselines={snapshot.rebaselines} />
    </Panel>
  );
}

// How long after a re-baseline the explanatory note stays under the headline.
const REBASELINE_NOTE_DAYS = 90;

function RebaselineNote({ rebaselines }) {
  const recent = (rebaselines ?? []).filter((r) => (Date.now() - Date.parse(r.date)) / 86400000 <= REBASELINE_NOTE_DAYS);
  if (recent.length === 0) return null;
  return recent.map((r) => (
    <div key={r.id} style={{ fontFamily: sans, fontSize: '0.74rem', color: C.textDim, marginTop: 12, lineHeight: 1.5 }}>
      <span style={{ fontFamily: mono, color: C.blue }}>
        ◆ {fmtDay(r.date)} · {r.kind === 'method-change' ? 'method change' : 're-baselined'} {fmt1(r.from)} → {fmt1(r.to)}.
      </span>{' '}
      {r.note}
    </div>
  ));
}

// ── Triptych ─────────────────────────────────────────────────────────────────

function WhatsLeft({ snapshot }) {
  const deficits = useMemo(() => {
    const rows = snapshot.pillars?.capability?.indicators ?? [];
    return rows
      .filter((r) => r.score !== null)
      .sort((a, b) => a.score - b.score)
      .slice(0, 3);
  }, [snapshot]);
  return (
    <Panel>
      <PanelTitle tip={TIPS.whatsLeft}>What's still missing</PanelTitle>
      {deficits.map((d) => (
        <div key={d.slug} style={{ marginBottom: 10 }}>
          <div style={{ fontFamily: sans, fontSize: '0.88rem', color: C.text, marginBottom: 4 }}>
            {PLAIN[d.slug] ?? d.slug}
            <Info tip={TIPS[d.slug]} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1 }}><Bar value={d.score} color={scoreColor(d.score)} height={5} /></div>
            <span style={{ fontFamily: mono, fontSize: '0.72rem', color: scoreColor(d.score), minWidth: 32, textAlign: 'right' }}>{fmt1(d.score)}</span>
          </div>
        </div>
      ))}
    </Panel>
  );
}

function HowFast({ snapshot }) {
  // METR's own published doubling time when we have it; our fit over the series otherwise.
  const published = snapshot.trajectory?.metrDoubling;
  const doubling = Number.isFinite(published?.months)
    ? `~${published.months.toFixed(1)} months`
    : fmtDoubling(snapshot.trajectory?.metrDoublingDaysSince2023);
  const frontier = snapshot.indicators?.metrTimeHorizon?.raw;
  const through = frontier?.measuredThrough;
  return (
    <Panel>
      <PanelTitle tip={TIPS.howFast}>How fast</PanelTitle>
      <div style={{ fontFamily: mono, fontSize: '1.7rem', fontWeight: 600, color: C.text }}>{doubling ?? '—'}</div>
      <div style={{ fontFamily: sans, fontSize: '0.82rem', color: C.textDim, marginTop: 6, lineHeight: 1.45 }}>
        to double how long AI can work unsupervised
        {frontier?.p50Minutes ? <> — currently {humanizeMinutes(frontier.p50Minutes)}</> : null}
        {Number.isFinite(published?.ciLowMonths) && Number.isFinite(published?.ciHighMonths)
          ? <> (METR’s 95% interval: {published.ciLowMonths.toFixed(1)}–{published.ciHighMonths.toFixed(1)} months)</>
          : null}
      </div>
      <div style={{ fontFamily: mono, fontSize: '0.68rem', color: C.textLow, marginTop: 10 }}>
        METR 50% time horizon{frontier?.suite ? ` · ${frontier.suite}` : ''}
        {through?.model && through?.date ? <><br />measured through {through.model}, {fmtDay(through.date)}</> : null}
      </div>
    </Panel>
  );
}

function Forecasters({ snapshot }) {
  const { superforecasterAgi, expertAgi } = snapshot.expectation ?? {};
  const range =
    superforecasterAgi && expertAgi
      ? `${superforecasterAgi}–${expertAgi}`
      : superforecasterAgi ?? expertAgi ?? '—';
  return (
    <Panel>
      <PanelTitle tip={TIPS.forecasters}>Forecasters say</PanelTitle>
      <div style={{ fontFamily: mono, fontSize: '1.7rem', fontWeight: 600, color: C.text }}>{range}</div>
      <div style={{ fontFamily: sans, fontSize: '0.82rem', color: C.textDim, marginTop: 6, lineHeight: 1.45 }}>
        median AGI year, superforecasters to experts
      </div>
      <div style={{ fontFamily: mono, fontSize: '0.68rem', color: C.yellow, marginTop: 10 }}>
        forecast, not a measurement · FRI LEAP panel, cf. Samotsvety
      </div>
    </Panel>
  );
}

// ── The road so far (frontier series, log scale) ─────────────────────────────

// Round time-horizon values (in minutes) to use as log-scale gridlines —
// only the ones that fall inside the actual data range get drawn.
const GRID_ANCHORS = [
  { min: 1, label: '1 min' },
  { min: 5, label: '5 min' },
  { min: 15, label: '15 min' },
  { min: 60, label: '1 hr' },
  { min: 240, label: '4 hr' },
  { min: 480, label: '8 hr' },
  { min: 1440, label: '1 day' },
  { min: 10080, label: '1 wk' },
  { min: 43200, label: '1 mo' },
  { min: 129600, label: '3 mo' },
  { min: 259200, label: '6 mo' },
];

function RoadChart({ snapshot }) {
  const series = snapshot.trajectory?.frontierSeries ?? [];
  const chart = useMemo(() => {
    if (series.length < 2) return null;
    // Start the axis at the first point we actually have data for — METR's
    // public eval suite only covers frontier models from ~GPT-4 onward, so
    // anchoring to a fixed earlier date would draw a misleading flat run-up.
    const t0 = Date.parse(series[0].date);
    const t1 = Date.now();
    const ys = series.map((p) => Math.log2(p.value));
    const yMin = Math.min(...ys);
    const yMax = Math.max(...ys);
    const W = 560;
    const H = 130;
    const padTop = 16;
    const padBottom = 24;
    const toX = (date) => 10 + ((Date.parse(date) - t0) / (t1 - t0 || 1)) * (W - 20);
    const toY = (y) => H - padBottom - ((y - yMin) / (yMax - yMin || 1)) * (H - padBottom - padTop);

    const points = series.map((p, i) => ({ x: toX(p.date), y: toY(ys[i]), alias: p.alias }));
    // where METR's original task suites hand over to its November 2026 report
    const seam = snapshot.trajectory?.suiteSeam;
    const seamX = seam && Date.parse(seam) > t0 && Date.parse(seam) < t1 ? toX(seam) : null;
    const line = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    const gridlines = GRID_ANCHORS
      .map((g) => ({ ...g, y: toY(Math.log2(g.min)) }))
      .filter((g) => g.y >= padTop - 2 && g.y <= H - padBottom + 2)
      // as the axis grows taller in log terms the labels crowd: keep one only if it clears the one below
      .sort((a, b) => b.y - a.y)
      .reduce((kept, g) => (kept.length === 0 || kept[kept.length - 1].y - g.y >= 12 ? [...kept, g] : kept), []);

    // Callout the single biggest jump between consecutive releases, plus the
    // current frontier — everything else stays an unlabeled vertex.
    let jumpIdx = 1;
    let jumpSize = -Infinity;
    for (let i = 1; i < ys.length; i++) {
      if (ys[i] - ys[i - 1] > jumpSize) { jumpSize = ys[i] - ys[i - 1]; jumpIdx = i; }
    }
    const lastIdx = points.length - 1;
    const callouts = jumpIdx === lastIdx ? [lastIdx] : [jumpIdx, lastIdx];

    return {
      W, H, line, points, gridlines, callouts, seamX, padTop, padBottom,
      firstYear: new Date(series[0].date).getFullYear(),
    };
  }, [series]);

  if (!chart) return null;
  const { W, H, line, points, gridlines, callouts, firstYear, seamX, padTop, padBottom } = chart;
  const last = points[points.length - 1];
  return (
    <Panel>
      <PanelTitle tip={TIPS.road}>The road so far — autonomous task horizon (log scale)</PanelTitle>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {gridlines.map((g) => (
          <g key={g.label}>
            <line x1="0" y1={g.y} x2={W} y2={g.y} stroke={C.panelEdge} strokeWidth="1" />
            <text x={W - 4} y={g.y - 3} fill={C.textLow} fontSize="8" fontFamily={mono} textAnchor="end">{g.label}</text>
          </g>
        ))}
        {seamX !== null ? (
          <g>
            <line x1={seamX} y1={padTop} x2={seamX} y2={H - padBottom} stroke={C.textLow} strokeWidth="1" strokeDasharray="3 3" />
            <text x={seamX + 4} y={padTop - 5} fill={C.textLow} fontSize="8" fontFamily={mono}>harder suite added →</text>
          </g>
        ) : null}
        <polyline points={line} fill="none" stroke={C.blue} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={i === points.length - 1 ? 4 : 2} fill={i === points.length - 1 ? C.orange : C.blue} />
        ))}
        {callouts.map((i) => (
          <text
            key={i}
            x={points[i].x > W - 110 ? Math.min(points[i].x + 6, W - 4) : Math.max(points[i].x, 40)}
            y={Math.max(points[i].y - 9, 10)}
            fill={C.text}
            fontSize="9"
            fontFamily={mono}
            textAnchor={points[i].x > W - 110 ? 'end' : 'middle'}
          >
            {points[i].alias}
          </text>
        ))}
        <text x="10" y={H - 4} fill={C.textLow} fontSize="9" fontFamily={mono}>{firstYear}</text>
        <text x={W - 10} y={H - 4} fill={C.textLow} fontSize="9" fontFamily={mono} textAnchor="end">now</text>
      </svg>
      <div style={{ fontFamily: sans, fontSize: '0.75rem', color: C.textLow, marginTop: 6 }}>
        Each point is a frontier model's 50% time horizon at release, since METR's earliest covered model ({points[0].alias}, {firstYear}).
        {seamX !== null ? ' Left of the dashed line: METR’s original task suites. Right of it: METR’s November 2026 report, which pools them with a harder suite (the two agree where they meet, at about 7 minutes).' : ''} Source: METR (public data).
      </div>
    </Panel>
  );
}

// ── Trend: composite since launch ────────────────────────────────────────────

function TrendChart({ history, rebaselines }) {
  const chart = useMemo(() => {
    const pts = (history?.points ?? []).filter((p) => Number.isFinite(p.composite));
    if (pts.length < 2) return null;
    const W = 560;
    const H = 150;
    const pad = { l: 30, r: 10, t: 14, b: 22 };
    const t0 = Date.parse(pts[0].date);
    const t1 = Date.parse(pts[pts.length - 1].date);
    const all = pts.flatMap((p) => [p.composite, p.published?.composite]).filter(Number.isFinite);
    const lo = Math.floor((Math.min(...all) - 2) / 5) * 5;
    const hi = Math.ceil((Math.max(...all) + 2) / 5) * 5;
    const x = (d) => pad.l + ((Date.parse(d) - t0) / (t1 - t0 || 1)) * (W - pad.l - pad.r);
    const y = (v) => H - pad.b - ((v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);
    const path = (rows, get) => rows.map((p) => `${x(p.date).toFixed(1)},${y(get(p)).toFixed(1)}`).join(' ');

    const backfilled = pts.filter((p) => p.backfilled);
    const live = pts.filter((p) => !p.backfilled);
    // draw the dashed line through to the first live point so the two join
    const dashed = live.length ? [...backfilled, live[0]] : backfilled;
    const published = pts.filter((p) => Number.isFinite(p.published?.composite));
    const ticks = [];
    for (let v = lo; v <= hi; v += 5) ticks.push(v);
    const marks = (rebaselines ?? [])
      .filter((r) => Date.parse(r.date) >= t0 && Date.parse(r.date) <= t1)
      .map((r) => ({ x: x(r.date), label: r.kind === 'method-change' ? 'method change' : 're-baselined' }));
    const last = pts[pts.length - 1];
    return {
      W, H, pad, ticks, y, marks,
      dashed: dashed.length > 1 ? path(dashed, (p) => p.composite) : null,
      live: live.length > 1 ? path(live, (p) => p.composite) : null,
      published: published.length > 1 ? path(published, (p) => p.published.composite) : null,
      last: { x: x(last.date), y: y(last.composite), v: last.composite },
      from: pts[0].date,
      to: last.date,
    };
  }, [history, rebaselines]);

  if (!chart) return null;
  const { W, H, pad, ticks, y, marks, dashed, live, published, last, from, to } = chart;
  return (
    <Panel>
      <PanelTitle tip={TIPS.trend}>The reading since launch</PanelTitle>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} y1={y(v)} x2={W - pad.r} y2={y(v)} stroke={C.panelEdge} strokeWidth="1" />
            <text x={pad.l - 4} y={y(v) + 3} fill={C.textLow} fontSize="8" fontFamily={mono} textAnchor="end">{v}</text>
          </g>
        ))}
        {published && <polyline points={published} fill="none" stroke={C.textLow} strokeOpacity="0.55" strokeWidth="1.5" />}
        {dashed && <polyline points={dashed} fill="none" stroke={C.blue} strokeWidth="2.5" strokeDasharray="5 4" strokeLinejoin="round" />}
        {live && <polyline points={live} fill="none" stroke={C.blue} strokeWidth="2.5" strokeLinejoin="round" />}
        {marks.map((m, i) => (
          <g key={i}>
            <line x1={m.x} y1={pad.t - 4} x2={m.x} y2={H - pad.b} stroke={C.yellow} strokeOpacity="0.7" strokeDasharray="2 3" />
            <text x={m.x - 4} y={pad.t + 4} fill={C.yellow} fontSize="8" fontFamily={mono} textAnchor="end">{m.label}</text>
          </g>
        ))}
        <circle cx={last.x} cy={last.y} r="4" fill={C.orange} />
        <text x={pad.l} y={H - 5} fill={C.textLow} fontSize="9" fontFamily={mono}>{fmtDay(from)}</text>
        <text x={W - pad.r} y={H - 5} fill={C.textLow} fontSize="9" fontFamily={mono} textAnchor="end">{fmtDay(to)}</text>
      </svg>
      <div style={{ fontFamily: sans, fontSize: '0.75rem', color: C.textLow, marginTop: 6 }}>
        Dashed: recomputed from dated results on the current basis. Grey: what was published at the time.
      </div>
    </Panel>
  );
}

// ── Divergence: capability vs safety ─────────────────────────────────────────

function Divergence({ snapshot }) {
  const cap = snapshot.composite?.value;
  const safety = snapshot.safety ?? {};
  if (!Number.isFinite(safety.score)) return null;
  return (
    <Panel>
      <PanelTitle tip={TIPS.divergence}>Capability vs. safety practice</PanelTitle>
      {[
        { label: 'Capability', v: cap, color: C.blue },
        { label: 'Safety', v: safety.score, color: C.yellow },
      ].map((row) => (
        <div key={row.label} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <span style={{ fontFamily: sans, fontSize: '0.8rem', color: C.textDim, width: 78 }}>{row.label}</span>
          <div style={{ flex: 1 }}><Bar value={row.v} color={row.color} /></div>
          <span style={{ fontFamily: mono, fontSize: '0.75rem', color: row.color, minWidth: 34, textAlign: 'right' }}>{fmt1(row.v)}</span>
        </div>
      ))}
      <div style={{ fontFamily: mono, fontSize: '0.68rem', color: C.textLow, marginTop: 8 }}>
        best lab existential-safety grade: {safety.existentialGrade ?? '—'} · FLI AI Safety Index
      </div>
    </Panel>
  );
}

// ── Pillar detail cards ──────────────────────────────────────────────────────

// ARC-AGI-3 is scored on the Standard harness; the lab-tuned Provider-Adapter
// result is far higher, so it is shown next to it rather than hidden (D6).
// Which benchmarks the basket average currently rests on, and which have
// saturated (>= 90%) and dropped out of it.
function BasketNote({ raw }) {
  const members = raw?.members ?? [];
  const active = members.filter((m) => !m.retired && !m.dormant);
  const retired = members.filter((m) => m.retired);
  const stopped = members.filter((m) => m.dormant && !m.retired);
  if (!members.length) return null;
  const pct = (m) => `${(m.score * 100).toFixed(0)}%`;
  return (
    <span style={{ display: 'block', fontFamily: mono, fontSize: '0.6rem', marginTop: 1, color: C.textLow }}>
      averaging: {active.map((m) => `${m.label} ${pct(m)}`).join(' · ')}
      {retired.length > 0 && <> · dropped out (≥90%): {retired.map((m) => `${m.label} ${pct(m)}`).join(', ')}</>}
      {stopped.length > 0 && <> · stopped updating: {stopped.map((m) => `${m.label} ${pct(m)}`).join(', ')}</>}
    </span>
  );
}

function ArcAdapterNote({ raw }) {
  const gen = (raw?.generations ?? []).find((g) => g.providerAdapter);
  if (!gen) return null;
  return (
    <span style={{ display: 'block', fontFamily: mono, fontSize: '0.6rem', marginTop: 1, color: C.textLow }}>
      scored: {gen.name} standard harness {(gen.frontierScore * 100).toFixed(1)}% · lab-tuned adapter harness {(gen.providerAdapter.score * 100).toFixed(1)}% (not scored)
    </span>
  );
}

function PillarCard({ name, pillar, indicators }) {
  return (
    <Panel>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <span style={{ fontFamily: mono, fontSize: '1.9rem', fontWeight: 600, color: scoreColor(pillar.score) }}>
          {fmt1(pillar.score)}
        </span>
        <span style={{ fontFamily: sans, fontSize: '0.95rem', color: C.text, fontWeight: 600 }}>
          {PILLAR_LABELS[name]}
          <Info tip={TIPS[name]} />
        </span>
        <span style={{ fontFamily: mono, fontSize: '0.68rem', color: C.textLow, marginLeft: 'auto' }}>
          {Math.round(pillar.weight * 100)}% of composite
        </span>
      </div>
      <div style={{ margin: '10px 0 12px' }}><Bar value={pillar.score} color={scoreColor(pillar.score)} height={6} /></div>
      {pillar.indicators.map((row) => {
        const meta = indicators?.[row.slug];
        const fresh = meta?.freshness;
        const asOf = fmtAsOf(meta?.asOf);
        return (
          <div key={row.slug} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0' }}>
            <span style={{ fontFamily: sans, fontSize: '0.78rem', color: C.textDim, flex: 1 }}>
              {INDICATOR_LABELS[row.slug] ?? row.slug}
              <Info tip={TIPS[row.slug]} />
              {asOf && (
                <span
                  title={freshnessTitle(fresh)}
                  style={{ display: 'block', fontFamily: mono, fontSize: '0.6rem', marginTop: 1, color: FRESHNESS_COLOR(fresh?.status), cursor: fresh ? 'help' : 'default' }}
                >
                  as of {asOf}{fresh?.status === 'stale' ? ' · stale' : fresh?.status === 'due' ? ' · review due' : ''}
                </span>
              )}
              {row.slug === 'arcGap' && <ArcAdapterNote raw={meta?.raw} />}
              {row.slug === 'epochBenchmarks' && <BasketNote raw={meta?.raw} />}
            </span>
            {meta?.confidence && meta.confidence !== 'verified' && (
              <span
                title={CONFIDENCE_TIPS[meta.confidence]}
                style={{ fontFamily: mono, fontSize: '0.6rem', color: C.yellow, border: `1px solid ${C.yellow}44`, borderRadius: 3, padding: '0 4px', cursor: 'help' }}
              >
                {meta.confidence}
              </span>
            )}
            <span style={{ fontFamily: mono, fontSize: '0.75rem', color: scoreColor(row.score), minWidth: 38, textAlign: 'right' }}>
              {row.score === null || row.score === undefined ? 'n/a' : fmt1(row.score)}
            </span>
          </div>
        );
      })}
    </Panel>
  );
}

// ── Stories + source health ──────────────────────────────────────────────────

function Stories({ snapshot }) {
  const stories = (snapshot.stories ?? []).slice(0, 6);
  if (!stories.length) return null;
  return (
    <Panel>
      <PanelTitle>Watching this week</PanelTitle>
      {stories.map((s, i) => (
        <div key={i} style={{ padding: '5px 0', borderBottom: i < stories.length - 1 ? `1px solid ${C.panelEdge}` : 'none' }}>
          <a href={s.link} target="_blank" rel="noreferrer" style={{ fontFamily: sans, fontSize: '0.85rem', color: C.text, textDecoration: 'none' }}>
            {s.title}
          </a>
          <span style={{ fontFamily: mono, fontSize: '0.65rem', color: C.textLow, marginLeft: 8 }}>· {s.feed}</span>
        </div>
      ))}
    </Panel>
  );
}

function SourceHealth({ snapshot }) {
  const sources = snapshot.sourceHealth ?? [];
  if (!sources.length) return null;
  const okPct = Math.round((sources.filter((s) => s.ok).length / sources.length) * 100);
  const fr = snapshot.freshness?.scored;
  const staleCount = fr?.stale ?? 0;
  const dueCount = fr?.due ?? 0;
  return (
    <Panel>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <span style={{ fontFamily: mono, fontSize: '1.4rem', fontWeight: 600, color: okPct >= 75 ? C.green : okPct >= 50 ? C.yellow : C.red }}>
          {okPct}%
        </span>
        <span style={{ fontFamily: sans, fontSize: '0.85rem', color: C.textDim }}>
          sources healthy this run
          <Info tip={TIPS.sourceHealth} />
        </span>
      </div>
      <div style={{ marginTop: 8 }}>
        {sources.map((s) => (
          <span key={s.source} style={{ fontFamily: mono, fontSize: '0.7rem', color: s.ok ? C.green : C.red, marginRight: 14 }}>
            {s.ok ? '●' : '○'} {s.source}
          </span>
        ))}
      </div>
      {fr && fr.total > 0 && (
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${C.panelEdge}` }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={{ fontFamily: mono, fontSize: '1.4rem', fontWeight: 600, color: staleCount > 0 ? C.red : dueCount > 0 ? C.yellow : C.green }}>
              {fr.fresh}/{fr.total}
            </span>
            <span style={{ fontFamily: sans, fontSize: '0.85rem', color: C.textDim }}>
              scored inputs within their review date
              <Info tip={TIPS.freshness} />
            </span>
          </div>
          {(staleCount > 0 || dueCount > 0) && (
            <div style={{ fontFamily: mono, fontSize: '0.68rem', color: C.textLow, marginTop: 6 }}>
              {staleCount > 0 && <span style={{ color: C.red, marginRight: 12 }}>{staleCount} stale</span>}
              {dueCount > 0 && <span style={{ color: C.yellow }}>{dueCount} review due</span>}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

// ── Shared nav + footer (also used by the About/Donate pages) ───────────────

export const PAYPAL_DONATE_URL = 'https://www.paypal.com/donate/?hosted_button_id=RDHPCCG8WABRN';
export const FROKKLE_URL = 'https://frokkle.com';
export const GITHUB_URL = 'https://github.com/Vaughanwj/futurewatch';

export function NavBar({ active, meta }) {
  const linkStyle = (key) => ({
    fontFamily: mono,
    fontSize: '0.75rem',
    letterSpacing: '0.06em',
    textDecoration: 'none',
    color: active === key ? C.orange : C.textDim,
  });
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 16 }}>
      <a href="/" style={{ fontFamily: mono, fontWeight: 600, fontSize: '1.05rem', letterSpacing: '0.14em', color: C.text, textDecoration: 'none' }}>
        FUTUREWATCH
      </a>
      <span style={{ fontFamily: mono, fontSize: '0.75rem', color: C.textDim }}>· the meter</span>
      <a href="/about" style={linkStyle('about')}>about</a>
      <a href="/donate" style={linkStyle('donate')}>donate</a>
      {meta && <span style={{ fontFamily: mono, fontSize: '0.68rem', color: C.textLow, marginLeft: 'auto' }}>{meta}</span>}
    </div>
  );
}

export function Footer() {
  return (
    <div style={{ fontFamily: sans, fontSize: '0.72rem', color: C.textLow, lineHeight: 1.6, marginTop: 8 }}>
      Not a prediction. A reading. Scores derive from public data normalized against written anchor tables;
      forecast content is labeled and never enters the composite. Methodology and per-indicator sources:
      {' '}<a href={GITHUB_URL} style={{ color: C.textDim }}>github.com/Vaughanwj/futurewatch</a>.
      {' '}A FutureWatch presentation · a <a href={FROKKLE_URL} style={{ color: C.textDim }}>Frokkle</a> production.
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function FuturewatchDashboard({ snapshot, history = null, children }) {
  if (!snapshot) return null;
  const grid3 = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 };
  return (
    <div style={{ background: C.bg, minHeight: '100vh', color: C.text }}>
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '28px 20px 56px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <NavBar active="home" meta={`reading ${snapshot.generatedAt?.slice(0, 10)} · not a prediction, a reading`} />

        <Hero snapshot={snapshot} />

        <div style={grid3}>
          <WhatsLeft snapshot={snapshot} />
          <HowFast snapshot={snapshot} />
          <Forecasters snapshot={snapshot} />
        </div>

        <RoadChart snapshot={snapshot} />

        <TrendChart history={history} rebaselines={snapshot.rebaselines} />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
          {Object.entries(snapshot.pillars ?? {}).map(([name, pillar]) => (
            <PillarCard key={name} name={name} pillar={pillar} indicators={snapshot.indicators} />
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
          <Divergence snapshot={snapshot} />
          <SourceHealth snapshot={snapshot} />
        </div>

        <Stories snapshot={snapshot} />

        {children}

        <Footer />
      </div>
    </div>
  );
}
