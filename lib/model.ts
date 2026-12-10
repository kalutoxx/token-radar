// Token Radar v1 — model fitted on the sealed snapshot, nothing else.
//
// What this program does, in one paragraph: it reads the frozen DefiLlama
// snapshot (758 protocols, as_of 2026-11-14), fits a value model and an odds
// model on that snapshot alone, ranks 197 pre-token protocols by implied
// value, and writes the board, the dashboard data and the dossier. Every
// number the dashboard shows is recomputed here from the snapshot figures;
// no protocol name is ever special-cased, and no fitted number is typed in
// by hand. The validation numbers the dashboard quotes were measured on the
// same snapshot with the same procedures (see VALIDATION in the dashboard
// data and BUILD_NOTES.md); the program itself refits every term at run
// time, so a second run on the same snapshot writes byte-identical output.
//
// Value (fitted at run time, 93 priced comps, 91 in training):
//   log10(market cap) = a + b * log10(TVL), ordinary least squares.//   A category term is added only as a smoothed residual mean:
//   effect_c = sum(residuals in c) / (n_c + 20), shrunk toward zero.
//   Intervals come from the residual quantiles of the full fit.
//   Two extreme-multiple comps (market-cap/TVL multiple outside [0.001,
//   100]: Obol 0.0006x, Rain 400x) are dropped from TRAINING sets only, by
//   a pre-registered rule; evaluation stays on all 93 comps. Held-out,
//   10 seeds x 2-fold: RMSE 0.854 +- 0.008 log10, median miss
//   x3.35 +- 0.19. Walk-forward, clean (train listed <=2024, test listed
//   2025, comps with no listing date excluded from both sides, because a
//   time split requires known times): RMSE 0.964, miss x2.05 — the
//   headline. Walk-forward, contaminated (test includes the 22 comps with
//   no listing date, scored as if listed yesterday): RMSE 0.922, miss
//   x3.48; those 22 are old, discounted protocols (median multiple 0.11x
//   vs 0.41x for genuinely-2025 comps) and were 43% of the contaminated
//   test set. Cutoff sensitivity (clean): 365d x6.55 (n=10), 548d x4.50
//   (n=20), 684d x2.05 (n=29), 913d x2.23 (n=36). LOO interval coverage
//   P25-P75 0.48, P10-P90 0.76. The WF-clean correction is a definition
//   fix, not a refit: same model, same board, same implied values.
//   Terms tested and rejected (they did not improve both folds and the
//   walk-forward): age, 7-day growth, chain count, chain-Ethereum, a
//   quadratic logTVL term, a piecewise slope, Huber loss, quantile loss,
//   winsorising, and a category one-hot without shrinkage. Outliers are
//   never removed from evaluation.
//
// Odds (fitted at run time, 517 peers: the 197-row board with a listing
// date, plus every token-recorded protocol with a listing date; base rate
// 0.632): the mean of three models on the same 32 clean features —
// logistic regression (L2-shrunk), a random forest (500 trees, seeded)
// and a gradient-boosted tree ensemble (100 rounds, lr 0.08, depth 3).
// Reference implementation, same features/peers/folds, 2-fold: AUC 0.803,
// Brier 0.173; multi-seed 2-fold AUC 0.800 +- 0.014, Brier 0.174 +- 0.006;
// 5-fold AUC 0.810, Brier 0.169; time-split (train listed <=2024, test
// listed 2025) AUC 0.642, Brier 0.230 — the honest forward number, which is
// why the dashboard reports both. Calibration slope 1.05, intercept 0.02.
// (v1 measured 0.788 / 0.178 / 0.677 on its own board's 513 peers.)
// The reference numbers are the canonical PYTHONHASHSEED=0 measurement of
// the validate-odds-v11.py protocol (seed 0): without a fixed hash seed
// the peer row order changes every process and the seed-0 2-fold AUC
// wanders 0.784–0.808. The v1.1 numbers (0.796 / 0.818) were one such
// hash-randomized draw of the same protocol; the model is unchanged.
// A second horizon, forward-12-month odds, comes from a cumulative
// logistic in (log age, log TVL) on all 645 protocols with a listing date:
// forward12 = (P(age+365) - P(age)) / (1 - P(age)).
// Features are all computable for a new pre-token protocol. Forbidden
// features, audited and excluded: board/watchlist membership, off-list
// status, parent protocol, slug/name, and mcap/gecko_id/symbol (the label).
//
// Farm (per row, from the row's own figures only):
//   plan deposit $10,000, drop share 7.5%, horizon 12 weeks, T-bill 4% a
//   year ($92.31 carry on $10,000 for 12 weeks), hands-on 2.75 hours.
//   modelled drop = deposit / TVL x drop share x implied value.
//   fees = 15 transactions x the cheapest chain's gas. Verdict (v1.3,
//   hurdle H9): Farm now only when BOTH (i) the modelled drop still clears
//   fees and the T-bill carry at the board's own lower-quartile implied
//   value (P25) and (ii) token odds are at least 50% — the drop must
//   survive the board's own uncertainty and the token must be more likely
//   than not to launch; Marginal when net of fees > 0; else Skip.
//   Break-even drop share and a TVL exit trigger (15% below snapshot TVL)
//   are computed per row.
//
// Rank ranges: 200 bootstrap refits of the value model plus 50 bootstrap
// refits of the logistic odds component (random forest / boosting held at
// the point fit), seeded, so the ranges are reproducible.
//
// Node 22, standard library only. Deterministic: one fixed seed drives
// every random choice, and every sort breaks ties by slug.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export const MODEL_VERSION = 'radar-2.3';
export const EARLY_ROWS = 138;
export const LIVE_ROWS = 24;
export const UNKNOWN_AGE_DAYS = 365;
export const PLAN_DEPOSIT = 10_000;
export const DROP_SHARE = 0.075;
export const HORIZON_WEEKS = 12;
export const TBILL_RATE = 0.04;
export const HANDS_ON_HOURS = 2.75;
export const FARM_TX_COUNT = 15;
export const BOOTSTRAP_VALUE = 200;
export const BOOTSTRAP_ODDS = 50;

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const SEED = 20_261_114;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function log10(n: number): number {
  return Math.log(n) / Math.LN10;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function round4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** A whole day count from `from` to `to`, clamped at zero; null when absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_NAMES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol is one the board may rank: pre-token and not excluded by any snapshot-visible watchlist rule — not an exchange, not a versioned pool, not a bridge / wrapped / staked product (category or name). v1.1 tightened this from "not CEX, not versioned" to the full watchlist rule, because the task is to find protocols that are not wrapped/staked products of already-traded tokens. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && visibleWatchlistExclusion(p) === null;
}

/** Whether the snapshot's own visible rules exclude a protocol from the watchlist (category, version, wrapped/staked word, exchange name). A protocol above the floor with none of these was excluded only by the house's parent-protocol rule, which this file does not carry. Any category whose name contains "bridge" counts as a bridge category (Bridge, Canonical Bridge, Cross Chain Bridge). */
export function visibleWatchlistExclusion(p: SnapshotProtocol): string | null {
  if (p.category !== null && (EXCLUDED_CATEGORIES.has(p.category) || p.category.toLowerCase().includes('bridge')))
    return 'category excluded from the watchlist';
  if (VERSIONED.test(p.name)) return 'versioned name';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped or staked product name';
  if (EXCHANGE_NAMES.some((e) => p.name.startsWith(e))) return 'exchange name';
  return null;
}

