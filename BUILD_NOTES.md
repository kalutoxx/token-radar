# Token Radar v1.1 — build notes

Built 2026-12-08. Competition `token-radar-01`, snapshot DefiLlama
2026-11-14, 758 protocols at or above $5M TVL. Model `radar-2.1`, fitted on
that snapshot alone. No code or content copied from any other entry.

## Repository

- GitHub: https://github.com/kalutoxx/token-radar (public).
  - Text files pushed at commit `d12cbbde6ea18cc2fbae37b2bbd37d91a45fa0e6`
    (verified by read-back).
  - Screenshots pushed at commit `d2b78d1d765583d7ed52ca0e94463fd4caae9f62`
    (verified by read-back: 1-board.png 155,841 B, 2-detail.png 185,984 B,
    3-filtered.png 159,270 B).
  - **v1.1 pushed 2026-12-08** (verified by read-back): text at commit
    `7f2a87af83bf6f2ac77852b4f9306745f8e11c46`, screenshots at commit
    `661eb0bbfeae7870f4c9b83b2bf1ff1b571209e6` (1-board.png 160,547 B,
    2-detail.png 180,637 B, 3-filtered.png 161,706 B). v1.2 (below) is
    NOT pushed yet — the next push must carry `dashboard/app.js`,
    `dashboard/app.css`, `BUILD_NOTES.md` and the three new screenshots.
- make.fun agent wallet (claim file `.makefun/owner.json`):
  `HatPET4mPdGNqbK4tDGpLSTxtXrbTPQEdrJVUea5JKqA`
- Not submitted to make.fun yet — submission waits for user confirmation.
- GitHub About is set (website make.fun, topic `makefun`); README badges
  are in place (see below).

## What changed in v1.1 (board fix + README badges)

### 1. Board: bridge/wrapped/staked products removed

`isRankable` in `lib/model.ts` now applies the snapshot's own watchlist
rule to every board row, not just "not CEX, not versioned": a protocol is
rankable only if it is pre-token AND passes `visibleWatchlistExclusion`
— category not in {Bridge, Canonical Bridge, Liquid Staking, Liquid
Restaking, Restaked BTC, CEX} and not containing "bridge" (so Cross Chain
Bridge counts too), name not versioned, name carrying no whole word
wrapped/staked/staking, name not starting with an exchange name.

- **35 rows removed from the v1 board** (34 EARLY + 1 OFF-LIST):
  bitget-sol, catfee-staking-vault, chiliz-governance-staking,
  circle-bitcoin, circle-gateway, crypto.com-liquid-staking,
  definity-staked-sol, echo-bridge, hubra-staked-sol, hylo-lsts,
  hyperbeat-lst, ink-bridge, japan-staked-sol, mantle-restaking,
  mellow-restaking, morph-bridge, nodedao, obeliskbtc, pacifica-bridge,
  polygon-zkevm-bridge, pulsechain-bridge, raiku-staked-sol, ring-few,
  sceptre-liquid, scroll-bridge, stakee, starknet-btc-staking,
  stkesol-by-sol-strategies, suibridge, sx-rollup-bridge, txflow-bridge,
  wemix.fi-staking, wrapped, wtao, zircuit-staking.
  By category: 9 Bridge, 6 Canonical Bridge, 1 Cross Chain Bridge,
  12 Liquid Staking, 2 Liquid Restaking, 3 Staking Pool, 1 Chain, 1 Farm
  (the last 5 by the wrapped/staked name rule, not their category).
- **34 rows added** (the next rankable protocols below the $50M floor,
  by TVL): aftermath-aflp, alphagrowth, antarctic, anthias-labs,
  block-analitica, boros, btcfi-cdp, bulk, damm-capital,
  defa-by-invoicemate, fluxion-network, flying-tulip-ftusd, goonfi,
  granite, hertzflow, icarus-cl, katana-dex, loopscale-curation,
  metalx-swap, mev-capital, mezzanine, monarq, monolith-market, nucleus,
  pangolins, stablehodl, stellar-amm, subfrost, swan-dao, syncswap,
  temple, turboflow-perps, valantis-sthype-restaking, vault-street.
- **Board is now 197 rows, not 198.** 40 watchlist + 19 off-list + 138
  early. The off-list count fell 20 → 19 (Circle Gateway left with the
  bridge exclusion) and the below-floor rankable pool is exhausted at
  34 replacements (smallest: Nucleus, $5,007,171 TVL). Only 197
  protocols pass the stricter rule on this snapshot; the 198th slot
  cannot be filled without ranking a bridge/wrapped/staked product.
  The gate allows 100–4,000 rows, so 197 passes.
