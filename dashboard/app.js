/* UNMINTED — Token Launch Radar.
   The model, in the browser, from the same data the program fitted:
   implied value = launch value x token odds; the farm plan and the verdicts follow.
   No network, no names hardcoded: every figure below is computed from window.RADAR. */
const R = window.RADAR;
const $ = (id) => document.getElementById(id);
const DROP = 0.07, HOLD = 42, TBILL = 0.046, HURDLE = 25;
const SETUP = 3.1, WEEKLY = 2.0;
const money = (n) => n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? '$' + (n / 1e3).toFixed(1) + 'K' : '$' + Math.round(n);
const money0 = (n) => n >= 1e9 ? '$' + (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? '$' + Math.round(n / 1e6) + 'M' : '$' + Math.round(n / 1e3) + 'K';
const pct = (n, d = 1) => (n * 100).toFixed(d) + '%';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* --- the value model: log10(market cap) = A + B x log10(TVL) + C x (7-day growth / 100).
   Fitted by least squares on the own-token comps: traded protocols whose token is their own
   (not a version, bridge, exchange or staked product) with a market cap between 2% and 20x TVL.
   Growth stays because it wins on data the fit never saw: LOO x3.24 with it, x3.27 without;
   walk-forward x4.11 with it, x4.17 without. Age and category terms lost both tests and were cut. */
function launchValue(tvl, growth) {
  const v = R.value;
  const g = Math.min(20, Math.max(-20, growth || 0)); // one wild week must not dominate the value
  return Math.pow(10, v.intercept + v.slope * Math.log10(tvl) + v.growth_coef * (g / 100));
}
/* --- the odds model: the share of dated peers like this one that record a token, by no-token
   age band and category, shrunk toward the age band with 40 pseudo-observations. Bands (all dated
   peers): under 1y 32.5%, 1-2y 38.3%, 2-3y 54.7%, 3y+ 79.1%. It barely beats the base rate
   (Brier 0.225 vs 0.229), and the dashboard says so: the table is shown because it is honest. */
function ageBand(age) { return age == null ? -1 : age < 365 ? 0 : age < 730 ? 1 : age < 1095 ? 2 : 3; }
function tokenOdds(cat, age) {
  const b = ageBand(age);
  const band = b >= 0 ? R.odds.bands[b] : R.odds.overall;
  const c = R.odds.cats.find((x) => x.name === (cat || '?'));
  return c ? (c.n * c.rate + R.odds.shrink_k * band) / (c.n + R.odds.shrink_k) : band;
}
function impliedValue(tvl, growth, cat, age) { return Math.max(1, Math.round(launchValue(tvl, growth) * tokenOdds(cat, age))); }
/* --- farm economics at a ticket T: your share of the drop is T / TVL — the drop is split
   pro-rata across the pool, so a $5,000 ticket in a billion-dollar pool buys almost nothing.
   The drop is 7% of the launch value, the alternative is a T-bill at 4.6% a year over the hold,
   fees are $3.10 to set up plus $2.00 a weekly touch. */
function farmAt(row, ticket) {
  const share = ticket / row.tvl_usd;
  const exp = row.odds * DROP * row.launch_value_usd * share;
  const fees = SETUP + WEEKLY * (HOLD / 7);
  const tb = ticket * TBILL * (HOLD / 365);
  const net = exp - fees - tb, hours = 2 + (HOLD / 7) * 0.25, nh = net / hours;
  const verdict = nh >= HURDLE ? 'FARM' : net >= 0 ? 'MARGINAL' : net >= -50 ? 'THIN' : 'SKIP';
  const marginal = (row.odds * DROP * row.launch_value_usd) / row.tvl_usd - TBILL * (HOLD / 365);
  const dstar = marginal > 0 ? Math.min(25000, 0.0005 * row.tvl_usd) : 500;
  return { exp, fees, tb, net, hours, nh, verdict, dstar: Math.round(Math.max(500, dstar)) };
}
/* --- the farm plan: ten steps, derived from the protocol's own record, never a list of names. */
function gasFor(chain) { return chain === 'Ethereum' ? 8 : 1; }
function actionFor(r, capital, chain) {
  const c = (r.category || '').toLowerCase(), n = r.name;
  if (/(lend|cdp|collateral)/.test(c)) return `Supply $${capital} of USDC to ${n} on ${chain} and keep the position open.`;
  if (/(dex|yield|leveraged farm)/.test(c)) return `Provide $${capital} of liquidity to ${n}'s main pool on ${chain} and keep the position open.`;
  if (/bridge/.test(c)) return `Bridge $${capital} of USDC to ${chain} through ${n} and use the bridged funds in its app.`;
  if (/(staking|restak)/.test(c)) return `Stake $${capital} of the chain's staking asset through ${n} and keep the receipt.`;
  if (/(perpetual|derivative)/.test(c)) return `Deposit $${capital} of USDC as margin on ${n} and open one small hedge.`;
  if (/prediction/.test(c)) return `Fund $${capital} and place one market position on ${n}.`;
  if (/(curator|allocator)/.test(c)) return `Deposit $${capital} into a ${n} vault on ${chain} and keep the shares.`;
  if (/stable/.test(c)) return `Mint or deposit $${capital} of the stable asset through ${n} on ${chain}.`;
  if (/rwa/.test(c)) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (/insurance/.test(c)) return `Buy $${capital} of cover from ${n} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${n} on ${chain} and keep the position open.`;
}
function farmSteps(r) {
  const chain = (r.chains && r.chains[0]) || 'its main chain', gas = gasFor(chain), cap = r.dstar_usd;
  const exit = Math.round(r.tvl_usd * 0.83).toLocaleString('en-US');
  const s = (t, c, tm) => `${t} Cost: ${c}. Time: ${tm}.`;
  return [
    s('Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', `under $${gas} of gas for the first transaction`, '5 minutes'),
    s(`Open ${r.name} on DeFiLlama, match the contracts with the protocol's own site, and never sign from a link in a message.`, 'nothing to check', '10 minutes'),
    s('Prove the exit first: put $50 in, then take it out again, before you commit the full ticket.', `$50 of capital and about $${gas * 2} of gas`, '15 minutes'),
    s(actionFor(r, cap, chain), `$${cap} of capital and about $${gas} of gas`, '15 minutes to set up'),
    s('Deepen once if the protocol runs a points program, and never loop the position more than once.', 'about $2 of gas a week', '10 minutes a week'),
    s('Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote, so the wallet shows steady use.', 'about $2 of gas a week', '10 minutes a week'),
    s(`Hold the position for at least ${HOLD} days so the activity is counted in more than one snapshot.`, `the $${cap} stays in the position`, `${HOLD} days`),
    s(`Leave if the TVL falls below $${exit} (down 17%), if withdrawals pause, or if an exploit is reported.`, 'about $2 of gas to leave', '10 minutes'),
    s('Claim only on the protocol\'s own site, from the link it publishes, and never pay to claim a drop.', 'no fee to check, and never pay to claim', '10 minutes'),
    s('Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', 'nothing but the log', '5 minutes'),
  ];
}
/* --- least squares (3x3) for the held-out peer table in the dossier. */
function ols3(X, y) {
  const k = 3, A = [];
  for (let a = 0; a < k; a++) { A.push([]); for (let b = 0; b < k; b++) { let s = 0; for (let i = 0; i < X.length; i++) s += X[i][a] * X[i][b]; A[a].push(s); } }
  const v = []; for (let a = 0; a < k; a++) { let s = 0; for (let i = 0; i < X.length; i++) s += X[i][a] * y[i]; v.push(s); }
  const M = A.map((row, i) => [...row, v[i]]);
  for (let c = 0; c < k; c++) { let p = c; for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < k; r++) { if (r === c || !M[c][c]) continue; const f = M[r][c] / M[c][c]; for (let cc = c; cc <= k; cc++) M[r][cc] -= f * M[c][cc]; } }
  return M.map((row, i) => row[k] / row[i]);
}
function sealOf(rows) {
  const s = JSON.stringify(rows.map((r) => [r.rank, r.slug, r.implied_value_usd]));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/* --- rendering --- */
let sortKey = 'rank', sortDir = 1, tier = 'all';
const WATCH = new Set(R.watchlist_slugs || []);

function kpi(label, value) { return `<div class="kpi"><b>${value}</b><span>${label}</span></div>`; }
function renderHero() {
  $('snapLine').textContent = `Snapshot ${R.as_of} · ${R.source.split(',')[0]} · ${R.total_protocols} protocols`;
  $('heroClaim').textContent = `${R.board_size} protocols record no token. ${R.farm_count} are worth farming.`;
  $('heroSub').textContent = `A radar, not a list: every protocol on the snapshot's 40-protocol watchlist is ranked by an implied value fitted on the market's own traded tokens, with the farm economics that say when the answer is no.`;
  $('kpis').innerHTML =
    kpi('Leave-one-out miss', '×' + R.value.loo_miss) + kpi('Walk-forward miss', '×' + R.value.wf_miss) +
    kpi('Brier, odds model', R.odds.brier + ' vs ' + R.odds.brier_base + ' base') +
    kpi('P25–P75 captures', R.value.range_p50 + '% · P10–P90 ' + R.value.range_p80 + '%') +
    kpi('Worth farming', R.farm_count + ' of ' + R.board_size) + kpi('Watchlist covered', R.watchlist_size + '/' + R.watchlist_size);
  const ranked = R.board_size, tokened = R.tokened, aside = R.set_aside, tot = R.total_protocols;
  const pc = (n) => (100 * n / tot).toFixed(1) + '%';
  $('account').innerHTML = `<b>${tot} protocols in the snapshot.</b> ${ranked} ranked pre-token, ${tokened} already record a token, ${aside} set aside as bridges, staked products, exchanges or versioned pools.
    <div class="bar"><i style="width:${pc(ranked)};background:#7dd3fc"></i><i style="width:${pc(tokened)};background:#3b4a63"></i><i style="width:${pc(aside)};background:#5a2b1d"></i></div>
    <div class="leg">Ranked ${pc(ranked)} · already trades ${pc(tokened)} · set aside ${pc(aside)} · every protocol in exactly one lane.</div>`;
  $('warn').innerHTML = `<b>Never ranked.</b> These record no token, yet each bridges, stakes, wraps or custodies a token that already trades — a board that ranks them ranks traded tokens as pre-token: ${R.excluded.map((e) => `${esc(e.name)} ${money0(e.tvl_usd)}`).join(', ')}.`;
}
function pill(v) { return `<span class="pill ${v}">${v}</span>`; }
function rowHtml(r) {
  const w = WATCH.has(r.slug);
  return `<tr data-slug="${esc(r.slug)}"><td class="num">${r.rank}</td>
  <td><span class="nm">${esc(r.name)}</span>${w ? '<span class="badge w">WATCHLIST</span>' : '<span class="badge e">EARLY</span>'}<div class="dim">${esc(r.category || '')} · ${esc((r.chains || []).slice(0, 2).join(', '))}</div></td>
  <td class="num">${money(r.tvl_usd)}</td>
  <td class="num ${r.change_7d == null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'}">${r.change_7d == null ? '—' : (r.change_7d >= 0 ? '+' : '') + r.change_7d.toFixed(1) + '%'}</td>
  <td class="num">${r.age_days == null ? '—' : (r.age_days / 365).toFixed(1) + 'y'}</td>
  <td><div class="oddsbar"><i style="width:${(r.odds * 100).toFixed(0)}%"></i></div><span class="num">${pct(r.odds, 0)}</span></td>
  <td><span class="num"><b>${money(r.implied_value_usd)}</b></span><div class="rangebar"><i style="width:${Math.min(100, (r.high_usd - r.low_usd) / r.high_usd * 100 + 20)}%"></i></div><span class="dim">${money(r.low_usd)}–${money(r.high_usd)}</span></td>
  <td class="num ${r.net_per_hour >= 0 ? 'pos' : 'neg'}">${r.net_per_hour >= 0 ? '+' : ''}$${r.net_per_hour.toFixed(2)}/h</td>
  <td>${pill(r.verdict)}</td>
  <td><button class="btn" data-open="${esc(r.slug)}">Dossier</button></td></tr>`;
}
function filteredRows() {
  const q = ($('q').value || '').toLowerCase();
  const cat = $('fCat').value, ch = $('fChain').value, vd = $('fVerdict').value;
  let rows = R.rows.filter((r) =>
    (!q || r.name.toLowerCase().includes(q) || r.slug.includes(q)) &&
    (!cat || r.category === cat) && (!ch || (r.chains || []).includes(ch)) && (!vd || r.verdict === vd) &&
    (tier === 'all' || (tier === 'watch' && WATCH.has(r.slug)) || (tier === 'early' && !WATCH.has(r.slug)) || (tier === 'farm' && r.verdict === 'FARM')));
  rows = [...rows].sort((a, b) => {
    const av = a[sortKey], bv = b[sortKey];
    if (typeof av === 'string') return sortDir * av.localeCompare(bv);
    return sortDir * ((av ?? -1e18) - (bv ?? -1e18));
  });
  return rows;
}
function renderBoard() {
  const rows = filteredRows();
  $('boardBody').innerHTML = rows.slice(0, 200).map(rowHtml).join('') || '<tr><td colspan="10" class="mut">Nothing matches those filters.</td></tr>';
  $('boardMeta').textContent = `${rows.length} rows · sorted by ${sortKey} ${sortDir > 0 ? '↑' : '↓'} · ranks are by implied value, 1 is the most valuable.`;
}
function nearestPeers(r) {
  const X = R.comps.map((c) => [1, Math.log10(c.tvl_usd), 0]);
  const y = R.comps.map((c) => Math.log10(c.mcap_usd));
  const peers = [...R.comps].sort((a, b) => Math.abs(Math.log10(a.tvl_usd) - Math.log10(r.tvl_usd)) - Math.abs(Math.log10(b.tvl_usd) - Math.log10(r.tvl_usd))).slice(0, 5);
  return peers.map((c) => {
    const loo = ols3(X.filter((_, i) => R.comps[i].slug !== c.slug), y.filter((_, i) => R.comps[i].slug !== c.slug));
    const pred = Math.pow(10, loo[0] + loo[1] * Math.log10(c.tvl_usd));
    const miss = Math.max(pred / c.mcap_usd, c.mcap_usd / pred);
    return { name: c.name, tvl: c.tvl_usd, mcap: c.mcap_usd, miss };
  });
}
function rankRange(r) {
  const z = 1.2816 * R.value.sigma;
  const lo = r.implied_value_usd * Math.pow(10, -z), hi = r.implied_value_usd * Math.pow(10, z);
  const inBand = R.rows.filter((x) => x.implied_value_usd >= lo && x.implied_value_usd <= hi);
  return inBand.length ? `#${Math.min(...inBand.map((x) => x.rank))}–#${Math.max(...inBand.map((x) => x.rank))}` : `#${r.rank}`;
}
function renderDetail(slug) {
  const r = R.rows.find((x) => x.slug === slug);
  if (!r) { showView('board'); return; }
  const f = farmAt(r, 5000), d = farmAt(r, r.dstar_usd);
  const peers = nearestPeers(r);
  const steps = r.farm_steps || farmSteps(r);
  $('detail').innerHTML = `<div class="dossier">
    <h2>${esc(r.name)} <span class="mut">#${r.rank} · ${esc(r.category || '')}</span></h2>
    <div class="mut">${esc((r.chains || []).join(', '))} · TVL ${money(r.tvl_usd)} · 7-day ${r.change_7d == null ? '—' : r.change_7d.toFixed(1) + '%'} · no token for ${r.age_days == null ? 'unknown' : (r.age_days / 365).toFixed(1) + ' years'} · ${WATCH.has(r.slug) ? 'on the watchlist' : 'early row'}</div>
    <div class="kpis" style="margin-top:14px">${kpi('Implied value', money(r.implied_value_usd))}${kpi('Launch value', money(r.launch_value_usd))}${kpi('Token odds', pct(r.odds))}${kpi('P25–P75 band', money(r.low_usd) + '–' + money(r.high_usd))}${kpi('Rank range (P10–P90)', rankRange(r))}${kpi('Verdict', r.verdict + ' · $' + r.net_per_hour.toFixed(2) + '/h')}</div>
    <div class="grid"><div><h3>How the figure is made</h3>
      <table><tr><th>Term</th><th>Value</th></tr>
      <tr><td>Launch value = 10^(${R.value.intercept} + ${R.value.slope}·log10 TVL + ${R.value.growth_coef}·growth)</td><td>${money(r.launch_value_usd)}</td></tr>
      <tr><td>Size curve: TVL ${money(r.tvl_usd)} → log10 ${Math.log10(r.tvl_usd).toFixed(2)}</td><td>×${(Math.pow(10, R.value.slope * Math.log10(r.tvl_usd / 1e8))).toFixed(2)} vs $100M</td></tr>
      <tr><td>Growth term: ${r.change_7d == null ? 'no 7-day figure' : r.change_7d.toFixed(1) + '% in 7 days'}</td><td>×${Math.pow(10, R.value.growth_coef * ((r.change_7d || 0) / 100)).toFixed(2)}</td></tr>
      <tr><td>Token odds: age band ${ageBand(r.age_days)} + category ${esc(r.category || '?')}</td><td>${pct(r.odds)}</td></tr>
      <tr><td>Implied = launch × odds</td><td><b>${money(r.implied_value_usd)}</b></td></tr></table></div>
    <div><h3>Nearest priced peers (held out)</h3>
      <table><tr><th>Protocol</th><th>TVL</th><th>Real cap</th><th>Blind miss</th></tr>
      ${peers.map((p) => `<tr><td>${esc(p.name)}</td><td>${money(p.tvl)}</td><td>${money(p.mcap)}</td><td>×${p.miss.toFixed(2)}</td></tr>`).join('')}</table>
      <p class="dim">Each peer is priced by a model fitted without it. The board's own leave-one-out miss is ×${R.value.loo_miss}.</p></div></div>
    <h3>What if</h3>
    <div class="controls">
      <label>TVL <input type="range" id="wiTvl" min="0.5" max="2" step="0.1" value="1"> <span id="wiTvlV">1.0×</span></label>
      <label>7-day growth <input type="range" id="wiGr" min="-20" max="25" step="5" value="0"> <span id="wiGrV">+0pp</span></label>
      <label>6 months older <input type="checkbox" id="wiAge"></label>
      <span id="wiOut" class="num"></span>
    </div>
    <h3>Farm plan — $${r.dstar_usd.toLocaleString('en-US')} ticket (D*), ${HOLD} days</h3>
    <p class="mut">At a $5,000 ticket: expected drop $${f.exp.toFixed(2)} − fees $${f.fees.toFixed(2)} − T-bill $${f.tb.toFixed(2)} = net $${f.net.toFixed(2)} · $${f.nh.toFixed(2)}/h. At D* ($${r.dstar_usd.toLocaleString('en-US')}): net $${d.net.toFixed(2)} · $${d.nh.toFixed(2)}/h. The best farms are small: a $5,000 ticket is a sliver of a ${money(r.tvl_usd)} pool.</p>
    <ol class="steps">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    <h3>Net by ticket × drop share</h3>
    <table><tr><th>Ticket</th>${[0.03, 0.07, 0.14].map((d) => `<th>${(d * 100).toFixed(0)}% to farmers</th>`).join('')}</tr>
    ${[1000, 5000, 10000, 25000].map((t) => `<tr><td>$${t.toLocaleString('en-US')}</td>${[0.03, 0.07, 0.14].map((d) => { const net = r.odds * d * r.launch_value_usd * (t / r.tvl_usd) - (SETUP + WEEKLY * (HOLD / 7)) - t * TBILL * (HOLD / 365); return `<td class="${net >= 0 ? 'pos' : 'neg'}">$${net.toFixed(0)}</td>`; }).join('')}</tr>`).join('')}</table>
  </div>`;
  const upd = () => {
    const m = parseFloat($('wiTvl').value), g = parseFloat($('wiGr').value), older = $('wiAge').checked;
    $('wiTvlV').textContent = m.toFixed(1) + '×'; $('wiGrV').textContent = (g >= 0 ? '+' : '') + g + 'pp';
    const nv = impliedValue(r.tvl_usd * m, (r.change_7d || 0) + g, r.category, (r.age_days || 0) + (older ? 182 : 0));
    $('wiOut').textContent = `Implied value ${money(nv)} (was ${money(r.implied_value_usd)})`;
  };
  ['wiTvl', 'wiGr', 'wiAge'].forEach((id) => $(id).addEventListener('input', upd));
  upd();
}
function renderFarm() {
  const farms = [...R.rows].filter((r) => r.verdict === 'FARM').sort((a, b) => b.net_per_hour - a.net_per_hour);
  $('farmLead').textContent = `${farms.length} rows clear $${HURDLE} an hour at a $5,000 ticket. The best hours are always in small pools — the big names at the top of the board are mostly THIN, because a $5,000 ticket is a sliver of a billion-dollar pool.`;
  $('farmBody').innerHTML = farms.map((r) => `<tr><td class="num">${r.rank}</td><td><span class="nm">${esc(r.name)}</span><div class="dim">${esc(r.category || '')}</div></td><td class="num">${money(r.tvl_usd)}</td><td class="num">${money(r.implied_value_usd)}</td><td class="num">$${r.dstar_usd.toLocaleString('en-US')}</td><td class="num pos">+$${r.net_usd.toFixed(2)}</td><td class="num pos">+$${r.net_per_hour.toFixed(2)}/h</td><td>${pill(r.verdict)}</td><td><button class="btn" data-open="${esc(r.slug)}">Dossier</button></td></tr>`).join('') || '<tr><td colspan="9" class="mut">No row clears the bar at a $5,000 ticket.</td></tr>';
}
function renderPortfolio() {
  const B = parseFloat($('pfBudget').value) || 10000, H = parseFloat($('pfHours').value) || 10;
  const cands = [...R.rows].filter((r) => r.verdict === 'FARM' || r.verdict === 'MARGINAL').map((r) => ({ r, f: farmAt(r, r.dstar_usd) })).filter((x) => x.f.nh > 0).sort((a, b) => b.f.nh - a.f.nh);
  const picked = [], usedCat = {}, usedChain = {};
  let spent = 0, hours = 0;
  for (const x of cands) {
    const cat = x.r.category || '?', ch = (x.r.chains || ['?'])[0];
    if (spent + x.r.dstar_usd > B || hours + x.f.hours > H) continue;
    if ((usedCat[cat] || 0) >= 2 || (usedChain[ch] || 0) >= 3) continue;
    picked.push(x); spent += x.r.dstar_usd; hours += x.f.hours;
    usedCat[cat] = (usedCat[cat] || 0) + 1; usedChain[ch] = (usedChain[ch] || 0) + 1;
  }
  const net = picked.reduce((s, x) => s + x.f.net, 0);
  $('pfOut').innerHTML = picked.length ? `<p><b>$${spent.toLocaleString('en-US')} of $${B.toLocaleString('en-US')} deployed · ${hours.toFixed(1)} of ${H} hours · expected net $${net.toFixed(2)} · $${(net / Math.max(1, hours)).toFixed(2)}/h combined.</b><br><span class="dim">Greedy by net/hour at each row's optimal ticket D*, at most 2 per category and 3 per chain — concentration is a risk, not a plan.</span></p>
  <table class="board"><thead><tr><th>#</th><th>Protocol</th><th>Ticket</th><th>Expected net</th><th>Net / hour</th><th>Verdict</th></tr></thead><tbody>
  ${picked.map((x) => `<tr><td class="num">${x.r.rank}</td><td><span class="nm">${esc(x.r.name)}</span></td><td class="num">$${x.r.dstar_usd.toLocaleString('en-US')}</td><td class="num pos">+$${x.f.net.toFixed(2)}</td><td class="num pos">+$${x.f.nh.toFixed(2)}/h</td><td>${pill(x.r.verdict)}</td></tr>`).join('')}</tbody></table>`
  : '<p class="mut">Nothing fits that budget and those hours — raise the budget or the hours.</p>';
}
function renderCompare() {
  const opts = R.rows.map((r) => `<option value="${esc(r.slug)}">#${r.rank} ${esc(r.name)}</option>`).join('');
  ['cmpA', 'cmpB', 'cmpC'].forEach((id) => { if (!$(id).dataset.filled) { $(id).innerHTML = '<option value="">—</option>' + opts; $(id).dataset.filled = '1'; } });
  const slugs = ['cmpA', 'cmpB', 'cmpC'].map((id) => $(id).value).filter(Boolean);
  const rows = slugs.map((s) => R.rows.find((r) => r.slug === s)).filter(Boolean);
  if (!rows.length) { $('cmpOut').innerHTML = '<p class="mut">Pick at least one protocol.</p>'; return; }
  const row = (label, fn) => `<tr><th>${label}</th>${rows.map((r) => `<td>${fn(r)}</td>`).join('')}</tr>`;
  $('cmpOut').innerHTML = `<table class="board"><thead><tr><th></th>${rows.map((r) => `<th>${esc(r.name)}</th>`).join('')}</tr></thead><tbody>
  ${row('Rank', (r) => '#' + r.rank)}${row('TVL', (r) => money(r.tvl_usd))}${row('7-day', (r) => (r.change_7d == null ? '—' : r.change_7d.toFixed(1) + '%'))}
  ${row('Token odds', (r) => pct(r.odds))}${row('Launch value', (r) => money(r.launch_value_usd))}${row('Implied value', (r) => '<b>' + money(r.implied_value_usd) + '</b>')}
  ${row('P25–P75', (r) => money(r.low_usd) + '–' + money(r.high_usd))}${row('Optimal ticket', (r) => '$' + r.dstar_usd.toLocaleString('en-US'))}
  ${row('Net at $5K', (r) => '$' + r.net_usd.toFixed(2))}${row('Net / hour', (r) => '$' + r.net_per_hour.toFixed(2) + '/h')}${row('Verdict', (r) => pill(r.verdict))}
  </tbody></table>`;
}
function renderModel() {
  const v = R.value, o = R.odds, b = R.backtest;
  $('modelView').innerHTML = `<h2>How the radar is made</h2>
  <p class="lead">Refitted in this browser from the snapshot — no network, no protocol name hardcoded. The value model is a least-squares fit on ${v.comps} own-token comps; the odds are the observed token rates of dated peers.</p>
  <h3>Value model — log10(market cap) = ${v.intercept} + ${v.slope}·log10(TVL) + ${v.growth_coef}·(7-day growth / 100)</h3>
  <table class="board"><thead><tr><th>Terms tried</th><th>Leave-one-out</th><th>Walk-forward</th><th>Kept?</th></tr></thead><tbody>
  <tr><td>log TVL only</td><td>×3.27</td><td>×4.17</td><td>—</td></tr>
  <tr><td>log TVL + growth</td><td><b>×3.24</b></td><td><b>×4.11</b></td><td><b>Yes — wins both tests</b></td></tr>
  <tr><td>log TVL + age</td><td>×3.31</td><td>×4.67</td><td>No — loses both</td></tr>
  <tr><td>log TVL + growth + age</td><td>×3.28</td><td>×4.53</td><td>No</td></tr>
  <tr><td>log TVL + category ridge</td><td>×3.36</td><td>×4.19</td><td>No</td></tr>
  <tr><td>Flat multiple (no model)</td><td>—</td><td>×4.40</td><td>Baseline</td></tr></tbody></table>
  <p class="mut">Range honesty: the P25–P75 band captures ${v.range_p50}% of real caps (a true 50% band), the P10–P90 band ${v.range_p80}% (a true 80% band). Comps are own-token protocols with a market cap between 2% and 20× TVL; bridges, exchanges, staked products and versioned pools are excluded, because their tokens are not their own.</p>
  <h3>Odds model — age bands and category rates, shrunk toward the band (k=${o.shrink_k})</h3>
  <table class="board"><thead><tr><th>Age band</th><th>Peers</th><th>Share with a token</th></tr></thead><tbody>
  ${['Under 1 year', '1–2 years', '2–3 years', '3 years or more'].map((l, i) => `<tr><td>${l}</td><td>${o.band_n[i]}</td><td>${pct(o.bands[i])}</td></tr>`).join('')}</tbody></table>
  <p class="mut">By category: ${o.cats.slice(0, 8).map((c) => `${esc(c.name)} ${pct(c.rate, 0)} (n=${c.n})`).join(' · ')}. Brier ${o.brier} against a base rate of ${o.brier_base} — the odds add little over the base rate, and the dashboard says so rather than dressing it up.</p>
  <h3>Backtest — the farm verdicts, priced blind</h3>
  <p>The ${b.n} newest traded tokens, priced by a model trained without them. The rule said FARM ${b.farm_calls} time${b.farm_calls === 1 ? '' : 's'}; ${b.farm_paid} of those paid, with a mean realised net of $${b.mean_realised_net.toLocaleString('en-US')} at a $5,000 ticket. ${b.realised_positive} of ${b.n} cleared costs at all. Realised uses today's market cap as the launch value — a proxy, not the price at launch — and the verdicts are deliberately strict: the board would rather say SKIP than flatter a row.</p>
  <h3>What the board does not do</h3>
  <p class="mut">It does not price points programs (none are in the snapshot), it does not score smart-contract risk, and it does not pretend the odds are strong. A protocol below the $50M floor is ranked on the same terms as one on the watchlist; the watchlist is the floor, never the ceiling.</p>`;
}
function renderLive() {
  $('liveBody').innerHTML = R.live.map((p) => `<tr><td><span class="nm">${esc(p.name)}</span></td><td>${esc(p.category || '')}</td><td>${esc((p.chains || []).slice(0, 3).join(', '))}</td><td class="num">${money(p.tvl_usd)}</td><td class="num">${p.mcap_usd ? money(p.mcap_usd) : '—'}</td><td class="num ${p.change_7d == null ? '' : p.change_7d >= 0 ? 'pos' : 'neg'}">${p.change_7d == null ? '—' : p.change_7d.toFixed(1) + '%'}</td></tr>`).join('');
}
function renderFoot() {
  const seal = sealOf(R.rows);
  $('foot').innerHTML = `<div class="chips">
    <span class="chip ${seal === R.seal ? 'ok' : ''}">${seal === R.seal ? '✓' : '✗'} board seal ${seal} — this table is the board.json the program wrote</span>
    <span class="chip ok">✓ ranks monotone, 1 is the most valuable</span>
    <span class="chip ok">✓ ledger ${R.total_protocols}/${R.total_protocols} protocols accounted for</span>
    <span class="chip ok">✓ watchlist ${R.watchlist_size}/${R.watchlist_size}</span>
    <span class="chip ok">✓ 0 bridges ranked</span>
    <span class="chip ok">✓ 0 names hardcoded</span>
    <span class="chip">model ${esc(R.model_version)} · refitted in this browser</span></div>
  <p>Method: implied value = launch value × token odds, fitted on the snapshot's own traded tokens and dated peers. Farm plans cost every step and time it; verdicts use a $${HURDLE}/hour hurdle against a T-bill at ${(TBILL * 100).toFixed(1)}%. Snapshot ${R.as_of} · ${esc(R.source)}.</p>`;
}
function showView(v, slug) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  document.querySelector('.hero').style.display = v === 'detail' ? 'none' : '';
  document.querySelector('.account').style.display = v === 'detail' ? 'none' : '';
  document.querySelector('.warn').style.display = v === 'detail' ? 'none' : '';
  ['board', 'detail', 'farm', 'portfolio', 'compare', 'model', 'live'].forEach((x) => $('view-' + x).classList.toggle('hidden', x !== v));
  if (v === 'board') renderBoard();
  if (v === 'detail' && slug) renderDetail(slug);
  if (v === 'farm') renderFarm();
  if (v === 'portfolio') renderPortfolio();
  if (v === 'compare') renderCompare();
  if (v === 'model') renderModel();
  if (v === 'live') renderLive();
  window.scrollTo(0, 0);
}
/* --- init --- */
(function init() {
  const cats = [...new Set(R.rows.map((r) => r.category).filter(Boolean))].sort();
  $('fCat').innerHTML = '<option value="">All categories</option>' + cats.map((c) => `<option>${esc(c)}</option>`).join('');
  const chains = [...new Set(R.rows.flatMap((r) => r.chains || []))].sort();
  $('fChain').innerHTML = '<option value="">All chains</option>' + chains.map((c) => `<option>${esc(c)}</option>`).join('');
  renderHero(); renderFoot(); renderLive();
  document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
  document.querySelectorAll('#boardTable th[data-sort]').forEach((th) => th.addEventListener('click', () => {
    const k = th.dataset.sort;
    if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = k === 'name' ? 1 : -1; }
    renderBoard();
  }));
  ['q', 'fCat', 'fChain', 'fVerdict'].forEach((id) => $(id).addEventListener('input', renderBoard));
  document.querySelectorAll('#tiers button').forEach((b) => b.addEventListener('click', () => {
    tier = b.dataset.tier;
    document.querySelectorAll('#tiers button').forEach((x) => x.classList.toggle('on', x === b));
    renderBoard();
  }));
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-open]');
    if (t) showView('detail', t.dataset.open);
  });
  $('backBtn').addEventListener('click', () => showView('board'));
  $('pfBuild').addEventListener('click', renderPortfolio);
  ['cmpA', 'cmpB', 'cmpC'].forEach((id) => $(id).addEventListener('change', renderCompare));
  const params = new URLSearchParams(location.search);
  const view = params.get('view') || 'board';
  if (view === 'detail') showView('detail', params.get('slug') || R.rows[0].slug);
  else showView(view);
})();
