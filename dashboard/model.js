/* Ledgerlight V5 scoring core — the same file the page loads and main.ts requires.
   Odds and value are fitted here from the sealed snapshot, with every term
   tested held-out before it ships. Nothing here touches the network or the
   clock: the only randomness is a fixed-seed bootstrap. */
(function (g) {
  'use strict';

  /* Protocols these categories describe are never launch candidates: they
     wrap, stake, bridge or custody an asset that already trades. */
  var WRAPPED_CATEGORIES = { Bridge: 1, 'Canonical Bridge': 1, 'Liquid Staking': 1,
    'Liquid Restaking': 1, 'Restaked BTC': 1, CEX: 1 };
  var VERSION_SUFFIX = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  var WRAPPED_NAME_WORD = /\b(wrapped|staked|staking)\b/i;
  var EXCHANGE_NAME_HEAD = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
  var MS_PER_DAY = 86400000;

  function asNum(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function recordsToken(p) { return !!(p.gecko_id || p.symbol); }
  function ageInDays(p, asOfMs) {
    if (!p.listed_at) return null;
    var t = Date.parse(String(p.listed_at).slice(0, 10) + 'T00:00:00Z');
    return isFinite(t) ? Math.max(0, Math.round((asOfMs - t) / MS_PER_DAY)) : null;
  }
  function exclusionReason(p) {
    if (recordsToken(p)) return 'token recorded';
    if (WRAPPED_CATEGORIES[p.category]) return 'wrapped / staked / bridge / CEX';
    if (VERSION_SUFFIX.test(p.name || '')) return 'version tail';
    if (WRAPPED_NAME_WORD.test(p.name || '') || EXCHANGE_NAME_HEAD.test(p.name || '')) return 'wrapped / exchange name';
    return null;
  }
  function features(p, asOfMs) {
    var days = ageInDays(p, asOfMs);
    var age = days === null ? 1.5 : Math.min(days / 365.25, 6);
    return {
      lt: Math.log10(Math.max(1, asNum(p.tvl_usd, 0))) - 8,
      age: age, ageH1: Math.max(0, age - 1), ageH2: Math.max(0, age - 2),
      ageH4: Math.max(0, age - 4),
      ch: clamp(asNum(p.change_7d, 0), -40, 40) / 20, /* 7d change, winsorised ±40pp */
      chains: Math.log1p((p.chains || []).length),
      cat: p.category || 'Uncategorised',
      chainList: (p.chains && p.chains.length) ? p.chains.slice() : ['?'],
      primary: (p.chains && p.chains[0]) || '?',
      slugLen: String(p.slug).length / 20
    };
  }
  function dotProduct(a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }
  function solveLinear(A, b) {
    var n = b.length, i, j, k;
    for (i = 0; i < n; i++) {
      var pivotRow = i;
      for (k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[pivotRow][i])) pivotRow = k;
      var rowA = A[i]; A[i] = A[pivotRow]; A[pivotRow] = rowA;
      var rowB = b[i]; b[i] = b[pivotRow]; b[pivotRow] = rowB;
      for (k = i + 1; k < n; k++) {
        var factor = A[k][i] / (A[i][i] || 1e-12);
        for (j = i; j < n; j++) A[k][j] -= factor * A[i][j];
        b[k] -= factor * b[i];
      }
    }
    var weights = new Array(n).fill(0);
    for (i = n - 1; i >= 0; i--) {
      var sum = b[i];
      for (j = i + 1; j < n; j++) sum -= A[i][j] * weights[j];
      weights[i] = sum / (A[i][i] || 1e-12);
    }
    return weights;
  }
  function foldSlug(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) % 5;
  }
  function aucScore(y, s) {
    var pos = [], neg = [], i, j, win = 0;
    for (i = 0; i < y.length; i++) (y[i] ? pos : neg).push(s[i]);
    for (i = 0; i < pos.length; i++) for (j = 0; j < neg.length; j++)
      win += pos[i] > neg[j] ? 1 : pos[i] === neg[j] ? 0.5 : 0;
    return win / Math.max(1, pos.length * neg.length);
  }
  function brierScore(y, s) {
    var t = 0; for (var i = 0; i < y.length; i++) t += (s[i] - y[i]) * (s[i] - y[i]);
    return t / Math.max(1, y.length);
  }
  function quantileAt(sorted, q) {
    if (!sorted.length) return 0;
    var at = clamp(q, 0, 1) * (sorted.length - 1), lo = Math.floor(at);
    return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (at - lo);
  }

  /* Odds: logistic regression, Newton steps, L2 penalty 1. Each entry adds
     one term to the one before it, so the court can read the gain per term. */
  var ODDS_TERMS = [
    ['No-token age', ['age'], 0, 0, 0],
    ['+ size (log TVL)', ['age', 'lt'], 0, 0, 0],
    ['+ 7-day growth', ['age', 'lt', 'ch'], 0, 0, 0],
    ['+ category rate (shrunk)', ['age', 'lt', 'ch'], 10, 0, 0],
    ['+ age hinges 1/2/4y', ['age', 'ageH1', 'ageH2', 'ageH4', 'lt', 'ch'], 10, 0, 0],
    ['+ primary-chain one-hot', ['age', 'ageH1', 'ageH2', 'ageH4', 'lt', 'ch'], 10, 8, 0],
    ['+ multi-chain rate (shrunk)', ['age', 'ageH1', 'ageH2', 'ageH4', 'lt', 'ch'], 10, 8, 20],
    ['placebo: slug length', ['age', 'ageH1', 'ageH2', 'ageH4', 'lt', 'ch', 'slugLen'], 10, 8, 20]
  ];
  function shrunkRate(train, keyOf, shrink) {
    var base = 0, agg = {};
    train.forEach(function (r) {
      base += r.y;
      var a = agg[keyOf(r)] || (agg[keyOf(r)] = { n: 0, k: 0 }); a.n++; a.k += r.y;
    });
    base /= Math.max(1, train.length);
    return function (key) {
      var a = agg[key] || { n: 0, k: 0 };
      return ((a.k + shrink * base) / (a.n + shrink) - base) * 2;
    };
  }
  function shrunkMultiRate(train, shrink) {
    var base = 0, agg = {};
    train.forEach(function (r) {
      base += r.y;
      r.chainList.forEach(function (c) {
        var a = agg[c] || (agg[c] = { n: 0, k: 0 }); a.n++; a.k += r.y;
      });
    });
    base /= Math.max(1, train.length);
    return function (r) {
      var vals = r.chainList.map(function (c) {
        var a = agg[c] || { n: 0, k: 0 };
        return ((a.k + shrink * base) / (a.n + shrink) - base) * 2;
      });
      return vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
    };
  }
  function frequentChains(train, n) {
    var counts = {};
    train.forEach(function (r) { counts[r.primary] = (counts[r.primary] || 0) + 1; });
    return Object.keys(counts).sort(function (a, b) {
      return counts[b] - counts[a] || (a < b ? -1 : 1);
    }).slice(0, n);
  }
  function oddsFeatures(train, spec) {
    var catEnc = spec[2] ? shrunkRate(train, function (r) { return r.cat; }, spec[2]) : null;
    var tops = spec[3] ? frequentChains(train, spec[3]) : [];
    var multi = spec[4] ? shrunkMultiRate(train, spec[4]) : null;
    return { catEnc: catEnc, tops: tops, multi: multi,
      x: function (r) {
        var v = [1];
        spec[1].forEach(function (k) { v.push(r[k]); });
        if (catEnc) v.push(catEnc(r.cat));
        tops.forEach(function (c) { v.push(r.primary === c ? 1 : 0); });
        if (multi) v.push(multi(r));
        return v;
      } };
  }
  function fitLogit(X, y, lambda) {
    var n = X[0].length, w = new Array(n).fill(0), it, i, j;
    for (it = 0; it < 100; it++) {
      var grad = new Array(n).fill(0), H = [];
      for (i = 0; i < n; i++) H.push(new Array(n).fill(0));
      X.forEach(function (x, r) {
        var p = 1 / (1 + Math.exp(-dotProduct(w, x))), d = p - y[r], v = p * (1 - p) + 1e-9;
        for (i = 0; i < n; i++) {
          grad[i] += x[i] * d;
          for (j = 0; j < n; j++) H[i][j] += x[i] * x[j] * v;
        }
      });
      for (i = 1; i < n; i++) { grad[i] += lambda * w[i]; H[i][i] += lambda; }
      var step = solveLinear(H, grad), mx = 0;
      for (i = 0; i < n; i++) { w[i] -= step[i]; mx = Math.max(mx, Math.abs(step[i])); }
      if (mx < 1e-10) break;
    }
    return w;
  }
  function predictOdds(train, rows, spec) {
    var design = oddsFeatures(train, spec);
    var w = fitLogit(train.map(design.x), train.map(function (r) { return r.y; }), 1);
    return { w: w, design: design, p: rows.map(function (r) {
      return 1 / (1 + Math.exp(-dotProduct(w, design.x(r))));
    }) };
  }
  function oddsTrials(train) {
    var y = train.map(function (r) { return r.y; });
    var base = y.reduce(function (a, b) { return a + b; }, 0) / y.length;
    var out = [{ term: 'Base rate', brier: brierScore(y, y.map(function () { return base; })),
      auc: 0.5, wfBrier: null, wfAuc: null, kept: null }];
    var byDate = train.slice().sort(function (a, b) { return a.listed - b.listed; });
    ODDS_TERMS.forEach(function (spec) {
      var oof = new Array(train.length), k, b;
      for (k = 0; k < 5; k++) {
        var tr = [], te = [], idx = [];
        train.forEach(function (r, i) {
          if (foldSlug(r.slug) === k) { te.push(r); idx.push(i); } else tr.push(r);
        });
        predictOdds(tr, te, spec).p.forEach(function (p, j) { oof[idx[j]] = p; });
      }
      var wfY = [], wfP = [];
      for (b = 1; b < 5; b++) {
        var cut = Math.floor(byDate.length * b / 5);
        var end = Math.floor(byDate.length * (b + 1) / 5);
        predictOdds(byDate.slice(0, cut), byDate.slice(cut, end), spec).p
          .forEach(function (p, j) { wfP.push(p); wfY.push(byDate[cut + j].y); });
      }
      out.push({ term: spec[0], brier: brierScore(y, oof), auc: aucScore(y, oof),
        wfBrier: brierScore(wfY, wfP), wfAuc: aucScore(wfY, wfP), oof: oof });
    });
    for (var i = 1; i < out.length; i++)
      out[i].kept = out[i].brier < out[i - 1].brier && out[i].auc > out[i - 1].auc;
    /* Shipped is row 7; the placebo after it is a test. */
    out.shipped = 7;
    out.tested = ODDS_TERMS.length;
    out.survived = out.slice(1).filter(function (r) { return r.kept; }).length;
    return out;
  }

  /* Value: Huber fit on log10 cap, with shrunk offsets. A spec is
     [label, fields, category shrink, chain shrink]. Shipped is row 4. */
  var VALUE_TERMS = [
    ['Flat multiple of TVL', [], 0, 0],
    ['Size curve (log TVL)', ['lt'], 0, 0],
    ['+ chain count', ['lt', 'chains'], 0, 0],
    ['+ category offset (shrunk)', ['lt', 'chains'], 20, 0],
    ['+ primary-chain offset', ['lt', 'chains'], 20, 10],
    ['test: + no-token age', ['lt', 'chains', 'age'], 20, 10],
    ['test: + 7-day growth', ['lt', 'chains', 'ch'], 20, 10],
    ['placebo: slug length', ['lt', 'chains', 'slugLen'], 20, 10]
  ];
  function valueFeatures(r, spec) {
    var x = [1];
    spec[1].forEach(function (k) { x.push(r[k]); });
    return x;
  }
  function fitRobust(X, y, lambda) {
    var n = X[0].length;
    function weighted(wt) {
      var A = [], b = new Array(n).fill(0), i, j;
      for (i = 0; i < n; i++) A.push(new Array(n).fill(0));
      X.forEach(function (x, r) {
        for (i = 0; i < n; i++) {
          b[i] += wt[r] * x[i] * y[r];
          for (j = 0; j < n; j++) A[i][j] += wt[r] * x[i] * x[j];
        }
      });
      for (i = 1; i < n; i++) A[i][i] += lambda;
      return solveLinear(A, b);
    }
    var w = weighted(y.map(function () { return 1; }));
    for (var it = 0; it < 60; it++) {
      var wt = y.map(function (v, r) {
        return Math.min(1, 0.5 / Math.max(Math.abs(v - dotProduct(w, X[r])), 1e-9));
      });
      var w2 = weighted(wt), mx = 0;
      w2.forEach(function (v, i) { mx = Math.max(mx, Math.abs(v - w[i])); });
      w = w2;
      if (mx < 1e-10) break;
    }
    return w;
  }
  function shrunkOffsets(peers, resid, keyOf, shrink) {
    var agg = {}, offsets = {}, counts = {};
    peers.forEach(function (r, i) {
      var a = agg[keyOf(r)] || (agg[keyOf(r)] = { n: 0, sum: 0 });
      a.n++; a.sum += resid[i];
    });
    Object.keys(agg).forEach(function (c) {
      counts[c] = agg[c].n;
      offsets[c] = clamp((agg[c].sum / agg[c].n) * (agg[c].n / (agg[c].n + shrink)), -0.6, 0.6);
    });
    return { offsets: offsets, counts: counts };
  }
  function fitValue(peers, spec) {
    var X = peers.map(function (r) { return valueFeatures(r, spec); });
    var y = peers.map(function (r) { return r.logCap; });
    var w = fitRobust(X, y, 1);
    var resid = peers.map(function (r, i) { return y[i] - dotProduct(w, X[i]); });
    var cat = spec[2] ? shrunkOffsets(peers, resid, function (r) { return r.cat; }, spec[2])
      : { offsets: {}, counts: {} };
    resid = peers.map(function (r, i) { return resid[i] - (cat.offsets[r.cat] || 0); });
    var chain = spec[3] ? shrunkOffsets(peers, resid, function (r) { return r.primary; }, spec[3])
      : { offsets: {}, counts: {} };
    return { w: w, offsets: cat.offsets, counts: cat.counts,
      chainOffsets: chain.offsets, chainCounts: chain.counts,
      predict: function (r) {
        return dotProduct(w, valueFeatures(r, spec)) + (cat.offsets[r.cat] || 0) +
          (chain.offsets[r.primary] || 0);
      } };
  }
  function valueScores(peers, pred) {
    var errs = peers.map(function (r, i) { return Math.abs(r.logCap - pred[i]); });
    var sorted = errs.slice().sort(function (a, b) { return a - b; });
    return { miss: Math.pow(10, quantileAt(sorted, 0.5)),
      rmse: Math.sqrt(peers.reduce(function (s, r, i) {
        var e = r.logCap - pred[i]; return s + e * e;
      }, 0) / Math.max(1, peers.length)),
      within4: errs.filter(function (e) { return e < Math.log10(4); }).length /
        Math.max(1, errs.length) };
  }
  function valueTrials(peers) {
    var dated = peers.filter(function (r) { return r.listed; }).slice()
      .sort(function (a, b) { return a.listed - b.listed; });
    var out = VALUE_TERMS.map(function (spec) {
      var oof = new Array(peers.length), k, b;
      for (k = 0; k < 5; k++) {
        var tr = [], te = [], idx = [];
        peers.forEach(function (r, i) {
          if (foldSlug(r.slug) === k) { te.push(r); idx.push(i); } else tr.push(r);
        });
        var fit = fitValue(tr, spec);
        te.forEach(function (r, j) { oof[idx[j]] = fit.predict(r); });
      }
      var wfRows = [], wfPred = [];
      for (b = 1; b < 5; b++) {
        var cut = Math.floor(dated.length * b / 5);
        var end = Math.floor(dated.length * (b + 1) / 5);
        var wfFit = fitValue(dated.slice(0, cut), spec);
        dated.slice(cut, end).forEach(function (r) {
          wfRows.push(r); wfPred.push(wfFit.predict(r));
        });
      }
      var m = valueScores(peers, oof), wf = valueScores(wfRows, wfPred);
      return { term: spec[0], miss: m.miss, rmse: m.rmse, within4: m.within4,
        wfMiss: wf.miss, wfRmse: wf.rmse, wfN: wfRows.length, oof: oof };
    });
    for (var i = 1; i < out.length; i++) {
      /* Size on RMSE; later terms must cut the median miss, vs shipped spec. */
      var ref = i <= 4 ? out[i - 1] : out[4];
      out[i].kept = i === 1 ? out[i].rmse < ref.rmse
        : out[i].miss < ref.miss && out[i].rmse < ref.rmse + 0.01;
    }
    /* Shipped: row 4; age, growth, placebo failed held-out. */
    out.shipped = 4;
    out.tested = VALUE_TERMS.length - 1;
    out.survived = out.slice(1).filter(function (r) { return r.kept; }).length;
    return out;
  }
  function fitBands(peers, oof) {
    var resid = peers.map(function (r, i) { return r.logCap - oof[i]; })
      .sort(function (a, b) { return a - b; });
    function coverage(lo, hi) {
      return resid.filter(function (e) { return e >= lo && e <= hi; }).length / resid.length;
    }
    var q = function (v) { return quantileAt(resid, v); };
    return { p10: q(0.1), p25: q(0.25), p75: q(0.75), p90: q(0.9),
      cov50: coverage(q(0.25), q(0.75)), cov80: coverage(q(0.1), q(0.9)) };
  }
  function seededRandom(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) >>> 0;
      var t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function bootstrapRankRanges(train, peers, rows, rounds) {
    var rand = seededRandom(20261114), ranks = rows.map(function () { return []; });
    var oddsSpec = ODDS_TERMS[6], valueSpec = VALUE_TERMS[4];
    for (var b = 0; b < rounds; b++) {
      var tr = [], pe = [], i;
      for (i = 0; i < train.length; i++) tr.push(train[Math.floor(rand() * train.length)]);
      for (i = 0; i < peers.length; i++) pe.push(peers[Math.floor(rand() * peers.length)]);
      var odds = predictOdds(tr, rows, oddsSpec).p;
      var vf = fitValue(pe, valueSpec);
      var vals = rows.map(function (r, j) { return Math.pow(10, vf.predict(r)) * odds[j]; });
      var order = vals.map(function (v, j) { return [v, j]; })
        .sort(function (a, c) { return c[0] - a[0]; });
      order.forEach(function (pair, rank) { ranks[pair[1]].push(rank + 1); });
    }
    return ranks.map(function (list) {
      var s = list.slice().sort(function (a, b) { return a - b; });
      return [Math.round(quantileAt(s, 0.1)), Math.round(quantileAt(s, 0.9))];
    });
  }

  var api = { WRAPPED_CATEGORIES: WRAPPED_CATEGORIES, asNum: asNum, clamp: clamp,
    recordsToken: recordsToken, ageInDays: ageInDays,
    exclusionReason: exclusionReason, features: features, foldSlug: foldSlug,
    aucScore: aucScore, brierScore: brierScore, quantileAt: quantileAt,
    ODDS_TERMS: ODDS_TERMS, VALUE_TERMS: VALUE_TERMS, predictOdds: predictOdds,
    oddsTrials: oddsTrials, fitValue: fitValue, valueTrials: valueTrials,
    fitBands: fitBands, bootstrapRankRanges: bootstrapRankRanges };
  g.LedgerModel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