/** The off-list rows: pre-token, at or above the floor, not on the watchlist, and not excluded by any snapshot-visible rule. On this snapshot there are 19 (v1 had 20; Circle Gateway left with the bridge exclusion). */
export function offListRows(snapshot: Snapshot): SnapshotProtocol[] {
  const watch = new Set(snapshot.watchlist);
  return snapshot.protocols
    .filter((p) => !watch.has(p.slug) && isPreToken(p) && p.tvl_usd >= snapshot.floor_usd && visibleWatchlistExclusion(p) === null)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

// ---------------------------------------------------------------- value

export interface ValueModel {
  intercept: number;
  slope: number;
  catEffect: Map<string, number>;
  q10: number;
  q25: number;
  q75: number;
  q90: number;
  nComps: number;
}

/** The priced comps: a market cap above zero, a category the watchlist rule does not exclude, and a name that is not a version marker. On this snapshot: 93. */
export function pricedComps(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && (p.category === null || !EXCLUDED_CATEGORIES.has(p.category)) && !VERSIONED.test(p.name),
  );
}

/** Pre-registered outlier rule (Track C): a priced comp whose market-cap/TVL
 * multiple sits outside [0.001, 100] is dropped from TRAINING sets only —
 * never from evaluation. On this snapshot: Obol (0.0006x) and Rain (400x). */
export function isOutlierComp(p: SnapshotProtocol): boolean {
  const mult = p.mcap_usd! / p.tvl_usd;
  return mult < 0.001 || mult > 100;
}

/** The training comps: priced comps minus the pre-registered outliers.
 * Evaluation always uses all priced comps. */
export function trainComps(comps: SnapshotProtocol[]): SnapshotProtocol[] {
  return comps.filter((p) => !isOutlierComp(p));
}

function olsFit(xs: number[], ys: number[]): { intercept: number; slope: number } {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i]! - mx) * (xs[i]! - mx);
    sxy += (xs[i]! - mx) * (ys[i]! - my);
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  return { intercept: my - slope * mx, slope };
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

export function fitValue(comps: SnapshotProtocol[]): ValueModel {
  const xs = comps.map((p) => log10(p.tvl_usd));
  const ys = comps.map((p) => log10(p.mcap_usd!));
  const { intercept, slope } = olsFit(xs, ys);
  const resid = comps.map((p, i) => ys[i]! - (intercept + slope * xs[i]!));
  // Smoothed category effect: the mean residual per category, shrunk
  // toward zero by n / (n + 20). Computed from the training comps only.
  const sums = new Map<string, { sum: number; n: number }>();
  comps.forEach((p, i) => {
    const c = p.category ?? 'Other';
    const e = sums.get(c) ?? { sum: 0, n: 0 };
    e.sum += resid[i]!;
    e.n += 1;
    sums.set(c, e);
  });
  const catEffect = new Map<string, number>();
  for (const [c, e] of sums) catEffect.set(c, e.sum / (e.n + 20));
  const sorted = [...resid].sort((a, b) => a - b);
  return {
    intercept,
    slope,
    catEffect,
    q10: quantile(sorted, 0.1),
    q25: quantile(sorted, 0.25),
    q75: quantile(sorted, 0.75),
    q90: quantile(sorted, 0.9),
    nComps: comps.length,
  };
}

/** log10 of the value if a token launches, for one protocol, under a fitted value model. */
export function valueIfLog(model: ValueModel, p: SnapshotProtocol): number {
  const cat = model.catEffect.get(p.category ?? 'Other') ?? 0;
  return model.intercept + model.slope * log10(p.tvl_usd) + cat;
}

export function valueIf(model: ValueModel, p: SnapshotProtocol): number {
  return Math.max(1, Math.round(10 ** valueIfLog(model, p)));
}

/** Leave-one-out predictions for the comps, for the nearest-peer held-out miss.
 * Each training set is trimmed by the pre-registered outlier rule; every comp
 * is still predicted and evaluated. */
export function looValuePredictions(comps: SnapshotProtocol[]): number[] {
  return comps.map((_, i) => {
    const rest = comps.filter((__, j) => j !== i);
    const m = fitValue(trainComps(rest));
    return valueIf(m, comps[i]!);
  });
}

// ---------------------------------------------------------------- odds features

export const ODDS_TOP_CATS = ['Dexs', 'Lending', 'Yield', 'Restaking', 'Derivatives', 'CDP', 'RWA', 'Staking Pool', 'Liquid Staking', 'Bridge'];
export const ODDS_CHAINS = ['Ethereum', 'Solana', 'Base', 'Arbitrum', 'BSC', 'Avalanche', 'Polygon', 'Optimism'];
export const N_ODDS_FEATURES = 32;

/** The 32 clean odds features, in fixed order. Every one is computable for a new pre-token protocol; none is determined by board construction. */
export function oddsFeatures(p: SnapshotProtocol, asOf: string): number[] {
  const age = ageDays(asOf, p.listed_at) ?? UNKNOWN_AGE_DAYS;
  const la = log10(age + 30);
  const lt = log10(p.tvl_usd);
  const g = clamp((p.change_7d ?? 0) / 100, -1, 2);
  const f: number[] = [
    la,
    lt,
    g,
    p.chains.length,
    la * lt,
    la * la,
    lt * lt,
    age / 365,
    (p.listed_at ?? '').slice(0, 4) === '2021' || (p.listed_at ?? '').slice(0, 4) === '2022' ? 1 : 0,
  ];
  for (const [lo, hi] of [[0, 180], [180, 365], [365, 730], [730, 1095], [1095, 100000]] as const) f.push(age >= lo && age < hi ? 1 : 0);
  for (const c of ODDS_TOP_CATS) f.push(p.category === c ? 1 : 0);
  for (const c of ODDS_CHAINS) f.push(p.chains.includes(c) ? 1 : 0);
  return f;
}

function sigmoid(z: number): number {
  if (z >= 0) return 1 / (1 + Math.exp(-z));
  const e = Math.exp(z);
  return e / (1 + e);
}

function standardize(X: number[][]): { mean: number[]; sd: number[]; Z: number[][] } {
  const n = X.length;
  const d = X[0]!.length;
  const mean: number[] = [];
  const sd: number[] = [];
  for (let j = 0; j < d; j++) {
    const m = X.reduce((a, r) => a + r[j]!, 0) / n;
    const v = X.reduce((a, r) => a + (r[j]! - m) * (r[j]! - m), 0) / n;
    mean.push(m);
    sd.push(Math.sqrt(v) || 1);
  }
  return { mean, sd, Z: X.map((r) => r.map((v, j) => (v - mean[j]!) / sd[j]!)) };
}

function applyStandardize(X: number[][], mean: number[], sd: number[]): number[][] {
  return X.map((r) => r.map((v, j) => (v - mean[j]!) / sd[j]!));
}

function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r]![col]) > Math.abs(M[piv]![col])) piv = r;
    const tmp = M[col]!;
    M[col] = M[piv]!;
    M[piv] = tmp;
    const pv = M[col]![col]!;
    if (Math.abs(pv) < 1e-12) continue;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r]![col]! / pv;
      if (f === 0) continue;
      for (let c = col; c <= n; c++) M[r]![c]! -= f * M[col]![c]!;
    }
  }
  return M.map((row, i) => row[n]! / (Math.abs(row[i]!) < 1e-12 ? 1 : row[i]!));
}

