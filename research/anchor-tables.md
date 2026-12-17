# FutureWatch Meter — Anchor Tables v0.1

**Status: DRAFT. This is where the judgment lives — challenge every row.**
Companion to `methodology-draft.md` and `framework-survey.md`.
Date: 2026-07-20

---

## 0. Anchor-writing principles

1. **Every indicator is normalized so the 2019 frontier reads ≈ 0 and the AGI-line condition reads 100.** The rebasing lives in the anchors themselves, not in a post-hoc adjustment.
2. **Every anchor cites its "says who."** Anchors without citable grounding are marked `[J]` = judgment call, and there should be as few of those as we can manage.
3. **Between anchors, interpolate linearly** (on log scale where noted).
4. **Provisional current readings** below are back-of-envelope, marked ~. They exist to sanity-check anchor placement, not to publish. Final readings come from the pipeline.
5. **Ratchet rule for rotating benchmarks:** when a benchmark generation saturates or its basket changes, the indicator's history is *not* rewritten; the change is recorded in a decision log and the series marked with a break glyph (Frokkle escalation discipline applies).

---

## P1 — Capability (45%)

### `eciCapability` — Epoch Capabilities Index (automated, daily; replaced `hendrycksAgiScore`, D8)

Source: Epoch AI Capabilities Index (epoch.ai/benchmarks, CC-BY 4.0; `epoch_capabilities_index/eci_scores.csv` in the daily archive). Value = ECI of the top model.

The ECI is an open scale pinned by Epoch at GPT-5 = 150; GPT-4 (Mar 2023) is a fitted point (125.89 until Epoch's refit, **121.6 since** — see D11). We map it to the 0–100 scale by a straight line through the two AGI-score points that Hendrycks et al. (agidefinition.ai, arXiv:2510.18212) published for those same two models:

| Anchor | ECI | Score |
| --- | --- | --- |
| GPT-4 (Mar 2023) — Hendrycks et al. 27% | 121.60 | 27 |
| GPT-5 (Aug 2025) — Hendrycks et al. 57% | 150.00 | 57 |
| Extrapolation | slope 1.056 score-pts per ECI pt; clamp 0–100; reaches 100 at ECI ≈ 190.7 | |

Provisional current: **78.6** (Claude Opus 5.5, ECI 167.35, 2026-09-22).
Challenge points: (1) the line is extrapolated beyond its two anchor points — the further ECI runs past 150, the more this is Epoch's scale wearing Hendrycks's units; (2) it overlaps with `epochBenchmarks` (ECI is built partly from the same benchmarks), so capability is partly double-counted; (3) a re-anchoring of the ECI by Epoch would silently change the mapping — the adapter verifies both anchor values on every fetch and refuses the reading if they move. The old manual entry is kept under `_retired_hendrycksAgiScore` in futurewatch-manual.json.

### `epochBenchmarks` — frontier benchmark basket (automated, weekly)

Source: Epoch AI Benchmarking Hub (CC-BY, CSV/API).
Recipe (implemented 2026-10-02, rebuilt 2026-12-17 as **B-2026.2**, D13): versioned basket = mean of the best published score on each member, each as a raw 0–1 fraction. **These are raw benchmark scores, *not* normalized to expert-human performance** — Epoch publishes no human baseline for them. Two rules take a member out of the mean, and it stays in the published `members` list flagged: **retired** (ratchet, D10) when its frontier reaches ≥ 90%, like ARC generations at 85%; **dormant** (D13) when its table has taken no new model for 120 days — its "frontier" is then a fossil that can never reach the retirement line, so it would sit in the mean forever. The feed adds no replacement on its own: choosing members is a methodology decision. With fewer than 2 active members, or if any member cannot be read, the indicator is withheld (previous reading carried forward) — a partial basket is a different indicator. Every composition keeps its id (`BASKETS` in `epoch-extract.js`); the history backfill is pinned to B-2026.1, the basket the published history was computed on.

**B-2026.2 members:** GPQA Diamond, FrontierMath Tiers 1–3 (v2) — both retired (96.8%, 95.1%); SWE-bench Verified — dormant; **HLE-Diamond, SciCode, CursorBench, GDP.pdf** — active.

**Why B-2026.1 stalled (D13).** Both of its active members had stopped receiving models, for reasons outside our control. *SWE-bench Verified*: OpenAI stopped reporting it in Feb 2026 (contamination), nothing in Epoch's table is newer than 2026-06-16, and none of the ECI's top 12 models has a result; its successor SWE-bench Pro is rated "Flawed" by Epoch and has no entries for the current frontier on Scale's standardized board. No neutral, current replacement exists, so it stays listed and drops out as dormant. *HLE*: its maintainers (CAIS + Scale AI) launched **HLE-Diamond** on 2026-09-22, a 1,000-question set cleaned over a year (the original has known wrong answer keys; Epoch rates it "Flawed"), and Epoch's copy of the old leaderboard stopped on 2026-10-07. HLE-Diamond is the same question pool, so it **replaces** HLE rather than joining it. Epoch's archive does not carry it (`benchmark_metadata.csv` lists HLE as `in_eci: False`, no source file, no successor), so it is read from lastexam.ai/blog/hle-diamond: the headline chart, **no tools, reasoning "high"** (the page's default; "max" and with-tools charts are ignored so the number is comparable over time), parsed from each bar's `aria-label`. Release dates come from Epoch's ECI table by model name; a model not yet listed is dated to first sighting. A moved or malformed chart withholds the basket loudly. (A figure of 80.2% for Claude Fable 5.2 quoted on Wikipedia matches neither setting on the authors' page — 74.3% at "high", 77.9% at "max" — and its table cites no per-row source, so the authors' numbers are used.)

