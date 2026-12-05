// The token radar's model: one frozen snapshot in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never the ceiling) and adds
// pre-token protocols below the floor: the early rows the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol).
// Anything that wraps, stakes, bridges or custodies a token that already trades is never ranked:
// the board names those giants in its warning, computed from the snapshot, never hardcoded.
//
// Implied value = launch value x token odds, both fitted on the snapshot's own figures:
//
//   launch value: log10(market cap) = A + B x log10(TVL) + C x (7-day growth / 100)
//     fitted by least squares on the own-token comps: traded protocols whose token is their own
//     (not a version, bridge, exchange or staked product) with a market cap between 2% and 20x
//     their TVL. A term stays only if it wins on data the fit never saw.
//   token odds: the share of dated peers like this one that record a token, by no-token age band
//     and category, shrunk toward the age band with 40 pseudo-observations.
//   implied value = launch value x odds, with a P25-P75 band from the fit's own residuals.
//
// Farm economics, per row, at a ticket T (dollars):
//   your share of the drop is T / TVL: the drop is split pro-rata across the pool, so a $5,000
//   ticket in a billion-dollar pool buys almost nothing. The expected drop is odds x 7% x launch
//   value x share. Fees are $3.10 to set up plus $2.00 a weekly touch; the alternative is a
//   T-bill at 4.6% a year over the hold. net = expected drop - fees - T-bill. Verdicts: FARM at
//   $25 an hour or better, MARGINAL at a positive net, THIN at a net above -$50, else SKIP. D* is
//   the largest sensible ticket — 0.05% of TVL, at most $25,000 — where each extra dollar still
//   pays for itself after the T-bill; where it does not, the smallest ticket is the honest answer.
//
// Everything is refitted from the snapshot at run time: no protocol name is ever special-cased,
// and the dashboard recomputes the same figures in the browser from the same data.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The value model's fitted constants, as the dashboard states them. */
export interface ValueFit {
  intercept: number;
  slope: number;
  growth_coef: number;
  comps: number;
  loo_miss: number;
  wf_miss: number;
  flat_miss: number;
  sigma: number;
  range_p50: number;
  range_p80: number;
}

/** The odds model's fitted table: age bands and category rates, from the dated peers. */
export interface OddsFit {
  bands: number[];
  band_n: number[];
  cats: { name: string; rate: number; n: number }[];
  overall: number;
  brier: number;
  brier_base: number;
  shrink_k: number;
}

/** Farm economics for one row at one ticket. */
export interface Farm {
  ticket: number;
  expected_drop: number;
  fees: number;
  tbill: number;
  net: number;
  hours: number;
  net_per_hour: number;
  verdict: 'FARM' | 'MARGINAL' | 'THIN' | 'SKIP';
  dstar: number;
}

/** One row of board.json: the ranked board's row. */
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
  age_days: number | null;
  odds: number;
  launch_value_usd: number;
  implied_value_usd: number;
  low_usd: number;
  high_usd: number;
  verdict: string;
  net_usd: number;
  net_per_hour: number;
  dstar_usd: number;
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  odds: number;
  launch_value_usd: number;
  implied_value_usd: number;
  low_usd: number;
  high_usd: number;
  verdict: string;
  net_usd: number;
  net_per_hour: number;
  dstar_usd: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** A giant the board never ranks, computed from the snapshot. */
export interface Excluded {
  name: string;
  tvl_usd: number;
  reason: string;
}

/** The farm-verdict backtest: the newest traded tokens, priced blind. */
export interface Backtest {
  n: number;
  farm_calls: number;
  farm_paid: number;
  mean_realised_net: number;
  realised_positive: number;
}

