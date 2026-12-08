// Radar Risiko: a risk-first reading of the sealed DefiLlama snapshot.
//
// Launch Radar-style boards ask how large a launch could be. This model asks the opposite
// question first: what can go wrong with a reader's time between now and a claimable token?
// Every pre-token protocol is scored on four failure modes that a farmer actually meets:
//
//   dilution  — how many other farmers are crowding into the same eventual allocation
//   friction  — how much setup, bridging and capital juggling eligibility demands
//   lockup    — how much of the launch value insiders and vesting schedules keep back
//   sybil     — how likely an anti-bot sweep is to throw the reader's work away
//
// The board's implied value is the gross launch value (TVL times the category's live
// market-cap-to-TVL anchor) after a haircut for those four risks, so rank 1 is the
// protocol whose value best survives its own risks — not the one with the loudest upside.
// Momentum counts against a protocol here: a TVL spike is read as a crowd rushing in,
// and age counts against it too: the longer a team has run tokenless, the more early
// allocations are waiting ahead of a new farmer in the queue.

export interface Protocol {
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
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface RiskRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
  [key: string]: unknown;
}

interface Scored {
  p: Protocol;
  gross: number;
  adjusted: number;
  dilution: number;
  friction: number;
  lockup: number;
  sybil: number;
  risk: number;
  keep: number;
  weeklyHours: number;
  programWeeks: number;
  timeHours: number;
  minCapital: number;
  flags: string[];
  watchlist: boolean;
}

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Snapshot;
  if (!Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist)) {
    throw new Error('snapshot does not carry the expected protocols and watchlist arrays');
  }
  return raw;
}

const PRODUCT_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

function recordsToken(p: Protocol): boolean {
  return p.gecko_id !== null || p.symbol !== null;
}

/** A wrapped, staked, bridged or exchange product of an asset that already trades. */
function isProductOfTraded(p: Protocol): boolean {
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return true;
  const name = p.name.trim();
  if (/\s(V2|v2|2\.0)$/.test(name)) return true;
  if (/\b(wrapped|staked|staking)\b/i.test(name)) return true;
  return EXCHANGE_PREFIXES.some((x) => name === x || name.startsWith(`${x} `));
}

function isCandidate(p: Protocol): boolean {
  return !recordsToken(p) && !isProductOfTraded(p);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** Live market-cap-to-TVL anchors per category, from the protocols whose token trades. */
function categoryAnchors(snapshot: Snapshot): Map<string, number> {
  const byCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(ratio) || ratio <= 0) continue;
    all.push(ratio);
    const key = p.category ?? '';
    const list = byCategory.get(key) ?? [];
    list.push(ratio);
    byCategory.set(key, list);
  }
  const globalMedian = median(all);
  const anchors = new Map<string, number>();
  for (const [key, list] of byCategory) {
    if (list.length >= 2) anchors.set(key, clamp(median(list), 0.02, 3));
  }
  anchors.set('', clamp(globalMedian, 0.02, 3));
  return anchors;
}

