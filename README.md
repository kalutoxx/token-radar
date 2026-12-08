# Token Radar

198 pre-token protocols, ranked by what a token launch would be worth.

Implied value = value if a token launches x token odds. The watchlist is the
floor: every protocol with at least $50M of TVL and no token on record. The
radar adds 138 early protocols below that floor and 20 off-list protocols
above it. Implied value is a model, not a promise.

## Run

Node 22, standard library only, no network:

```sh
node main.ts --input <snapshot.json|directory>
# or, outside the grader's container:
MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/input/snapshot.json
```

Writes `board.json`, `data.js`, `dashboard/` and `screenshots/` to the output
directory, then `dossier.json` with the vendored make.fun library. Two runs
are byte-identical. Runtime is about 4 seconds.

## Model

- **Value:** `log10(market cap) = 4.0199 + 0.387 x log10(TVL)`, ordinary least
  squares on 93 priced comps, plus a smoothed category effect (mean residual
  shrunk by n/(n+20)). Intervals from leave-one-out residual quantiles.
- **Odds:** the mean of a shrunk logistic regression, a 300-tree random
  forest and a 100-round gradient-boosted ensemble, on 32 clean features
  (age, size, growth, chains, category). Peers: the 198-row board plus all
  token-recorded protocols with a listing date (513 peers, base rate 0.637).
  Two horizons are reported: ever, and forward-12-month from a cumulative
  logistic in (log age, log TVL).
- **Farm:** plan deposit $10,000, drop share 7.5%, horizon 12 weeks, T-bill
  4% a year ($92.31 carry), hands-on 2.75 hours, 15 transactions at the
  cheapest chain's gas. Farm now when net after T-bill is above $0,
  Marginal when net of fees is above $0, else Skip.
- **Rank ranges:** bootstrap, 200 value refits + 50 logistic-odds refits
  (forest and boosting held at the point fit), P10–P90 of the rank.

## Validation (measured on this snapshot, refit at run time)

| | |
|---|---|
| Value, 10-seed 2-fold | RMSE 0.857 ± 0.041, median miss x3.44 (flat 0.25xTVL: RMSE 0.947, miss x4.23) |
| Value, walk-forward 2024 | RMSE 0.922, miss x3.48 |
| Value, LOO interval coverage | P25–P75 49%, P10–P90 80% (targets 50% / 80%) |
| Odds, 2-fold | AUC 0.788, Brier 0.178 |
| Odds, 5-fold | AUC ~0.80–0.81 |
| Odds, time-split (train before 2024) | AUC 0.677, Brier 0.238 — the honest forward number |
| Odds, calibration | slope 0.94, intercept 0.05 |

Terms are kept only if they improve both held-out tests. Rejected: age,
7-day growth and chain count as value terms; quadratic logTVL and piecewise
slopes; Huber and quantile loss; age x category interaction and TVL
percentile within category as odds terms; Platt/isotonic calibration;
log-logistic survival (diverged). The dashboard lists every term and its
held-out number.

## Results on the 2026-11-14 snapshot

- Top 5 implied: Steakhouse Financial $24.3M, Sentora Curator $23.9M,
  Polymarket International $22.8M, Veda $21.4M, Gauntlet $20.5M.
- Farm: 46 farm now, 143 marginal, 9 skip of 198.
- Accounting: 758 = 198 ranked + 416 live-token + 144 set aside.

## Files

- `main.ts` — entry point (Node 22, stdlib only)
- `lib/model.ts` — value, odds, farm, bootstrap, board, ledger
- `vendor/makefun-board.ts` — kit library, verbatim
- `dashboard/` — static page, no network (index.html, app.css, app.js; 45,504 bytes total)
- `screenshots/` — board, protocol detail (Steakhouse Financial), filtered view (Farm now, sorted by net/hour)
- `BUILD_NOTES.md` — build log, validation numbers, kit check results

## License

MIT. See `LICENSE`.