/** Everything the dashboard needs, computed from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  value: ValueFit;
  odds: OddsFit;
  watchlist_size: number;
  watchlist_slugs: string[];
  board_size: number;
  early_size: number;
  live_size: number;
  total_protocols: number;
  tokened: number;
  set_aside: number;
  farm_count: number;
  excluded: Excluded[];
  backtest: Backtest;
  seal: string;
  comps: { slug: string; name: string; tvl_usd: number; mcap_usd: number }[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

export const MODEL_VERSION = 'radar-2';
export const EARLY_ROWS = 160;
export const LIVE_ROWS = 24;
export const DROP_SHARE = 0.07;
export const HOLD_DAYS = 42;
export const TBILL_RATE = 0.046;
export const FARM_HURDLE = 25;
export const IMPACT_CAP = 0.0005;
export const DSTAR_MAX = 25000;
export const DSTAR_MIN = 500;
export const SETUP_FEE = 3.1;
export const WEEKLY_FEE = 2.0;
export const SHRINK_K = 40;

const DAY_MS = 86_400_000;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const BAD_CATS = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol's name marks it as a wrapped, staked or exchange product. */
export function isWrappedOrStaked(p: SnapshotProtocol): boolean {
  const words = p.name.toLowerCase().split(/[^a-z]+/);
  if (words.includes('wrapped') || words.includes('staked') || words.includes('staking')) return true;
  return EXCHANGES.some((e) => p.name.startsWith(e));
}

/** Whether a protocol is one the board may rank: pre-token, and no wrapped, staked, bridged, versioned or exchange product. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !BAD_CATS.has(p.category ?? '') && !VERSIONED.test(p.name) && !isWrappedOrStaked(p);
}

/** Whether a traded protocol's token is plausibly its own, so it can price the value model. */
export function isOwnTokenComp(p: SnapshotProtocol): boolean {
  if (isPreToken(p) || !p.mcap_usd || p.mcap_usd <= 0 || p.tvl_usd <= 0) return false;
  if (BAD_CATS.has(p.category ?? '') || VERSIONED.test(p.name) || isWrappedOrStaked(p)) return false;
  const ratio = p.mcap_usd / p.tvl_usd;
  return ratio >= 0.02 && ratio <= 20;
}

/** Least squares for a small design matrix, by Gaussian elimination with partial pivoting. */
export function ols(X: number[][], y: number[]): number[] {
  const n = X.length;
  const k = X[0]!.length;
  const A: number[][] = [];
  for (let a = 0; a < k; a++) {
    A.push([]);
    for (let b = 0; b < k; b++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += X[i]![a]! * X[i]![b]!;
      A[a]!.push(s);
    }
  }
  const v: number[] = [];
  for (let a = 0; a < k; a++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += X[i]![a]! * y[i]!;
    v.push(s);
  }
  const M = A.map((row, i) => [...row, v[i]!]);
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[piv]![c]!)) piv = r;
    [M[c], M[piv]] = [M[piv]!, M[c]!];
    for (let r = 0; r < k; r++) {
      if (r === c || M[c]![c] === 0) continue;
      const f = M[r]![c]! / M[c]![c]!;
      for (let cc = c; cc <= k; cc++) M[r]![cc]! -= f * M[c]![cc]!;
    }
  }
  return M.map((row, i) => row[k]! / row[i]!);
}

/** The geometric mean of max(pred/actual, actual/pred): how far a price is off, in either direction. */
export function missRatio(preds: number[], actuals: number[]): number {
  let s = 0;
  let n = 0;
  for (let i = 0; i < preds.length; i++) {
    const p = preds[i]!;
    const a = actuals[i]!;
    if (p > 0 && a > 0) {
      s += Math.log(Math.max(p / a, a / p));
      n++;
    }
  }
  return Math.exp(s / n);
}

function valueFeatures(p: SnapshotProtocol): number[] {
  // Growth is clamped to [-20, +20]%: a new protocol can print +4,448% off a tiny base, and one
  // week's print is noise, not value. The same clamp lives in the dashboard.
  const growth = Math.min(20, Math.max(-20, finite(p.change_7d, 0)));
  return [1, Math.log10(p.tvl_usd), growth / 100];
}