// Per-category working priors, read off what farming each kind of protocol actually
// involves. work: hours of upkeep a week. capital: sensible minimum working capital
// in dollars. grind: how much raw transaction volume eligibility tends to demand.
// insider: how much of a launch the team and early backers typically hold back.
const CATEGORY_WORK: Record<string, { work: number; capital: number; grind: number; insider: number }> = {
  'Dexs': { work: 6, capital: 750, grind: 40, insider: 18 },
  'Derivatives': { work: 6, capital: 1000, grind: 42, insider: 20 },
  'Cross Chain Bridge': { work: 4, capital: 500, grind: 30, insider: 16 },
  'Lending': { work: 3, capital: 2500, grind: 16, insider: 22 },
  'Uncollateralized Lending': { work: 3, capital: 2500, grind: 14, insider: 24 },
  'CDP': { work: 3, capital: 2000, grind: 15, insider: 22 },
  'CDP Manager': { work: 3, capital: 2000, grind: 15, insider: 22 },
  'Yield': { work: 2, capital: 1500, grind: 12, insider: 18 },
  'Yield Aggregator': { work: 2, capital: 1500, grind: 26, insider: 20 },
  'Farm': { work: 4, capital: 1000, grind: 34, insider: 20 },
  'Leveraged Farming': { work: 4, capital: 1500, grind: 28, insider: 22 },
  'Liquidity Manager': { work: 3, capital: 2000, grind: 20, insider: 20 },
  'Onchain Capital Allocator': { work: 2, capital: 2000, grind: 12, insider: 24 },
  'Risk Curators': { work: 2, capital: 2000, grind: 10, insider: 24 },
  'Chain': { work: 4, capital: 500, grind: 14, insider: 34 },
  'Launchpad': { work: 3, capital: 1000, grind: 24, insider: 30 },
  'RWA': { work: 2, capital: 2500, grind: 8, insider: 28 },
  'Basis Trading': { work: 3, capital: 2000, grind: 18, insider: 22 },
  'Restaking': { work: 2, capital: 2000, grind: 16, insider: 24 },
  'Staking Pool': { work: 2, capital: 1500, grind: 12, insider: 20 },
  'Synthetics': { work: 4, capital: 1500, grind: 26, insider: 22 },
  'Options': { work: 4, capital: 1000, grind: 28, insider: 20 },
  'Options Vault': { work: 2, capital: 1500, grind: 14, insider: 20 },
  'Indexes': { work: 2, capital: 1000, grind: 10, insider: 20 },
  'Payments': { work: 3, capital: 250, grind: 20, insider: 18 },
  'Prediction Market': { work: 4, capital: 500, grind: 30, insider: 18 },
  'Privacy': { work: 3, capital: 500, grind: 16, insider: 22 },
  'Insurance': { work: 2, capital: 2000, grind: 8, insider: 24 },
};
const WORK_DEFAULT = { work: 3, capital: 1000, grind: 18, insider: 20 };

function workOf(category: string | null) {
  return CATEGORY_WORK[category ?? ''] ?? WORK_DEFAULT;
}

