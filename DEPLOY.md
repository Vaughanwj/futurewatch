# Deployment — futurewatch.ai (FutureWatch Meter)

Same pattern as Frokkle (see recdash-v2/DEPLOY.md): static Vite/React frontend \+ a one-shot pipeline that writes static JSON. GitHub Actions runs the pipeline daily, builds the frontend, and pushes both to the `data` branch; the VM pulls on a cron and nginx serves everything.

Use startssh.ps1 for access to the VM where [futurewatch.ai](http://futurewatch.ai) is pointed. 

## What's deployed

1. **Frontend** — `frontend/dist/` static build. Fetches `/data/futurewatch.json` and `/data/capabilities.json` same-origin at runtime.  
2. **Pipeline** — `backend/src/index.js`, daily 17:00 UTC (~noon US Central) via `.github/workflows/daily-fetch.yml`. Fetches METR + RSS; reads `futurewatch-manual.json`; writes `backend/data/futurewatch.json` \+ `history.json`.
3. **Four Capabilities Watch pipeline** — `backend/src/capabilities-index.js` (`npm run capabilities`), same workflow run, same cadence. Separate output file (`backend/data/capabilities.json`) and separate frontend panel — never merged into the composite above. See `research/capabilities-methodology.md`.

No API keys required — every automated source is public and unauthenticated.

## nginx

server {

    listen 80;

    server\_name futurewatch.ai www.futurewatch.ai;

    root /var/www/futurewatch/dist;

    index index.html;

    location / {

        try\_files $uri $uri/ /index.html;

    }

    location /data/futurewatch.json {

        alias /var/www/futurewatch/data/futurewatch.json;

        add\_header Cache-Control "public, max-age=3600";

        add\_header Access-Control-Allow-Origin "\*";

    }

    location /data/history.json {

        alias /var/www/futurewatch/data/history.json;

        add\_header Cache-Control "public, max-age=3600";

        add\_header Access-Control-Allow-Origin "\*";

    }

    location /data/capabilities.json {

        alias /var/www/futurewatch/data/capabilities.json;

        add\_header Cache-Control "public, max-age=3600";

        add\_header Access-Control-Allow-Origin "\*";

    }

}

Then `nginx -t && systemctl reload nginx`, and certbot for TLS as usual.

## VM pull cron (Option A, same as Frokkle)

\# /etc/cron.d/futurewatch-data — pipeline runs daily 17:00 UTC

30 17 \* \* \* futurewatch cd /opt/futurewatch && git fetch origin data && \\

  rm -rf dist && git checkout origin/data \-- futurewatch.json history.json capabilities.json dist && \\

  cp futurewatch.json history.json capabilities.json /var/www/futurewatch/data/ && \\

  rsync \-a \--checksum \--delete dist/ /var/www/futurewatch/dist/

(`rm -rf dist` before the checkout is required — `dist/` isn't tracked on `main`, so `git checkout <ref> -- dist` only ever adds/updates files and never prunes ones from a prior pull that the latest snapshot no longer has, e.g. an old content-hashed JS bundle.)

(The data branch holds `futurewatch.json`, `history.json`, and the built `dist/` at its root — the workflow puts them there.)

## First deploy checklist

### GitHub (Spock / Vaughan)

- [ ] Push this repo to github.com/Vaughanwj/futurewatch (`main`)  
- [ ] Settings → Actions → General → Workflow permissions → "Read and write"  
- [ ] Trigger `daily-fetch.yml` manually (workflow\_dispatch) — verify: tests pass, both pipelines run with live METR data, `data` branch appears with futurewatch.json \+ capabilities.json \+ dist/  
- [ ] Inspect futurewatch.json from the data branch — sanity-check composite (\~46 expected) and that `errors` is empty or explainable  
- [ ] Inspect capabilities.json from the data branch — sanity-check the four cards and that `sourceHealth` shows the pending sources as `pending: true`, not `ok: false`

### VM (over ssh)

- [ ] `git clone` the repo to `/opt/futurewatch`  
- [ ] `mkdir -p /var/www/futurewatch/data /var/www/futurewatch/dist`  
- [ ] Seed once: pull the data branch and copy futurewatch.json \+ dist/ per the cron lines above  
- [ ] Install the nginx server block; `nginx -t`; reload  
- [ ] Add the cron file  
- [ ] Confirm `http://futurewatch.ai/data/futurewatch.json` returns JSON  
- [ ] Confirm `http://futurewatch.ai/` renders the meter  
- [ ] certbot for TLS

### Escalation behavior

The pipeline exits code 2 if the composite moves \>5 pts between runs (methodology §7). The Actions job then fails **before committing**, so a wild reading is never auto-published. Review the run log, and if the move is real (e.g., a manual-file update you made deliberately), re-run the workflow — the second run compares against the same previous snapshot and will flag again; if so, temporarily accept by deleting `futurewatch.json` from the data branch checkout the pipeline reads, or update the manual file in smaller steps. Log the event in `research/anchor-tables.md` decision log.

**Declared method changes (added 2026-12-17, decision D12).** An entry with `"kind": "method-change"` in the same file declares a deliberate change of method that moves the headline by *less* than the gate — it needs no escalation but is bound the same way (window, single use) and is labelled on the site as "method change". A small step caused by a change of method should never go unexplained just because it was small.

**Declared re-baselines (added 2026-10-02, decision D7).** A deliberate large move is not worked around; it is *declared* in `backend/config/rebaselines.json` in a reviewed commit before the run that produces it. The pipeline accepts it exactly once — only if the run is escalated, falls inside the declaration's window (`date` to `date + windowDays`), and its id isn't already recorded in the previous snapshot. The accepted entry is stored in `futurewatch.json` (`rebaselines`) and the site shows it under the headline for 90 days. An undeclared jump still fails the job. The 2026-10 input refresh (48.0 → 57.0) is declared as `2026-10-input-refresh`.

**History backfill.** `node scripts/backfill-history.js --from 2026-07-29 --before 2026-10-02` rebuilds the composite for each past day from results dated on or before that day (Epoch rows by model release, ARC by model release date, METR by release) under the current methodology, with hand-scored inputs held at current values. It writes `backend/config/history-backfill.json` (committed, so the rewrite is reviewable). Each daily run merges that file into `history.json`: reconstructed points are marked `backfilled: true`, and the value originally published is kept as `published`. Points on or after `--before` are never touched. Re-running the pipeline the same day replaces that day's point rather than appending a duplicate.

**Fixed 2026-07-29:** this check silently never fired before that date — the workflow never restored the previous published `futurewatch.json`/`history.json` into the checkout before running the pipeline, so `previous` was always `null`, `history.json` never accumulated past one point, and the >5pt escalation comparison had nothing to compare against. The "Restore previously published data" step now fetches them from the `data` branch first. Same restore now backs `capabilities.json`'s observation dedup (below).

### Input freshness (added 2026-10-02)

"Sources healthy" on the site only means HTTP fetches succeeded. It said 100% for months while 8 of the 9 scored inputs — hand-entered values — sat unchanged and the composite read 46.5 on every one of 64 consecutive days. Freshness is now tracked separately:

- Every manual entry in `futurewatch-manual.json` has a `reviewBy` ISO date, set from that entry's own documented cadence. Automated feeds (`metrTimeHorizon`) derive theirs from the age of the newest data point (120 days; for METR, the report date).
- Status (`backend/src/domain/freshness.js`): **fresh** = within `reviewBy`; **due** = 1–30 days past; **stale** = more than 30 days past. Each indicator in `futurewatch.json` carries `freshness`, plus a top-level `freshness` roll-up.
- The site shows an "as of … · stale" marker per input, a warning line under the headline number, and an "N/9 scored inputs within their review date" line in the Source Health panel.
- The Daily Fetch workflow's **Report stale inputs** step keeps one GitHub issue (label `stale-inputs`) open and edited in place while anything is overdue, and closes it when nothing is. The step is non-blocking and needs the workflow's `issues: write` permission (declared at the top of `daily-fetch.yml`).
- **Clearing an item** means re-checking the source named in the entry's `_instructions`, updating the value and `asOf`, and only then moving `reviewBy` forward. Moving `reviewBy` without re-checking defeats the point.

### What the headline publishes alongside the number (added 2026-10-26)

`futurewatch.json` → `composite.weightByConfidence` (share of the composite resting on verified / provisional / judgment inputs) and `composite.range` (plausible low–high). The site shows both under the headline. The range is a sensitivity range, not a statistical confidence interval — see `backend/src/domain/uncertainty.js` for the exact rule (published ECI and METR intervals, ±10 points on judgment-scored inputs, combined in quadrature). Changing `JUDGMENT_HALF_WIDTH` there changes the displayed range.

### Automated inputs (Tier 1, added 2026-10-02)

| Indicator | Source | Adapter |
| :---- | :---- | :---- |
| `eciCapability` | Epoch Capabilities Index, top model (replaces the manual Hendrycks score) | `adapters/epoch-adapter.js` |
| `epochBenchmarks` | Frontier basket B-2026.2 (D13): GPQA Diamond, SWE-bench Verified, FrontierMath T1–3 v2, HLE-Diamond, SciCode, CursorBench, GDP.pdf. Epoch's archive except HLE-Diamond, which is read from the benchmark authors' page (lastexam.ai/blog/hle-diamond). A member drops out at ≥ 90% (retired) or after 120 days with no new model (dormant) | `adapters/epoch-adapter.js`, `adapters/hle-diamond-source.js` |
| `anthropicEconIndex` | Anthropic Economic Index (D14): breadth from the newest monthly data-release page on anthropic.com, depth from the newest `labor_market_impacts` release on Hugging Face (Anthropic/EconomicIndex) weighted by BLS employment. If it cannot read both it falls back to the manual entry and the run reports `econ-index:` errors | `adapters/econ-index-adapter.js` |
| `arcGap` | arcprize.org `evaluations.json` + `leaderboard/v3.json` (ARC-AGI-3 on the Standard harness, D6) | `adapters/arc-adapter.js` |
| `metrTimeHorizon` | METR's quarterly capability update (metr.org, newest "capability-update" post linked from /research/; combined TH1.1 + TH2). The old sources (Epoch mirror, METR GitHub) supply only pre-GPT-4o chart points | `adapters/metr-report-source.js`, `adapters/metr-adapter.js` |
| Capability cards | PostTrainBench, Vending-Bench 2, OSWorld, Terminal-Bench from the same Epoch archive | `adapters/capabilities/epoch-capabilities-adapter.js` |

Epoch's archive (`epoch.ai/data/benchmark_data.zip`, ~2 MB, CC-BY 4.0, no key) is downloaded once per process by `adapters/epoch-source.js`. Safeguards worth knowing when a run reports an error: the ECI is **refused** if Epoch moves the GPT-5 = 150 / GPT-4 = 121.6 anchors (the 0–100 mapping depends on them; the values live in `ECI_CALIBRATION` in `anchors.js`, and the guard reads them from there). Epoch refit the index in Nov–Dec 2026 and moved GPT-4 from 125.89 to 121.6 — that is what the guard caught, and the calibration was re-anchored on 2026-12-16 (D11); the basket is refused if any member is missing or has collapsed to few rows; ARC is refused unless both ARC-AGI-2 and ARC-AGI-3 resolve; a dataset whose newest model is over 120 days old is treated as a dead feed. In every refusal case the **previous reading is carried forward** (original `asOf`, flagged `carriedForward`, error line in `errors`) so the composite is never renormalized by a one-day outage — and the freshness model ages it honestly if the outage lasts. No API keys are involved.

**A flat benchmark usually means its report moved, not that progress stopped.** SWE-bench Verified went quiet when labs stopped reporting it (Feb 2026) and Humanity's Last Exam when its authors moved to HLE-Diamond (Sep 2026) — neither raised an error, the basket just stopped rising. The dormancy rule (120 days without a new model) now drops such a member and the page says "stopped updating"; when you see one, look for where the benchmark's authors publish now before assuming it is saturated. If lastexam.ai changes its chart the basket is withheld with a `hle-diamond:` error and the previous reading is carried forward.

Automated inputs clear themselves when upstream publishes newer data — but upstream can lag. METR retired its TH1.1 page on 2026-09-08 (models saturated it) and now publishes a capability-update report roughly quarterly (first: 2026-11-20); `metrTimeHorizon` is dated by that report and goes stale 120 days after it. The adapter finds the newest report itself (about 1.3 MB a day from a static, CC-BY site), so a new report needs no action. If METR changes its page layout the run logs a `metr:` error and the last reading is carried forward — then the fix is in `adapters/metr-report-source.js` / `domain/metr-report.js`. The reading is withheld, not rebuilt from the frozen old suites, whenever the report cannot be read.

## Maintenance cadence

Authoritative dates live in each entry's `reviewBy` (above); this table is the human summary.

| When | What |
| :---- | :---- |
| Quarterly (all last done 2026-12-17; next 2027-03) | `realTimeEngagement` scoring session (rubric D2, Vaughan signs off); `agenticAutonomyLevel`; `selfLearning` (CL-Bench); `friLeapAgi` review (forecastingresearch.substack.com, publishes ~monthly). Each manual entry keeps its evidence in `scoringLog` / `reviewLog` |
| Semiannual | FLI AI Safety Index (summer/winter releases). Read the scorecard TABLE for grades, not the prose — see decision D5 |
| Annual (\~April) | Stanford AI Index economy chapter |
| Daily (automatic) | `eciCapability`, `epochBenchmarks`, `arcGap`, `metrTimeHorizon`, `anthropicEconIndex` and the Epoch-fed capability cards — nothing to do unless the run reports an error |
| As evidence appears | Review qualitative AI-improvement / goal-autonomy evidence (research/capabilities-review-workflow.md) and promote to `backend/data/capabilities-manual.json` |

All manual entries carry `_instructions` inside `backend/data/futurewatch-manual.json` or `backend/data/capabilities-manual.json`.  
