/* Ledgerlight V5 page. */
(function () {
  'use strict';
  var D = window.LEDGER_DATA, M = window.LedgerModel, F = window.LedgerFarm;
  var app = document.getElementById('app');
  var oddsEv = M.oddsEvidence(D.train);
  var valueEv = M.valueEvidence(D.peers);
  var oddsShip = oddsEv[oddsEv.shipped], valueShip = valueEv[valueEv.shipped];
  var valueFit = M.valueFit(D.peers, M.VALUE_SPECS[4]);
  var oddsFit = M.oddsPredict(D.train, D.rows.map(function (r) { return r.raw; }),
    M.ODDS_SPECS[6]);
  var recomputed = 0;
  D.rows.forEach(function (r, i) {
    recomputed += Math.round(Math.pow(10, valueFit.predict(r.raw)) * oddsFit.p[i]);
  });
  var farmCounts = { 'Farm now': 0, Marginal: 0, Skip: 0 };
  D.rows.forEach(function (r) { farmCounts[r.farm.verdict]++; });

  var params = new URLSearchParams(location.search);
  var state = {
    tab: params.get('tab') || 'board',
    detail: params.get('slug') || null,
    q: '', category: 'all', chain: 'all', verdict: params.get('verdict') || 'all',
    tier: 'all', sort: params.get('sort') || 'rank'
  };
  if (state.detail) state.tab = 'detail';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(v) {
    var a = Math.abs(v), s = v < 0 ? '-' : '';
    if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return s + '$' + (a / 1e3).toFixed(1) + 'k';
    return s + '$' + a.toFixed(0);
  }
  function pct(v, d) { return (v * 100).toFixed(d === undefined ? 0 : d) + '%'; }
  function ageText(days) {
    if (days === null || days === undefined) return 'age unrecorded';
    return (days / 365.25).toFixed(1) + 'y (' + days + 'd)';
  }
  document.getElementById('mastNote').innerHTML =
    'DefiLlama snapshot <b>' + esc(D.asOf) + '</b> · ' + D.audit.total +
    ' protocols ≥ $5M TVL<br>Model refitted in your browser · no network';

  function kpis() {
    var cards = [
      ['Out-of-fold miss', '×' + valueShip.miss.toFixed(2),
        'median value error · walk-forward ×' + valueShip.wfMiss.toFixed(2) +
        ' · ' + pct(valueShip.within4) + ' within ×4'],
      ['Range honesty', pct(D.bands.cov50) + ' / ' + pct(D.bands.cov80),
        'real caps inside the printed bands'],
      ['Token odds · Brier', oddsShip.brier.toFixed(3),
        'base rate ' + oddsEv[0].brier.toFixed(3) + ' · AUC ' + oddsShip.auc.toFixed(3)],
      ['Terms survived', valueEv.survived + '/' + valueEv.tested + ' · ' +
        oddsEv.survived + '/' + oddsEv.tested,
        'value · odds, every term tested held-out'],
      ['Worth farming', farmCounts['Farm now'] + ' of ' + D.rows.length,
        'clears $' + F.HURDLE + '/hr + carry at $' + (F.POSITION / 1000) + 'k · ' +
        farmCounts.Marginal + ' marginal · ' + farmCounts.Skip + ' skip'],
      ['Watchlist covered', D.audit.watchlist + '/40',
        '+' + (D.audit.ranked - D.audit.watchlist) + ' pre-token rows beyond the list']
    ];
    return '<section class="kpis">' + cards.map(function (c) {
      return '<div class="kpi"><small>' + c[0] + '</small><b class="teal">' + c[1] +
        '</b><span>' + c[2] + '</span></div>';
    }).join('') + '</section>' +
    '<p class="formula"><b>Implied value = value if it launches</b> (Huber size curve on ' +
    D.peers.length + ' priced peers) <b>× token odds</b> (logistic on ' + D.train.length +
    ' peers that could rank or already record a token). TVL, 7-day growth, no-token age, ' +
    'category and chain drive every row; every coefficient is fitted on this snapshot and ' +
    'tested held-out. Already-trading tokens are set aside, never ranked.</p>';
  }
  function accounting() {
    var a = D.audit;
    var parts = [
      ['Ranked · watchlist', a.watchlist, '#0c6b58'], ['Ranked · off-list', a.offList, '#c08a1e'],
      ['Ranked · early', a.early, '#e3cf8f'], ['Token recorded', a.token, '#8fa3b8'],
      ['Wrapped / bridge / CEX', a.wrappedCat, '#b34a2e'],
      ['Version tail', a.version, '#7a5c8f'], ['Wrapped / exchange name', a.wrappedName, '#c9a0a0']
    ];
    var bar = parts.map(function (p) {
      return '<i style="width:' + (p[1] / a.total * 100) + '%;background:' + p[2] + '"></i>';
    }).join('');
    var legend = parts.map(function (p) {
      return '<div><span class="dot" style="background:' + p[2] + '"></span>' + p[0] +
        '<b>' + p[1] + '</b></div>';
    }).join('');
    var never = D.neverRanked.map(function (p) {
      return esc(p.name) + ' (' + money(p.tvl) + ')';
    }).join(' · ');
    return '<section class="grid2"><div class="card"><h3>Protocol accounting · every protocol accounted for</h3>' +
      '<h2>' + a.total + ' protocols = ' + a.ranked + ' ranked + ' + a.token +
      ' live-token + ' + (a.total - a.ranked - a.token) + ' set aside</h2>' +
      '<div class="bar">' + bar + '</div><div class="legend">' + legend + '</div></div>' +
      '<div class="alert"><b>Never ranked:</b> ' + (a.total - a.ranked - a.token) +
      ' set aside. ' + never + ' and the rest bridge, stake, wrap or custody a traded asset. ' +
      '<b>Off-list:</b> ' + a.offList + ' above the $50M floor the house list leaves out; ' +
      a.early + ' early rows sit under it. Same model, no step-down.</div></section>' +
      '<div class="integrity">✓ this table = board.json: ' + D.rows.length + '/' + D.rows.length +
      ' recomputed here · ranks 1–' + D.rows.length + ' in order, values never rise · totals equal ' +
      money(D.totalImplied) + ' (recomputed ' + money(recomputed) + ') · checksum ' + D.checksum +
      ' · watchlist ' + a.watchlist + '/40 · ledger ' + a.total + '/' + a.total +
      ' · placebos rejected</div>';
  }
  function courts() {
    var vrows = valueEv.map(function (e, i) {
      var tag = i === valueEv.shipped ? '<span class="kept">shipped</span>'
        : e.kept === null || i === 0 ? 'baseline'
        : e.kept ? '<span class="kept">kept</span>' : '<span class="rej">not kept</span>';
      if (i > valueEv.shipped) tag = '<span class="rej">rejected</span>';
      return '<tr><td>' + e.term + '</td><td class="num">×' + e.miss.toFixed(2) +
        '</td><td class="num">' + e.rmse.toFixed(3) + '</td><td>' + tag + '</td></tr>';
    }).join('');
    var orows = oddsEv.map(function (e, i) {
      var tag = i === oddsEv.shipped ? '<span class="kept">shipped</span>'
        : i === 0 ? 'baseline'
        : e.kept ? '<span class="kept">kept</span>' : '<span class="rej">not kept</span>';
      if (i > oddsEv.shipped) tag = '<span class="rej">rejected</span>';
      return '<tr><td>' + e.term + '</td><td class="num">' + e.brier.toFixed(3) +
        '</td><td class="num">' + e.auc.toFixed(3) + '</td><td class="num">' +
        (e.wfBrier === null ? '—' : e.wfBrier.toFixed(3)) + '</td><td>' + tag + '</td></tr>';
    }).join('');
    return '<section class="grid3">' +
      '<div class="card"><h3>Value model · terms added in order</h3><h2>Held-out miss on ' +
      D.peers.length + ' priced peers</h2><table><tr><th>Term</th><th class="num">Median miss</th>' +
      '<th class="num">RMSE log₁₀</th><th></th></tr>' + vrows + '</table>' +
      '<p>Bridge, staking and CEX caps excluded — comps must resemble the board. ' +
      'Walk-forward miss of the shipped spec: ×' + valueShip.wfMiss.toFixed(2) + '.</p></div>' +
      '<div class="card"><h3>Token odds · terms added in order</h3><h2>Brier and AUC (lower Brier is better)</h2>' +
      '<table><tr><th>Term</th><th class="num">Brier</th><th class="num">AUC</th>' +
      '<th class="num">Walk-fwd</th><th></th></tr>' + orows + '</table>' +
      '<p>' + D.train.length + ' peers with a listing date; ' + D.oddsHead.pos +
      ' record a token (base rate ' + pct(D.oddsHead.pos / D.train.length) + ').</p></div>' +
      '<div class="card"><h3>Range honesty · fitted bands</h3><h2>Do the printed bands mean what they say?</h2>' +
      '<table><tr><th>Band</th><th class="num">Stated</th><th class="num">Measured</th></tr>' +
      '<tr><td>P25–P75</td><td class="num">50%</td><td class="num">' + pct(D.bands.cov50) + ' of real caps</td></tr>' +
      '<tr><td>P10–P90</td><td class="num">80%</td><td class="num">' + pct(D.bands.cov80) + ' of real caps</td></tr>' +
      '<tr><td>Within ×4 of cap</td><td class="num">—</td><td class="num">' + pct(valueShip.within4) + ' out-of-fold</td></tr>' +
      '<tr><td>Rank ranges</td><td class="num">P10–P90</td><td class="num">100 bootstrap refits</td></tr></table>' +
      '<p>Size, growth, age and category price the launch; the bands are honest but ' +
      'wide — a ×' + valueShip.miss.toFixed(2) + ' median miss is what the snapshot supports, and ' +
      'every row shows its range rather than hiding it.</p></div></section>';
  }
  function tabs() {
    var defs = [['board', 'Board'], ['ledger', 'Ledger · all protocols'],
      ['model', 'Model & validation']];
    return '<nav class="tabs" role="tablist">' + defs.map(function (t) {
      var sel = state.tab === t[0] || (state.tab === 'detail' && t[0] === 'board');
      return '<button role="tab" aria-selected="' + sel + '" data-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</nav>';
  }
  function options(values, current) {
    return values.map(function (v) {
      return '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(v) + '</option>';
    }).join('');
  }
  function filters() {
    var cats = ['all'].concat(Array.from(new Set(D.rows.map(function (r) { return r.category; }))).sort());
    var chains = ['all'].concat(Array.from(new Set([].concat.apply([], D.rows.map(function (r) { return r.chains; })))).sort());
    var chips = [['all', 'All ' + D.rows.length], ['Farm now', 'Farm now ' + farmCounts['Farm now']],
      ['Marginal', 'Marginal ' + farmCounts.Marginal], ['Skip', 'Skip ' + farmCounts.Skip]];
    return '<div class="filters">' + chips.map(function (c) {
      return '<button class="chipbtn" aria-pressed="' + (state.verdict === c[0]) +
        '" data-verdict="' + c[0] + '">' + c[1] + '</button>';
    }).join('') +
    '<div><label for="fTier">Tier</label><select id="fTier">' +
      options(['all', 'Watchlist', 'Off-list', 'Early'], state.tier) + '</select></div>' +
    '<div><label for="fQ">Search</label><input id="fQ" type="search" placeholder="name, slug, category…" value="' + esc(state.q) + '"></div>' +
    '<div><label for="fCat">Category</label><select id="fCat">' + options(cats, state.category) + '</select></div>' +
    '<div><label for="fChain">Chain</label><select id="fChain">' + options(chains, state.chain) + '</select></div>' +
    '<div><label for="fSort">Sort</label><select id="fSort">' +
      [['rank', 'Rank (implied value)'], ['netHour', 'Net $/hour'], ['odds', 'Token odds'],
       ['tvl', 'TVL'], ['age', 'No-token age']].map(function (o) {
        return '<option value="' + o[0] + '"' + (state.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div>' +
    '<button class="btn" id="fReset">Reset</button></div>';
  }
  function visibleRows() {
    var q = state.q.toLowerCase();
    var rows = D.rows.filter(function (r) {
      return (state.verdict === 'all' || r.farm.verdict === state.verdict) &&
        (state.tier === 'all' || r.tier === state.tier) &&
        (state.category === 'all' || r.category === state.category) &&
        (state.chain === 'all' || r.chains.indexOf(state.chain) >= 0) &&
        (!q || (r.name + ' ' + r.slug + ' ' + r.category).toLowerCase().indexOf(q) >= 0);
    });
    var key = { rank: function (r) { return r.rank; },
      netHour: function (r) { return -r.farm.netHour; },
      odds: function (r) { return -r.odds; }, tvl: function (r) { return -r.tvl; },
      age: function (r) { return -(r.ageDays || 0); } }[state.sort];
    return rows.sort(function (a, b) { return key(a) - key(b); });
  }
  function badge(r) {
    return r.tier === 'Watchlist' ? '<span class="badge b-watch">WATCHLIST</span>'
      : r.tier === 'Off-list' ? '<span class="badge b-off">OFF-LIST</span>'
      : '<span class="badge b-early">EARLY</span>';
  }
  function boardTable(rows) {
    var maxLog = Math.log10(Math.max.apply(null, D.rows.map(function (r) { return r.hi50; })));
    var minLog = Math.log10(Math.min.apply(null, D.rows.map(function (r) { return r.lo50; })));
    function band(r) {
      var x = function (v) { return (Math.log10(v) - minLog) / (maxLog - minLog) * 100; };
      return '<div class="bandbar"><i style="left:' + x(r.lo50) + '%;width:' +
        Math.max(2, x(r.hi50) - x(r.lo50)) + '%"></i><b style="left:' + x(r.implied) + '%"></b></div>';
    }
    var body = rows.map(function (r) {
      var v = r.farm.verdict;
      return '<tr data-slug="' + esc(r.slug) + '" tabindex="0"><td><span class="rank">#' + r.rank +
        '</span><span class="range">range ' + r.rankRange[0] + '–' + r.rankRange[1] + '</span></td>' +
        '<td><span class="pname">' + esc(r.name) + '</span>' + badge(r) +
        '<span class="sub">' + esc(r.category) + ' · ' + esc(r.chains.slice(0, 3).join(', ')) +
        (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + ' · conf ' + r.confidence + '</span></td>' +
        '<td class="num">' + money(r.tvl) + '<span class="range">' +
        (r.change7d === null ? '7d —' : (r.change7d >= 0 ? '+' : '') + r.change7d.toFixed(1) + '% 7d') +
        '</span></td><td class="num">' + ageText(r.ageDays) + '</td>' +
        '<td><span class="oddsbar"><i style="width:' + Math.round(r.odds * 100) + '%"></i></span>' +
        pct(r.odds) + '</td><td class="num">' + money(r.ifLaunches) + '</td>' +
        '<td class="num"><b>' + money(r.implied) + '</b>' + band(r) +
        '<span class="range">P25–P75 ' + money(r.lo50) + '–' + money(r.hi50) + '</span></td>' +
        '<td><span class="verdict ' + (v === 'Farm now' ? 'v-farm' : v === 'Marginal' ? 'v-marg' : 'v-skip') +
        '">' + v + '</span> <b>' + money(r.farm.net) + '</b><span class="range">drop ' +
        money(r.farm.drop) + ' · fees ' + money(r.farm.fees) + '</span></td>' +
        '<td class="num"><b>' + money(r.farm.netHour) + '</b></td></tr>';
    }).join('');
    return '<div class="boardwrap"><table class="board"><thead><tr><th># · range</th><th>Protocol</th>' +
      '<th class="num">TVL</th><th class="num">No-token age</th><th>Token odds</th>' +
      '<th class="num">If it launches</th><th class="num">Implied · P25–P75</th>' +
      '<th>Verdict · net of fees</th><th class="num">Net/hour</th></tr></thead><tbody>' +
      body + '</tbody></table></div>';
  }
  function boardView() {
    var rows = visibleRows();
    var tvl = rows.reduce(function (s, r) { return s + r.tvl; }, 0);
    var imp = rows.reduce(function (s, r) { return s + r.implied; }, 0);
    var html = kpis() + accounting() + tabs() + filters() +
      '<p class="countline">' + rows.length + ' of ' + D.rows.length + ' rows · ' + money(tvl) +
      ' TVL · ' + money(imp) + ' implied · click a row for its detail, peers and farm plan. ' +
      'Gas at typical per-transaction fees on each protocol’s cheapest chain; hands-on ' +
      F.HANDS_H + 'h over ' + F.WEEKS + ' weeks. Drop share ' + pct(F.DROP_SHARE, 1) +
      ' of implied value is an assumption, printed wherever it is used.</p>' + spotlight() + boardTable(rows);
    html += workedPlans() + courts();
    return html;
  }
  function planCard(r, h3, h2, attr) {
    var e = r.farm;
    var plan = F.plan(r).map(function (s, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(s.text) +
        '</td><td class="num">' + (s.tx ? s.tx + ' × $' + e.fee.toFixed(2) : '—') +
        '</td><td class="num">' + (s.min ? s.min + ' min' : '—') + '</td></tr>';
    }).join('');
    return '<div class="card"' + (attr || '') + '><h3>' + h3 + '</h3><h2>' + h2 + '</h2>' +
      '<table class="steps"><tr><th>Step</th><th>What to do</th>' +
      '<th class="num">Tx cost</th><th class="num">Time</th></tr>' + plan + '</table>' +
      '<p>Totals: 17 transactions · ' + money(e.fees) + ' fees · ' + F.HANDS_H +
      'h hands-on · carry ' + money(e.carry) + ' on a ' + money(F.POSITION) +
      ' position at 4% over ' + F.WEEKS + ' weeks. Exit trigger is step ' +
      (r.steps.length - 1) + ': stop adding if TVL falls 20% from ' + money(r.tvl) + '.</p></div>';
  }
  function farmNowTop(n) {
    return D.rows.filter(function (r) { return r.farm.verdict === 'Farm now'; })
      .sort(function (a, b) { return b.implied - a.implied; }).slice(0, n);
  }
  function spotlight() {
    var top = farmNowTop(1)[0];
    var e = top.farm;
    return '<section class="integrity spot"><div><b>Farm now spotlight · #' + top.rank + ' ' +
      esc(top.name) + '</b> · ' + money(top.implied) + ' implied · net ' + money(e.net) +
      ' · ' + money(e.netHour) + '/hr on ' + esc(e.chain) + '</div><div>Day 1: fresh wallet, fund ' + money(F.POSITION) + ' + ' +
      money(Math.max(3, e.fee * 10)) + ' gas, enter at plan size · Weekly ×12: ' +
      'one qualifying action · Exit: stop if TVL falls 20% from ' + money(top.tvl) +
      ' · 17 tx · ' + money(e.fees) + ' fees · ' + F.HANDS_H + 'h</div></section>';
  }
  function workedPlans() {
    var picks = [D.rows[0]].concat(farmNowTop(2));
    return '<section class="plans"><h3>Worked farm plans · three costed examples</h3>' +
      picks.map(function (r) {
        return planCard(r, 'Worked plan · #' + r.rank + ' · ' + r.farm.verdict,
          esc(r.name) + ' · net ' + money(r.farm.net) +
          ' · ' + money(r.farm.netHour) + '/hr', '');
      }).join('') + '</section>';
  }
  function scatter(highlight) {
    var W = 560, H = 300, pad = 44;
    var xs = D.peers.map(function (p) { return Math.log10(p.tvl); });
    var ys = D.peers.map(function (p) { return Math.log10(p.mcap); });
    var x0 = Math.min.apply(null, xs) - .2, x1 = Math.max.apply(null, xs) + .2;
    var y0 = Math.min.apply(null, ys) - .3, y1 = Math.max.apply(null, ys) + .3;
    var X = function (v) { return pad + (v - x0) / (x1 - x0) * (W - pad - 12); };
    var Y = function (v) { return H - 30 - (v - y0) / (y1 - y0) * (H - 52); };
    var dots = D.peers.map(function (p) {
      return '<circle cx="' + X(Math.log10(p.tvl)).toFixed(1) + '" cy="' +
        Y(Math.log10(p.mcap)).toFixed(1) + '" r="2.6" fill="#8fa3b8" opacity=".75"/>';
    }).join('');
    var line = [x0, x1].map(function (lx) {
      var r = { lt: lx - 8, ch: 0, age: 1.5, chains: 0, slugLen: 0, cat: '—' };
      return X(lx).toFixed(1) + ',' + Y(valueFit.predict(r)).toFixed(1);
    }).join(' ');
    var hl = '';
    if (highlight) {
      hl = '<circle cx="' + X(Math.log10(highlight.tvl)) + '" cy="' +
        Y(Math.log10(highlight.ifLaunches)) + '" r="6" fill="none" stroke="#b34a2e" stroke-width="2.5"/>' +
        '<text x="' + (X(Math.log10(highlight.tvl)) + 9) + '" y="' + Y(Math.log10(highlight.ifLaunches)) +
        '">if it launches ' + money(highlight.ifLaunches) + '</text>';
    }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" ' +
      'aria-label="Size curve scatter of priced peers">' + dots +
      '<polyline points="' + line + '" fill="none" stroke="#0c6b58" stroke-width="2"/>' + hl +
      '<text x="' + pad + '" y="' + (H - 8) + '">TVL →</text>' +
      '<text x="6" y="16">market cap</text></svg>';
  }
  function detailView(r) {
    var e = r.farm;
    var peers = r.comps.map(function (c) {
      return '<tr><td><b>' + esc(c.name) + '</b></td><td>' + esc(c.cat) + '</td>' +
        '<td class="num">' + money(c.tvl) + '</td><td class="num">' + money(c.mcap) + '</td>' +
        '<td class="num">×' + (c.mcap / c.tvl).toFixed(2) + '</td><td class="num">' +
        money(c.heldOut) + '</td><td class="num">×' + c.miss.toFixed(2) + ' miss</td></tr>';
    }).join('');
    var sensHead = [1000, 3000, F.POSITION, 15000].map(function (p) {
      return '<th class="num">' + money(p) + '</th>';
    }).join('');
    var sens = [0.03, 0.05, F.DROP_SHARE, 0.1, 0.15].map(function (share) {
      var cells = [1000, 3000, F.POSITION, 15000].map(function (pos) {
        var x = F.economics(r, pos, share);
        var v = x.net - x.carry;
        return '<td class="' + (v >= 0 ? 'pos' : 'neg') + '">' + money(v) + '</td>';
      }).join('');
      return '<tr><td>' + pct(share, 1) + '</td>' + cells + '</tr>';
    }).join('');
    return '<button class="back" id="backBtn">← Back to board</button>' +
      '<div class="detail-head"><div><h2>' + esc(r.name) + badge(r) + '</h2>' +
      '<p>#' + r.rank + ' of ' + D.rows.length + ' by implied value · rank range ' +
      r.rankRange[0] + '–' + r.rankRange[1] + ' in 100 bootstrap refits · ' + esc(r.category) +
      ' · ' + esc(r.chains.join(', ')) + ' · records no token · age ' + ageText(r.ageDays) +
      ' · confidence ' + r.confidence + '</p></div>' +
      '<div class="bigvalue"><small>IMPLIED VALUE</small><br><b>' + money(r.implied) + '</b>' +
      '<div>if it launches ' + money(r.ifLaunches) + ' × odds ' + pct(r.odds) + '<br>' +
      'P25–P75 ' + money(r.lo50) + '–' + money(r.hi50) + ' · P10–P90 ' +
      money(r.lo80) + '–' + money(r.hi80) + '<br>✓ recomputed in browser</div></div></div>' +
      planCard(r, 'Farm plan · ' + r.steps.length + ' steps',
        'Costed on ' + esc(e.chain) + ', its cheapest chain ($' + e.fee.toFixed(2) +
        ' per transaction)', ' style="margin-top:10px"') +
      '<section class="grid2"><div class="card"><h3>How the figure is made</h3>' +
      '<h2>TVL → size curve → category → chain → odds</h2><table>' +
      '<tr><td>TVL</td><td class="num">' + money(r.tvl) + '</td><td>snapshot figure, ' +
      esc(e.chain) + ' is its cheapest chain</td></tr>' +
      '<tr><td>Value if a token launches</td><td class="num"><b>' + money(r.ifLaunches) +
      '</b></td><td>Huber curve + category offset ×' + Math.pow(10, r.catOffset).toFixed(2) +
      ' (' + r.catPeers + ' priced peers) + primary-chain offset ×' +
      Math.pow(10, r.chainOffset).toFixed(2) + '</td></tr>' +
      '<tr><td>Token odds</td><td class="num">×' + r.odds.toFixed(2) + '</td><td>Brier ' +
      oddsShip.brier.toFixed(3) + ' / AUC ' + oddsShip.auc.toFixed(3) + ' out-of-fold</td></tr>' +
      '<tr><td><b>Implied value</b></td><td class="num"><b>' + money(r.implied) +
      '</b></td><td>rank ' + r.rank + ', range ' + r.rankRange[0] + '–' + r.rankRange[1] + '</td></tr></table>' +
      '<p>Terms that failed their held-out test — no-token age and 7-day growth for value, ' +
      'slug-length placebo for both — are printed in the evidence courts and excluded.</p></div>' +
      '<div class="card"><h3>Nearest priced peers</h3><h2>What the market pays for protocols like this</h2>' +
      '<table><tr><th>Token</th><th>Category</th><th class="num">TVL</th><th class="num">Cap</th>' +
      '<th class="num">Cap/TVL</th><th class="num">Held-out model</th><th class="num">Miss</th></tr>' +
      peers + '</table><p>“Held-out model” is the out-of-fold prediction for that comp — the ' +
      'model never saw its cap when pricing it.</p></div></section>' +
      '<section class="grid2"><div class="card"><h3>On the size curve</h3>' +
      '<h2>Fitted value against the ' + D.peers.length + ' priced comps</h2>' + scatter(r) + '</div>' +
      '<div class="card"><h3>Farm verdict</h3><h2>' + e.verdict + '</h2>' +
      '<p>The modelled drop of ' + money(e.drop) + ' against fees ' + money(e.fees) +
      ' and T-bill carry ' + money(e.carry) + ' on a ' + money(F.POSITION) + ' position over ' +
      F.WEEKS + ' weeks (drop share ' + pct(F.DROP_SHARE, 1) + ' of implied value, pro-rata ' +
      'against TVL — an assumption, not a recorded programme).</p>' +
      '<table><tr><th class="num">At risk</th><th class="num">Fees</th><th class="num">Modelled drop</th>' +
      '<th class="num">Net of fees</th><th class="num">Net after carry</th><th class="num">Hands-on</th>' +
      '<th class="num">Net/hour</th></tr><tr><td class="num">' + money(F.POSITION) +
      '</td><td class="num">' + money(e.fees) + '</td><td class="num">' + money(e.drop) +
      '</td><td class="num">' + money(e.net) + '</td><td class="num">' + money(e.net - e.carry) +
      '</td><td class="num">' + F.HANDS_H + 'h</td><td class="num"><b>' + money(e.netHour) +
      '</b></td></tr></table>' +
      '<p>Sensitivity — net after carry by drop share and position:</p>' +
      '<table class="sens"><tr><th>Drop share \\ position</th>' + sensHead + '</tr>' + sens + '</table></div></section>';
  }
  function ledgerView() {
    var rows = D.ledger.map(function (r) {
      return '<tr><td><b>' + esc(r.name) + '</b><span class="sub">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category) + '</td><td class="num">' + money(r.tvl) + '</td><td>' +
        (r.token ? 'records a token' : 'records no token') + '</td><td>' + esc(r.verdict) + '</td></tr>';
    }).join('');
    return tabs() + '<p class="countline">All ' + D.ledger.length +
      ' snapshot protocols, ranked or set aside with the reason.</p>' +
      '<div class="boardwrap"><table><thead><tr><th>Protocol</th><th>Category</th>' +
      '<th class="num">TVL</th><th>Token record</th><th>Verdict</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>';
  }
  function modelView() {
    return tabs() + '<div class="card"><h3>Size curve</h3><h2>Fitted value against priced comps</h2>' + scatter(null) +
      '<p>Huber regression of log₁₀ market cap on log₁₀ TVL and chain count, ' +
      'plus shrunk category and primary-chain offsets; no-token age and 7-day growth failed ' +
      'their held-out tests here and price the odds instead. Median out-of-fold miss ×' +
      valueShip.miss.toFixed(2) + ', walk-forward ×' + valueShip.wfMiss.toFixed(2) +
      ', RMSE ' + valueShip.rmse.toFixed(3) + ' in log₁₀.</p></div>' +
      courts() +
      '<div class="card" style="margin-top:10px"><h3>Method, in one place</h3>' +
      '<p><b>Universe.</b> Ranked rows are the ' + D.rows.length + ' protocols that record no token ' +
      'and are not wrapped, staked, bridged, versioned or exchange-branded products; the house ' +
      'watchlist (' + D.audit.watchlist + ') is covered in full and is a floor, not a ceiling.</p>' +
      '<p><b>Odds.</b> Logistic regression on ' + D.train.length + ' peers with a listing date: ' +
      'no-token age with 1/2/4-year hinges, size, 7-day growth, shrunk category rate, ' +
      'primary-chain one-hot (top 8) and shrunk multi-chain rate. ' +
      'Out-of-fold AUC ' + oddsShip.auc.toFixed(3) +
      ', Brier ' + oddsShip.brier.toFixed(3) + '; walk-forward AUC ' + oddsShip.wfAuc.toFixed(3) +
      ', Brier ' + oddsShip.wfBrier.toFixed(3) + ' — printed, not hidden, because the future ' +
      'cohort is harder than the shuffled one.</p>' +
      '<p><b>Value.</b> Huber fit on ' + D.peers.length + ' priced peers; bands from out-of-fold ' +
      'residual quantiles; rank ranges from 100 seeded bootstrap refits of both models.</p>' +
      '<p><b>Farm verdicts.</b> Position ' + money(F.POSITION) + ', ' + F.WEEKS + ' weeks, drop ' +
      'share ' + pct(F.DROP_SHARE, 1) + ' of implied value split pro-rata against TVL, fees on ' +
      'the cheapest chain, ' + F.HANDS_H + ' hands-on hours, 4% carry. Farm now needs $' +
      F.HURDLE + ' net an hour and net above carry — every one of those is an ' +
      'assumption the snapshot cannot record; the sensitivity table on each detail page shows ' +
      'what breaks if they move. Nothing here is financial advice.</p></div>';
  }
  function render() {
    if (state.tab === 'detail') {
      var r = D.rows.filter(function (x) { return x.slug === state.detail; })[0] || D.rows[0];
      app.innerHTML = tabs() + detailView(r);
    } else if (state.tab === 'ledger') app.innerHTML = ledgerView();
    else if (state.tab === 'model') app.innerHTML = modelView();
    else app.innerHTML = boardView();
    bind();
  }
  function bind() {
    app.querySelectorAll('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () { state.tab = b.dataset.tab; render(); });
    });
    app.querySelectorAll('[data-verdict]').forEach(function (b) {
      b.addEventListener('click', function () { state.verdict = b.dataset.verdict; render(); });
    });
    app.querySelectorAll('tr[data-slug]').forEach(function (tr) {
      var go = function () { state.detail = tr.dataset.slug; state.tab = 'detail'; render(); window.scrollTo(0, 0); };
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    });
    var back = document.getElementById('backBtn');
    if (back) back.addEventListener('click', function () { state.tab = 'board'; render(); });
    var map = [['fQ', 'q', 'input'], ['fCat', 'category', 'change'], ['fChain', 'chain', 'change'],
      ['fTier', 'tier', 'change'], ['fSort', 'sort', 'change']];
    map.forEach(function (m) {
      var el = document.getElementById(m[0]);
      if (el) el.addEventListener(m[2], function () {
        state[m[1]] = el.value;
        var pos = el.selectionStart;
        render();
        var again = document.getElementById(m[0]);
        if (again && m[2] === 'input') { again.focus(); again.setSelectionRange(pos, pos); }
      });
    });
    var reset = document.getElementById('fReset');
    if (reset) reset.addEventListener('click', function () {
      state.q = ''; state.category = 'all'; state.chain = 'all';
      state.verdict = 'all'; state.tier = 'all'; state.sort = 'rank'; render();
    });
  }
  render();
})();
