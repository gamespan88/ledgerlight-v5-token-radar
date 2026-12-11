// Ledgerlight V5 data assembly: sealed snapshot in, board + dashboard data out.
// The modelling itself lives in dashboard/model.js and dashboard/farm.js —
// the very files the page loads — so the gate's board and the screen agree by
// construction. Deterministic: seeded bootstrap, no clock, no network.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const M = require('../dashboard/model.js');
const F = require('../dashboard/farm.js');

type Rec = Record<string, any>;

export function parseSealedSnapshot(text: string): Rec {
  const raw = JSON.parse(text);
  const seenSlugs = new Set<string>();
  const protos: Rec[] = [];
  for (const p of Array.isArray(raw?.protocols) ? raw.protocols : []) {
    if (!p || typeof p.slug !== 'string' || !p.slug || seenSlugs.has(p.slug)) continue;
    seenSlugs.add(p.slug);
    protos.push({
      slug: p.slug,
      name: typeof p.name === 'string' && p.name ? p.name : p.slug,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c: any) => typeof c === 'string') : [],
      tvl_usd: M.asNum(p.tvl_usd, 0),
      change_7d: typeof p.change_7d === 'number' && isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: p.gecko_id ?? null,
      symbol: p.symbol ?? null,
    });
  }
  return {
    asOf: typeof raw?.as_of === 'string' ? raw.as_of : '2026-11-14',
    floorUsd: M.asNum(raw?.floor_usd, 50_000_000),
    protocols: protos,
    watchlist: Array.isArray(raw?.watchlist)
      ? raw.watchlist.filter((s: any) => typeof s === 'string') : [],
  };
}