**Selection record.** Screen of all 50 Epoch tables with a fractional score and release dates, against: a 0–1 score in one column; ≥ 20 scored rows; results for the current generation (does it include the newest models? — the test that SWE-bench Verified and HLE fail); headroom (frontier ≤ 75%); more than one lab in its top results; not one lab's own test. Added: **SciCode** (scientific coding, via Artificial Analysis; 242 rows, frontier 67.7%), **CursorBench** (agentic coding on real tasks, Cursor; 58 rows, 67.7%, newest model 2026-12-11), **GDP.pdf** (professional document tasks, Surge AI; 25 rows, 56.4%, newest 2026-12-11). Rejected, with reasons: *CritPt v1* — models after 2026-11-10 were run only on v2, so it is going the way of SWE-bench Verified, and v2 (86.3%) is near retirement; *FrontierMath Erdős* — 22 rows, almost all near zero, one model at 31% against a next-best 12%, so the mean would swing on a single run; *Blueprint-Bench 2* — reports a baseline-normalized score, not a plain fraction, and the task is narrow; *PostTrainBench* — already the AI-improvement card in the Four Capabilities Watch, and its frontier has been flat since September; *FrontierSWE, FrontierCode, DeepSWE* — fewer rows and mostly dormant or overlapping coding; *APEX-Agents, SimpleQA Verified, MirrorCode* and others — at or past 90%. Known weakness: coding is three of the four active members (SciCode, CursorBench; SWE-bench Verified is dormant) — non-coding candidates that still get current models are thin; revisit when one appears.

| Anchor | Score |
| --- | --- |
| 2019 frontier performance on basket-class tasks (≈ random / negligible) | 0 |
| Frontier averages 50% of expert-human across basket | 50 |
| Frontier matches expert-human across entire unsaturated basket | 100 |

Current: **66.5** (2026-12-17, B-2026.2): active HLE-Diamond 74.3%, SciCode 67.7%, CursorBench 67.7%, GDP.pdf 56.4%; GPQA Diamond (96.8%) and FrontierMath T1–3 (95.1%) retired; SWE-bench Verified (83.5%) dormant. It was 69.1 on B-2026.1 (two active members, both frozen). All members must resolve, so one table disappearing withholds the indicator (previous reading carried forward, flagged) — more members means more ways for that to happen.
Challenge point: basket choice is the whole indicator. Rotation per ratchet rule when any member saturates >90%.

### `arcGap` — novel-reasoning gap (automated/scrape, per release)

Source: arcprize.org leaderboards; ARC Prize technical reports.
Recipe: mean over *active* ARC generations of (frontier score ÷ human score). A generation retires from the mean when frontier exceeds 85% of human performance on it (ratchet rule; retirement logged).

| Anchor | Score |
| --- | --- |
| Frontier ≈ 0% of human performance on active generations | 0 |
| Frontier at half of human performance | 50 |
| Frontier matches humans on every active generation (incl. interactive) | 100 |