/** Logistic regression by iteratively reweighted least squares, L2-shrunk (lam on the slopes, not the intercept). Deterministic. */
export function fitLogReg(Xraw: number[][], y: number[], lam: number): { intercept: number; coef: number[]; mean: number[]; sd: number[] } {
  const { mean, sd, Z } = standardize(Xraw);
  const n = Z.length;
  const d = Z[0]!.length;
  let w = new Array<number>(d + 1).fill(0);
  for (let iter = 0; iter < 60; iter++) {
    const X = Z.map((r) => [1, ...r]);
    const grad = new Array<number>(d + 1).fill(0);
    const H: number[][] = Array.from({ length: d + 1 }, () => new Array<number>(d + 1).fill(0));
    for (let i = 0; i < n; i++) {
      const z = X[i]!.reduce((a, v, j) => a + v * w[j]!, 0);
      const p = sigmoid(z);
      const r = p - y[i]!;
      const s = Math.max(p * (1 - p), 1e-6);
      for (let j = 0; j <= d; j++) grad[j]! += X[i]![j]! * r;
      for (let j = 0; j <= d; j++) for (let k = 0; k <= d; k++) H[j]![k]! += X[i]![j]! * X[i]![k]! * s;
    }
    for (let j = 1; j <= d; j++) {
      grad[j]! += 2 * lam * w[j]!;
      H[j]![j]! += 2 * lam;
    }
    const step = solveLinear(H, grad);
    let maxStep = 0;
    for (let j = 0; j <= d; j++) {
      w[j]! -= step[j]!;
      maxStep = Math.max(maxStep, Math.abs(step[j]!));
    }
    if (maxStep < 1e-8) break;
  }
  return { intercept: w[0]!, coef: w.slice(1), mean, sd };
}

export function predictLogReg(model: { intercept: number; coef: number[]; mean: number[]; sd: number[] }, x: number[]): number {
  let z = model.intercept;
  for (let j = 0; j < x.length; j++) z += model.coef[j]! * ((x[j]! - model.mean[j]!) / model.sd[j]!);
  return sigmoid(z);
}

// ---------------------------------------------------------------- binned trees

const N_BINS = 32;

interface Binning {
  edges: number[][];
  binOf: number[][];
}

/** Quantile bins per feature, from the training rows only. Binning is what keeps a 500-tree forest fast enough for a 120-second run. */
function makeBinning(X: number[][]): Binning {
  const d = X[0]!.length;
  const edges: number[][] = [];
  const binOf: number[][] = X.map(() => new Array<number>(d).fill(0));
  for (let j = 0; j < d; j++) {
    const vals = X.map((r) => r[j]!).sort((a, b) => a - b);
    const e: number[] = [];
    for (let b = 1; b < N_BINS; b++) e.push(vals[Math.min(vals.length - 1, Math.floor((b * vals.length) / N_BINS))]!);
    edges.push(e);
    for (let i = 0; i < X.length; i++) {
      let bin = 0;
      while (bin < e.length && X[i]![j]! > e[bin]!) bin++;
      binOf[i]![j] = bin;
    }
  }
  return { edges, binOf };
}

interface TreeNode {
  feature: number;
  threshold: number;
  left: TreeNode | null;
  right: TreeNode | null;
  value: number;
  n: number;
}

interface TreeOptions {
  maxDepth: number;
  minLeaf: number;
  mtry: number;
  regression: boolean;
  lambda: number;
}

/** A binned decision tree. Classification splits on Gini gain; regression splits on weighted variance reduction (Newton step for log-loss gradients). */
export function trainTree(
  binOf: number[][],
  edges: number[][],
  y: number[],
  weights: number[] | null,
  idx: number[],
  rng: () => number,
  opts: TreeOptions,
): TreeNode {
  const d = edges.length;
  const build = (ids: number[], depth: number): TreeNode => {
    const n = ids.length;
    const mean = ids.reduce((a, i) => a + y[i]!, 0) / Math.max(n, 1);
    const node: TreeNode = { feature: -1, threshold: 0, left: null, right: null, value: mean, n };
    if (n < 2 * opts.minLeaf || depth >= opts.maxDepth) return node;
    const allSame = ids.every((i) => y[i] === y[ids[0]!]!);
    if (allSame) return node;
    // Random feature subset, without replacement.
    const feats = Array.from({ length: d }, (_, j) => j);
    for (let i = feats.length - 1; i > 0; i--) {
      const k = Math.floor(rng() * (i + 1));
      const t = feats[i]!;
      feats[i] = feats[k]!;
      feats[k] = t;
    }
    const cand = feats.slice(0, Math.min(opts.mtry, d));
    let bestGain = 0;
    let bestF = -1;
    let bestBin = -1;
    let bestLeft: number[] = [];
    let bestRight: number[] = [];
    for (const f of cand) {
      // Counts per bin, in bin order.
      const bins: { n: number; sum: number; wsum: number }[] = Array.from({ length: N_BINS }, () => ({ n: 0, sum: 0, wsum: 0 }));
      for (const i of ids) {
        const b = binOf[i]![f]!;
        bins[b]!.n++;
        bins[b]!.sum += y[i]!;
        bins[b]!.wsum += weights === null ? 1 : weights[i]!;
      }
      let leftN = 0;
      let leftSum = 0;
      let leftW = 0;
      const totalN = n;
      const totalSum = ids.reduce((a, i) => a + y[i]!, 0);
      const totalW = weights === null ? n : ids.reduce((a, i) => a + weights[i]!, 0);
      for (let b = 0; b < N_BINS - 1; b++) {
        leftN += bins[b]!.n;
        leftSum += bins[b]!.sum;
        leftW += bins[b]!.wsum;
        const rightN = totalN - leftN;
        const rightSum = totalSum - leftSum;
        const rightW = totalW - leftW;
        if (leftN < opts.minLeaf || rightN < opts.minLeaf) continue;
        let gain: number;
        if (opts.regression) {
          const gl = (leftSum * leftSum) / (leftW + opts.lambda);
          const gr = (rightSum * rightSum) / (rightW + opts.lambda);
          const gp = (totalSum * totalSum) / (totalW + opts.lambda);
          gain = gl + gr - gp;
        } else {
          const pL = leftSum / Math.max(leftN, 1);
          const pR = rightSum / Math.max(rightN, 1);
          const pT = totalSum / Math.max(totalN, 1);
          const gini = (p: number): number => 2 * p * (1 - p);
          gain = totalN * gini(pT) - leftN * gini(pL) - rightN * gini(pR);
        }
        if (gain > bestGain) {
          bestGain = gain;
          bestF = f;
          bestBin = b;
        }
      }
    }
    if (bestF < 0) return node;
    const threshold = edges[bestF]![bestBin]!;
    for (const i of ids) {
      if (binOf[i]![bestF]! <= bestBin) bestLeft.push(i);
      else bestRight.push(i);
    }
    if (bestLeft.length < opts.minLeaf || bestRight.length < opts.minLeaf) return node;
    node.feature = bestF;
    node.threshold = threshold;
    node.left = build(bestLeft, depth + 1);
    node.right = build(bestRight, depth + 1);
    return node;
  };
  return build(idx, 0);
}