export function assembleRadar(snapshot: Rec): Rec {
  const asOfMs = Date.parse(`${snapshot.asOf}T00:00:00Z`);
  const protos: Rec[] = snapshot.protocols;
  const watch = new Set<string>(snapshot.watchlist);
  for (const p of protos) {
    p._aside = M.exclusionReason(p);
    p._feat = M.features(p, asOfMs);
    p._age = M.ageInDays(p, asOfMs);
  }
  const rankedPool = protos.filter((p) => p._aside === null || watch.has(p.slug));
  const oddsTrain = protos
    .filter((p) => p.listed_at && (M.recordsToken(p) || p._aside === null))
    .map((p) => ({
      slug: p.slug, y: M.recordsToken(p) ? 1 : 0, cat: p._feat.cat,
      age: p._feat.age, ageH1: p._feat.ageH1, ageH2: p._feat.ageH2,
      ageH4: p._feat.ageH4, lt: p._feat.lt, ch: p._feat.ch,
      primary: p._feat.primary, chainList: p._feat.chainList,
      chains: p._feat.chains, slugLen: p._feat.slugLen,
      listed: Date.parse(`${String(p.listed_at).slice(0, 10)}T00:00:00Z`),
    }));
  const valuePeers = protos
    .filter((p) => M.recordsToken(p) && p.mcap_usd > 0 && !M.WRAPPED_CATEGORIES[p.category])
    .map((p) => ({
      slug: p.slug, name: p.name, cat: p._feat.cat, tvl: p.tvl_usd, mcap: p.mcap_usd,
      lt: p._feat.lt, ch: p._feat.ch, age: p._feat.age, chains: p._feat.chains,
      slugLen: p._feat.slugLen, logCap: Math.log10(p.mcap_usd),
      listed: Date.parse(`${String(p.listed_at).slice(0, 10)}T00:00:00Z`),
      primary: p._feat.primary,
    }));

  const oddsTerm = M.ODDS_TERMS[6];
  const valueTerm = M.VALUE_TERMS[4];
  const oddsTrials = M.oddsTrials(oddsTrain);
  const valueTrials = M.valueTrials(valuePeers);
  const bands = M.fitBands(valuePeers, valueTrials[valueTrials.shipped].oof);
  const valueFit = M.fitValue(valuePeers, valueTerm);
  const candFeat = rankedPool.map((p) => ({ ...p._feat, slug: p.slug }));
  const odds = M.predictOdds(oddsTrain, candFeat, oddsTerm).p;
  const rankRanges = M.bootstrapRankRanges(oddsTrain, valuePeers, candFeat, 100);

  const peerHeldOut = valueTrials[valueTrials.shipped].oof;
  const rows = rankedPool.map((p, i) => {
    const ifLaunches = Math.pow(10, valueFit.predict(candFeat[i]));
    const implied = ifLaunches * odds[i];
    const catPeers = valueFit.counts[p._feat.cat] || 0;
    const confidence = catPeers >= 8 && p._age !== null && p.tvl_usd >= snapshot.floorUsd ? 'A'
      : catPeers >= 4 && p._age !== null ? 'B'
      : p._age !== null || catPeers >= 2 ? 'C' : 'D';
    const comps = valuePeers
      .map((q, j) => ({
        name: q.name, cat: q.cat, tvl: q.tvl, mcap: q.mcap,
        dist: Math.abs(q.lt - p._feat.lt) + (q.cat === p._feat.cat ? 0 : 0.35),
        miss: Math.pow(10, Math.abs(q.logCap - peerHeldOut[j])),
        heldOut: Math.pow(10, peerHeldOut[j]),
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 5)
      .map(({ dist, ...rest }) => rest);
    const row: Rec = {
      slug: p.slug, name: p.name, category: p.category || 'Uncategorised',
      chains: p.chains, tvl: p.tvl_usd, change7d: p.change_7d,
      ageDays: p._age, watchlist: watch.has(p.slug),
      tier: watch.has(p.slug) ? 'Watchlist'
        : p.tvl_usd >= snapshot.floorUsd ? 'Off-list' : 'Early',
      odds: odds[i], ifLaunches, implied,
      lo50: implied * Math.pow(10, bands.p25), hi50: implied * Math.pow(10, bands.p75),
      lo80: implied * Math.pow(10, bands.p10), hi80: implied * Math.pow(10, bands.p90),
      rankRange: rankRanges[i], confidence, catPeers,
      catOffset: valueFit.offsets[p._feat.cat] || 0,
      chainOffset: valueFit.chainOffsets[p._feat.primary] || 0,
      raw: candFeat[i], comps,
    };
    row.farm = F.farmEconomics(row);
    row.steps = F.planSteps(row);
    return row;
  });
  rows.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
  rows.forEach((r, i) => { r.rank = i + 1; });

  const audit: Record<string, number> = {
    total: protos.length, ranked: rows.length,
    watchlist: rows.filter((r) => r.watchlist).length,
    offList: rows.filter((r) => r.tier === 'Off-list').length,
    early: rows.filter((r) => r.tier === 'Early').length,
    token: protos.filter((p) => M.recordsToken(p)).length,
    wrappedCat: protos.filter((p) => p._aside === 'wrapped / staked / bridge / CEX').length,
    version: protos.filter((p) => p._aside === 'version tail').length,
    wrappedName: protos.filter((p) => p._aside === 'wrapped / exchange name').length,
  };
  const neverRanked = protos
    .filter((p) => !M.recordsToken(p) && p._aside !== null)
    .sort((a, b) => b.tvl_usd - a.tvl_usd)
    .slice(0, 8)
    .map((p) => ({ name: p.name, tvl: p.tvl_usd }));
  const ledger = protos.map((p) => ({
    slug: p.slug, name: p.name, category: p.category || 'Uncategorised',
    tvl: p.tvl_usd, token: M.recordsToken(p),
    verdict: watch.has(p.slug) ? 'Ranked · watchlist'
      : p._aside === null ? 'Ranked' : `Set aside · ${p._aside}`,
  })).sort((a, b) => b.tvl - a.tvl);
  const totalImplied = rows.reduce((s, r) => s + Math.round(r.implied), 0);
  let checksum = 2166136261;
  for (const r of rows) {
    const s = `${r.slug}:${Math.round(r.implied)};`;
    for (let i = 0; i < s.length; i++) {
      checksum ^= s.charCodeAt(i);
      checksum = Math.imul(checksum, 16777619);
    }
  }
  const data = {
    asOf: snapshot.asOf, floor: snapshot.floorUsd, audit, neverRanked,
    rows, train: oddsTrain, peers: valuePeers, bands, totalImplied,
    checksum: (checksum >>> 0).toString(16),
    oddsHead: {
      n: oddsTrain.length, pos: oddsTrain.reduce((s, r) => s + r.y, 0),
      auc: oddsTrials[oddsTrials.shipped].auc,
      brier: oddsTrials[oddsTrials.shipped].brier,
      wfAuc: oddsTrials[oddsTrials.shipped].wfAuc,
      wfBrier: oddsTrials[oddsTrials.shipped].wfBrier,
    },
    valueHead: {
      n: valuePeers.length,
      miss: valueTrials[valueTrials.shipped].miss,
      rmse: valueTrials[valueTrials.shipped].rmse,
      within4: valueTrials[valueTrials.shipped].within4,
      wfMiss: valueTrials[valueTrials.shipped].wfMiss,
      wfRmse: valueTrials[valueTrials.shipped].wfRmse,
      wfN: valueTrials[valueTrials.shipped].wfN,
    },
    ledger,
  };
  const boardRows = rows.map((r) => ({
    slug: r.slug, name: r.name, rank: r.rank,
    implied_value_usd: Math.max(1, Math.round(r.implied)),
    farm_steps: r.steps,
  }));
  return { data, boardRows, dataScript: `window.LEDGER_DATA = ${JSON.stringify(data)};\n` };
}

export function validateBoard(boardRows: Rec[], snapshot: Rec): string | null {
  if (boardRows.length < 100 || boardRows.length > 4000) return `rows ${boardRows.length}`;
  const slugs = new Set(boardRows.map((r) => r.slug));
  if (slugs.size !== boardRows.length) return 'duplicate slug';
  for (const slug of snapshot.watchlist) {
    if (!slugs.has(slug)) return `watchlist missing ${slug}`;
  }
  for (let i = 0; i < boardRows.length; i++) {
    const r = boardRows[i];
    if (r.rank !== i + 1) return 'rank sequence';
    if (i && r.implied_value_usd > boardRows[i - 1].implied_value_usd) return 'value rises';
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) {
      return `farm steps ${r.slug}`;
    }
    for (const s of r.farm_steps) {
      if (typeof s !== 'string' || s.trim().length < 20 || s.trim().length > 600) {
        return `farm step length ${r.slug}`;
      }
    }
  }
  return null;
}