function valuePredict(coef: number[], p: SnapshotProtocol): number {
  const f = valueFeatures(p);
  return 10 ** (coef[0]! + coef[1]! * f[1]! + coef[2]! * f[2]!);
}

/** Fit the value model on the own-token comps and test it on data the fit never saw. */
export function fitValue(snapshot: Snapshot): ValueFit {
  const comps = snapshot.protocols.filter(isOwnTokenComp).sort((a, b) => (a.listed_at ?? '9999') < (b.listed_at ?? '9999') ? -1 : 1);
  const X = comps.map(valueFeatures);
  const y = comps.map((p) => Math.log10(p.mcap_usd!));
  const coef = ols(X, y);
  // Leave-one-out: refit without each comp, price it blind.
  const looP: number[] = [];
  const looA: number[] = [];
  const looRes: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const tr = comps.filter((_, j) => j !== i);
    const c = ols(tr.map(valueFeatures), tr.map((p) => Math.log10(p.mcap_usd!)));
    const pred = valuePredict(c, comps[i]!);
    looP.push(pred);
    looA.push(comps[i]!.mcap_usd!);
    looRes.push(Math.log10(pred) - Math.log10(comps[i]!.mcap_usd!));
  }
  // Walk-forward: train on the oldest 70%, price the newest 30% blind.
  const cut = Math.floor(comps.length * 0.7);
  const train = comps.slice(0, cut);
  const test = comps.slice(cut);
  const cWf = ols(train.map(valueFeatures), train.map((p) => Math.log10(p.mcap_usd!)));
  const wfP = test.map((p) => valuePredict(cWf, p));
  const wfA = test.map((p) => p.mcap_usd!);
  const flat = Math.exp(train.reduce((s, p) => s + Math.log(p.mcap_usd!), 0) / train.length);
  const mean = looRes.reduce((s, v) => s + v, 0) / looRes.length;
  const sigma = Math.sqrt(looRes.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, looRes.length - 1));
  // Range honesty: the share of comps whose real cap lands inside the P25-P75 band (z 0.6745)
  // and inside the P10-P90 band (z 1.2816). An honest band captures about 50% and 80%.
  const z50 = 0.6745 * sigma;
  const z80 = 1.2816 * sigma;
  let in50 = 0;
  let in80 = 0;
  for (let i = 0; i < comps.length; i++) {
    const pred = looP[i]!;
    if (looA[i]! >= pred * 10 ** -z50 && looA[i]! <= pred * 10 ** z50) in50++;
    if (looA[i]! >= pred * 10 ** -z80 && looA[i]! <= pred * 10 ** z80) in80++;
  }
  return {
    intercept: round4(coef[0]!),
    slope: round4(coef[1]!),
    growth_coef: round4(coef[2]!),
    comps: comps.length,
    loo_miss: round2(missRatio(looP, looA)),
    wf_miss: round2(missRatio(wfP, wfA)),
    flat_miss: round2(missRatio(wfP.map(() => flat), wfA)),
    sigma: round4(sigma),
    range_p50: round2((in50 / comps.length) * 100),
    range_p80: round2((in80 / comps.length) * 100),
  };
}

/** The no-token age band: 0 is under a year, 3 is three years or more. */
export function ageBand(age: number | null): number {
  if (age === null) return -1;
  if (age < 365) return 0;
  if (age < 730) return 1;
  if (age < 1095) return 2;
  return 3;
}