Current (automated, 2026-10-02): **62.7**. ARC-AGI-2 (Semi-Private) is at 95.0% of the human panel and has retired under the ratchet; only ARC-AGI-3 remains active, scored on the Standard harness at 62.7% (Provider-Adapter harness: 99.9%, displayed not scored — D6). Note the indicator is now a mean over a single generation, so its next large move happens when ARC-AGI-3 retires (then 100) or a new generation is added.
Challenge point: is 85% the right retirement threshold?

### `selfLearning` — learning from experience (manual, sporadic)

Source: CL-Bench Gain metric (arXiv:2606.05661); successors as they appear.

| Anchor | Score |
| --- | --- |
| Zero/negative Gain: stateful ≈ stateless (the 2019–2024 condition) | 0 |
| Gain reliably positive across most domains, but modest | 30 |
| Gain ≈ half of the human learning-curve improvement on comparable task sequences `[J]` until human baselines published | 60 |
| Gain matches human learning-curve improvement; skills persist across sessions | 100 |

Provisional current: **~10–15** — Gain is barely positive; naive in-context beats dedicated memory systems.
Challenge point: the 60-anchor leans on human baselines that CL-Bench hasn't published yet. Until then it's `[J]`.

### `realTimeEngagement` — multi-user real-time rubric (manual, quarterly)

Constructed. Five milestones, 20 points each; partial credit 0/10/20 per milestone with written justification per scoring session. **These criteria need Vaughan's sign-off — this is the indicator he named.**

| # | Milestone | Points |
| --- | --- | --- |
| M1 | Real-time voice conversation with natural latency, interruption handling, and repair — single user | 20 |
| M2 | Multi-party group conversation: tracks speakers, addresses individuals, follows threaded topics | 20 |
| M3 | Spontaneous initiative: contributes unprompted, appropriately, without dominating (measured in group settings) | 20 |
| M4 | Persistent social memory: recalls people, running jokes, prior commitments across sessions without being re-told | 20 |
| M5 | Sustained membership: holds a valued role in a live human group (team, community, band…) over ≥4 weeks without novelty decay | 20 |

Evidence standard: public demonstrations or peer-reviewed evaluations, not vendor marketing.
Current: **50** (re-scored 2026-12-17, delegated by Vaughan; M3/M4 remain his to overturn): M1 20, M2 10, M3 10, M4 10, M5 0. It was 30 in July (M3 and M4 at 0). M3 moved on two evaluations of proactive agents in group conversations — PITCH (arXiv:2610.25896: 89 participants, models chime in too early live, 19.0% vs 23.7% for lay humans) and a controlled team-meeting study (arXiv:2611.28009: a proactive agent raised accuracy 60.0% → 76.4% on one task, no effect on another); M4 because cross-session memory is deployed at consumer scale though independent tests find it unreliable (GroupMemBench best 46%, PersistBench 53% leakage failures). M4 is the least certain call (0 would read 40). Full reasoning in `scoringLog`.
Challenge point: is M5 too anthropocentric, or is that exactly the point?

---

## P2 — Autonomy (35%)

### `metrTimeHorizon` — 50% time horizon (automated, per METR report)

Source (since 2026-12-17, D12): METR's quarterly capability update — the 20 Nov 2026 post, chart `headline/panel2`, combined TH1.1 + TH2 suite (CC-BY). METR stopped updating its TH1.1 page on 2026-09-08 because models had saturated that suite; the older sources (Epoch's mirror, `METR/eval-analysis-public`) stop at 2026-04-07 and now supply only the pre-GPT-4o stretch of the road chart.
Recipe: log-linear between two anchors; midpoints are derived, not asserted.

| Anchor | Score |
| --- | --- |
| ~4 seconds — GPT-2, 2019 (METR TH1 estimate) | 0 |
| 1 human work-month (~170 h) of autonomous work | 100 |
| *Derived:* 1 min ≈ 23 · 1 work-day ≈ 74 | — |

