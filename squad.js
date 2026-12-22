/*
 * FC SHAKING 친선 스쿼드 짜기 (클럽하우스에 옮겨 쓰기 쉽게 따로 뺀 부분)
 *
 * 선수 한 명:
 *   { name: '김민지', positions: ['ML', 'DC'], subPositions: ['ST'], gk: 'able' }
 *   - positions / subPositions 코드는 클럽하우스 회원 정보와 같음
 *       ST 피보 · ML 아라(좌) · MR 아라(우) · DC 픽소 · GK 골레이로
 *     positions[0] = 주 포지션, 나머지 positions = 잘하는 포지션, subPositions = 보조 포지션
 *   - gk: 'no' 면 키퍼 안 함, 'specialist' 면 키퍼 우선, 그 외(빈 값·'able')는 돌아가면서
 *
 * FCSquad.make(players, { quarters: 5 })
 *   → { quarters: [ { ST, ML, MR, DC, GK, rest: [] } ...(선수 index) ], counts: [...], keeper: [...] }
 *     쿼터마다 피보·왼아·오아·픽소·키퍼 5자리. 출전은 골고루(인원수로 나눠서 차이 최대 1),
 *     키퍼는 쿼터마다 다른 사람, 3쿼터 연속 출전은 되도록 피함.
 * FCSquad.toKakao(result, players)
 *   → 팀 공지 형식 문자열
 *     <👊라인업 *피보 왼아 오아 픽소/키퍼 순>
 *     1. 피보 왼아 오아 픽소 / 키퍼
 */
(function (root) {
  const FIELD = ['ST', 'ML', 'MR', 'DC'];
  const SIDE = {ML: 'MR', MR: 'ML'};

  function fit(p, slot) {
    const main = p.positions || [], sub = p.subPositions || [];
    if (!main.length && !sub.length) return 1;
    if (main[0] === slot) return 0;
    if (main.includes(slot)) return 0.5;
    if (sub.includes(slot)) return 1;
    if (SIDE[slot] && (main.includes(SIDE[slot]) || sub.includes(SIDE[slot]))) return 1.5;
    return 5;
  }
  const canKeep = p => p.gk !== 'no';
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const PERM4 = (() => { const r = []; const f = (a, b) => { if (!a.length) r.push(b); a.forEach((x, k) => f(a.filter((_, j) => j !== k), [...b, x])); }; f([0, 1, 2, 3], []); return r; })();

  function attempt(P, Q) {
    const n = P.length, tot = Q * 5, idx = [...Array(n).keys()];
    const quota = new Array(n).fill(Math.min(Q, Math.floor(tot / n)));
    let extra = tot - quota.reduce((s, v) => s + v, 0);
    for (const i of shuffle([...idx])) { if (extra <= 0) break; if (quota[i] < Q) { quota[i]++; extra--; } }
    const played = new Array(n).fill(0), gk = new Array(n).fill(0), streak = new Array(n).fill(0);
    const anyGk = P.some(canKeep);
    const gkPool = idx.filter(i => !anyGk || canKeep(P[i]));
    const gkCap = Math.ceil(Q / gkPool.length);
    const out = []; let score = 0;
    for (let q = 0; q < Q; q++) {
      const remQ = Q - q, left = i => quota[i] - played[i];
      const must = idx.filter(i => left(i) >= remQ);
      if (must.length > 5) return null;
      const pool = shuffle(idx.filter(i => left(i) > 0 && !must.includes(i)))
        .map(i => [i, left(i) / remQ - (streak[i] >= 2 ? 1 : 0) + (gkPool.includes(i) && gk[i] === 0 && q >= Q - 2 ? 0.2 : 0) + Math.random() * 0.25])
        .sort((a, b) => b[1] - a[1]).map(x => x[0]);
      const pick = must.concat(pool.slice(0, 5 - must.length));
      if (pick.length < 5) return null;
      let best = null;
      for (const g of pick) {
        if (anyGk && !canKeep(P[g]) && pick.some(x => canKeep(P[x]))) continue;
        const gc = gk[g] * 8 + (gk[g] >= gkCap ? 20 : 0) - (P[g].gk === 'specialist' ? 3 : 0);
        const rest = pick.filter(x => x !== g);
        for (const pm of PERM4) {
          const f = pm.map(k => rest[k]);
          const c = gc + FIELD.reduce((s, slot, k) => s + fit(P[f[k]], slot), 0) + Math.random() * 0.1;
          if (!best || c < best.c) best = {c, gk: g, f};
        }
      }
      score += best.c;
      for (const i of idx) { if (pick.includes(i)) { played[i]++; streak[i]++; if (streak[i] >= 3) score += 6; } else streak[i] = 0; }
      gk[best.gk]++;
      out.push({ST: best.f[0], ML: best.f[1], MR: best.f[2], DC: best.f[3], GK: best.gk, rest: idx.filter(i => !pick.includes(i))});
    }
    return {quarters: out, score};
  }

  function make(players, opt) {
    const Q = (opt && opt.quarters) || 5, tries = (opt && opt.tries) || 400;
    if (!players || players.length < 5) return null;
    let best = null;
    for (let t = 0; t < tries; t++) { const r = attempt(players, Q); if (r && (!best || r.score < best.score)) best = r; }
    if (!best) return null;
    const counts = players.map(() => 0), keeper = players.map(() => 0);
    best.quarters.forEach(q => { ['ST', 'ML', 'MR', 'DC', 'GK'].forEach(k => counts[q[k]]++); keeper[q.GK]++; });
    return {quarters: best.quarters, counts, keeper};
  }

  function toKakao(res, players) {
    const nm = i => players[i].name;
    return '<👊라인업 *피보 왼아 오아 픽소/키퍼 순>\n' +
      res.quarters.map((q, k) => `${k + 1}. ${nm(q.ST)} ${nm(q.ML)} ${nm(q.MR)} ${nm(q.DC)} / ${nm(q.GK)}`).join('\n');
  }

  const api = {make, toKakao, fit};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FCSquad = api;
})(typeof window !== 'undefined' ? window : globalThis);