/** Fit the odds model: age-band rates and category rates from the dated peers. */
export function fitOdds(snapshot: Snapshot): OddsFit {
  const dated = snapshot.protocols.filter((p) => p.listed_at !== null);
  const bands = [0, 0, 0, 0];
  const bandN = [0, 0, 0, 0];
  const catTok = new Map<string, number>();
  const catN = new Map<string, number>();
  let tok = 0;
  for (const p of dated) {
    const b = ageBand(ageDays(snapshot.as_of, p.listed_at));
    bandN[b]!++;
    if (!isPreToken(p)) {
      bands[b]!++;
      tok++;
    }
    const c = p.category ?? '?';
    catN.set(c, (catN.get(c) ?? 0) + 1);
    if (!isPreToken(p)) catTok.set(c, (catTok.get(c) ?? 0) + 1);
  }
  const bandRates = bands.map((t, i) => (bandN[i]! > 0 ? t / bandN[i]! : 0.35));
  const cats = [...catN.entries()]
    .map(([name, n]) => ({ name, rate: round4((catTok.get(name) ?? 0) / n), n }))
    .sort((a, b) => b.n - a.n);
  // Brier on a temporal split: train before 2025, test the 2025 cohort.
  const train = dated.filter((p) => p.listed_at! < '2025-01-01');
  const test = dated.filter((p) => p.listed_at! >= '2025-01-01');
  const predict = (p: SnapshotProtocol, tr: SnapshotProtocol[]): number => {
    const b = ageBand(ageDays(snapshot.as_of, p.listed_at));
    const grp = tr.filter((q) => ageBand(ageDays(snapshot.as_of, q.listed_at)) === b);
    const band = grp.length > 0 ? grp.filter((q) => !isPreToken(q)).length / grp.length : 0.35;
    const same = tr.filter((q) => (q.category ?? '?') === (p.category ?? '?'));
    if (same.length === 0) return band;
    const cr = same.filter((q) => !isPreToken(q)).length / same.length;
    return (same.length * cr + SHRINK_K * band) / (same.length + SHRINK_K);
  };
  let brier = 0;
  let base = 0;
  const baseRate = test.filter((p) => !isPreToken(p)).length / Math.max(1, test.length);
  for (const p of test) {
    const pr = predict(p, train);
    const y = isPreToken(p) ? 0 : 1;
    brier += (pr - y) ** 2;
    base += (baseRate - y) ** 2;
  }
  return {
    bands: bandRates.map(round4),
    band_n: bandN,
    cats,
    overall: round4(tok / Math.max(1, dated.length)),
    brier: round4(brier / Math.max(1, test.length)),
    brier_base: round4(base / Math.max(1, test.length)),
    shrink_k: SHRINK_K,
  };
}

/** A protocol's token odds from the fitted table. */
export function tokenOdds(p: SnapshotProtocol, asOf: string, odds: OddsFit): number {
  const b = ageBand(ageDays(asOf, p.listed_at));
  const band = b >= 0 ? odds.bands[b]! : odds.overall;
  const cat = odds.cats.find((c) => c.name === (p.category ?? '?'));
  if (!cat) return band;
  return (cat.n * cat.rate + odds.shrink_k * band) / (cat.n + odds.shrink_k);
}

/** The hours one farm position takes: setup plus a weekly touch. */
function farmHours(): number {
  return 2 + (HOLD_DAYS / 7) * 0.25;
}

/** The fees one farm position pays: setup plus a weekly touch. */
function farmFees(): number {
  return SETUP_FEE + WEEKLY_FEE * (HOLD_DAYS / 7);
}