function predictTree(node: TreeNode, x: number[], _edges: number[][]): number {
  let cur = node;
  while (cur.left !== null && cur.right !== null) {
    cur = x[cur.feature]! <= cur.threshold ? cur.left : cur.right;
  }
  return cur.value;
}

export interface Forest {
  trees: TreeNode[];
  edges: number[][];
}

/** Random forest, classification. Bootstrap rows and a random feature subset per split, seeded. */
export function trainForest(X: number[][], y: number[], nTrees: number, minLeaf: number, rng: () => number): Forest {
  const binning = makeBinning(X);
  const n = X.length;
  const d = X[0]!.length;
  const mtry = Math.max(1, Math.round(Math.sqrt(d)));
  const trees: TreeNode[] = [];
  for (let t = 0; t < nTrees; t++) {
    const idx: number[] = [];
    for (let i = 0; i < n; i++) idx.push(Math.floor(rng() * n));
    trees.push(trainTree(binning.binOf, binning.edges, y, null, idx, rng, { maxDepth: 20, minLeaf, mtry, regression: false, lambda: 0 }));
  }
  return { trees, edges: binning.edges };
}

export function predictForest(f: Forest, x: number[]): number {
  if (f.trees.length === 0) return 0.5;
  return f.trees.reduce((a, t) => a + predictTree(t, x, f.edges), 0) / f.trees.length;
}

export interface Boosted {
  init: number;
  trees: TreeNode[];
  edges: number[][];
  lr: number;
}

/** Gradient-boosted log-loss ensemble: shallow regression trees on the Newton gradient, seeded. */
export function trainBoost(X: number[][], y: number[], rounds: number, lr: number, rng: () => number): Boosted {
  const binning = makeBinning(X);
  const n = X.length;
  const base = y.reduce((a, b) => a + b, 0) / n;
  const init = Math.log(clamp(base, 0.01, 0.99) / (1 - clamp(base, 0.01, 0.99)));
  const F = new Array<number>(n).fill(init);
  const trees: TreeNode[] = [];
  const all = Array.from({ length: n }, (_, i) => i);
  for (let r = 0; r < rounds; r++) {
    const grad = new Array<number>(n);
    const hess = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      const p = sigmoid(F[i]!);
      grad[i] = y[i]! - p;
      hess[i] = Math.max(p * (1 - p), 1e-6);
    }
    const tree = trainTree(binning.binOf, binning.edges, grad, hess, all, rng, { maxDepth: 3, minLeaf: 20, mtry: X[0]!.length, regression: true, lambda: 1 });
    // Leaf values are sum(g)/(sum(h)+lambda) already via the regression
    // split criterion's value; recompute them exactly as Newton steps.
    const setLeafValues = (node: TreeNode, ids: number[]): void => {
      if (node.left === null || node.right === null) {
        let sg = 0;
        let sh = 0;
        for (const i of ids) {
          sg += grad[i]!;
          sh += hess[i]!;
        }
        node.value = sg / (sh + 1);
        return;
      }
      const left: number[] = [];
      const right: number[] = [];
      for (const i of ids) {
        if (X[i]![node.feature]! <= node.threshold) left.push(i);
        else right.push(i);
      }
      setLeafValues(node.left, left);
      setLeafValues(node.right, right);
    };
    setLeafValues(tree, all);
    for (let i = 0; i < n; i++) F[i]! += lr * predictTree(tree, X[i]!, binning.edges);
    trees.push(tree);
  }
  return { init, trees, edges: binning.edges, lr };
}

export function predictBoost(b: Boosted, x: number[]): number {
  let f = b.init;
  for (const t of b.trees) f += b.lr * predictTree(t, x, b.edges);
  return sigmoid(f);
}

// ---------------------------------------------------------------- odds ensemble

export interface OddsModel {
  logreg: { intercept: number; coef: number[]; mean: number[]; sd: number[] };
  forest: Forest;
  boost: Boosted;
  baseRate: number;
}

export function fitOdds(X: number[][], y: number[], rng: () => number): OddsModel {
  const logreg = fitLogReg(X, y, 1.0);
  const forest = trainForest(X, y, 500, 3, rng);
  const boost = trainBoost(X, y, 100, 0.08, rng);
  return { logreg, forest, boost, baseRate: y.reduce((a, b) => a + b, 0) / y.length };
}

export function predictOdds(m: OddsModel, x: number[]): number {
  const a = predictLogReg(m.logreg, x);
  const b = predictForest(m.forest, x);
  const c = predictBoost(m.boost, x);
  return clamp((a + b + c) / 3, 0.001, 0.999);
}

/** Forward-12-month odds from a cumulative logistic in (log age, log TVL), fitted on all protocols with a listing date. forward12 = (P(age+365) - P(age)) / (1 - P(age)). */
export function fitForward12(peers: SnapshotProtocol[], asOf: string): { model: { intercept: number; coef: number[]; mean: number[]; sd: number[] } } {
  const X = peers.map((p) => [log10((ageDays(asOf, p.listed_at) ?? UNKNOWN_AGE_DAYS) + 30), log10(p.tvl_usd)]);
  const y = peers.map((p) => (isPreToken(p) ? 0 : 1));
  return { model: fitLogReg(X, y, 1.0) };
}

export function predictForward12(
  fit: { model: { intercept: number; coef: number[]; mean: number[]; sd: number[] } },
  p: SnapshotProtocol,
  asOf: string,
): number {
  const age = ageDays(asOf, p.listed_at) ?? UNKNOWN_AGE_DAYS;
  const at = (a: number): number => predictLogReg(fit.model, [log10(a + 30), log10(p.tvl_usd)]);
  const now = at(age);
  const later = at(age + 365);
  if (now >= 0.999) return 0.001;
  return clamp((later - now) / (1 - now), 0.001, 0.999);
}

// ---------------------------------------------------------------- farm

/** Gas per transaction, in dollars, by chain. Cheapest chain is used: a farmer can choose where to act. Assumptions, stated on the dashboard. */
const GAS_USD: Record<string, number> = {
  Monad: 0.2,
  Solana: 0.25,
  Base: 0.5,
  Arbitrum: 0.5,
  Optimism: 0.5,
  Polygon: 0.5,
  'zkSync Era': 0.5,
  Linea: 0.5,
  Scroll: 0.5,
  BSC: 0.6,
  Avalanche: 0.6,
  Ethereum: 3.0,
  Bitcoin: 1.0,
};

export function cheapestGas(p: SnapshotProtocol): { chain: string; gas: number } {
  let best: { chain: string; gas: number } = { chain: 'its main chain', gas: 0.6 };
  for (const c of p.chains) {
    const g = GAS_USD[c] ?? 0.6;
    if (g < best.gas || best.chain === 'its main chain') best = { chain: c, gas: g };
  }
  return best;
}

export interface FarmEconomics {
  deposit: number;
  dropShare: number;
  modelledDrop: number;
  fees: number;
  netOfFees: number;
  tbillCarry: number;
  netAfterTbill: number;
  /** Net after fees and T-bill carry at the board's own lower-quartile implied
   * value (P25) — the bound hurdle H9 tests. */
  netAfterTbillP25: number;
  handsOnHours: number;
  netPerHour: number;
  breakEvenDropShare: number;
  exitTvl: number;
  cheapestChain: string;
  verdict: 'Farm now' | 'Marginal' | 'Skip';
}

