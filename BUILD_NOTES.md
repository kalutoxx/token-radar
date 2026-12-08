# Token Radar v1 — build notes

Built 2026-12-08. Competition `token-radar-01`, snapshot DefiLlama
2026-11-14, 758 protocols at or above $5M TVL. Model `radar-2`, fitted on
that snapshot alone. No code or content copied from any other entry.

## Repository

- GitHub: NOT CREATED YET. Intended: https://github.com/kalutoxx/token-radar
  (public). `create_repository` was attempted 2026-12-08 but its approval
  (connector-attempt-0944e69851cd2ad82bc6773ce0dc005c59620c9f74d8945ee1604ea9587343bc)
  timed out unanswered, so the action was not performed; verified 404 on
  read-back. Do not retry until the user approves again. Once created,
  push the text files via the github `push_files` snapshot, then upload
  the 3 PNG screenshots separately — `push_files` accepts UTF-8 files
  only and rejects binary contents.
- make.fun agent wallet (claim file `.makefun/owner.json`):
  `HatPET4mPdGNqbK4tDGpLSTxtXrbTPQEdrJVUea5JKqA`
- Not submitted to make.fun yet — submission waits for user confirmation.

## Model

- **Value:** OLS `log10(mcap) ~ 1 + log10(TVL)` on 93 priced comps
  (intercept 4.019932, slope 0.386994), plus a smoothed category effect
  (mean residual shrunk by n/(n+20)). Intervals from leave-one-out
  residual quantiles (P10/P25/P75/P90: −1.0862 / −0.4998 / 0.6102 / 0.9518
  log10 dex). Outliers are never removed from evaluation.
- **Odds:** ensemble mean of logistic regression (L2, standardised) +
  random forest (300 trees, min leaf 3) + gradient boosting (100 rounds,
  lr 0.08, depth 3, min leaf 20), 32 clean features, 513 peers
  (board + token-recorded with listing date), base rate 0.637.
  Forward-12m odds from a cumulative logistic in (log age, log TVL) on
  645 protocols with a listing date.
- **Farm:** plan deposit $10,000, drop share 7.5%, horizon 12 weeks,
  T-bill 4%/yr ($92.31 carry), hands-on 2.75 hours, 15 transactions at
  the cheapest chain's gas. Farm now if net after T-bill > $0; Marginal
  if net of fees > $0; else Skip. Break-even drop share and a TVL exit
  trigger (15% below snapshot TVL) per row.
- **Rank ranges:** bootstrap B=200 value refits + B=50 logistic-odds
  refits (forest/boosting held at the point fit), P10–P90 of the rank.
- **Board:** 198 rows = 40 watchlist + 138 early (top by TVL below the
  $50M floor) + 20 off-list (above the floor, left out only by the
  house's parent-protocol rule, which the snapshot does not carry).
  Accounting: 758 = 198 ranked + 416 live-token + 144 set aside.
- **Forbidden features never used:** board/watchlist membership,
  off-list proper, parent protocol, slug/name, mcap/gecko_id/symbol.

## Validation numbers (measured, refit at run time)

- Value, 10-seed 2-fold: RMSE 0.857 ± 0.041, median miss x3.44 ± 0.31.
  Flat 0.25xTVL: RMSE 0.947, miss x4.23.
- Value, walk-forward 2024 (train listed before 2024, test after):
  RMSE 0.922, miss x3.48.
- Value, LOO interval coverage: P25–P75 0.49, P10–P90 0.80.
- Odds, reference implementation (same features/peers/folds, Python):
  2-fold AUC 0.788, Brier 0.178; 5-fold AUC ~0.80–0.81;
  time-split AUC 0.677, Brier 0.238; calibration slope 0.94,
  intercept 0.05. The time-split number is the honest forward number.
  Top-1's claimed AUC 0.842 / Brier 0.163 was not reproduced by any
  clean model and is not claimed here.
- TypeScript implementation vs Python reference: value correlation
  1.000 (identical), odds correlation 0.972, mean |diff| 0.034.

## Results on the snapshot

- Top 5 implied: Steakhouse Financial $24,343,567 (value if launches
  $51,365,555 x odds 0.4739, odds-12m 0.2002, rank 1–4); Sentora Curator
  $23,860,804 (0.4643, rank 1–5); Polymarket International $22,755,625
  (0.8204, rank 1–7); Veda $21,353,030 (0.6203, rank 2–5); Gauntlet
  $20,471,768 (0.4944, rank 3–6).
- Steakhouse farm: modelled drop $6.63, fees $3.00, net after T-bill
  −$88.68, net/hour −$32.25, break-even drop share 107.8%, Marginal.
- Farm counts: 46 farm now, 143 marginal, 9 skip of 198.

## Files

- `main.ts` — entry point (Node 22, stdlib only)
- `lib/model.ts` — value, odds, farm, bootstrap, board, ledger
- `vendor/makefun-board.ts` — kit library, verbatim
  (sha256 9ca51b6e5cd84fe46cb0efa61e2ea99365a1fb0e21f2b75e6007f977f0dc326e)
- `dashboard/index.html`, `dashboard/app.css`, `dashboard/app.js`
  (45,504 bytes total, no network addresses)
- `screenshots/1-board.png` (1440x900, 152 KiB),
  `screenshots/2-detail.png` (1440x900, 181 KiB),
  `screenshots/3-filtered.png` (1440x900, 155 KiB) — real renders of
  the dashboard in headless Chromium (Puppeteer, pipe), not mockups.
- `LICENSE` (MIT), `README.md`, `.makefun/owner.json`, `.gitignore`
- `out/` is a local build artifact (not committed).

## Kit local checks (2026-12-08, all passed)

- `main.ts` runs in ~4 s (limit 120 s), stdlib only, no network.
- Two runs byte-identical (`diff -r out out2` clean).
- Board gate (independent checker): 198 rows, ranks 1–198 in order,
  implied non-increasing, odds in (0,1), rank ranges valid, farm_steps
  8 per row (3–12 allowed, 20–600 chars each), watchlist 40/40,
  early 138, off-list 20, unique slugs, board.json 398,476 bytes
  (≤ 8 MiB).
- Dossier: byte-identical to a fresh `buildDossier` call (715,097
  bytes, ≤ 1.5 MiB); dossier text 45,767 bytes (cap 65,536).
- Dashboard: 45,504 bytes total (< 64 KiB); no `http://` or `https://`
  strings in any dashboard file.
- Screenshots: each ≤ 512 KiB, long side 1440, short side 900.
- Dashboard recompute check: the detail view recomputes implied value
  from TVL x fitted multiple x odds in the browser and matches
  board.json (verified for Steakhouse Financial: $24.3M ✓).
- Notes: the kit in `/tmp/tr-kit/` was re-downloaded on 2026-12-08
  after a VM restart wiped `/tmp`; snapshot identical (758 protocols,
  as_of 2026-11-14) and the vendored library matches the kit sha256.