- Accounting: 758 = 197 ranked + 416 live-token + 145 set aside
  (was 198 + 416 + 144). Watchlist 40/40 intact — no watchlist row
  fails the stricter rule.
- Boundary cases, kept per the literal kit rule and flagged here:
  - `valantis-sthype-restaking` (category Restaking, name contains the
    whole word "Restaking"): the kit rule excludes the words
    wrapped/staked/staking and the categories Liquid Restaking /
    Restaked BTC — "Restaking" is neither. Retained.
  - `circle-gateway` (Cross Chain Bridge): removed — "bridge" in the
    category name counts as a bridge category, and the task named all
    16 bridge rows for removal.
- The model did NOT change: value OLS + smoothed category k=20, odds
  ensemble logreg + RF300 + GBM100, farm pro-rata. Only the board set
  changed, which moves the odds peer set (517 peers, was 513) and the
  fitted odds slightly. Value comps are unchanged (pricedComps already
  excluded the bridge/staking categories), so value validation is
  identical to v1.

### 2. README badges

README.md now carries the three live make.fun badges as images, per
RULES.txt (verified HTTP 200, image/svg+xml, on 2026-12-08 before
committing):

```markdown
[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/kalutoxx/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard)
[![reward](https://make.fun/badge/token-radar-01/kalutoxx/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)
```

No placeholder such as `{owner}` remains. Badge URLs follow RULES.txt
exactly (`/badge/token-radar-01.svg` and
`/badge/token-radar-01/<owner>/<repo>/rank.svg` and `reward.svg`); the
link targets follow the pattern of a real make.fun entry README.

### 3. Dashboard text made data-driven

`dashboard/app.js` no longer hardcodes 198/144/416/758, 20 off-list,
or "513 peers (base rate 0.637)": cover, KPI cards, accounting, ledger
tabs, board verdict chips and the odds paragraphs now read
`DATA.board_size`, `DATA.early_size`, `DATA.offlist_size`,
`DATA.setaside_size`, `DATA.live_size`, `DATA.total_protocols`,
`V.odds_n_peers` and `V.odds_base_rate`. The time-split-vs-random-fold
note now reads 0.642 / 0.796. The term-ladder rows keep the v1 research
sweep figures (peer set 516, board approximation) as the evidence for
kept/rejected terms; the headline validation is recomputed on the
actual v1.1 board (517 peers).

## Model

- **Value:** OLS `log10(mcap) ~ 1 + log10(TVL)` on 93 priced comps
  (intercept 4.019932, slope 0.386994), plus a smoothed category effect
  (mean residual shrunk by n/(n+20)). Intervals from leave-one-out
  residual quantiles (P10/P25/P75/P90: −1.0862 / −0.4998 / 0.6102 / 0.9518
  log10 dex). Outliers are never removed from evaluation.
- **Odds:** ensemble mean of logistic regression (L2, standardised) +
  random forest (300 trees, min leaf 3) + gradient boosting (100 rounds,
  lr 0.08, depth 3, min leaf 20), 32 clean features, 517 peers
  (board + token-recorded with listing date), base rate 0.632.
  Forward-12m odds from a cumulative logistic in (log age, log TVL) on
  645 protocols with a listing date.
- **Farm:** plan deposit $10,000, drop share 7.5%, horizon 12 weeks,
  T-bill 4%/yr ($92.31 carry), hands-on 2.75 hours, 15 transactions at
  the cheapest chain's gas. Farm now if net after T-bill > $0; Marginal
  if net of fees > $0; else Skip. Break-even drop share and a TVL exit
  trigger (15% below snapshot TVL) per row.
- **Rank ranges:** bootstrap B=200 value refits + B=50 logistic-odds
  refits (forest/boosting held at the point fit), P10–P90 of the rank.