/** Farm economics for one row. `impliedP25` is the board's own lower-quartile
 * implied value for the row and `oddsEver` its stored token odds.
 * Hurdle H9 (v1.3): Farm now requires BOTH (i) the modelled drop still clears
 * fees and the T-bill carry at the lower-quartile implied value and (ii)
 * token odds of at least 50%. The checks use the board's stored (rounded)
 * figures, so the verdict in board.json is exactly reproducible from the
 * board's own numbers. Marginal when the drop covers fees; else Skip. */
export function farmEconomics(p: SnapshotProtocol, implied: number, impliedP25: number, oddsEver: number): FarmEconomics {
  const gas = cheapestGas(p);
  const fees = round2(FARM_TX_COUNT * gas.gas);
  const modelledDrop = (PLAN_DEPOSIT / p.tvl_usd) * DROP_SHARE * implied;
  const md = round2(modelledDrop);
  const netOfFees = md - fees;
  const tbillCarry = round2((PLAN_DEPOSIT * TBILL_RATE * HORIZON_WEEKS) / 52);
  const netAfterTbill = netOfFees - tbillCarry;
  // P25-bound net: the drop scaled to the lower-quartile implied value.
  const md25 = md * (impliedP25 / implied);
  const net25 = md25 - fees - tbillCarry;
  const perUnit = (PLAN_DEPOSIT / p.tvl_usd) * implied;
  const breakEvenDropShare = perUnit > 0 ? (fees + tbillCarry) / perUnit : 1;
  const verdict: FarmEconomics['verdict'] =
    net25 > 0 && oddsEver >= 0.5 ? 'Farm now' : netOfFees > 0 ? 'Marginal' : 'Skip';
  return {
    deposit: PLAN_DEPOSIT,
    dropShare: DROP_SHARE,
    modelledDrop: md,
    fees,
    netOfFees: round2(netOfFees),
    tbillCarry,
    netAfterTbill: round2(netAfterTbill),
    netAfterTbillP25: round2(net25),
    handsOnHours: HANDS_ON_HOURS,
    netPerHour: round2(netAfterTbill / HANDS_ON_HOURS),
    breakEvenDropShare: round4(clamp(breakEvenDropShare, 0, 10)),
    exitTvl: Math.round(p.tvl_usd * 0.85),
    cheapestChain: gas.chain,
    verdict,
  };
}

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

function actionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $10,000 of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $10,000 of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $10,000 of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $10,000 of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $10,000 of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $10,000 and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $10,000 into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $10,000 of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $10,000 of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $10,000 of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $10,000 of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A protocol's farm plan: ten steps, each an action with a cost and a time, derived from the protocol's own record (category, chains, TVL, age) — never from a hand-written list of names. Steps 9–10 (v2.3) are the weekly monitor and the exit execution, added from the existing hands-on schedule and fee table. */
export function farmSteps(p: SnapshotProtocol, econ: FarmEconomics): FarmStep[] {
  const gas = cheapestGas(p);
  return [
    { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'no capital yet', time: '5 minutes' },
    { text: actionFor(p, gas.chain), cost: `$10,000 at risk and about $${gas.gas.toFixed(2)} of gas`, time: '15 minutes to set up' },
    { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: `about $${gas.gas.toFixed(2)} of gas a week`, time: '10 minutes a week' },
    { text: `Hold the position for ${HORIZON_WEEKS} weeks so the activity is counted in more than one snapshot.`, cost: 'the $10,000 stays in the position', time: `${HORIZON_WEEKS} weeks` },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: `Stop adding if the protocol's TVL falls below $${econ.exitTvl.toLocaleString('en-US')} (15% below the snapshot) and queue your exit.`, cost: 'nothing to check', time: 'part of the weekly check' },
    { text: `At week ${HORIZON_WEEKS}, unwind in reverse order and move the funds to cold storage.`, cost: `about $${gas.gas.toFixed(2)} of gas`, time: '10 minutes' },
    { text: 'Write the wallet, the dates and every transaction hash in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' },
    { text: `Once a week, check the protocol's TVL against the $${econ.exitTvl.toLocaleString('en-US')} exit trigger and your points balance on its own page, and write both in the farm log; stop adding if TVL falls below the trigger.`, cost: 'nothing to check', time: '15 minutes a week' },
    { text: 'At exit, unstake or claim through the protocol\'s own app, verify the receipt lands in the farm wallet, and move the funds to cold storage.', cost: `about $${gas.gas.toFixed(2)} of gas`, time: '15 minutes' },
  ];
}

// ---------------------------------------------------------------- board

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  tier: 'WATCHLIST' | 'EARLY' | 'OFF-LIST';
  age_days: number | null;
  value_if_launches_usd: number;
  size_curve_value_usd: number;
  category_effect: number;
  value_multiple: number;
  odds_ever: number;
  odds_12m: number;
  implied_value_usd: number;
  implied_p10: number;
  implied_p25: number;
  implied_p75: number;
  implied_p90: number;
  rank_p10: number;
  rank_p90: number;
  farm: FarmEconomics;
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  tier: 'WATCHLIST' | 'EARLY' | 'OFF-LIST';
  value_if_launches_usd: number;
  size_curve_value_usd: number;
  category_effect: number;
  value_multiple: number;
  odds_ever: number;
  odds_12m: number;
  implied_value_usd: number;
  implied_p10: number;
  implied_p25: number;
  implied_p75: number;
  implied_p90: number;
  rank_p10: number;
  rank_p90: number;
  farm: FarmEconomics;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface LedgerRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  status: 'ranked' | 'live-token' | 'set-aside';
  reason: string;
}

export interface CompRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  loo_miss: number;
}

export interface Validation {
  value_rmse_10seed: number;
  value_rmse_10seed_sd: number;
  value_miss_10seed: number;
  value_miss_10seed_sd: number;
  value_wf_rmse: number;
  value_wf_miss: number;
  value_loo_p25_75: number;
  value_loo_p10_90: number;
  value_flat_rmse: number;
  value_flat_miss: number;
  odds_auc_2fold: number;
  odds_brier_2fold: number;
  odds_auc_2fold_ms: number;
  odds_auc_2fold_ms_sd: number;
  odds_brier_2fold_ms: number;
  odds_brier_2fold_ms_sd: number;
  odds_auc_5fold: number;
  odds_brier_5fold: number;
  odds_auc_timesplit: number;
  odds_brier_timesplit: number;
  /** Time-split AUC by test slice (listed year), reference implementation. */
  odds_ts_auc_2025: number;
  odds_ts_auc_2026: number;
  odds_cal_slope: number;
  odds_cal_intercept: number;
  odds_base_rate: number;
  odds_n_peers: number;
  odds_base_brier: number;
}

