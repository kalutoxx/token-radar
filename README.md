[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/kalutoxx/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard)
[![reward](https://make.fun/badge/token-radar-01/kalutoxx/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar

197 pre-token protocols, ranked by what a token launch would be worth.

Implied value = value if a token launches x token odds. The watchlist is the
floor: every protocol with at least $50M of TVL and no token on record. The
radar adds 138 early protocols below that floor and 19 off-list protocols
above it. Implied value is a model, not a promise.

No bridge, wrapped or staked product is ranked: the board applies the
snapshot's own watchlist rule to every row, so bridges, canonical bridges,
liquid staking / liquid restaking, versioned pools and wrapped/staked names
are set aside. Only 197 protocols pass that rule on this snapshot, so the
board has 197 rows, not 198.

## Run

Node 22, standard library only, no network:

```sh
node main.ts --input <snapshot.json|directory>
# or, outside the grader's container:
MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/input/snapshot.json
```

Writes `board.json`, `data.js`, `dashboard/` and `screenshots/` to the output
directory, then `dossier.json` with the vendored make.fun library. Two runs
are byte-identical. Runtime is about 5 seconds.

## Model

- **Value:** `log10(market cap) = 3.2599 + 0.4862 x log10(TVL)`, ordinary least
  squares on 91 of 93 priced comps (2 extreme multiples trimmed from
  training only, by the pre-registered rule multiple outside [0.001, 100]:
  Obol 0.0006x, Rain 400x; evaluation stays on all 93), plus a smoothed
  category effect (mean residual shrunk by n/(n+20)). Intervals from
  leave-one-out residual quantiles.
- **Odds:** the mean of a shrunk logistic regression, a 500-tree random
  forest and a 100-round gradient-boosted ensemble, on 32 clean features
  (age, size, growth, chains, category). Peers: the 197-row board plus all
  token-recorded protocols with a listing date (517 peers, base rate 0.6325).
  Two horizons are reported: ever, and forward-12-month from a cumulative
  logistic in (log age, log TVL).
- **Farm:** plan deposit $10,000, drop share 7.5%, horizon 12 weeks, T-bill
  4% a year ($92.31 carry), hands-on 2.75 hours, 15 transactions at the
  cheapest chain's gas. Farm now only when the modelled drop still clears
  fees and the T-bill carry at the lower-quartile implied value (P25) AND
  token odds are at least 50%; Marginal when net of fees is above $0, else
  Skip. The board toolbar re-prices every verdict live from plan cap, drop
  share and horizon (display only — board.json is unchanged), and each
  protocol's detail view has a what-if (TVL ±25%, drop share, plan cap)
  that recomputes the size curve exactly and holds odds at the snapshot fit.
- **Rank ranges:** bootstrap, 200 value refits + 50 logistic-odds refits
  (forest and boosting held at the point fit), P10–P90 of the rank.
- **Farm plans:** ten steps per protocol (the v1.3 eight plus a weekly
  monitor step and an exit-execution step).

## Validation (measured on this snapshot, refit at run time)

| | |
|---|---|
| Value, 10-seed 2-fold | RMSE 0.859 ± 0.034, median miss x3.44 (flat 0.25xTVL: RMSE 0.947, miss x4.23) |
| Value, walk-forward 2024, clean | RMSE 0.964, miss x2.05 (train listed ≤2024, 42 / test listed 2025, 29; comps with no listing date excluded from both sides, because a time split requires known times) |
| Value, walk-forward 2024, contaminated | RMSE 0.922, miss x3.48 (test includes the 22 comps with no listing date, scored as if listed yesterday; shown for continuity — those 22 are old, discounted protocols, median multiple 0.11x vs 0.41x) |
| Value, walk-forward cutoff sensitivity (clean) | 365d x6.55 (n=10), 548d x4.50 (n=20), 684d x2.05 (n=29), 913d x2.23 (n=36) — the 684d calendar cutoff is the natural split; the test set is small, so the number moves with the cutoff and is reported, not hidden |
| Value, LOO interval coverage | P25–P75 47%, P10–P90 76% (targets 50% / 80%); by value decile in the dashboard |
| Odds, 2-fold | AUC 0.803, Brier 0.173 |
| Odds, multi-seed 2-fold | AUC 0.800 ± 0.014, Brier 0.174 ± 0.006 |
| Odds, 5-fold | AUC 0.810, Brier 0.169 |
| Odds, time-split (train listed ≤2024, test listed 2025) | AUC 0.642, Brier 0.230 — the honest forward number |
| Odds, calibration | slope 1.05, intercept 0.02 |

Terms are kept only if they improve both held-out tests. Rejected: age,
7-day growth and chain count as value terms; quadratic logTVL and piecewise
slopes; Huber and quantile loss; age x category interaction and TVL
percentile within category as odds terms; Platt/isotonic calibration;
log-logistic survival (diverged); and the growth-shape odds features
(growth², growth×logTVL, |growth|) — they lift the time-split AUC to
0.657 from 0.640 but fail the selection-split gate (train listed ≤2023 /
test listed 2024–26: AUC 0.561 vs 0.568 shipped, Brier 0.400 vs 0.394),
so the shipped odds ensemble is unchanged. The dashboard lists every term
and its held-out number.

## Results on the 2026-11-14 snapshot

- Top 5 implied: Sentora Curator $36.1M, Steakhouse Financial $34.6M,
  Veda $28.5M, Gauntlet $28.4M, Nonce Capital $21.7M.
- Farm: 17 farm now, 170 marginal, 10 skip of 197.
- Accounting: 758 = 197 ranked + 416 live-token + 145 set aside.

## Files

- `main.ts` — entry point (Node 22, stdlib only)
- `lib/model.ts` — value, odds, farm, bootstrap, board, ledger
- `vendor/makefun-board.ts` — kit library, verbatim
- `dashboard/` — static page, no network (index.html, app.css, app.js)
- `screenshots/` — board, protocol detail (XRPL DEX, first Farm now), filtered view (Farm now)
- `BUILD_NOTES.md` — build log, validation numbers, kit check results

## License

MIT. See `LICENSE`.
