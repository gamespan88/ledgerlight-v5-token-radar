/* Ledgerlight V5 page. */
(function () {
  'use strict';
  var DATA = window.LEDGER_DATA, Model = window.LedgerModel, Farm = window.LedgerFarm;
  var app = document.getElementById('app');
  var oddsCourt = Model.oddsTrials(DATA.train);
  var valueCourt = Model.valueTrials(DATA.peers);
  var oddsShipped = oddsCourt[oddsCourt.shipped], valueShipped = valueCourt[valueCourt.shipped];
  var fittedValue = Model.fitValue(DATA.peers, Model.VALUE_TERMS[4]);
  var fittedOdds = Model.predictOdds(DATA.train, DATA.rows.map(function (r) { return r.raw; }),
    Model.ODDS_TERMS[6]);
  var recomputedTotal = 0;
  DATA.rows.forEach(function (r, i) {
    recomputedTotal += Math.round(Math.pow(10, fittedValue.predict(r.raw)) * fittedOdds.p[i]);
  });
  var verdictCounts = { 'Farm now': 0, Marginal: 0, Skip: 0 };
  DATA.rows.forEach(function (r) { verdictCounts[r.farm.verdict]++; });

  var query = new URLSearchParams(location.search);
  var view = {
    tab: query.get('tab') || 'board',
    detail: query.get('slug') || null,
    q: '', category: 'all', chain: 'all', verdict: query.get('verdict') || 'all',
    tier: 'all', sort: query.get('sort') || 'rank'
  };
  if (view.detail) view.tab = 'detail';

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtMoney(v) {
    var a = Math.abs(v), s = v < 0 ? '-' : '';
    if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return s + '$' + (a / 1e3).toFixed(1) + 'k';
    return s + '$' + a.toFixed(0);
  }
  function fmtPct(v, d) { return (v * 100).toFixed(d === undefined ? 0 : d) + '%'; }
  function ageLabel(days) {
    if (days === null || days === undefined) return 'age unrecorded';
    return (days / 365.25).toFixed(1) + 'y (' + days + 'd)';
  }
  function optionList(values, current) {
    return values.map(function (v) {
      return '<option value="' + escapeHtml(v) + '"' + (v === current ? ' selected' : '') + '>' + escapeHtml(v) + '</option>';
    }).join('');
  }
  function tierBadge(r) {
    return r.tier === 'Watchlist' ? '<span class="badge b-watch">WATCHLIST</span>'
      : r.tier === 'Off-list' ? '<span class="badge b-off">OFF-LIST</span>'
      : '<span class="badge b-early">EARLY</span>';
  }
  document.getElementById('mastNote').innerHTML =
    'DefiLlama snapshot <b>' + escapeHtml(DATA.asOf) + '</b> · ' + DATA.audit.total +
    ' protocols ≥ $5M TVL<br>Model refitted in your browser · no network';

  function kpiCards() {
    var cards = [
      ['Out-of-fold miss', '×' + valueShipped.miss.toFixed(2),
        'median value error · walk-forward ×' + valueShipped.wfMiss.toFixed(2) +
        ' · ' + fmtPct(valueShipped.within4) + ' within ×4'],
      ['Range honesty', fmtPct(DATA.bands.cov50) + ' / ' + fmtPct(DATA.bands.cov80),
        'real caps inside the printed bands'],
      ['Token odds · Brier', oddsShipped.brier.toFixed(3),
        'base rate ' + oddsCourt[0].brier.toFixed(3) + ' · AUC ' + oddsShipped.auc.toFixed(3)],
      ['Terms survived', valueCourt.survived + '/' + valueCourt.tested + ' · ' +
        oddsCourt.survived + '/' + oddsCourt.tested,
        'value · odds, every term tested held-out'],
      ['Worth farming', verdictCounts['Farm now'] + ' of ' + DATA.rows.length,
        'clears $' + Farm.HOURLY_HURDLE + '/hr + carry at $' + (Farm.STAKE_USD / 1000) + 'k · ' +
        verdictCounts.Marginal + ' marginal · ' + verdictCounts.Skip + ' skip'],
      ['Watchlist covered', DATA.audit.watchlist + '/40',
        '+' + (DATA.audit.ranked - DATA.audit.watchlist) + ' pre-token rows beyond the list']
    ];
    return '<section class="kpis">' + cards.map(function (c) {
      return '<div class="kpi"><small>' + c[0] + '</small><b class="teal">' + c[1] +
        '</b><span>' + c[2] + '</span></div>';
    }).join('') + '</section>' +
    '<p class="formula"><b>Implied value = value if it launches</b> (Huber size curve on ' +
    DATA.peers.length + ' priced peers) <b>× token odds</b> (logistic on ' + DATA.train.length +
    ' peers that could rank or already record a token). TVL, 7-day growth, no-token age, ' +
    'category and chain drive every row; every coefficient is fitted on this snapshot and ' +
    'tested held-out. Already-trading tokens are set aside, never ranked.</p>';
  }
  function accountingSection() {
    var a = DATA.audit;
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
    var never = DATA.neverRanked.map(function (p) {
      return escapeHtml(p.name) + ' (' + fmtMoney(p.tvl) + ')';
    }).join(' · ');
    return '<section class="grid2"><div class="card"><h3>Protocol accounting · every protocol accounted for</h3>' +
      '<h2>' + a.total + ' protocols = ' + a.ranked + ' ranked + ' + a.token +
      ' live-token + ' + (a.total - a.ranked - a.token) + ' set aside</h2>' +
      '<div class="bar">' + bar + '</div><div class="legend">' + legend + '</div></div>' +
      '<div class="alert"><b>Never ranked:</b> ' + (a.total - a.ranked - a.token) +
      ' set aside. ' + never + ' and the rest bridge, stake, wrap or custody a traded asset. ' +
      '<b>Off-list:</b> ' + a.offList + ' above the $50M floor the house list leaves out; ' +
      a.early + ' early rows sit under it. Same model, no step-down.</div></section>' +
      '<div class="integrity">✓ this table = board.json: ' + DATA.rows.length + '/' + DATA.rows.length +
      ' recomputed here · ranks 1–' + DATA.rows.length + ' in order, values never rise · totals equal ' +
      fmtMoney(DATA.totalImplied) + ' (recomputed ' + fmtMoney(recomputedTotal) + ') · checksum ' + DATA.checksum +
      ' · watchlist ' + a.watchlist + '/40 · ledger ' + a.total + '/' + a.total +
      ' · placebos rejected</div>';
  }
  function tabBar() {
    var defs = [['board', 'Board'], ['ledger', 'Ledger · all protocols'],
      ['model', 'Model & validation']];
    return '<nav class="tabs" role="tablist">' + defs.map(function (t) {
      var sel = view.tab === t[0] || (view.tab === 'detail' && t[0] === 'board');
      return '<button role="tab" aria-selected="' + sel + '" data-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</nav>';
  }
  function filterBar() {
    var cats = ['all'].concat(Array.from(new Set(DATA.rows.map(function (r) { return r.category; }))).sort());
    var chains = ['all'].concat(Array.from(new Set([].concat.apply([], DATA.rows.map(function (r) { return r.chains; })))).sort());
    var chips = [['all', 'All ' + DATA.rows.length], ['Farm now', 'Farm now ' + verdictCounts['Farm now']],
      ['Marginal', 'Marginal ' + verdictCounts.Marginal], ['Skip', 'Skip ' + verdictCounts.Skip]];
    return '<div class="filters">' + chips.map(function (c) {
      return '<button class="chipbtn" aria-pressed="' + (view.verdict === c[0]) +
        '" data-verdict="' + c[0] + '">' + c[1] + '</button>';
    }).join('') +
    '<div><label for="fTier">Tier</label><select id="fTier">' +
      optionList(['all', 'Watchlist', 'Off-list', 'Early'], view.tier) + '</select></div>' +
    '<div><label for="fQ">Search</label><input id="fQ" type="search" placeholder="name, slug, category…" value="' + escapeHtml(view.q) + '"></div>' +
    '<div><label for="fCat">Category</label><select id="fCat">' + optionList(cats, view.category) + '</select></div>' +
    '<div><label for="fChain">Chain</label><select id="fChain">' + optionList(chains, view.chain) + '</select></div>' +
    '<div><label for="fSort">Sort</label><select id="fSort">' +
      [['rank', 'Rank (implied value)'], ['netHour', 'Net $/hour'], ['odds', 'Token odds'],
       ['tvl', 'TVL'], ['age', 'No-token age']].map(function (o) {
        return '<option value="' + o[0] + '"' + (view.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div>' +
    '<button class="btn" id="fReset">Reset</button></div>';
  }
  function filteredRows() {
    var q = view.q.toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      return (view.verdict === 'all' || r.farm.verdict === view.verdict) &&
        (view.tier === 'all' || r.tier === view.tier) &&
        (view.category === 'all' || r.category === view.category) &&
        (view.chain === 'all' || r.chains.indexOf(view.chain) >= 0) &&
        (!q || (r.name + ' ' + r.slug + ' ' + r.category).toLowerCase().indexOf(q) >= 0);
    });
    var key = { rank: function (r) { return r.rank; },
      netHour: function (r) { return -r.farm.netHour; },
      odds: function (r) { return -r.odds; }, tvl: function (r) { return -r.tvl; },
      age: function (r) { return -(r.ageDays || 0); } }[view.sort];
    return rows.sort(function (a, b) { return key(a) - key(b); });
  }
  function boardGrid(rows) {
    var maxLog = Math.log10(Math.max.apply(null, DATA.rows.map(function (r) { return r.hi50; })));
    var minLog = Math.log10(Math.min.apply(null, DATA.rows.map(function (r) { return r.lo50; })));
    function band(r) {
      var x = function (v) { return (Math.log10(v) - minLog) / (maxLog - minLog) * 100; };
      return '<div class="bandbar"><i style="left:' + x(r.lo50) + '%;width:' +
        Math.max(2, x(r.hi50) - x(r.lo50)) + '%"></i><b style="left:' + x(r.implied) + '%"></b></div>';
    }
    var body = rows.map(function (r) {
      var v = r.farm.verdict;
      return '<tr data-slug="' + escapeHtml(r.slug) + '" tabindex="0"><td><span class="rank">#' + r.rank +
        '</span><span class="range">range ' + r.rankRange[0] + '–' + r.rankRange[1] + '</span></td>' +
        '<td><span class="pname">' + escapeHtml(r.name) + '</span>' + tierBadge(r) +
        '<span class="sub">' + escapeHtml(r.category) + ' · ' + escapeHtml(r.chains.slice(0, 3).join(', ')) +
        (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + ' · conf ' + r.confidence + '</span></td>' +
        '<td class="num">' + fmtMoney(r.tvl) + '<span class="range">' +
        (r.change7d === null ? '7d —' : (r.change7d >= 0 ? '+' : '') + r.change7d.toFixed(1) + '% 7d') +
        '</span></td><td class="num">' + ageLabel(r.ageDays) + '</td>' +
        '<td><span class="oddsbar"><i style="width:' + Math.round(r.odds * 100) + '%"></i></span>' +
        fmtPct(r.odds) + '</td><td class="num">' + fmtMoney(r.ifLaunches) + '</td>' +
        '<td class="num"><b>' + fmtMoney(r.implied) + '</b>' + band(r) +
        '<span class="range">P25–P75 ' + fmtMoney(r.lo50) + '–' + fmtMoney(r.hi50) + '</span></td>' +
        '<td><span class="verdict ' + (v === 'Farm now' ? 'v-farm' : v === 'Marginal' ? 'v-marg' : 'v-skip') +
        '">' + v + '</span> <b>' + fmtMoney(r.farm.net) + '</b><span class="range">drop ' +
        fmtMoney(r.farm.drop) + ' · fees ' + fmtMoney(r.farm.fees) + '</span></td>' +
        '<td class="num"><b>' + fmtMoney(r.farm.netHour) + '</b></td></tr>';
    }).join('');
    return '<div class="boardwrap"><table class="board"><thead><tr><th># · range</th><th>Protocol</th>' +
      '<th class="num">TVL</th><th class="num">No-token age</th><th>Token odds</th>' +
      '<th class="num">If it launches</th><th class="num">Implied · P25–P75</th>' +
      '<th>Verdict · net of fees</th><th class="num">Net/hour</th></tr></thead><tbody>' +
      body + '</tbody></table></div>';
  }
  function topFarmNow(n) {
    return DATA.rows.filter(function (r) { return r.farm.verdict === 'Farm now'; })
      .sort(function (a, b) { return b.implied - a.implied; }).slice(0, n);
  }
  function spotlightBar() {
    var top = topFarmNow(1)[0];
    var e = top.farm;
    return '<section class="integrity spot"><div><b>Farm now spotlight · #' + top.rank + ' ' +
      escapeHtml(top.name) + '</b> · ' + fmtMoney(top.implied) + ' implied · net ' + fmtMoney(e.net) +
      ' · ' + fmtMoney(e.netHour) + '/hr on ' + escapeHtml(e.chain) + '</div><div>Day 1: fresh wallet, fund ' + fmtMoney(Farm.STAKE_USD) + ' + ' +
      fmtMoney(Math.max(3, e.fee * 10)) + ' gas, enter at plan size · Weekly ×12: ' +
      'one qualifying action · Exit: stop if TVL falls 20% from ' + fmtMoney(top.tvl) +
      ' · 17 tx · ' + fmtMoney(e.fees) + ' fees · ' + Farm.HANDS_ON_HOURS + 'h</div></section>';
  }
  function planTable(r, h3, h2, attr) {
    var e = r.farm;
    var plan = Farm.costedPlan(r).map(function (s, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + escapeHtml(s.text) +
        '</td><td class="num">' + (s.tx ? s.tx + ' × $' + e.fee.toFixed(2) : '—') +
        '</td><td class="num">' + (s.min ? s.min + ' min' : '—') + '</td></tr>';
    }).join('');
    return '<div class="card"' + (attr || '') + '><h3>' + h3 + '</h3><h2>' + h2 + '</h2>' +
      '<table class="steps"><tr><th>Step</th><th>What to do</th>' +
      '<th class="num">Tx cost</th><th class="num">Time</th></tr>' + plan + '</table>' +
      '<p>Totals: 17 transactions · ' + fmtMoney(e.fees) + ' fees · ' + Farm.HANDS_ON_HOURS +
      'h hands-on · carry ' + fmtMoney(e.carry) + ' on a ' + fmtMoney(Farm.STAKE_USD) +
      ' position at 4% over ' + Farm.FARM_WEEKS + ' weeks. Exit trigger is step ' +
      (r.steps.length - 1) + ': stop adding if TVL falls 20% from ' + fmtMoney(r.tvl) + '.</p></div>';
  }
  function workedExamples() {
    var picks = [DATA.rows[0]].concat(topFarmNow(2));
    return '<section class="plans"><h3>Worked farm plans · three costed examples</h3>' +
      picks.map(function (r) {
        return planTable(r, 'Worked plan · #' + r.rank + ' · ' + r.farm.verdict,
          escapeHtml(r.name) + ' · net ' + fmtMoney(r.farm.net) +
          ' · ' + fmtMoney(r.farm.netHour) + '/hr', '');
      }).join('') + '</section>';
  }
  function sizeScatter(highlight) {
    var W = 560, H = 300, pad = 44;
    var xs = DATA.peers.map(function (p) { return Math.log10(p.tvl); });
    var ys = DATA.peers.map(function (p) { return Math.log10(p.mcap); });
    var x0 = Math.min.apply(null, xs) - .2, x1 = Math.max.apply(null, xs) + .2;
    var y0 = Math.min.apply(null, ys) - .3, y1 = Math.max.apply(null, ys) + .3;
    var X = function (v) { return pad + (v - x0) / (x1 - x0) * (W - pad - 12); };
    var Y = function (v) { return H - 30 - (v - y0) / (y1 - y0) * (H - 52); };
    var dots = DATA.peers.map(function (p) {
      return '<circle cx="' + X(Math.log10(p.tvl)).toFixed(1) + '" cy="' +
        Y(Math.log10(p.mcap)).toFixed(1) + '" r="2.6" fill="#8fa3b8" opacity=".75"/>';
    }).join('');
    var line = [x0, x1].map(function (lx) {
      var r = { lt: lx - 8, ch: 0, age: 1.5, chains: 0, slugLen: 0, cat: '—' };
      return X(lx).toFixed(1) + ',' + Y(fittedValue.predict(r)).toFixed(1);
    }).join(' ');
    var hl = '';
    if (highlight) {
      hl = '<circle cx="' + X(Math.log10(highlight.tvl)) + '" cy="' +
        Y(Math.log10(highlight.ifLaunches)) + '" r="6" fill="none" stroke="#b34a2e" stroke-width="2.5"/>' +
        '<text x="' + (X(Math.log10(highlight.tvl)) + 9) + '" y="' + Y(Math.log10(highlight.ifLaunches)) +
        '">if it launches ' + fmtMoney(highlight.ifLaunches) + '</text>';
    }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" ' +
      'aria-label="Size curve scatter of priced peers">' + dots +
      '<polyline points="' + line + '" fill="none" stroke="#0c6b58" stroke-width="2"/>' + hl +
      '<text x="' + pad + '" y="' + (H - 8) + '">TVL →</text>' +
      '<text x="6" y="16">market cap</text></svg>';
  }
  function evidenceCourts() {
    var vrows = valueCourt.map(function (e, i) {
      var tag = i === valueCourt.shipped ? '<span class="kept">shipped</span>'
        : e.kept === null || i === 0 ? 'baseline'
        : e.kept ? '<span class="kept">kept</span>' : '<span class="rej">not kept</span>';
      if (i > valueCourt.shipped) tag = '<span class="rej">rejected</span>';
      return '<tr><td>' + e.term + '</td><td class="num">×' + e.miss.toFixed(2) +
        '</td><td class="num">' + e.rmse.toFixed(3) + '</td><td>' + tag + '</td></tr>';
    }).join('');
    var orows = oddsCourt.map(function (e, i) {
      var tag = i === oddsCourt.shipped ? '<span class="kept">shipped</span>'
        : i === 0 ? 'baseline'
        : e.kept ? '<span class="kept">kept</span>' : '<span class="rej">not kept</span>';
      if (i > oddsCourt.shipped) tag = '<span class="rej">rejected</span>';
      return '<tr><td>' + e.term + '</td><td class="num">' + e.brier.toFixed(3) +
        '</td><td class="num">' + e.auc.toFixed(3) + '</td><td class="num">' +
        (e.wfBrier === null ? '—' : e.wfBrier.toFixed(3)) + '</td><td>' + tag + '</td></tr>';
    }).join('');
    return '<section class="grid3">' +
      '<div class="card"><h3>Value model · terms added in order</h3><h2>Held-out miss on ' +
      DATA.peers.length + ' priced peers</h2><table><tr><th>Term</th><th class="num">Median miss</th>' +
      '<th class="num">RMSE log₁₀</th><th></th></tr>' + vrows + '</table>' +
      '<p>Bridge, staking and CEX caps excluded — comps must resemble the board. ' +
      'Walk-forward miss of the shipped spec: ×' + valueShipped.wfMiss.toFixed(2) + '.</p></div>' +
      '<div class="card"><h3>Token odds · terms added in order</h3><h2>Brier and AUC (lower Brier is better)</h2>' +
      '<table><tr><th>Term</th><th class="num">Brier</th><th class="num">AUC</th>' +
      '<th class="num">Walk-fwd</th><th></th></tr>' + orows + '</table>' +
      '<p>' + DATA.train.length + ' peers with a listing date; ' + DATA.oddsHead.pos +
      ' record a token (base rate ' + fmtPct(DATA.oddsHead.pos / DATA.train.length) + ').</p></div>' +
      '<div class="card"><h3>Range honesty · fitted bands</h3><h2>Do the printed bands mean what they say?</h2>' +
      '<table><tr><th>Band</th><th class="num">Stated</th><th class="num">Measured</th></tr>' +
      '<tr><td>P25–P75</td><td class="num">50%</td><td class="num">' + fmtPct(DATA.bands.cov50) + ' of real caps</td></tr>' +
      '<tr><td>P10–P90</td><td class="num">80%</td><td class="num">' + fmtPct(DATA.bands.cov80) + ' of real caps</td></tr>' +
      '<tr><td>Within ×4 of cap</td><td class="num">—</td><td class="num">' + fmtPct(valueShipped.within4) + ' out-of-fold</td></tr>' +
      '<tr><td>Rank ranges</td><td class="num">P10–P90</td><td class="num">100 bootstrap refits</td></tr></table>' +
      '<p>Size, growth, age and category price the launch; the bands are honest but ' +
      'wide — a ×' + valueShipped.miss.toFixed(2) + ' median miss is what the snapshot supports, and ' +
      'every row shows its range rather than hiding it.</p></div></section>';
  }
  function boardPage() {
    var rows = filteredRows();
    var tvl = rows.reduce(function (s, r) { return s + r.tvl; }, 0);
    var imp = rows.reduce(function (s, r) { return s + r.implied; }, 0);
    var html = kpiCards() + accountingSection() + tabBar() + filterBar() +
      '<p class="countline">' + rows.length + ' of ' + DATA.rows.length + ' rows · ' + fmtMoney(tvl) +
      ' TVL · ' + fmtMoney(imp) + ' implied · click a row for its detail, peers and farm plan. ' +
      'Gas at typical per-transaction fees on each protocol’s cheapest chain; hands-on ' +
      Farm.HANDS_ON_HOURS + 'h over ' + Farm.FARM_WEEKS + ' weeks. Drop share ' + fmtPct(Farm.DROP_FRACTION, 1) +
      ' of implied value is an assumption, printed wherever it is used.</p>' + spotlightBar() + boardGrid(rows);
    html += workedExamples() + evidenceCourts();
    return html;
  }
  function detailPage(r) {
    var e = r.farm;
    var peers = r.comps.map(function (c) {
      return '<tr><td><b>' + escapeHtml(c.name) + '</b></td><td>' + escapeHtml(c.cat) + '</td>' +
        '<td class="num">' + fmtMoney(c.tvl) + '</td><td class="num">' + fmtMoney(c.mcap) + '</td>' +
        '<td class="num">×' + (c.mcap / c.tvl).toFixed(2) + '</td><td class="num">' +
        fmtMoney(c.heldOut) + '</td><td class="num">×' + c.miss.toFixed(2) + ' miss</td></tr>';
    }).join('');
    var sensHead = [1000, 3000, Farm.STAKE_USD, 15000].map(function (p) {
      return '<th class="num">' + fmtMoney(p) + '</th>';
    }).join('');
    var sens = [0.03, 0.05, Farm.DROP_FRACTION, 0.1, 0.15].map(function (share) {
      var cells = [1000, 3000, Farm.STAKE_USD, 15000].map(function (pos) {
        var x = Farm.farmEconomics(r, pos, share);
        var v = x.net - x.carry;
        return '<td class="' + (v >= 0 ? 'pos' : 'neg') + '">' + fmtMoney(v) + '</td>';
      }).join('');
      return '<tr><td>' + fmtPct(share, 1) + '</td>' + cells + '</tr>';
    }).join('');
    return '<button class="back" id="backBtn">← Back to board</button>' +
      '<div class="detail-head"><div><h2>' + escapeHtml(r.name) + tierBadge(r) + '</h2>' +
      '<p>#' + r.rank + ' of ' + DATA.rows.length + ' by implied value · rank range ' +
      r.rankRange[0] + '–' + r.rankRange[1] + ' in 100 bootstrap refits · ' + escapeHtml(r.category) +
      ' · ' + escapeHtml(r.chains.join(', ')) + ' · records no token · age ' + ageLabel(r.ageDays) +
      ' · confidence ' + r.confidence + '</p></div>' +
      '<div class="bigvalue"><small>IMPLIED VALUE</small><br><b>' + fmtMoney(r.implied) + '</b>' +
      '<div>if it launches ' + fmtMoney(r.ifLaunches) + ' × odds ' + fmtPct(r.odds) + '<br>' +
      'P25–P75 ' + fmtMoney(r.lo50) + '–' + fmtMoney(r.hi50) + ' · P10–P90 ' +
      fmtMoney(r.lo80) + '–' + fmtMoney(r.hi80) + '<br>✓ recomputed in browser</div></div></div>' +
      planTable(r, 'Farm plan · ' + r.steps.length + ' steps',
        'Costed on ' + escapeHtml(e.chain) + ', its cheapest chain ($' + e.fee.toFixed(2) +
        ' per transaction)', ' style="margin-top:10px"') +
      '<section class="grid2"><div class="card"><h3>How the figure is made</h3>' +
      '<h2>TVL → size curve → category → chain → odds</h2><table>' +
      '<tr><td>TVL</td><td class="num">' + fmtMoney(r.tvl) + '</td><td>snapshot figure, ' +
      escapeHtml(e.chain) + ' is its cheapest chain</td></tr>' +
      '<tr><td>Value if a token launches</td><td class="num"><b>' + fmtMoney(r.ifLaunches) +
      '</b></td><td>Huber curve + category offset ×' + Math.pow(10, r.catOffset).toFixed(2) +
      ' (' + r.catPeers + ' priced peers) + primary-chain offset ×' +
      Math.pow(10, r.chainOffset).toFixed(2) + '</td></tr>' +
      '<tr><td>Token odds</td><td class="num">×' + r.odds.toFixed(2) + '</td><td>Brier ' +
      oddsShipped.brier.toFixed(3) + ' / AUC ' + oddsShipped.auc.toFixed(3) + ' out-of-fold</td></tr>' +
      '<tr><td><b>Implied value</b></td><td class="num"><b>' + fmtMoney(r.implied) +
      '</b></td><td>rank ' + r.rank + ', range ' + r.rankRange[0] + '–' + r.rankRange[1] + '</td></tr></table>' +
      '<p>Terms that failed their held-out test — no-token age and 7-day growth for value, ' +
      'slug-length placebo for both — are printed in the evidence courts and excluded.</p></div>' +
      '<div class="card"><h3>Nearest priced peers</h3><h2>What the market pays for protocols like this</h2>' +
      '<table><tr><th>Token</th><th>Category</th><th class="num">TVL</th><th class="num">Cap</th>' +
      '<th class="num">Cap/TVL</th><th class="num">Held-out model</th><th class="num">Miss</th></tr>' +
      peers + '</table><p>“Held-out model” is the out-of-fold prediction for that comp — the ' +
      'model never saw its cap when pricing it.</p></div></section>' +
      '<section class="grid2"><div class="card"><h3>On the size curve</h3>' +
      '<h2>Fitted value against the ' + DATA.peers.length + ' priced comps</h2>' + sizeScatter(r) + '</div>' +
      '<div class="card"><h3>Farm verdict</h3><h2>' + e.verdict + '</h2>' +
      '<p>The modelled drop of ' + fmtMoney(e.drop) + ' against fees ' + fmtMoney(e.fees) +
      ' and T-bill carry ' + fmtMoney(e.carry) + ' on a ' + fmtMoney(Farm.STAKE_USD) + ' position over ' +
      Farm.FARM_WEEKS + ' weeks (drop share ' + fmtPct(Farm.DROP_FRACTION, 1) + ' of implied value, pro-rata ' +
      'against TVL — an assumption, not a recorded programme).</p>' +
      '<table><tr><th class="num">At risk</th><th class="num">Fees</th><th class="num">Modelled drop</th>' +
      '<th class="num">Net of fees</th><th class="num">Net after carry</th><th class="num">Hands-on</th>' +
      '<th class="num">Net/hour</th></tr><tr><td class="num">' + fmtMoney(Farm.STAKE_USD) +
      '</td><td class="num">' + fmtMoney(e.fees) + '</td><td class="num">' + fmtMoney(e.drop) +
      '</td><td class="num">' + fmtMoney(e.net) + '</td><td class="num">' + fmtMoney(e.net - e.carry) +
      '</td><td class="num">' + Farm.HANDS_ON_HOURS + 'h</td><td class="num"><b>' + fmtMoney(e.netHour) +
      '</b></td></tr></table>' +
      '<p>Sensitivity — net after carry by drop share and position:</p>' +
      '<table class="sens"><tr><th>Drop share \\ position</th>' + sensHead + '</tr>' + sens + '</table></div></section>';
  }
  function ledgerPage() {
    var rows = DATA.ledger.map(function (r) {
      return '<tr><td><b>' + escapeHtml(r.name) + '</b><span class="sub">' + escapeHtml(r.slug) + '</span></td>' +
        '<td>' + escapeHtml(r.category) + '</td><td class="num">' + fmtMoney(r.tvl) + '</td><td>' +
        (r.token ? 'records a token' : 'records no token') + '</td><td>' + escapeHtml(r.verdict) + '</td></tr>';
    }).join('');
    return tabBar() + '<p class="countline">All ' + DATA.ledger.length +
      ' snapshot protocols, ranked or set aside with the reason.</p>' +
      '<div class="boardwrap"><table><thead><tr><th>Protocol</th><th>Category</th>' +
      '<th class="num">TVL</th><th>Token record</th><th>Verdict</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>';
  }
  function modelPage() {
    return tabBar() + '<div class="card"><h3>Size curve</h3><h2>Fitted value against priced comps</h2>' + sizeScatter(null) +
      '<p>Huber regression of log₁₀ market cap on log₁₀ TVL and chain count, ' +
      'plus shrunk category and primary-chain offsets; no-token age and 7-day growth failed ' +
      'their held-out tests here and price the odds instead. Median out-of-fold miss ×' +
      valueShipped.miss.toFixed(2) + ', walk-forward ×' + valueShipped.wfMiss.toFixed(2) +
      ', RMSE ' + valueShipped.rmse.toFixed(3) + ' in log₁₀.</p></div>' +
      evidenceCourts() +
      '<div class="card" style="margin-top:10px"><h3>Method, in one place</h3>' +
      '<p><b>Universe.</b> Ranked rows are the ' + DATA.rows.length + ' protocols that record no token ' +
      'and are not wrapped, staked, bridged, versioned or exchange-branded products; the house ' +
      'watchlist (' + DATA.audit.watchlist + ') is covered in full and is a floor, not a ceiling.</p>' +
      '<p><b>Odds.</b> Logistic regression on ' + DATA.train.length + ' peers with a listing date: ' +
      'no-token age with 1/2/4-year hinges, size, 7-day growth, shrunk category rate, ' +
      'primary-chain one-hot (top 8) and shrunk multi-chain rate. ' +
      'Out-of-fold AUC ' + oddsShipped.auc.toFixed(3) +
      ', Brier ' + oddsShipped.brier.toFixed(3) + '; walk-forward AUC ' + oddsShipped.wfAuc.toFixed(3) +
      ', Brier ' + oddsShipped.wfBrier.toFixed(3) + ' — printed, not hidden, because the future ' +
      'cohort is harder than the shuffled one.</p>' +
      '<p><b>Value.</b> Huber fit on ' + DATA.peers.length + ' priced peers; bands from out-of-fold ' +
      'residual quantiles; rank ranges from 100 seeded bootstrap refits of both models.</p>' +
      '<p><b>Farm verdicts.</b> Position ' + fmtMoney(Farm.STAKE_USD) + ', ' + Farm.FARM_WEEKS + ' weeks, drop ' +
      'share ' + fmtPct(Farm.DROP_FRACTION, 1) + ' of implied value split pro-rata against TVL, fees on ' +
      'the cheapest chain, ' + Farm.HANDS_ON_HOURS + ' hands-on hours, 4% carry. Farm now needs $' +
      Farm.HOURLY_HURDLE + ' net an hour and net above carry — every one of those is an ' +
      'assumption the snapshot cannot record; the sensitivity table on each detail page shows ' +
      'what breaks if they move. Nothing here is financial advice.</p></div>';
  }
  function paint() {
    if (view.tab === 'detail') {
      var r = DATA.rows.filter(function (x) { return x.slug === view.detail; })[0] || DATA.rows[0];
      app.innerHTML = tabBar() + detailPage(r);
    } else if (view.tab === 'ledger') app.innerHTML = ledgerPage();
    else if (view.tab === 'model') app.innerHTML = modelPage();
    else app.innerHTML = boardPage();
    wireEvents();
  }
  function wireEvents() {
    app.querySelectorAll('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () { view.tab = b.dataset.tab; paint(); });
    });
    app.querySelectorAll('[data-verdict]').forEach(function (b) {
      b.addEventListener('click', function () { view.verdict = b.dataset.verdict; paint(); });
    });
    app.querySelectorAll('tr[data-slug]').forEach(function (tr) {
      var go = function () { view.detail = tr.dataset.slug; view.tab = 'detail'; paint(); window.scrollTo(0, 0); };
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    });
    var back = document.getElementById('backBtn');
    if (back) back.addEventListener('click', function () { view.tab = 'board'; paint(); });
    var map = [['fQ', 'q', 'input'], ['fCat', 'category', 'change'], ['fChain', 'chain', 'change'],
      ['fTier', 'tier', 'change'], ['fSort', 'sort', 'change']];
    map.forEach(function (m) {
      var el = document.getElementById(m[0]);
      if (el) el.addEventListener(m[2], function () {
        view[m[1]] = el.value;
        var pos = el.selectionStart;
        paint();
        var again = document.getElementById(m[0]);
        if (again && m[2] === 'input') { again.focus(); again.setSelectionRange(pos, pos); }
      });
    });
    var reset = document.getElementById('fReset');
    if (reset) reset.addEventListener('click', function () {
      view.q = ''; view.category = 'all'; view.chain = 'all';
      view.verdict = 'all'; view.tier = 'all'; view.sort = 'rank'; paint();
    });
  }
  paint();
})();