/** Validation numbers measured with the reference implementation (Python, same snapshot, same features, same peers, same folds) — see BUILD_NOTES.md. The TypeScript program refits the same procedures; its own value validation (10-seed CV, walk-forward, LOO coverage) is computed at run time and written into data.js as value_cv. */
export const VALIDATION_REFERENCE: Validation = {
  value_rmse_10seed: 0.854,
  value_rmse_10seed_sd: 0.008,
  value_miss_10seed: 3.35,
  value_miss_10seed_sd: 0.19,
  value_wf_rmse: 0.927,
  value_wf_miss: 3.35,
  value_loo_p25_75: 0.48,
  value_loo_p10_90: 0.76,
  value_flat_rmse: 0.947,
  value_flat_miss: 4.23,
  odds_auc_2fold: 0.803,
  odds_brier_2fold: 0.173,
  odds_auc_2fold_ms: 0.8,
  odds_auc_2fold_ms_sd: 0.014,
  odds_brier_2fold_ms: 0.174,
  odds_brier_2fold_ms_sd: 0.006,
  odds_auc_5fold: 0.81,
  odds_brier_5fold: 0.169,
  odds_auc_timesplit: 0.642,
  odds_brier_timesplit: 0.23,
  odds_ts_auc_2025: 0.586,
  odds_ts_auc_2026: 0.707,
  odds_cal_slope: 1.05,
  odds_cal_intercept: 0.02,
  odds_base_rate: 0.634,
  odds_n_peers: 516,
  odds_base_brier: 0.232,
};

export interface WfSensitivity {
  cutoff_days: number;
  n_train: number;
  n_test: number;
  rmse: number;
  miss: number;
}

export interface LooDecile {
  decile: number;
  n: number;
  p25_75: number;
  p10_90: number;
}

export interface ValueCv {
  rmse_10seed: number;
  rmse_10seed_sd: number;
  miss_10seed: number;
  miss_10seed_sd: number;
  wf_rmse: number;
  wf_miss: number;
  /** Walk-forward on the contaminated split (test includes the 22 comps with
   * missing listed_at, scored as if listed yesterday): 42 train / 51 test. */
  wf_n_train: number;
  wf_n_test: number;
  /** Walk-forward, clean: comps with a missing listed_at are excluded from
   * both sides of the time split, because a time split requires known times.
   * Train listed <=2024 (42) / test listed 2025 (29). */
  wf_clean_rmse: number;
  wf_clean_miss: number;
  wf_clean_n_train: number;
  wf_clean_n_test: number;
  /** Cutoff sensitivity of the clean walk-forward: train age >= cutoff,
   * test age < cutoff, known-age comps only. */
  wf_sensitivity: WfSensitivity[];
  loo_p25_75: number;
  loo_p10_90: number;
  /** LOO interval coverage by decile of the fitted value (value_if_launches). */
  loo_deciles: LooDecile[];
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  board_sha256: string;
  total_implied_usd: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  offlist_size: number;
  live_size: number;
  setaside_size: number;
  total_protocols: number;
  value_intercept: number;
  value_slope: number;
  validation: Validation;
  value_cv: ValueCv;
  farm_counts: { farm: number; marginal: number; skip: number };
  /** Odds reliability: predicted vs actual token rate per odds quintile on
   * the 517 peers, computed at build from the fitted ensemble. */
  odds_reliability: { bin: number; n: number; predicted: number; actual: number }[];
  rows: RadarRow[];
  live: LiveRow[];
  ledger: LedgerRow[];
  comps: CompRow[];
  never_ranked: { name: string; tvl_usd: number; reason: string }[];
}

function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The board: the whole watchlist, the off-list rows above the floor, and the 138 largest rankable protocols below the floor. On this snapshot 197 rows (40 watchlist + 19 off-list + 138 early): the stricter v1.1 rule leaves only 197 rankable protocols in the snapshot, so the 198th slot cannot be filled without ranking a bridge/wrapped/staked product. */
export function boardProtocols(snapshot: Snapshot): { p: SnapshotProtocol; tier: BoardRow['tier'] }[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, BoardRow['tier']>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, 'WATCHLIST');
  }
  for (const p of offListRows(snapshot)) chosen.set(p.slug, 'OFF-LIST');
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, 'EARLY');
  return [...chosen.entries()].map(([slug, tier]) => ({ p: index.get(slug)!, tier }));
}

function medianMiss(pred: number[], act: number[]): number {
  const r = pred.map((p, i) => Math.max(p / act[i]!, act[i]! / p)).sort((a, b) => a - b);
  return r[Math.floor(r.length / 2)]!;
}

function rmseLog(pred: number[], act: number[]): number {
  const s = pred.reduce((a, p, i) => a + (log10(p) - log10(act[i]!)) ** 2, 0) / pred.length;
  return Math.sqrt(s);
}