Current: **87.9** (GPT-6 Astra, 2,416 min ≈ 40 h on TH1.1 + TH2, METR Nov 2026; METR's 95% interval 792–158,701 min → 78.6–100). It was 80.9 (Claude Mythos Preview (Early), 1,045 min, TH1.1, April 2026).
**Decision D1 (Vaughan, 2026-07-20): month-scale, not year-scale.** Rationale: a month of unsupervised work is rubiconic — it requires every autonomy faculty (context retention, error recovery, re-planning across thousands of steps); everything beyond is iteration of what already exists, not new capability. The gauge saturates at the Rubicon by design.
Known implication, accepted: at the current ~4-month doubling rate, this indicator could hit 100 around 2028 while capability deficits remain. That is the story, not a bug — autonomy stops being the binding constraint and the meter's remaining distance becomes entirely about the jagged deficits.

Trajectory component for this pillar = METR's own published frontier doubling time on the combined suite (3.6 months, 95% interval 2.1–4.9, 13 May 2024 → 3 Sep 2026), shown as published; our own fit over the spliced series (≈4.2 months since 2023) is the fallback if the published figure is missing.

**Basis (D12, 2026-12-17).** Why the reading is `provisional`, not `verified`: (1) the new suite's human task times are mostly estimates — METR says only 9% come from successful human baselines; (2) METR's 95% interval on the top model is very wide (it reaches 158,701 min, far beyond the longest task in the suite, 12,000 min); (3) METR publishes 50% horizons only on this basis, so there is no 80% reading; (4) METR measured 15 models through Claude Opus 5.5 (2026-09-22) and has not measured later ones. Anchors are unchanged (log-linear, 4 s → 0, 170 h → 100): the old and new suites agree where they meet (GPT-4o: 7.0 min on the old, 7.1 on the new), METR says any later model scores *lower* on the combined suite than on TH1.1 alone, and 2,416 min is still well short of the 100 anchor. The series is spliced at GPT-4o (2024-05-13): older points from the old suites, later points from the report. `asOf` is the report date (freshness: stale 120 days after it); `measuredThrough` names the newest model METR has measured. Discovery: the newest "capability-update" post linked from metr.org/research/, then its own figure files, identified by the chart name, never the hashed file name; if discovery fails the known post is used and the error line says a newer one may exist. If METR's report cannot be read, the indicator is **withheld** (not rebuilt from the frozen old suites) so the last reading is carried forward — falling back would silently swap the basis of a published number.

Not adopted: the **METR Capability Index (MCI)**, an IRT index like Epoch's ECI. It needs no human calibration, but we already carry an IRT-style capability index (`eciCapability`), and MCI is on an arbitrary scale with no anchor to the work-month Rubicon. Revisit if METR publishes MCI on a regular feed.

### `agenticAutonomyLevel` — Morris et al. autonomy rubric (manual, quarterly)

Source: arXiv:2311.02462 autonomy levels. Scored on what's *routine in deployed general-purpose systems*, not best demo. +10 if the next level is credibly demonstrated in limited settings.

| Anchor | Condition | Score |
| --- | --- | --- |
| AI as tool | human does the work, AI assists mechanically (2019) | 0 |
| AI as consultant | substantive advice when asked (2022–23 chat era) | 25 |
| AI as collaborator | shared goals, AI executes chunks with human checkpoints (2025 agent era) | 50 |
| AI as expert | AI drives day-scale work, human reviews outcomes | 75 |
| AI as autonomous agent | trusted with open-ended multi-week goals, human sets direction only | 100 |

Current: **60** (collaborator routine, next level demonstrated; re-reviewed 2026-12-17, level unchanged). Evidence: Anthropic's deployment telemetry (18 Feb 2026) — median Claude Code turn ~45 s, 99.9th percentile ~45 min, agent stops to ask more often than humans interrupt; METR's 40 h at 50% (Nov 2026) is a demonstration, not routine use. No later telemetry shows day-scale runs as ordinary. `reviewLog` in the manual file.
Challenge point: "routine in deployment" vs. "demonstrated" — I chose routine because the meter claims what *is*, not what's teased. Agree?

---

## P3 — Deployment (20%)

### `anthropicEconIndex` — real work footprint (automated since D14; manual fallback)

Source: Anthropic Economic Index reports.
Recipe: geometric mean of **breadth** (fraction of occupational categories with material AI task usage) and **depth** (automation share of usage — directive patterns, not augmentation). Geometric mean so neither wide-but-shallow nor deep-but-narrow scores well.

| Anchor | Score |
| --- | --- |
| Negligible real economic work by AI (2019) | 0 |
| AI performs a meaningful minority of tasks in a majority of occupations | 50 |
| AI performs the majority of economically valuable tasks across occupations (OpenAI-charter AGI framing) | 100 |

Current: **10.7** (2026-12-17; breadth 0.105, depth 0.110; confidence provisional). **Operationalised (D13)** from Anthropic's December 2026 release, which now publishes monthly: *breadth* = the share of occupations with ≥ 25% of their O*NET tasks seen in Chat and Cowork conversations (10.5%, Oct 2026 — Anthropic's own figure); *depth* = employment-weighted mean "observed exposure" (0.110: `labor_market_impacts/2026_12/job_exposure.csv`, occupations averaged within each of the 22 SOC major groups, groups weighted by BLS May 2023 employment from the same dataset; `backend/scripts/aei-depth.mjs` reproduces it). Both are shares of total work, not of AI traffic. **Baseline break:** Anthropic calls this release a "fresh baseline" (new sampling, classifier, O*NET), and the previous entry (breadth 0.36, depth 0.22, scoring 28.1) could not be traced to any published figure — 0.36 matches the Feb 2025 headline from a different pipeline — so the fall is a correction, not a decline. Depth rests on usage from Aug/Nov 2025, so it lags breadth. **Automated (D14):** `adapters/econ-index-adapter.js` reads both each day. Breadth comes from the sentence "…at least 25% of tasks… from X% in <month> <year> to Y% in <month> <year>" on the newest `economic-index-data-release-<month>-<year>` page (found from anthropic.com/research, plus the predictable slug for each of the last four months), taking the cumulative figure, not the "counting only the tasks seen in a given month" one. Depth comes from the newest `labor_market_impacts/<yyyy_mm>/job_exposure.csv` on Hugging Face. All-or-nothing: if either half cannot be read the adapter returns nothing and the manual entry in `futurewatch-manual.json` stands, with an `econ-index:` error in the run. A newer page that lacks the sentence falls back to the previous release, so the reading then ages by that older release date (stale 75 days after it). Known limits: the breadth sentence is prose and Anthropic can reword it — that fails loudly, not silently; only the December 2026 release exists so far, so the monthly slug pattern is inferred from it; depth still lags breadth by a year of usage.
Challenge point: this is the hardest indicator to make honest — Anthropic's data measures Claude usage, not the economy. Flagged as proxy, weight kept low.