function yearsListed(p: Protocol, asOf: string): number | null {
  if (p.listed_at === null) return null;
  const start = Date.parse(`${p.listed_at}T00:00:00Z`);
  const end = Date.parse(`${asOf}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return (end - start) / (365.25 * 24 * 3600 * 1000);
}

function fmtUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

function scoreProtocol(
  p: Protocol,
  ctx: { anchors: Map<string, number>; crowd: Map<string, number>; candidateCount: number; tvlRank: Map<string, number>; asOf: string },
): Scored {
  const work = workOf(p.category);
  const anchor = ctx.anchors.get(p.category ?? '') ?? ctx.anchors.get('')!;
  const gross = p.tvl_usd * anchor;

  // Dilution: a category crowded with rival farms splits attention and allocations,
  // mid-sized protocols sit in the farmer sweet spot, and a hot week pulls the crowd in.
  const share = (ctx.crowd.get(p.category ?? '') ?? 1) / Math.max(1, ctx.candidateCount);
  const logTvl = Math.log10(Math.max(1, p.tvl_usd));
  const sweetSpot = Math.exp(-(((logTvl - 8) ** 2) / (2 * 0.9 * 0.9)));
  const momentumHeat = p.change_7d !== null && p.change_7d > 25 ? Math.min(15, (p.change_7d - 25) / 10) : 0;
  const dilution = clamp(Math.round(55 * Math.min(1, share / 0.12) + 30 * sweetSpot + momentumHeat), 0, 100);

  // Friction: every extra chain is another wallet, bridge and gas token to maintain,
  // and an unreported week or an unknown listing date means diligence the reader
  // cannot shortcut.
  const chainPart = [10, 22, 34, 44, 55][Math.min(4, Math.max(0, p.chains.length - 1))] ?? 55;
  const opacity = (p.change_7d === null ? 10 : 0) + (p.listed_at === null ? 5 : 0);
  const friction = clamp(Math.round(chainPart + work.grind * 0.5 + opacity), 0, 100);

  // Lockup: the bigger the protocol inside the candidate set, the more of its launch
  // is already spoken for; category insiders add their share, and every tokenless
  // year is another year of early allocations queuing ahead of a new farmer.
  const years = yearsListed(p, ctx.asOf);
  const scalePart = 35 * (ctx.tvlRank.get(p.slug) ?? 0);
  const agePart = years === null ? 10 : 20 * Math.min(1, years / 4);
  const lockup = clamp(Math.round(scalePart + work.insider + agePart), 0, 100);

  // Sybil: volume-grind categories run the harshest filters, a TVL spike usually
  // means bots arrived first, and a thin protocol is cheap to farm with many wallets,
  // which is exactly what purge criteria are written to catch.
  const spike = p.change_7d === null ? 4 : p.change_7d >= 100 ? 25 : p.change_7d >= 40 ? 15 : p.change_7d >= 15 ? 7 : 0;
  const thin = p.tvl_usd < 8_000_000 ? 12 : 0;
  const sybil = clamp(Math.round(work.grind + spike + thin), 0, 100);

  // The headline risk tilts toward the worst failure mode: one fatal risk — a purge,
  // a locked launch — ends the farm however calm the other three are.
  const blended = 0.34 * dilution + 0.24 * friction + 0.22 * lockup + 0.2 * sybil;
  const worst = Math.max(dilution, friction, lockup, sybil);
  const risk = Math.round(0.65 * blended + 0.35 * worst);
  const keep =
    (1 - (dilution / 100) * 0.55) *
    (1 - (friction / 100) * 0.3) *
    (1 - (lockup / 100) * 0.45) *
    (1 - (sybil / 100) * 0.5);
  const adjusted = Math.max(1000, Math.round(gross * keep));

  const weeklyHours = Math.round(work.work * (0.7 + friction / 100) * 2) / 2;
  const programWeeks = lockup >= 65 ? 14 : lockup >= 45 ? 12 : 10;
  const timeHours = Math.round(weeklyHours * programWeeks);

  const flags: string[] = [];
  if (dilution >= 65) flags.push('Crowded farm: the allocation is being split many ways');
  if (sybil >= 65) flags.push('Purge risk: expect a strict anti-sybil sweep before any claim');
  if (lockup >= 65) flags.push('Slow unlock: insiders and vesting sit ahead of farmers');
  if (friction >= 70) flags.push('Heavy setup: many chains or records to keep eligibility alive');

  return {
    p, gross, adjusted, dilution, friction, lockup, sybil, risk, keep,
    weeklyHours, programWeeks, timeHours, minCapital: work.capital, flags,
    watchlist: false,
  };
}

function farmSteps(s: Scored): string[] {
  const { p } = s;
  const cat = p.category ?? 'protocol';
  const firstChain = p.chains[0] ?? 'its main chain';
  const steps: string[] = [];

  steps.push(
    `Set up one dedicated wallet on ${firstChain} and fund it with about $${s.minCapital.toLocaleString('en-US')} of working capital plus gas; one wallet, kept clean, is what the anti-sybil record later judges.`,
  );
  steps.push(
    `Start the core ${cat.toLowerCase()} activity on ${p.name} in week one: it already holds ${fmtUsd(p.tvl_usd)} of TVL, and early, steady activity is what points programs in this category usually weight most.`,
  );
  steps.push(
    `Keep a fixed cadence of about ${s.weeklyHours} hours a week for roughly ${s.programWeeks} weeks (about ${s.timeHours} hours in all): small regular transactions beat one large burst, which reads as farming to most filters.`,
  );
  if (s.dilution >= 65) {
    steps.push(
      `Because this farm is crowded (dilution risk ${s.dilution}/100), begin before any points announcement and log every action with dates, so an early-activity claim can be evidenced if the program rewards it.`,
    );
  } else if (s.sybil >= 65) {
    steps.push(
      `Because purge risk is high here (sybil risk ${s.sybil}/100), never run a second wallet into ${p.name}, vary transaction sizes and times, and keep gas funded from the same source throughout.`,
    );
  } else if (s.friction >= 70) {
    steps.push(
      `Setup friction is the main cost (friction risk ${s.friction}/100 across ${p.chains.length} chains): batch activity into one weekly session per chain to keep bridge and gas costs from eating the reward.`,
    );
  } else {
    steps.push(
      `Track the risk that matters most here, ${s.lockup >= s.dilution ? 'its unlock schedule' : 'its farmer count'} (headline risk ${Math.max(s.dilution, s.friction, s.lockup, s.sybil)}/100), monthly: if insiders' share or the crowd grows, cut the weekly hours before adding more capital.`,
    );
  }
  steps.push(
    `Watch for a snapshot or claim announcement from ${p.name}; if a token launches with vesting (lockup risk ${s.lockup}/100), claim on schedule, note each unlock date, and decide per unlock whether to sell or hold rather than deciding once.`,
  );
  return steps;
}

export interface Radar {
  as_of: string;
  floor_usd: number;
  candidate_size: number;
  live_size: number;
  anchor_size: number;
  rows: Array<Record<string, unknown>>;
}

