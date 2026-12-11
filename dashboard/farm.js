/* Farm economics — costed verdicts. Modelled drop (a labelled assumption):
   DROP_FRACTION of implied value, pro-rata vs TVL. Fees on cheapest chain;
   2.75h/12 weeks. Farm now: $75 net/hr + carry. */
(function (g) {
  'use strict';
  var STAKE_USD = 7500, DROP_FRACTION = 0.075, FARM_WEEKS = 12,
    HANDS_ON_HOURS = 2.75, HOURLY_HURDLE = 75;
  var FEE_BY_CHAIN = { Ethereum: 3, Solana: 0.25, Base: 0.4, Arbitrum: 0.4, Optimism: 0.4,
    Polygon: 0.1, Avalanche: 0.5, Monad: 0.2, Sui: 0.1,
    Aptos: 0.1, Berachain: 0.2, Sonic: 0.1, Sei: 0.1, Tron: 1, Bitcoin: 2, Bittensor: 0.5 };
  function cheapestFeeChain(chains) {
    var best = null, fee = 0.6;
    (chains || []).forEach(function (c) {
      var f = FEE_BY_CHAIN[c] === undefined ? 0.6 : FEE_BY_CHAIN[c];
      if (best === null || f < fee) { best = c; fee = f; }
    });
    return { chain: best || 'its cheapest chain', fee: fee };
  }
  function farmEconomics(row, position, dropShare) {
    var pos = position || STAKE_USD, share = dropShare === undefined ? DROP_FRACTION : dropShare;
    var cc = cheapestFeeChain(row.chains);
    var drop = row.implied * share * pos / Math.max(1, row.tvl);
    var fees = cc.fee * 17;
    var net = drop - fees;
    var carry = pos * 0.04 * FARM_WEEKS / 52; /* 4% T-bill carry, an assumption */
    var verdict = net / HANDS_ON_HOURS >= HOURLY_HURDLE && net > carry ? 'Farm now'
      : net > 0 ? 'Marginal' : 'Skip';
    return { chain: cc.chain, fee: cc.fee, drop: drop, fees: fees, net: net,
      carry: carry, netHour: net / HANDS_ON_HOURS, verdict: verdict, position: pos,
      dropShare: share };
  }
  var PLAYBOOK = {
    Dexs: 'swap a small pair both ways; leave a thin LP position only if the pool is deep and you can exit in one transaction',
    Lending: 'supply a blue-chip asset, borrow a small amount against it, and repay on schedule',
    Derivatives: 'open a small hedged position, close it the same week, and repeat rather than leaving leverage unattended',
    'Risk Curators': 'deposit into a vault whose curator and underlying markets you can name',
    RWA: 'buy the smallest eligible tranche only after reading who custodies the asset and how redemption works',
    Yield: 'deposit into the plainest vault, harvest weekly, and never chase a boosted rate you cannot explain',
    'Yield Aggregator': 'deposit into the plainest vault, harvest weekly, and never chase a boosted rate you cannot explain',
    CDP: 'mint a small amount against over-collateral, keep the ratio boring, and repay before any volatile week',
    'Basis Trading': 'run the cash-and-carry leg at small size and close both legs together',
    'Onchain Capital Allocator': 'deposit into a vault whose curator and underlying markets you can name',
    Restaking: 'restake a small amount only if you can name the operator and the slashing conditions in one sentence',
    'Prediction Market': 'place small, priced bets you would defend in writing; guessing is just a fee donation',
    Payments: 'route a real small payment through it monthly so the activity is genuine use, not wash volume',
    Chain: 'bridge a small amount in, use two native apps weekly, and bridge back out once to prove the exit works',
    Indexes: 'hold the index token in the same wallet and rebalance only when the protocol itself does'
  };
  function fmtMoney(v) {
    return '$' + Math.round(v).toLocaleString('en-US');
  }
  function planSteps(row) {
    var e = farmEconomics(row);
    var big = row.tvl >= 5e8, old = row.ageDays !== null && row.ageDays >= 730;
    var out = [
      'Day 1: set up a fresh wallet for ' + row.name + ' only on ' + e.chain +
        ', its cheapest chain; keep the seed on a hardware wallet or offline' +
        (row.watchlist ? '. It is on the house watchlist.' : '.'),
      'Day 1: verify ' + row.name + ' on its DefiLlama page (slug ' + row.slug +
        ') and follow only the official app link from there; never sign anything sent by DM.',
      'Day 1: fund the wallet with the plan position of ' + fmtMoney(STAKE_USD) +
        ' plus a ' + fmtMoney(Math.max(3, e.fee * 10)) + ' gas buffer on ' + e.chain + '.',
      'Day 1: enter at plan size: ' + (PLAYBOOK[row.category] || 'use the core product at small size in a way you can explain, and log every transaction') + '.',
      'Weekly x12: repeat one qualifying action weekly for 12 weeks — a small top-up, swap, borrow or vote — always from the same wallet, in the same 10-minute sitting.'
    ];
    if (big) out.push('Weekly: at ' + fmtMoney(row.tvl) + ' TVL your share is diluted, so consistency beats size; do not raise the position to chase the modelled drop.');
    if (old) out.push('Weekly: it has run ' + Math.round(row.ageDays / 30) + ' months recording no token; check its points page in the same sitting and claim only through links the protocol itself publishes — never pay to claim.');
    else out.push('Weekly: check its points page in the same 10 minutes and claim only through links the protocol itself publishes — never pay to claim.');
    out.push('Exit trigger: stop adding if TVL falls 20% from ' + fmtMoney(row.tvl) +
      ' or the app asks for an approval you cannot read; exit instead of averaging down.');
    out.push('Week 12: log wallet, dates, amounts and transaction hashes, then unwind in reverse order and move funds back to cold storage.');
    return out;
  }
  /* Costed plan: totals reconcile to 17 transactions, 165 minutes, 17 x fee. */
  var STEP_COSTS = [
    ['set up a fresh wallet', 0, 15], ['verify ', 0, 5], ['fund the wallet', 1, 5],
    ['enter at plan size', 1, 10], ['Weekly x12', 12, 120], ['Weekly: ', 1, 0],
    ['Exit trigger', 0, 0], ['Week 12', 2, 10]
  ];
  function costedPlan(row) {
    var e = farmEconomics(row);
    var claimed = false;
    return planSteps(row).map(function (s) {
      var m = [0, 0], i;
      for (i = 0; i < STEP_COSTS.length; i++) {
        if (s.indexOf(STEP_COSTS[i][0]) >= 0) { m = STEP_COSTS[i]; break; }
      }
      /* Claim/check tx charged once, even with both weekly notes. */
      var w = m[0] === 'Weekly: ';
      if (w && claimed) m = [m[0], 0, 0];
      claimed = claimed || w;
      return { text: s, tx: m[1], min: m[2], cost: m[1] * e.fee };
    });
  }
  var api = { STAKE_USD: STAKE_USD, DROP_FRACTION: DROP_FRACTION, FARM_WEEKS: FARM_WEEKS,
    HANDS_ON_HOURS: HANDS_ON_HOURS, HOURLY_HURDLE: HOURLY_HURDLE,
    cheapestFeeChain: cheapestFeeChain,
    farmEconomics: farmEconomics, planSteps: planSteps, costedPlan: costedPlan };
  g.LedgerFarm = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