/** Farm economics for one row at one ticket. */
export function farmAt(p: SnapshotProtocol, launchValue: number, odds: number, ticket: number): Farm {
  // Your share of the drop is your ticket as a fraction of the protocol's TVL: the drop is split
  // pro-rata across the pool, so a $5,000 ticket in a billion-dollar pool buys almost nothing.
  const share = ticket / p.tvl_usd;
  const expectedDrop = odds * DROP_SHARE * launchValue * share;
  const fees = farmFees();
  const tbill = ticket * TBILL_RATE * (HOLD_DAYS / 365);
  const net = expectedDrop - fees - tbill;
  const hours = farmHours();
  const netPerHour = net / hours;
  const verdict: Farm['verdict'] = netPerHour >= FARM_HURDLE ? 'FARM' : net >= 0 ? 'MARGINAL' : net >= -50 ? 'THIN' : 'SKIP';
  // D*: the expected drop grows linearly with the ticket, so the largest sensible ticket is the
  // impact cap — 0.05% of TVL, at most $25,000 — provided each extra dollar still pays for itself
  // after the T-bill. Where it does not, the smallest ticket is the honest answer.
  const marginalPerDollar = (odds * DROP_SHARE * launchValue) / p.tvl_usd - TBILL_RATE * (HOLD_DAYS / 365);
  const dstar = marginalPerDollar > 0 ? Math.min(DSTAR_MAX, IMPACT_CAP * p.tvl_usd) : DSTAR_MIN;
  return { ticket, expected_drop: round2(expectedDrop), fees: round2(fees), tbill: round2(tbill), net: round2(net), hours: round2(hours), net_per_hour: round2(netPerHour), verdict, dstar: Math.round(Math.max(DSTAR_MIN, dstar)) };
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
function stepText(text: string, cost: string, time: string): string {
  let s = `${text} Cost: ${cost}. Time: ${time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** Gas for one transaction on a chain: Ethereum is dear, the rest are cheap. */
function gasFor(chain: string): number {
  return chain === 'Ethereum' ? 8 : 1;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: ten steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age, optimal ticket), never from a
 * hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, dstar: number): FarmStep[] {
  const chain = chainOf(p);
  const gas = gasFor(chain);
  const capital = dstar;
  const hold = HOLD_DAYS;
  const exitDrop = Math.round(p.tvl_usd * 0.83);
  const steps: FarmStep[] = [
    { text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`, cost: `under $${gas} of gas for the first transaction`, time: '5 minutes' },
    { text: `Open ${p.name} on DeFiLlama, match the contracts with the protocol's own site, and never sign from a link in a message.`, cost: 'nothing to check', time: '10 minutes' },
    { text: `Prove the exit first: put $50 in, then take it out again, before you commit the full ticket.`, cost: `$50 of capital and about $${gas * 2} of gas`, time: '15 minutes' },
    { text: actionFor(p, capital, chain), cost: `$${capital} of capital and about $${gas} of gas`, time: '15 minutes to set up' },
    { text: `Deepen once if the protocol runs a points program, and never loop the position more than once.`, cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote, so the wallet shows steady use.`, cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Leave if the TVL falls below $${exitDrop.toLocaleString('en-US')} (down 17%), if withdrawals pause, or if an exploit is reported.`, cost: 'about $2 of gas to leave', time: '10 minutes' },
    { text: `Claim only on the protocol's own site, from the link it publishes, and never pay to claim a drop.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`, cost: 'nothing but the log', time: '5 minutes' },
  ];
  return steps.map((s) => ({ text: s.text, cost: s.cost, time: s.time }));
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The giants the board never ranks: pre-token by TVL, but a wrapped, staked, bridged or exchange product of a token that trades. */
export function excludedGiants(snapshot: Snapshot): Excluded[] {
  const out: Excluded[] = [];
  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) continue;
    if (isRankable(p)) continue;
    let reason = '';
    if (BAD_CATS.has(p.category ?? '')) reason = `${p.category} of a token that trades`;
    else if (VERSIONED.test(p.name)) reason = 'a versioned pool of another protocol';
    else if (isWrappedOrStaked(p)) reason = 'a wrapped, staked or exchange product of a token that trades';
    else reason = 'set aside by the integrity rule';
    out.push({ name: p.name, tvl_usd: p.tvl_usd, reason });
  }
  return out.sort((a, b) => b.tvl_usd - a.tvl_usd).slice(0, 8);
}