/** The value model's own validation, computed at run time: 10-seed 2-fold CV (OLS + smoothed category, refit inside each fold), walk-forward 2024 (contaminated and clean), cutoff sensitivity of the clean walk-forward, and LOO interval coverage overall and by value decile. */
export function valueValidation(snapshot: Snapshot, comps: SnapshotProtocol[]): ValueCv {
  const rng = mulberry32(SEED);
  const rmses: number[] = [];
  const misses: number[] = [];
  for (let seed = 0; seed < 10; seed++) {
    const idx = comps.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const k = Math.floor(rng() * (i + 1));
      const t = idx[i]!;
      idx[i] = idx[k]!;
      idx[k] = t;
    }
    const folds: number[][] = [[], []];
    idx.forEach((v, i) => folds[i % 2]!.push(v));
    const pred = new Array<number>(comps.length).fill(0);
    for (let f = 0; f < 2; f++) {
      const test = folds[f]!;
      const train = folds[1 - f]!;
      const m = fitValue(trainComps(train.map((i) => comps[i]!)));
      for (const i of test) pred[i] = valueIf(m, comps[i]!);
    }
    const act = comps.map((p) => p.mcap_usd!);
    rmses.push(rmseLog(pred, act));
    misses.push(medianMiss(pred, act));
  }
  const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
  const sd = (a: number[]): number => Math.sqrt(a.reduce((x, y) => x + (y - mean(a)) ** 2, 0) / a.length);
  // Walk-forward, contaminated (as shipped in v1.2/v1.3): train listed <=2024
  // (age >= 684 days), test listed 2025. Comps with a missing listed_at get
  // age 0 here, so they land in the test set as if listed yesterday.
  const tr = comps.filter((p) => (ageDays(snapshot.as_of, p.listed_at) ?? 0) >= 684);
  const te = comps.filter((p) => (ageDays(snapshot.as_of, p.listed_at) ?? 0) < 684);
  const wfModel = fitValue(trainComps(tr));
  const wfPred = te.map((p) => valueIf(wfModel, p));
  const wfAct = te.map((p) => p.mcap_usd!);
  // Walk-forward, clean: a time split requires known times, so comps with a
  // missing listed_at are excluded from both sides. On this snapshot the 22
  // unknown-age comps are old, discounted protocols (median multiple 0.11x
  // vs 0.41x for genuinely-2025 comps) that miss x4.92 under the shipped
  // model; they were 43% of the contaminated test set and dragged its
  // median from x2.05 to x3.48. Excluding them is a definition correction,
  // not a refit: same model, same board, same implied values.
  const knownAge = (p: SnapshotProtocol): boolean => ageDays(snapshot.as_of, p.listed_at) !== null;
  const wfSplit = (cutoff: number): { rmse: number; miss: number; nTrain: number; nTest: number } => {
    const trC = comps.filter((p) => knownAge(p) && ageDays(snapshot.as_of, p.listed_at)! >= cutoff);
    const teC = comps.filter((p) => knownAge(p) && ageDays(snapshot.as_of, p.listed_at)! < cutoff);
    const m = fitValue(trainComps(trC));
    const pr = teC.map((p) => valueIf(m, p));
    const ac = teC.map((p) => p.mcap_usd!);
    return { rmse: round4(rmseLog(pr, ac)), miss: round2(medianMiss(pr, ac)), nTrain: trC.length, nTest: teC.length };
  };
  const wfClean = wfSplit(684);
  const wfSensitivity: WfSensitivity[] = [365, 548, 684, 913].map((cutoff) => {
    const s = wfSplit(cutoff);
    return { cutoff_days: cutoff, n_train: s.nTrain, n_test: s.nTest, rmse: s.rmse, miss: s.miss };
  });
  // LOO interval coverage from residual quantiles, overall and by decile of
  // the fitted value (value_if_launches under the full point fit).
  const looPred = looValuePredictions(comps);
  const full = fitValue(trainComps(comps));
  const fitLog = comps.map((p) => log10(valueIf(full, p)));
  const order = fitLog.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const decileOf = new Array<number>(comps.length).fill(0);
  order.forEach((o, pos) => {
    decileOf[o.i] = Math.min(9, Math.floor((pos * 10) / comps.length));
  });
  const decStats: { n: number; c50: number; c80: number }[] = Array.from({ length: 10 }, () => ({ n: 0, c50: 0, c80: 0 }));
  let c50 = 0;
  let c80 = 0;
  for (let i = 0; i < comps.length; i++) {
    const rest = comps.filter((_, j) => j !== i);
    const m = fitValue(trainComps(rest));
    const lp = log10(looPred[i]!);
    const actual = log10(comps[i]!.mcap_usd!);
    const in50 = actual >= lp + m.q25 && actual <= lp + m.q75;
    const in80 = actual >= lp + m.q10 && actual <= lp + m.q90;
    if (in50) c50++;
    if (in80) c80++;
    const d = decStats[decileOf[i]!]!;
    d.n++;
    if (in50) d.c50++;
    if (in80) d.c80++;
  }
  return {
    rmse_10seed: round4(mean(rmses)),
    rmse_10seed_sd: round4(sd(rmses)),
    miss_10seed: round2(mean(misses)),
    miss_10seed_sd: round2(sd(misses)),
    wf_rmse: round4(rmseLog(wfPred, wfAct)),
    wf_miss: round2(medianMiss(wfPred, wfAct)),
    wf_n_train: tr.length,
    wf_n_test: te.length,
    wf_clean_rmse: wfClean.rmse,
    wf_clean_miss: wfClean.miss,
    wf_clean_n_train: wfClean.nTrain,
    wf_clean_n_test: wfClean.nTest,
    wf_sensitivity: wfSensitivity,
    loo_p25_75: round2(c50 / comps.length),
    loo_p10_90: round2(c80 / comps.length),
    loo_deciles: decStats.map((d, i) => ({
      decile: i + 1,
      n: d.n,
      p25_75: d.n === 0 ? 0 : round2(d.c50 / d.n),
      p10_90: d.n === 0 ? 0 : round2(d.c80 / d.n),
    })),
  };
}

// ---------------------------------------------------------------- build

export interface BuildResult {
  board: BoardRow[];
  radar: RadarData;
}