export function buildRadar(snapshot: Snapshot): { board: RiskRow[]; radar: Radar } {
  const anchors = categoryAnchors(snapshot);
  const watch = new Set(snapshot.watchlist);
  const candidates = snapshot.protocols.filter(isCandidate);
  for (const slug of snapshot.watchlist) {
    if (!candidates.some((p) => p.slug === slug)) {
      const missing = snapshot.protocols.find((p) => p.slug === slug);
      if (missing) candidates.push(missing);
    }
  }

  const crowd = new Map<string, number>();
  for (const p of candidates) crowd.set(p.category ?? '', (crowd.get(p.category ?? '') ?? 0) + 1);

  const byTvl = [...candidates].sort((a, b) => a.tvl_usd - b.tvl_usd);
  const tvlRank = new Map<string, number>();
  byTvl.forEach((p, i) => tvlRank.set(p.slug, candidates.length <= 1 ? 0 : i / (candidates.length - 1)));

  const scored = candidates.map((p) =>
    scoreProtocol(p, { anchors, crowd, candidateCount: candidates.length, tvlRank, asOf: snapshot.as_of }),
  );
  for (const s of scored) s.watchlist = watch.has(s.p.slug);

  scored.sort((a, b) => b.adjusted - a.adjusted || b.gross - a.gross || (a.p.slug < b.p.slug ? -1 : 1));
  // Keep implied values non-increasing along the ranks even where rounding ties.
  for (let i = 1; i < scored.length; i++) {
    if (scored[i]!.adjusted > scored[i - 1]!.adjusted) scored[i]!.adjusted = scored[i - 1]!.adjusted;
  }

  const board: RiskRow[] = scored.map((s, i) => ({
    slug: s.p.slug,
    name: s.p.name,
    rank: i + 1,
    implied_value_usd: s.adjusted,
    farm_steps: farmSteps(s),
  }));

  const rows = scored.map((s, i) => ({
    slug: s.p.slug,
    name: s.p.name,
    rank: i + 1,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    watchlist: s.watchlist,
    gross_usd: Math.round(s.gross),
    implied_value_usd: s.adjusted,
    keep_pct: Math.round(s.keep * 1000) / 10,
    risk: s.risk,
    dilution: s.dilution,
    friction: s.friction,
    lockup: s.lockup,
    sybil: s.sybil,
    weekly_hours: s.weeklyHours,
    program_weeks: s.programWeeks,
    time_hours: s.timeHours,
    min_capital_usd: s.minCapital,
    flags: s.flags,
    farm_steps: board[i]!.farm_steps,
  }));

  const live = snapshot.protocols.filter((p) => recordsToken(p)).length;
  const anchorSize = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.tvl_usd > 0).length;
  return {
    board,
    radar: {
      as_of: snapshot.as_of,
      floor_usd: snapshot.floor_usd,
      candidate_size: candidates.length,
      live_size: live,
      anchor_size: anchorSize,
      rows,
    },
  };
}

/** The first board defect the gate would name, or null when the board is clean. */
export function boardIssue(board: RiskRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `board holds ${board.length} rows`;
  const slugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  const values = new Set<number>();
  let previous = Number.POSITIVE_INFINITY;
  for (const [i, row] of board.entries()) {
    if (!slugs.has(row.slug)) return `row ${i + 1} names a protocol the snapshot does not: ${row.slug}`;
    if (seen.has(row.slug)) return `row ${i + 1} repeats slug ${row.slug}`;
    seen.add(row.slug);
    if (row.rank !== i + 1) return `row ${i + 1} carries rank ${row.rank}`;
    if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd <= 0) return `row ${i + 1} has no positive whole implied value`;
    if (row.implied_value_usd > previous) return `implied value rises at rank ${row.rank}`;
    previous = row.implied_value_usd;
    values.add(row.implied_value_usd);
    if (!Array.isArray(row.farm_steps) || row.farm_steps.length < 3 || row.farm_steps.length > 12) {
      return `row ${i + 1} holds ${Array.isArray(row.farm_steps) ? row.farm_steps.length : 'no'} farm steps`;
    }
    for (const step of row.farm_steps) {
      const n = step.trim().length;
      if (n < 20 || n > 600) return `row ${i + 1} holds a farm step of ${n} characters`;
    }
  }
  if (values.size === 1 && board.length > 1) return 'every implied value is the same';
  for (const slug of snapshot.watchlist) {
    if (!seen.has(slug)) return `watchlist protocol missing from the board: ${slug}`;
  }
  return null;
}

export function dataScript(radar: Radar): string {
  return `window.RISK_RADAR = ${JSON.stringify(radar)};\n`;
}