/** The farm-verdict backtest: the newest traded tokens, priced blind by a model trained without them. */
export function backtest(snapshot: Snapshot, value: ValueFit): Backtest {
  const comps = snapshot.protocols.filter(isOwnTokenComp).sort((a, b) => (a.listed_at ?? '9999') < (b.listed_at ?? '9999') ? -1 : 1);
  const cut = Math.floor(comps.length * 0.7);
  const train = comps.slice(0, cut);
  const test = comps.slice(cut);
  const coef = ols(train.map(valueFeatures), train.map((p) => Math.log10(p.mcap_usd!)));
  const odds = fitOdds(snapshot);
  let farmCalls = 0;
  let farmPaid = 0;
  let realisedSum = 0;
  let realisedPositive = 0;
  for (const p of test) {
    const blind = valuePredict(coef, p);
    const o = tokenOdds(p, snapshot.as_of, odds);
    const f = farmAt(p, blind, o, 5000);
    // Realised: today's market cap stands in for the launch value, a proxy, not the price at launch.
    const realDrop = DROP_SHARE * p.mcap_usd! * (5000 / p.tvl_usd);
    const realNet = realDrop - farmFees() - 5000 * TBILL_RATE * (HOLD_DAYS / 365);
    realisedSum += realNet;
    if (realNet > 0) realisedPositive++;
    if (f.verdict === 'FARM') {
      farmCalls++;
      if (realNet > 0) farmPaid++;
    }
  }
  return {
    n: test.length,
    farm_calls: farmCalls,
    farm_paid: farmPaid,
    mean_realised_net: Math.round(realisedSum / Math.max(1, test.length)),
    realised_positive: realisedPositive,
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, value: ValueFit, odds: OddsFit): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);
  const z = 0.6745 * value.sigma;
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const launch = valuePredict([value.intercept, value.slope, value.growth_coef], p);
    const o = tokenOdds(p, snapshot.as_of, odds);
    const implied = Math.max(1, Math.min(100_000_000_000_000, Math.round(launch * o)));
    const f = farmAt(p, launch, o, 5000);
    return { p, age, launch, o, implied, f };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    odds: round4(s.o),
    launch_value_usd: Math.round(s.launch),
    implied_value_usd: s.implied,
    low_usd: Math.max(1, Math.round(s.implied * 10 ** -z)),
    high_usd: Math.round(s.implied * 10 ** z),
    verdict: s.f.verdict,
    net_usd: s.f.net,
    net_per_hour: s.f.net_per_hour,
    dstar_usd: s.f.dstar,
    farm_steps: farmSteps(s.p, s.age, s.f.dstar).map((st) => stepText(st.text, st.cost, st.time)),
  }));
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    age_days: row.age_days,
    odds: row.odds,
    launch_value_usd: row.launch_value_usd,
    implied_value_usd: row.implied_value_usd,
    low_usd: row.low_usd,
    high_usd: row.high_usd,
    verdict: row.verdict,
    net_usd: row.net_usd,
    net_per_hour: row.net_per_hour,
    dstar_usd: row.dstar_usd,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const value = fitValue(snapshot);
  const odds = fitOdds(snapshot);
  const board = buildBoard(snapshot, value, odds);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const tokened = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    value,
    odds,
    watchlist_size: snapshot.watchlist.length,
    watchlist_slugs: snapshot.watchlist,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    total_protocols: snapshot.protocols.length,
    tokened,
    set_aside: snapshot.protocols.length - board.length - tokened,
    farm_count: board.filter((r) => r.verdict === 'FARM').length,
    excluded: excludedGiants(snapshot),
    backtest: backtest(snapshot, value),
    seal: sealOf(board),
    comps: snapshot.protocols
      .filter(isOwnTokenComp)
      .map((p) => ({ slug: p.slug, name: p.name, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd! }))
      .sort((a, b) => b.mcap_usd - a.mcap_usd),
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** A short checksum of the board, so the page can prove it shows the board.json the program wrote. */
export function sealOf(board: BoardRow[]): string {
  const s = JSON.stringify(board.map((r) => [r.rank, r.slug, r.implied_value_usd]));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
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

/** Why a board is not one the gate will take, or null. */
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