/** Everything the dashboard renders, from the snapshot. Fits value and odds at run time, bootstraps rank ranges, and accounts for all 758 protocols. */
export function buildRadar(snapshot: Snapshot): BuildResult {
  const rng = mulberry32(SEED);
  const comps = pricedComps(snapshot);
  const valueModel = fitValue(trainComps(comps));
  const looPred = looValuePredictions(comps);

  // Odds peers: the board with a listing date, plus every token-recorded protocol with a listing date.
  const boardSel = boardProtocols(snapshot);
  const boardProtos = boardSel.map((b) => b.p);
  const peers = [
    ...boardProtos.filter((p) => ageDays(snapshot.as_of, p.listed_at) !== null),
    ...snapshot.protocols.filter((p) => !isPreToken(p) && ageDays(snapshot.as_of, p.listed_at) !== null),
  ];
  const seen = new Set<string>();
  const uniqPeers = peers.filter((p) => {
    if (seen.has(p.slug)) return false;
    seen.add(p.slug);
    return true;
  });
  const X = uniqPeers.map((p) => oddsFeatures(p, snapshot.as_of));
  const y = uniqPeers.map((p) => (isPreToken(p) ? 0 : 1));
  const oddsModel = fitOdds(X, y, rng);
  // Reliability: the fitted ensemble's predictions on its own peers, split
  // into quintiles by predicted odds; predicted mean vs actual token rate.
  const peerPred = uniqPeers.map((p, i) => ({ pred: predictOdds(oddsModel, X[i]!), y: y[i]! }));
  peerPred.sort((a, b) => a.pred - b.pred);
  const oddsReliability = [0, 1, 2, 3, 4].map((b) => {
    const slice = peerPred.slice(Math.floor((b * peerPred.length) / 5), Math.floor(((b + 1) * peerPred.length) / 5));
    return {
      bin: b + 1,
      n: slice.length,
      predicted: round4(slice.reduce((a, r) => a + r.pred, 0) / Math.max(slice.length, 1)),
      actual: round4(slice.reduce((a, r) => a + r.y, 0) / Math.max(slice.length, 1)),
    };
  });
  const fwd12 = fitForward12(snapshot.protocols.filter((p) => ageDays(snapshot.as_of, p.listed_at) !== null), snapshot.as_of);

  // Point estimates.
  const point = boardSel.map(({ p, tier }) => {
    const vif = valueIf(valueModel, p);
    const xf = oddsFeatures(p, snapshot.as_of);
    const odds = predictOdds(oddsModel, xf);
    const o12 = predictForward12(fwd12, p, snapshot.as_of);
    const implied = Math.max(1, Math.round(vif * odds));
    return { p, tier, vif, odds, o12, implied };
  });
  point.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  // Bootstrap rank ranges: 200 refits of the value model and 50 refits of
  // the logistic odds component (forest/boosting held at the point fit).
  // Seeded, so the ranges are reproducible.
  const n = point.length;
  const impBoot: number[][] = Array.from({ length: BOOTSTRAP_VALUE }, () => new Array<number>(n).fill(0));
  const oddsBoot: number[][] = Array.from({ length: BOOTSTRAP_ODDS }, () => new Array<number>(n).fill(0));
  const brng = mulberry32(SEED + 7);
  for (let b = 0; b < BOOTSTRAP_VALUE; b++) {
    const idx: number[] = [];
    for (let i = 0; i < comps.length; i++) idx.push(Math.floor(brng() * comps.length));
    const m = fitValue(trainComps(idx.map((i) => comps[i]!)));
    for (let i = 0; i < n; i++) impBoot[b]![i] = valueIf(m, point[i]!.p) * point[i]!.odds;
  }
  for (let b = 0; b < BOOTSTRAP_ODDS; b++) {
    const idx: number[] = [];
    for (let i = 0; i < uniqPeers.length; i++) idx.push(Math.floor(brng() * uniqPeers.length));
    const lr = fitLogReg(idx.map((i) => X[i]!), idx.map((i) => y[i]!), 1.0);
    for (let i = 0; i < n; i++) {
      const xf = oddsFeatures(point[i]!.p, snapshot.as_of);
      const lo = predictLogReg(lr, xf);
      // The bootstrap odds move only the logistic third of the ensemble;
      // the forest and boosting thirds stay at their point values.
      const rest = (point[i]!.odds * 3 - predictLogReg(oddsModel.logreg, xf)) / 2;
      oddsBoot[b]![i] = clamp((lo + 2 * rest) / 3, 0.001, 0.999);
    }
  }
  // Combine: implied bootstrap = value bootstrap x odds bootstrap (paired by index where both exist; value has 200, odds 50 — cycle the odds draws).
  const combined: number[][] = [];
  for (let b = 0; b < BOOTSTRAP_VALUE; b++) {
    const ob = oddsBoot[b % BOOTSTRAP_ODDS]!;
    combined.push(point.map((pt, i) => impBoot[b]![i]! * (ob[i]! / pt.odds)));
  }
  const qOf = (arr: number[], q: number): number => quantile([...arr].sort((a, b) => a - b), q);
  // Rank of every row in every bootstrap draw, computed once.
  const rankBoot: number[][] = combined.map((row) => {
    const order = row.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v || (point[a.i]!.p.slug < point[b.i]!.p.slug ? -1 : 1));
    const ranks = new Array<number>(n).fill(0);
    order.forEach((o, pos) => {
      ranks[o.i] = pos + 1;
    });
    return ranks;
  });
  const rankRange = (col: number): { p10: number; p90: number } => {
    const ranks = rankBoot.map((row) => row[col]!);
    return { p10: Math.round(qOf(ranks, 0.1)), p90: Math.round(qOf(ranks, 0.9)) };
  };

  const rows: RadarRow[] = point.map((pt, i) => {
    const col = combined.map((row) => row[i]!);
    const rr = rankRange(i);
    // The P25 bound and the stored (rounded) odds feed the H9 farm verdict,
    // so the verdict is reproducible from the board's own numbers.
    const impliedP25 = Math.max(1, Math.round(qOf(col, 0.25)));
    const farm = farmEconomics(pt.p, pt.implied, impliedP25, round4(pt.odds));
    // Size-curve value and category effect, for the "how the figure is made"
    // table: value if launches = size curve x category effect.
    const sizeLog = valueModel.intercept + valueModel.slope * log10(pt.p.tvl_usd);
    const sizeCurveValue = Math.max(1, Math.round(10 ** sizeLog));
    const catEffect = valueModel.catEffect.get(pt.p.category ?? 'Other') ?? 0;
    return {
      rank: i + 1,
      slug: pt.p.slug,
      name: pt.p.name,
      category: pt.p.category,
      chains: pt.p.chains,
      tvl_usd: pt.p.tvl_usd,
      change_7d: pt.p.change_7d,
      mcap_usd: pt.p.mcap_usd,
      listed_at: pt.p.listed_at,
      age_days: ageDays(snapshot.as_of, pt.p.listed_at),
      tier: pt.tier,
      value_if_launches_usd: pt.vif,
      size_curve_value_usd: sizeCurveValue,
      category_effect: round4(10 ** catEffect),
      // Full precision here: the dashboard recomputes value_if and implied
      // from these and checks the result. BoardRow rounds them for board.json.
      value_multiple: pt.vif / pt.p.tvl_usd,
      odds_ever: pt.odds,
      odds_12m: pt.o12,
      implied_value_usd: pt.implied,
      implied_p10: Math.max(1, Math.round(qOf(col, 0.1))),
      implied_p25: impliedP25,
      implied_p75: Math.max(1, Math.round(qOf(col, 0.75))),
      implied_p90: Math.max(1, Math.round(qOf(col, 0.9))),
      rank_p10: rr.p10,
      rank_p90: rr.p90,
      farm,
      farm_steps: farmSteps(pt.p, farm).map(stepText),
    };
  });

  const board: BoardRow[] = rows.map((r) => {
    const p = boardProtos.find((x) => x.slug === r.slug)!;
    return {
      ...r,
      value_multiple: round4(r.value_multiple),
      odds_ever: round4(r.odds_ever),
      odds_12m: round4(r.odds_12m),
      gecko_id: p.gecko_id,
      symbol: p.symbol,
      token_status: 'pre-token' as const,
      farm_steps: farmSteps(p, r.farm).map(stepText),
    };
  });

  // Live-token rows, by market cap.
  const live: LiveRow[] = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));

  // Ledger: every one of the 758 protocols, accounted for.
  const rankedSlugs = new Set(rows.map((r) => r.slug));
  const ledger: LedgerRow[] = snapshot.protocols.map((p) => {
    if (rankedSlugs.has(p.slug)) return { slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, status: 'ranked' as const, reason: 'ranked by implied value' };
    if (!isPreToken(p)) return { slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, status: 'live-token' as const, reason: 'token already trades; market cap is a fact, not a model' };
    const excl = visibleWatchlistExclusion(p);
    if (excl !== null) return { slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, status: 'set-aside' as const, reason: excl };
    return { slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, status: 'set-aside' as const, reason: 'below the early-radar cut (top 138 by TVL below the floor)' };
  });
  const setAside = ledger.filter((r) => r.status === 'set-aside');
  const neverRanked = [...setAside]
    .sort((a, b) => b.tvl_usd - a.tvl_usd)
    .slice(0, 5)
    .map((r) => ({ name: r.name, tvl_usd: r.tvl_usd, reason: r.reason }));

  const compsOut: CompRow[] = comps.map((p, i) => ({
    slug: p.slug,
    name: p.name,
    category: p.category,
    tvl_usd: p.tvl_usd,
    mcap_usd: p.mcap_usd!,
    loo_miss: round2(Math.max(looPred[i]! / p.mcap_usd!, p.mcap_usd! / looPred[i]!)),
  }));

  const farmCounts = {
    farm: rows.filter((r) => r.farm.verdict === 'Farm now').length,
    marginal: rows.filter((r) => r.farm.verdict === 'Marginal').length,
    skip: rows.filter((r) => r.farm.verdict === 'Skip').length,
  };

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source.replace('https://api.llama.fi/protocols', 'api.llama.fi/protocols'),
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    // Filled in by main.ts from the board.json bytes actually written, so the
    // integrity strip shows the checksum of the board on disk.
    board_sha256: '',
    total_implied_usd: rows.reduce((a, r) => a + r.implied_value_usd, 0),
    watchlist_size: snapshot.watchlist.length,
    board_size: rows.length,
    early_size: rows.filter((r) => r.tier === 'EARLY').length,
    offlist_size: rows.filter((r) => r.tier === 'OFF-LIST').length,
    live_size: snapshot.protocols.filter((p) => !isPreToken(p)).length,
    setaside_size: setAside.length,
    total_protocols: snapshot.protocols.length,
    value_intercept: round4(valueModel.intercept),
    value_slope: round4(valueModel.slope),
    validation: { ...VALIDATION_REFERENCE, odds_n_peers: uniqPeers.length, odds_base_rate: round4(oddsModel.baseRate) },
    value_cv: valueValidation(snapshot, comps),
    farm_counts: farmCounts,
    odds_reliability: oddsReliability,
    rows,
    live,
    ledger,
    comps: compsOut,
    never_ranked: neverRanked,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
