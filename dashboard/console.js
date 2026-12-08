// Radar Risiko console. Reads window.RISK_RADAR (written by main.ts beside dashboard/)
// and renders the risk board, its filters and one detail page per protocol. No network:
// every figure on screen is computed by the program from the sealed snapshot.
(function () {
  'use strict';

  var DATA = window.RISK_RADAR;
  var root = document.getElementById('console');
  if (!DATA || !root) return;
  var rows = DATA.rows;

  var state = { q: '', band: 'all', category: 'all', watch: false, sort: 'rank', detail: null };

  function bandOf(risk) {
    if (risk >= 65) return 'severe';
    if (risk >= 50) return 'high';
    if (risk >= 35) return 'moderate';
    return 'low';
  }
  function bandLabel(b) {
    return { low: 'Calm', moderate: 'Watch', high: 'Strained', severe: 'Severe' }[b];
  }
  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) {
    if (n === null || n === undefined) return 'unreported';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function subBars(r) {
    var parts = [['D', r.dilution, 'd'], ['F', r.friction, 'f'], ['L', r.lockup, 'l'], ['S', r.sybil, 's']];
    return '<div class="subs">' + parts.map(function (p) {
      return '<div class="sub"><span>' + p[0] + '</span><span class="track"><span class="fill ' + p[2] +
        '" style="display:block;width:' + p[1] + '%"></span></span><span>' + p[1] + '</span></div>';
    }).join('') + '</div>';
  }

  function categories() {
    var seen = {};
    rows.forEach(function (r) { if (r.category) seen[r.category] = true; });
    return Object.keys(seen).sort();
  }

  function visible() {
    var out = rows.filter(function (r) {
      if (state.band !== 'all' && bandOf(r.risk) !== state.band) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.watch && !r.watchlist) return false;
      if (state.q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(state.q) === -1) return false;
      return true;
    });
    var by = {
      rank: function (a, b) { return a.rank - b.rank; },
      value: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
      gross: function (a, b) { return b.gross_usd - a.gross_usd; },
      riskup: function (a, b) { return b.risk - a.risk; },
      riskdown: function (a, b) { return a.risk - b.risk; },
      time: function (a, b) { return a.time_hours - b.time_hours; }
    };
    return out.sort(by[state.sort] || by.rank);
  }

  function header() {
    return '<div class="masthead"><h1>RADAR <span class="risiko">RISIKO</span></h1>' +
      '<p class="tagline">Every pre-token protocol on the snapshot, ranked by the value that survives its own risks. ' +
      'The gross launch value (TVL against the live market-cap anchor of its category) is cut by four measured risks — ' +
      'dilution, friction, lockup and sybil — before it earns its rank. A loud upside with a bad risk sheet ranks below a quiet one.</p>' +
      '<p class="meta">Snapshot as of <b>' + esc(DATA.as_of) + '</b> · <b>' + rows.length + '</b> pre-token candidates ranked · ' +
      '<b>' + DATA.live_size + '</b> protocols already record a token · <b>' + DATA.anchor_size + '</b> of them carry a market cap and anchor the values</p></div>' +
      '<div class="risk-key">' +
      '<section class="d"><h2>Dilution</h2><p>How many farmers crowd the same allocation: category crowding, the mid-size sweet spot, hot weeks.</p></section>' +
      '<section class="f"><h2>Friction</h2><p>What eligibility costs to keep: chains to bridge, wallets to feed, records that cannot be checked.</p></section>' +
      '<section class="l"><h2>Lockup</h2><p>How much of the launch is spoken for: insider weight by category, scale, and tokenless years queued ahead.</p></section>' +
      '<section class="s"><h2>Sybil</h2><p>How likely a purge is: volume-grind categories, bot-driven spikes, farms cheap enough to run in bulk.</p></section>' +
      '</div>';
  }

  function controls() {
    var cats = categories().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var bands = [['all', 'All bands'], ['low', 'Calm (under 35)'], ['moderate', 'Watch (35–49)'], ['high', 'Strained (50–64)'], ['severe', 'Severe (65+)']]
      .map(function (b) { return '<option value="' + b[0] + '"' + (state.band === b[0] ? ' selected' : '') + '>' + b[1] + '</option>'; }).join('');
    var sorts = [['rank', 'Risk-adjusted rank'], ['value', 'Adjusted value'], ['gross', 'Gross value'], ['riskup', 'Riskiest first'], ['riskdown', 'Calmest first'], ['time', 'Least time cost']]
      .map(function (s) { return '<option value="' + s[0] + '"' + (state.sort === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('');
    return '<div class="controls">' +
      '<label>Search<input type="search" id="q" value="' + esc(state.q) + '" placeholder="protocol or slug"></label>' +
      '<label>Risk band<select id="band">' + bands + '</select></label>' +
      '<label>Category<select id="category"><option value="all">All categories</option>' + cats + '</select></label>' +
      '<label>Sort<select id="sort">' + sorts + '</select></label>' +
      '<label class="check"><input type="checkbox" id="watch"' + (state.watch ? ' checked' : '') + '> Watchlist only</label>' +
      '<span class="count" id="count"></span></div>';
  }

  function boardHtml() {
    var list = visible();
    var body = list.map(function (r) {
      var b = bandOf(r.risk);
      var flags = r.flags.length
        ? r.flags.map(function (f) { return esc(f.split(':')[0]); }).join('; ')
        : '<span class="none">—</span>';
      return '<tr data-slug="' + esc(r.slug) + '"><td class="rank">' + r.rank + '</td>' +
        '<td class="name">' + (r.watchlist ? '<span class="star">★</span> ' : '') + esc(r.name) +
        '<span class="sub">' + esc(r.category || 'Uncategorised') + ' · ' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + '</span></td>' +
        '<td><span class="band ' + b + '">' + r.risk + ' ' + bandLabel(b) + '</span></td>' +
        '<td>' + subBars(r) + '</td>' +
        '<td class="num">' + usd(r.gross_usd) + '</td>' +
        '<td class="num">−' + (100 - r.keep_pct).toFixed(1) + '%</td>' +
        '<td class="num"><b>' + usd(r.implied_value_usd) + '</b></td>' +
        '<td class="num">' + r.time_hours + ' h</td>' +
        '<td class="flags">' + flags + '</td></tr>';
    }).join('');
    return header() + controls() +
      '<table><caption>Click any row for its full risk sheet and farm plan. ★ marks the snapshot watchlist (TVL at or above the floor, no token recorded).</caption>' +
      '<thead><tr><th>#</th><th>Protocol</th><th>Risk</th><th>D · F · L · S</th><th class="num">Gross value</th><th class="num">Haircut</th><th class="num">Adjusted value</th><th class="num">Time cost</th><th>Warnings</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table>' +
      '<p class="foot">How a rank is earned: gross value is TVL times the median market-cap-to-TVL ratio of live protocols in the same category. ' +
      'The headline risk beside each name blends the four risks but tilts toward the worst of them, because one fatal risk ends a farm on its own. ' +
      'The haircut multiplies four survival factors, one per risk, so a protocol strong on three risks and terrible on the fourth is still cut hard. ' +
      'Momentum and age raise risk here rather than value: a spiking TVL is a crowd arriving, and every tokenless year is another year of early allocations ahead of you. ' +
      'Implied values are this board\u2019s own claims, worked out from the snapshot alone; a protocol records no token, which is not proof it has none.</p>';
  }

  function detailHtml(r) {
    var b = bandOf(r.risk);
    var bars = [['Dilution', r.dilution, 'd'], ['Friction', r.friction, 'f'], ['Lockup', r.lockup, 'l'], ['Sybil', r.sybil, 's']]
      .map(function (p) {
        return '<div class="bigbar"><span>' + p[0] + '</span><span class="track"><span class="fill ' + p[2] +
          '" style="display:block;width:' + p[1] + '%"></span></span><span class="val">' + p[1] + '/100</span></div>';
      }).join('');
    var warns = r.flags.map(function (f) { return '<p class="warn">' + esc(f) + '</p>'; }).join('');
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    return header() +
      '<div class="detail"><a class="back" href="#board" id="back">← Back to the board</a>' +
      '<h2>' + (r.watchlist ? '<span class="star">★</span> ' : '') + esc(r.name) + '</h2>' +
      '<p class="sub">' + esc(r.category || 'Uncategorised') + ' · rank ' + r.rank + ' of ' + rows.length +
      ' · headline risk <span class="band ' + b + '">' + r.risk + ' ' + bandLabel(b) + '</span></p>' +
      warns +
      '<div class="detail-grid"><div><h3>The four risks</h3>' + bars +
      '<h3 style="margin-top:20px">Farm plan</h3><ol class="steps">' + steps + '</ol></div>' +
      '<div><h3>Value, before and after risk</h3><div class="waterfall">' +
      '<div><span>Gross launch value</span><span>' + usd(r.gross_usd) + '</span></div>' +
      '<div><span>Survives the haircut</span><span>' + r.keep_pct.toFixed(1) + '%</span></div>' +
      '<div class="total"><span>Risk-adjusted value</span><span>' + usd(r.implied_value_usd) + '</span></div></div>' +
      '<h3 style="margin-top:20px">The record</h3><div class="stats">' +
      '<div><span>TVL</span>' + usd(r.tvl_usd) + '</div>' +
      '<div><span>TVL change, 7 days</span>' + pct(r.change_7d) + '</div>' +
      '<div><span>Chains</span>' + r.chains.map(esc).join(', ') + '</div>' +
      '<div><span>Tracked since</span>' + (r.listed_at || 'not recorded') + '</div>' +
      '<div><span>Working capital</span>about $' + r.min_capital_usd.toLocaleString('en-US') + '</div>' +
      '<div><span>Time cost</span>' + r.weekly_hours + ' h/week × ' + r.program_weeks + ' weeks ≈ ' + r.time_hours + ' h</div>' +
      '<div><span>Watchlist</span>' + (r.watchlist ? 'Yes — at or above the snapshot floor' : 'No — an early find below the floor') + '</div>' +
      '<div><span>Token recorded</span>None in the snapshot record</div>' +
      '</div></div></div></div>';
  }

  function render() {
    var r = state.detail ? rows.find(function (x) { return x.slug === state.detail; }) : null;
    root.innerHTML = r ? detailHtml(r) : boardHtml();
    root.setAttribute('aria-busy', 'false');
    if (!r) wire();
    window.scrollTo(0, 0);
  }

  function wire() {
    var count = document.getElementById('count');
    if (count) count.textContent = visible().length + ' of ' + rows.length + ' shown';
    var q = document.getElementById('q');
    q.addEventListener('input', function () {
      state.q = q.value.toLowerCase();
      var list = visible();
      var tb = document.querySelector('tbody');
      if (tb) { tb.innerHTML = ''; render(); }
      var again = document.getElementById('q');
      again.focus();
      again.setSelectionRange(again.value.length, again.value.length);
      if (count) count.textContent = list.length + ' of ' + rows.length + ' shown';
    });
    document.getElementById('band').addEventListener('change', function (e) { state.band = e.target.value; render(); });
    document.getElementById('category').addEventListener('change', function (e) { state.category = e.target.value; render(); });
    document.getElementById('sort').addEventListener('change', function (e) { state.sort = e.target.value; render(); });
    document.getElementById('watch').addEventListener('change', function (e) { state.watch = e.target.checked; render(); });
    document.querySelectorAll('tbody tr').forEach(function (tr) {
      tr.addEventListener('click', function () {
        state.detail = tr.getAttribute('data-slug');
        location.hash = 'detail=' + state.detail;
        render();
      });
    });
  }

  function fromHash() {
    var h = location.hash.replace(/^#/, '');
    var parts = {};
    h.split('&').forEach(function (kv) {
      var at = kv.indexOf('=');
      if (at > 0) parts[kv.slice(0, at)] = decodeURIComponent(kv.slice(at + 1));
    });
    if (parts.detail) state.detail = parts.detail;
    else state.detail = null;
    if (parts.band) state.band = parts.band;
    if (parts.category) state.category = parts.category;
    if (parts.watch === '1') state.watch = true;
  }

  window.addEventListener('hashchange', function () { fromHash(); render(); });
  fromHash();
  render();
})();
