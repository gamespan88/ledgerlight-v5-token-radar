/* Ledgerlight V5 farm economics — a costed verdict per row. Modelled drop
   (an assumption, labelled wherever printed): DROP_SHARE of implied value,
   split pro-rata against TVL. Fees use typical costs on the cheapest chain;
   hands-on 45m setup/exit + 10m a week for 12 weeks. Farm now needs $75 net
   an hour and net above T-bill carry. No points programme is invented. */
(function (g) {
  'use strict';
  var POSITION = 7500, DROP_SHARE = 0.075, WEEKS = 12, HANDS_H = 2.75, HURDLE = 75;
  var CHAIN_FEE = { Ethereum: 3, Solana: 0.25, Base: 0.4, Arbitrum: 0.4, Optimism: 0.4,
    Polygon: 0.1, Avalanche: 0.5, Monad: 0.2, Sui: 0.1,
    Aptos: 0.1, Berachain: 0.2, Sonic: 0.1, Sei: 0.1, Tron: 1, Bitcoin: 2, Bittensor: 0.5 };
  function cheapestChain(chains) {
    var best = null, fee = 0.6;
    (chains || []).forEach(function (c) {
      var f = CHAIN_FEE[c] === undefined ? 0.6 : CHAIN_FEE[c];
      if (best === null || f < fee) { best = c; fee = f; }
    });
    return { chain: best || 'its cheapest chain', fee: fee };
  }
  /* 17 transactions over the plan: fund, enter, 12 weekly, check, exit, sweep. */
  function economics(row, position, dropShare) {
    var pos = position || POSITION, share = dropShare === undefined ? DROP_SHARE : dropShare;
    var cc = cheapestChain(row.chains);
    var drop = row.implied * share * pos / Math.max(1, row.tvl);
    var fees = cc.fee * 17;
    var net = drop - fees;
    var carry = pos * 0.04 * WEEKS / 52; /* 4% T-bill carry, an assumption */
    var verdict = net / HANDS_H >= HURDLE && net > carry ? 'Farm now'
      : net > 0 ? 'Marginal' : 'Skip';
    return { chain: cc.chain, fee: cc.fee, drop: drop, fees: fees, net: net,
      carry: carry, netHour: net / HANDS_H, verdict: verdict, position: pos,
      dropShare: share };
  }
  var ACTION = {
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
  function money(v) {
    return '$' + Math.round(v).toLocaleString('en-US');
  }
  /* Six to eight concrete steps, parameterised by chain, scale and age. */
  function steps(row) {
    var e = economics(row);
    var big = row.tvl >= 5e8, old = row.ageDays !== null && row.ageDays >= 730;
    var out = [
      'Day 1: set up a fresh wallet for ' + row.name + ' only on ' + e.chain +
        ', its cheapest chain; keep the seed on a hardware wallet or offline' +
        (row.watchlist ? '. It is on the house watchlist.' : '.'),
      'Day 1: verify ' + row.name + ' on its DefiLlama page (slug ' + row.slug +
        ') and follow only the official app link from there; never sign anything sent by DM.',
      'Day 1: fund the wallet with the plan position of ' + money(POSITION) +
        ' plus a ' + money(Math.max(3, e.fee * 10)) + ' gas buffer on ' + e.chain + '.',
      'Day 1: enter at plan size: ' + (ACTION[row.category] || 'use the core product at small size in a way you can explain, and log every transaction') + '.',
      'Weekly x12: repeat one qualifying action weekly for 12 weeks — a small top-up, swap, borrow or vote — always from the same wallet, in the same 10-minute sitting.'
    ];
    if (big) out.push('Weekly: at ' + money(row.tvl) + ' TVL your share is diluted, so consistency beats size; do not raise the position to chase the modelled drop.');
    if (old) out.push('Weekly: it has run ' + Math.round(row.ageDays / 30) + ' months recording no token; check its points page in the same sitting and claim only through links the protocol itself publishes — never pay to claim.');
    else out.push('Weekly: check its points page in the same 10 minutes and claim only through links the protocol itself publishes — never pay to claim.');
    out.push('Exit trigger: stop adding if TVL falls 20% from ' + money(row.tvl) +
      ' or the app asks for an approval you cannot read; exit instead of averaging down.');
    out.push('Week 12: log wallet, dates, amounts and transaction hashes, then unwind in reverse order and move funds back to cold storage.');
    return out;
  }
  /* Costed plan: each step with its transactions and hands-on minutes.
     Totals reconcile: 17 transactions, 165 minutes (2.75h), 17 x fee. */
  var PLAN_META = [
    ['set up a fresh wallet', 0, 15], ['verify ', 0, 5], ['fund the wallet', 1, 5],
    ['enter at plan size', 1, 10], ['Weekly x12', 12, 120], ['Weekly: ', 1, 0],
    ['Exit trigger', 0, 0], ['Week 12', 2, 10]
  ];
  function plan(row) {
    var e = economics(row);
    var claimed = false;
    return steps(row).map(function (s) {
      var m = [0, 0], i;
      for (i = 0; i < PLAN_META.length; i++) {
        if (s.indexOf(PLAN_META[i][0]) >= 0) { m = PLAN_META[i]; break; }
      }
      /* Claim/check tx charged once, even with both weekly notes. */
      var w = m[0] === 'Weekly: ';
      if (w && claimed) m = [m[0], 0, 0];
      claimed = claimed || w;
      return { text: s, tx: m[1], min: m[2], cost: m[1] * e.fee };
    });
  }
  var api = { POSITION: POSITION, DROP_SHARE: DROP_SHARE, WEEKS: WEEKS,
    HANDS_H: HANDS_H, HURDLE: HURDLE, cheapestChain: cheapestChain,
    economics: economics, steps: steps, plan: plan };
  g.LedgerFarm = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
