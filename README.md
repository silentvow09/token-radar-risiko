# token-radar-risiko

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/silentvow09/token-radar-risiko/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/silentvow09/token-radar-risiko/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Radar Risiko ranks pre-token protocols by the value that is still standing after the risks of farming them are priced in. A gross launch value is only the starting point: the snapshot's TVL multiplied by the live market-cap-to-TVL anchor of the protocol's own category (the median ratio among protocols in that category whose token already trades, clamped to a sane band, with a global-median fallback). Four risk scores from 0 to 100 are then measured for every candidate, and each one shaves a share off that gross figure — the board is sorted by what survives.

- **Dilution** — how crowded the eventual allocation will be: the candidate's share of its category's candidate TVL, a sweet spot around $100M of TVL (big enough to matter, small enough to stay uncrowded), and a heat penalty when the 7-day TVL change runs hot enough to attract copycat farmers.
- **Friction** — what eligibility costs to maintain: a ladder over the number of chains the protocol spans, a grind prior per category, and opacity penalties where the snapshot leaves the 7-day change or the listing date unrecorded, because activity that cannot be checked cannot be planned around.
- **Lockup** — how much of the launch is spoken for before farmers see a token: the candidate's TVL percentile among all candidates, an insider-weight prior per category, and the years it has already been tracked without a token.
- **Sybil** — how likely a purge is: the category grind prior, a bonus where a violent 7-day TVL spike smells bot-driven, and a thinness penalty for farms so small that running them in bulk is trivially cheap.

The headline risk blends the four (weighted 34/24/22/20) with the worst single score, so one dangerous dimension cannot hide inside a good average. The keep factor multiplies the four haircuts — up to 55% for dilution, 30% for friction, 45% for lockup and 50% for sybil — and the adjusted value is floored at $1,000 so no candidate collapses to zero. Rows are grouped into four bands (Calm under 35, Watch 35–49, Strained 50–64, Severe 65 and above) and carry plain-language warnings when a single risk crosses its danger line.

Candidates are the snapshot's pre-token protocols — no traded token symbol and no Gecko id — with derivative products of already-traded assets screened out (bridges, canonical bridges, liquid staking and restaking, restaked BTC, centralised-exchange products, version-suffixed and wrapped or staked clones), while every watchlist protocol is force-included so coverage of the 40-name watchlist is complete by construction. Live protocols and pre-token protocols are always kept apart: live ones only ever set the anchors, never appear on the board unless the watchlist names them.

Every row ships a five-step farm plan written from that protocol's own figures — which chain to fund, how much working capital the category's work prior calls for, the weekly hours and programme length behind the time-cost estimate, and a monitoring step aimed at whichever risk scored worst for that row. The dashboard is a risk console: sortable and filterable by band, category, search and watchlist, with a detail view per protocol showing the four risk bars, the before-and-after value waterfall, the full record, and the plan. Nothing is hardcoded by name and nothing is scored by hand; change the snapshot and the whole board moves.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

That writes `out/board.json` (the ranked board), `out/data.js`, `out/dashboard/` (the console, which renders with no network), `out/screenshots/` and `out/dossier.json`. In the grader's container the program reads `/input/snapshot.json` and writes `/output` with no arguments. Node.js 22.18 or later, standard library only.

---

<sub>Entered on [make.fun](https://make.fun/?ref=r2192ssr&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