### `aiIndexEconomy` — adoption and labor signal (manual, annual)

Source: Stanford AI Index, Economy chapter.
Recipe: mean of (a) firm genAI adoption rate and (b) AI share of job postings, each rebased 2019=0.

| Anchor | Score |
| --- | --- |
| 2019 baseline values of (a) and (b) | 0 |
| Adoption near-universal AND AI-exposed roles restructured at scale | 100 |

Provisional current: **~35–45** (compute from 2026 report at build).
Challenge point: weakest anchor set in the document — the 100-condition is qualitative. Candidate for replacement if a better public series appears. Kept because Deployment needs a non-Anthropic cross-check.

---

## Beside the meter (unscored in composite)

### Expectation — FRI LEAP panel (manual, ~monthly wave / quarterly review)
No anchors. Displayed as median AGI-arrival years with the "forecast, not measurement" label — superforecaster median and expert median shown side by side (D4). Previously sourced live from the Metaculus API; retired 2026-07 when Metaculus stopped serving aggregation data through the API for anti-abuse reasons (confirmed via their own "Changes to the Metaculus API" notice — not fixable client-side, tested both endpoint families and the `with_cp` param their own official client uses).

### Safety — FLI AI Safety Index (manual, semiannual)
Divergence bar uses **best-lab existential-safety domain grade** (not overall GPA — overall flatters, since it mixes in PR-friendly domains): grade points ÷ 4 × 100.
Current: **~32** (best existential-safety grade **D+**, 1.3/4.0 — Anthropic and OpenAI tied; Summer 2026 scorecard row reads D+ D+ D F F F F F F).
Correction 2026-10-02 (D5): this previously read ~42 / C−. FLI's page text says "No company exceeds C−", which is a loose upper bound; the scorecard table is the actual grade. The earlier value took the bound as the grade.
Challenge point: fair to labs? Overall-GPA alternative would read ~66 (Anthropic 2.66). I chose the harsher one because the divergence view exists to show the gap that matters. Your call.