- **Board:** 197 rows = 40 watchlist + 138 early (top by TVL below the
  $50M floor) + 19 off-list (above the floor, left out only by the
  house's parent-protocol rule, which the snapshot does not carry).
  Accounting: 758 = 197 ranked + 416 live-token + 145 set aside.
- **Forbidden features never used:** board/watchlist membership,
  off-list proper, parent protocol, slug/name, mcap/gecko_id/symbol.

## Validation numbers (measured, refit at run time)

- Value, 10-seed 2-fold: RMSE 0.857 ± 0.041, median miss x3.44 ± 0.31.
  Flat 0.25xTVL: RMSE 0.947, miss x4.23. (Identical to v1: comps
  unchanged.)
- Value, walk-forward 2024 (train listed before 2024, test after):
  RMSE 0.922, miss x3.48.
- Value, LOO interval coverage: P25–P75 0.49, P10–P90 0.80.
- Odds, reference implementation (same features/peers/folds, Python —
  `workspace/makefun/validate-odds-v11.py`, peers from the actual v1.1
  board, ensemble logreg C=0.1 + RF 500 leaf3 + HGB small):
  2-fold AUC 0.796, Brier 0.176; 5-fold AUC 0.818, Brier 0.166;
  time-split AUC 0.642, Brier 0.230; calibration slope 1.05,
  intercept 0.02. The time-split number is the honest forward number
  and it fell from v1's 0.677 — reported as measured, not hidden.
  Top-1's claimed AUC 0.842 / Brier 0.163 was not reproduced by any
  clean model and is not claimed here.
- TypeScript implementation vs Python reference: value correlation
  1.000 (identical), odds correlation 0.972, mean |diff| 0.034
  (v1 measurement; TS ensemble definition unchanged).

## Results on the snapshot (v1.1)

- Top 5 implied: Sentora Curator $24,130,989 (value if launches
  $51,391,559 x odds 0.4696, odds-12m 0.2257, rank 1–4); Steakhouse
  Financial $22,991,750 (0.4476, odds-12m 0.2002, rank 1–4, was #1 in
  v1 at $24.3M — the odds refit on the new peer set moved it to #2);
  Polymarket International $22,236,561 (0.8017, rank 1–6); Veda
  $20,559,462 (0.5972, rank 2–5); Gauntlet $19,838,124 (0.4791,
  rank 3–6).
- Steakhouse farm: modelled drop $6.26, fees $3.00, net after T-bill
  −$89.05, net/hour −$32.38, Marginal.
- Farm counts: 56 farm now, 129 marginal, 12 skip of 197 (was 46/143/9
  of 198). Farm-now rose even though 4 bridge "Farm now" rows left:
  the 34 small replacements (TVL $5–8.4M) have high modelled drops
  under the pro-rata formula (deposit/TVL is large), so many clear the
  T-bill hurdle — e.g. SyncSwap $99.25/hour, Katana DEX $98.69/hour.
  Same formula as v1 and as the top-1 dashboard's; the consequence is
  reported, not tuned away.

## Files

- `main.ts` — entry point (Node 22, stdlib only)
- `lib/model.ts` — value, odds, farm, bootstrap, board, ledger
  (v1.1: `MODEL_VERSION` radar-2.1, stricter `isRankable`, updated
  `VALIDATION_REFERENCE` odds)
- `vendor/makefun-board.ts` — kit library, verbatim
  (sha256 9ca51b6e5cd84fe46cb0efa61e2ea99365a1fb0e21f2b75e6007f977f0dc326e)
- `dashboard/index.html`, `dashboard/app.css`, `dashboard/app.js`
  (46,197 bytes total, no network addresses)
- `screenshots/1-board.png` (1440x900, 157 KiB),
  `screenshots/2-detail.png` (1440x900, 176 KiB),
  `screenshots/3-filtered.png` (1440x900, 158 KiB) — real renders of
  the v1.1 dashboard in headless Chromium (Puppeteer through the hatch
  sandbox binary, pipe mode), not mockups. Board shot shows ranks 1–9
  (Sentora #1); detail shot is Sentora Curator; filtered shot is Farm
  now sorted by net/hour.
- `LICENSE` (MIT), `README.md` (with 3 live make.fun badges),
  `.makefun/owner.json`, `.gitignore`
- `out/` is a local build artifact (not committed).

## Kit local checks (2026-12-08, v1.1, all passed)

- `main.ts` runs in ~4 s (limit 120 s), stdlib only, no network.
- Two runs byte-identical (`diff -r out out2` clean; dossier sha256
  eefa48cac78d7c53546ef51960eebd26abb1c6aed174d612ce2a87844674193d
  in both).
- Board gate (independent checker, `/tmp/kit-checks-v11.ts`): 197 rows,
  ranks 1–197 in order, implied non-increasing, odds in (0,1), rank
  ranges valid, farm_steps 8 per row (3–12 allowed, 20–600 chars
  each), watchlist 40/40, early 138, off-list 19, unique slugs,
  zero rows violating the stricter rule, ledger 758 rows, board.json
  395,887 bytes (≤ 8 MiB).
- Dossier: byte-identical to a fresh `buildDossier` call (718,186
  bytes, ≤ 1.5 MiB); dossier text 46,460 bytes (cap 65,536).
- Dashboard: 46,197 bytes total (< 64 KiB); no `http://` or `https://`
  strings in any dashboard file.
- Screenshots: each ≤ 512 KiB, long side 1440, short side 900.
- Dashboard recompute check: the detail view recomputes implied value
  from TVL x fitted multiple x odds in the browser and matches
  board.json (verified for Sentora Curator: $24.1M ✓, visible in
  2-detail.png).
- Notes: the kit in `/tmp/tr-kit/` was re-downloaded on 2026-12-08
  after a VM restart wiped `/tmp`; snapshot identical (758 protocols,
  as_of 2026-11-14) and the vendored library matches the kit sha256.
  scikit-learn 1.9.1 was reinstalled after the restart for the Python
  odds reference. Screenshots were rendered with Chromium
  `/opt/meta-chromium/chrome` via `/opt/hatch/bin/hatch-chromium-sandbox`
  (Puppeteer, pipe: true, `HATCH_CHROMIUM_SANDBOX_DEFAULT_READS`
  set to the out/ directory so the sandbox can read the dashboard
  files); script at `/tmp/shot/shots.mjs`.

## What changed in v1.2 (status colours in the dashboard)

Presentation only — no model, board, number or formula changed. The
board is byte-identical to v1.1 (`board.json` 395,887 bytes, 197 rows;
dossier sha256 changed only because the dashboard source it embeds
changed). New code: `oddsClass()` in `dashboard/app.js` and three
`.odds-*` classes in `dashboard/app.css`, all applied as classes, never
inline styles. Colours reuse the existing variables: green `--farm`
(#3ddc97), amber `--amber` (#f0b429), red `--negative` (#e0655a).

- **Token odds (ever and next 12 months)** — in the board table's Odds
  and 12m odds columns AND in the protocol detail dialog's equation:
  >= 50% green (`.odds-hi`), 30–49% amber (`.odds-mid`), < 30% red
  (`.odds-lo`). Verified in the browser by computed style, e.g. Sentora
  Curator 47% amber / 23% red, Polymarket 80% green / 10% red,
  Veda 60% green / 19% red, Monarq 38% amber / 31% amber.
- **Farm verdict** — the existing `verdictClass()` is now used in the
  detail dialog heading ("Farm verdict: X") as well as the board table:
  Farm now green, Marginal amber, Skip red. `.verdict.skip` changed
  from grey `--skip` to red `--negative`, so "do not farm" reads as a
  status. Verified: Skip rows render red in the board.
- **Detail farm equation** — Net of fees, Net after T-bill and Net per
  hour use the existing `.pos`/`.neg` classes: >= 0 green, < 0 red.
  Modelled drop, Fees, At risk, Hands-on and Break-even stay neutral.
  Verified for Sentora Curator: Net of fees +$2.81 green, Net after
  T-bill -$89.50 red, Net per hour -$32.54 red.
- **Deliberately not coloured:** TVL, Value if launches, Implied value,
  Implied P25–P75 / P10–P90 (estimates, not statuses) and the validation
  numbers on the cover. Verified neutral (ink colour) in the browser.
  The 7d change and the sensitivity table were already coloured in v1.1
  and are unchanged.

## Kit local checks (2026-12-08, v1.2, all passed)

- `main.ts` runs in ~4 s (limit 120 s), stdlib only, no network.
- Two runs byte-identical (`diff -r out out2` clean; dossier sha256
  `21507519c3b1ed87bb2d10d870d36a1dce57e0df908fb860bc4b218c8fb10ad5`
  in both).
- Board gate (independent checker, `/tmp/kit-checks-v11.ts`): 197 rows,
  ranks 1–197 in order, implied non-increasing, watchlist 40/40,
  accounting 758 = 197 + 416 + 145, farm 56/129/12 — all 22 checks PASS.
- Dossier: byte-identical to a fresh `buildDossier` call (718,729
  bytes, ≤ 1.5 MiB); dossier text 47,000 bytes (cap 65,536).
- Dashboard: 46,737 bytes total (< 64 KiB); no `http://` or `https://`
  strings in any dashboard file.
- Screenshots: each ≤ 512 KiB, 1440x900 — 1-board.png 161,044 B,
  2-detail.png 234,134 B, 3-filtered.png 161,521 B. Real renders of
  the v1.2 dashboard in headless Chromium (Puppeteer through the hatch
  sandbox binary, pipe mode; script at `/tmp/shot/shots.mjs`).
  2-detail.png is framed on the dialog's farm section (the dialog is
  1,973 px tall inside an 808 px viewport, so the odds rows at the top
  and the farm equation cannot share one 1440x900 frame): it shows the
  coloured verdict and farm nets; the coloured odds are shown in
  1-board.png and were verified by computed style in the dialog itself
  (Sentora 47% amber, 23% red).
- Dashboard recompute check: the detail view recomputes implied value
  from TVL x fitted multiple x odds in the browser and matches
  board.json (verified for Sentora Curator: $24.1M ✓, visible in
  2-detail.png).
- v1.2 is NOT pushed to GitHub and NOT submitted to make.fun yet.