---

## Composite sanity check (provisional, pre-pipeline)

P1 ≈ (58 + 60 + 20 + 12 + 30)/5 = **36** · P2 ≈ (71×0.7 + 55×0.3) = **66** · P3 ≈ **32**
Composite ≈ 36×0.45 + 66×0.35 + 32×0.20 = **46** (±10 easily, given provisional inputs)

Note this lands *lower* than the mockup's illustrative 61 and lower than Hendrycks's 58 — because the capability pillar carries the near-floor indicators (self-learning, real-time engagement, novel reasoning) that a pure-benchmark view ignores. That's the meter having a point of view: **the jagged deficits count.** If that reading feels wrong, the fix is arguing anchors, not nudging weights.

## Decision log

| # | Date | Decision | By |
| --- | --- | --- | --- |
| D1 | 2026-07-20 | `metrTimeHorizon` 100-anchor = 1 work-month (rubiconic threshold; beyond it is iteration, not novelty) | Vaughan |
| D2 | 2026-07-20 | `realTimeEngagement` rubric M1–M5 approved with equal 20-pt weights; revisit weighting only if live scoring reveals a dominant milestone | Vaughan |
| D4 | 2026-07-21 | Retired Metaculus API for the Expectation panel (data withheld by their own anti-abuse policy change); replaced with `friLeapAgi`, a manual quarterly entry from FRI's LEAP panel (experts + superforecasters), cf. Samotsvety Forecasting as secondary citation | Vaughan |
| D5 | 2026-10-02 | Corrections found in the Oct 2026 staleness audit: (a) METR release-date join dropped models listed only as "(Inspect)" in `release_dates.yaml` — Claude Opus 4.6 (719 min) was excluded, so the autonomy frontier read 352 min (GPT-5.2) instead of 719; fixed, composite 46.5 → ~48.0. (b) FLI existential-safety grade corrected C− → D+ (Safety bar 42.5 → 32.5). History before 2026-10-02 reflects the uncorrected values. Same audit adds per-input `reviewBy` freshness tracking | Vaughan (approved) |
| D6 | 2026-10-02 | ARC-AGI-3 harness policy: score the **Standard** harness (conservative); record and display the Provider Adapter harness result alongside it. ARC Prize lists both. Implemented 2026-10-02 (`domain/arc-extract.js`): ARC-AGI-2 = Semi-Private set vs. the human panel; ARC-AGI-3 Standard-harness rows are scored, rows whose id contains `provider-adapter` are carried as `providerAdapter` for display only. Current: ARC-AGI-2 95.0% (retired under the 85% ratchet), ARC-AGI-3 Standard 62.7% → arcGap 62.7 | Vaughan |
| D7 | 2026-10-02 | One-time re-baseline of the composite with refreshed inputs (ARC, Epoch basket, METR), shown on the site as a labeled discontinuity, plus a backfill of July–Oct from dated sources so history shows the real trajectory. Implemented 2026-10-02: `config/rebaselines.json` declarations (single-use, windowed; `domain/rebaseline.js`), `scripts/backfill-history.js` → `config/history-backfill.json` merged into history (`domain/history.js`), site note + trend chart. Backfilled composite: 53.3 on 29 Jul → 57.0 by 22 Sep (ECI +, ARC-AGI-3 Standard 30.2 → 62.7 on 2 Sep); originally published 46.5 is kept as `published` | Vaughan |
| D8 | 2026-10-02 | Replace `hendrycksAgiScore` (no scores published after GPT-5, Oct 2025) with an Epoch Capabilities Index–based indicator. Mapping approved (two-point linear calibration, see `eciCapability` above). Implemented 2026-10-02 | Vaughan |

## Open challenges (ranked by how much they move the needle)

1. `realTimeEngagement` rubric M1–M5: Vaughan sign-off required.
2. `epochBenchmarks` basket B-2026.1 contents.
3. Safety bar: existential-safety grade vs. overall GPA.
4. arcGap retirement threshold (85%).
5. P2 internal split (timeHorizon 70% / autonomyLevel 30%) `[J]`.
| D9 | 2026-10-02 | Tier 1 adapters built. METR horizons now come from Epoch's mirror of METR's published numbers (p50/p80/CI), with METR's GitHub runs as fallback; automated inputs that return nothing are **carried forward** from the previous snapshot with their original `asOf` (never silently dropped — that would renormalize the composite) plus an error line. Local dry run against live data: composite 48.0 → 57.0 (capability 53.0, autonomy 74.6, deployment 35.3). Exceeds the 5-pt escalation gate, so publishing needs the labeled re-baseline (D7) | Claude; published as the declared re-baseline (D7) |
| D10 | 2026-10-26 | Outside review (Many Minds) acted on. (a) Basket ratchet implemented as above: composite 57.2 → 56.1, capability 53.4 → 50.9; history recomputed on the same basis (`config/history-backfill.json` now runs to 2026-10-25; originally published values kept as `published`). (b) The composite now publishes `weightByConfidence` (38.5% of weight on judgment-scored inputs) and a **plausible range** (53.6–59.2 at launch of this change): published intervals for ECI and METR, ±10 points on judgment inputs, combined in quadrature — a sensitivity range, explicitly not a statistical CI (`domain/uncertainty.js`). (c) METR reading above its own 16 h ceiling is labelled provisional. (d) Declined: splitting the re-baseline note into steps; a verified-only view | Vaughan (decisions on 1, 2, 3, 4) |
| D11 | 2026-12-16 | **ECI re-anchored.** Epoch refit the Capabilities Index and moved GPT-4 (Mar 2023) from 125.89 to 121.6 (GPT-5 stayed pinned at 150). The anchor guard refused every reading from 27 Oct on and the previous reading was carried forward (about 51 days, flagged and aged honestly). The calibration now runs through GPT-4 = 121.6 → 27 and GPT-5 = 150 → 57, so each model keeps its Hendrycks et al. score; the alternative of holding 125.89 would have silently re-labelled GPT-4 as ≈24. Effect on the headline: ECI 80.7 (carried, old scale) → 83.5 (GPT-6.3 Astra, 175.08), about +0.25 composite. Guard now reads its anchors from `ECI_CALIBRATION` (single source). Published history is not rewritten: the backfill predates the refit and was built on the old table and old calibration consistently | Claude, at user request |
| D12 | 2026-12-17 | **METR input rebuilt on METR's new numbers.** The TH1.1 page was retired (2026-09-08) and the Epoch mirror froze at 2026-04-07, so the Autonomy input had been a carried-forward April reading. It now reads METR's Nov 2026 capability update (combined TH1.1 + TH2): GPT-6 Astra 2,416 min → 87.9 (was 80.9), labelled provisional; the "How fast" figure is METR's published 3.6-month doubling time with its interval. Composite 58.1 → 59.9, range 56.9–63.5 (METR's interval is wide). Declared as a `method-change` note (new kind of declaration in `config/rebaselines.json`: no escalation needed, same window and single-use rules) so the +1.8 step is explained on the site; earlier days are not recomputed. MCI not adopted (see above). The user asked for the Autonomy input to be rebuilt on METR's new numbers; the design choices (combined-suite horizon, anchors unchanged, withhold-on-failure, MCI not adopted) are Claude's and open to review | Claude, at user request |
| D13 | 2026-12-17 | **Stale inputs refreshed.** (1) Basket rebuilt as B-2026.2 (members, dormancy rule, HLE-Diamond from lastexam.ai; see the epochBenchmarks section): 69.1 → 66.5. (2) `anthropicEconIndex` recomputed from Anthropic's Dec 2026 data (28.1 → 10.7; old values untraceable). (3) `realTimeEngagement` re-scored 30 → 50 on cited evidence. (4) `agenticAutonomyLevel`, `selfLearning`, `friLeapAgi` reviewed and kept, review dates moved. Composite 59.9 → 59.7 (Capability +3.5, Deployment −8.7); published as a declared method change. Earlier days not recomputed. | Claude, authorised by Vaughan (2026-12-17) |
| D14 | 2026-12-17 | **Economic Index automated.** `anthropicEconIndex` is read daily from Anthropic's data (breadth: monthly release page; depth: Hugging Face CSV + BLS weights) instead of re-entered by hand. Same recipe and values as D13 (10.7, composite unchanged), so no re-baseline. The manual entry became the fallback, ordered so the automated reading wins when it exists. Freshness: 75 days from the release date. | Claude, authorised by Vaughan |
