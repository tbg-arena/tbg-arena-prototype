// 직접 조작 경기 규칙 — 화면(features/fights/play.js)과 서버(lib/fights/bout.js)가 같은 파일을 쓴다
// 같은 seed + 같은 버튼 기록 → 언제나 같은 경기. 화면은 버튼 기록만 보내고, 승패는 서버가 다시 돌려서 정한다
//   그래서 여기서는 Math.random · 시각 · Math.pow/sin (기기마다 끝자리가 다를 수 있음)을 쓰지 않는다
//
// 선수 카드 { id, stats, style, guard, focus, attacks: [{ id, name, cat, move, mastery, dmg, big, low }], evade: { id, name, move, mastery } | null,
//            finisher: [{ ...기술, evade }] | null, finMult } 는 서버가 만든다 (lib/fights/bout.js cardOf)
export const TPS = 20;              // 1초 = 20박자
export const ROUNDS = 3, ROUND_TICKS = 45 * TPS, ROUND_SEC = 180; // 실제 45초를 화면 시계 3:00 으로
export const COUNT_TICKS = 12;      // 다운 카운트 한 번 (0.6초 × 10)
export const KEYS = { j: 'jab', s: 'jab', h: 'hook', u: 'uppercut', b: 'body' }; // j 앞손(잽 · 더블 잽) · s 뒷손(스트레이트 · 원투) · 그 밖: g 가드 올림 · r 가드 내림 · d 피하기 · f 필살기 · t 일어나기 연타

const REAR = ['straight', 'onetwo']; // 잽 분류 중 뒷손으로 끝나는 기술
const PUNCH = { // wind 뻗는 시간 · rest 거두는 시간 · gas 드는 스태미나 · stun 맞은 쪽이 굳는 시간
  jab: { wind: 4, rest: 7, gas: 5, stun: 2 }, hook: { wind: 7, rest: 9, gas: 7, stun: 5 }, uppercut: { wind: 8, rest: 12, gas: 10, stun: 6 }, body: { wind: 6, rest: 9, gas: 8, stun: 3 },
};
const DMG = 0.3;                   // 전체 데미지 배율 (비슷한 두 선수가 자동으로 싸우면 KO 절반 · 판정 절반쯤)
const GAP = 0.25;                   // 직접 조작에서 능력치 차이를 남기는 비율
const FIN_LATE_HP = 35;             // 필살기는 막판에만: 3라운드 후반이거나 한쪽 체력이 이보다 낮을 때 (engine.js 와 같은 규칙)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// human = 직접 조작하는 선수 id (null 이면 둘 다 엔진이 싸움)
export function createBout({ a, b, seed, human = null }) {
  const rand = rng(seed);
  // 직접 조작이면 능력치 차이를 크게 줄인다: 센 상대가 여전히 유리하지만, 잘 피하고 받아치면 이길 수 있게
  const near = (x, y) => Object.fromEntries(Object.keys(x).map((k) => { const mid = (x[k] + y[k]) / 2; return [k, human ? mid + (x[k] - mid) * GAP : x[k]]; }));
  const mk = (card) => ({
    ...card, stats: near(card.stats, (card === a ? b : a).stats), hp: 100, gas: 100, guardUp: false, act: null, stun: 0, counter: 0, buf: null, finUsed: false, downs: 0, roundDowns: 0, score: 0,
    landed: {}, thrown: 0, hit: 0, by: { jab: [0, 0], hook: [0, 0], uppercut: [0, 0], body: [0, 0] }, last: '', same: 0, next: 10, plan: null, // next · plan = 엔진이 싸울 때 다음 공격 · 방어 계획
  });
  const F = { [a.id]: mk(a), [b.id]: mk(b) }, list = [F[a.id], F[b.id]];
  const other = (f) => (f === list[0] ? list[1] : list[0]);
  const s = { tick: 0, round: 1, t: 0, phase: 'fight', down: null, F, list, log: [], result: null, human, roundScores: [] };

  const sec = () => Math.min(ROUND_SEC, Math.round(s.t * ROUND_SEC / ROUND_TICKS));
  const log = (type, by, act, more = {}) => s.log.push({ tick: s.tick, r: s.round, t: sec(), type, by: by?.id || null, act: act || null, hp: { [a.id]: Math.max(0, Math.round(F[a.id].hp)), [b.id]: Math.max(0, Math.round(F[b.id].hp)) }, ...more });
  const tired = (f) => f.gas < 25;
  const drain = (f, base) => { f.gas = clamp(f.gas - base * (1.45 - f.stats.stamina / 100), 0, 100); };
  const free = (f) => !f.act && f.stun <= 0;
  const weighted = (arr, w) => { const ws = arr.map(w); let r = rand() * ws.reduce((x, y) => x + y, 0); for (let i = 0; i < arr.length; i++) { r -= ws[i]; if (r <= 0) return arr[i]; } return arr[arr.length - 1]; };
  const finReady = (f) => !!f.finisher && !f.finUsed && ((s.round === ROUNDS && s.t > ROUND_TICKS / 2) || f.hp < FIN_LATE_HP || other(f).hp < FIN_LATE_HP);
  s.finReady = (id) => finReady(F[id]);
  s.canPunch = (id, cat) => F[id].attacks.some((x) => x.cat === cat);

  // 예비 동작: 사람이 보고 피할 수 있게, 엔진이 모는 선수는 펀치를 조금 늦게 뻗는다. 빠르고 똑똑할수록 짧고, 잽은 짧고 큰 펀치는 길다 (둘 다 엔진이면 없음)
  const tell = (f, cat) => (s.human && f.id !== s.human ? Math.max(3, 6 - Math.floor((f.stats.speed + f.stats.iq) / 60)) + (cat === 'jab' ? 0 : 1) : 0);

  // ── 동작 시작
  function punch(f, cat, key) {
    let of = f.attacks.filter((x) => x.cat === cat);
    if (cat === 'jab' && key) { const hand = of.filter((x) => REAR.includes(x.move) === (key === 's')); if (hand.length) of = hand; } // 그 손 기술을 안 배웠으면 배운 것 중에서
    if (!of.length || f.gas < 3) return;
    const skill = weighted(of, (x) => x.mastery + 5), p = PUNCH[cat], slow = 1.18 - f.stats.speed * 0.002 + (tired(f) ? 0.3 : 0);
    f.act = { kind: 'punch', cat, skill, t: 0, wind: Math.max(3, Math.round(p.wind * slow)) + tell(f, cat), rest: Math.round(p.rest * slow), counter: f.counter > 0 };
    f.same = f.last === cat ? f.same + 1 : 0; f.last = cat;
    f.counter = 0; f.thrown++; f.by[cat][1]++;
    drain(f, p.gas);
  }
  function dodge(f) {
    if (f.gas < 5) return;
    const m = f.evade?.mastery || 0;
    f.act = { kind: 'dodge', t: 0, safe: 4 + Math.floor(m / 34) + (tired(f) ? 0 : 1), len: 10, move: f.evade?.move || 'back' };
    drain(f, 5);
  }
  function startFin(f) {
    f.finUsed = true;
    f.act = { kind: 'fin', t: 0, wind: 10 + tell(f), rest: 6 + f.finisher.length * 5, counter: false };
  }
  function doKey(f, k) {
    if (k === 'g') f.guardUp = true; else if (k === 'r') f.guardUp = false;
    else if (KEYS[k] || k === 'd' || k === 'f') {
      if (!free(f)) { f.buf = { k, till: s.tick + 5 }; return; } // 조금 일찍 눌러도 이어지게
      if (KEYS[k]) punch(f, KEYS[k], k); else if (k === 'd') dodge(f); else if (finReady(f)) startFin(f);
    }
  }

  // ── 맞히기
  function damage(att, def, k, scale) {
    let d = (10 + att.stats.power * 0.055 + k.mastery * 0.04) * k.dmg * (0.7 + rand() * 0.6) * scale * DMG / (1 + def.stats.chin / 200);
    if (tired(att)) d *= 0.65;
    return d;
  }
  function land(att, def, act) {
    const k = act.skill, info = { att: att.id, cat: k.cat, name: k.name, move: k.move };
    if (def.act && (def.act.kind === 'dodge' && def.act.t <= def.act.safe)) { // 피함 → 받아칠 틈
      def.counter = 16; act.rest += 8; def.score += 0.3;
      if (def.evade) def.landed[def.evade.id] = (def.landed[def.evade.id] || 0) + 1;
      return log('miss', def, { ...info, dodge: def.act.move });
    }
    const guarding = def.guardUp && free(def);
    if (guarding) {
      const weak = def.gas < 10 ? 0.75 : k.low ? (def.guard === '하이가드' ? 0.5 : 0.38) : k.cat === 'uppercut' ? 0.5 : def.guard === '하이가드' ? 0.22 : 0.3;
      const d = damage(att, def, k, weak);
      def.hp -= d; att.score += d; drain(def, 3); def.act = null;
      log('guard', att, { ...info, guard: def.guard === '숄더롤' ? 'roll' : 'block' });
      if (def.hp <= 0) knock(att, def, k);
      return;
    }
    let d = damage(att, def, k, act.counter ? (att.id === s.human ? 2 : 1.4 + Math.min(4, def.same) * 0.3) : 1);
    const big = rand() < 0.05 + (k.big || 0) + k.mastery / 1100 + att.stats.power / 1600 + (act.counter ? 0.15 : 0);
    if (big) d *= 2;
    def.hp -= d; att.score += d; att.hit++; att.by[k.cat][0]++; att.landed[k.id] = (att.landed[k.id] || 0) + 1;
    if (k.low) drain(def, 4);
    const trade = def.act?.kind === 'punch' && !big && def.act.t < def.act.wind && def.act.t >= def.act.wind - 3; // 거의 다 뻗은 펀치는 안 끊기고 맞교환
    if (!trade) { def.act = null; def.stun = PUNCH[k.cat].stun + (big ? 5 : 0) + (act.counter && att.id === s.human ? 6 : 0); } // 사람이 피하고 받아치면 크게 보상, 같은 펀치만 치다 걸리면 크게 맞음
    def.buf = null;
    def.next = Math.max(def.next, s.tick + def.stun + 4);
    log(big ? 'big' : 'hit', att, { ...info, ...(act.counter ? { counter: true, from: att.evade?.move } : {}) });
    if (def.hp <= 0) knock(att, def, k);
  }
  function landFin(att, def) {
    const chain = att.finisher, atk = chain.filter((x) => !x.evade), last = atk[atk.length - 1];
    const parts = chain.map((x) => ({ cat: x.cat, name: x.name, move: x.move })), info = { att: att.id, cat: (last || chain[0]).cat, name: (last || chain[0]).name, move: (last || chain[0]).move, finisher: true };
    if (!last) { att.score += 1; return log('move', att, { ...info, combo: parts, showcase: true }); }
    if (def.act?.kind === 'dodge' && def.act.t <= def.act.safe) { def.counter = 16; return log('miss', def, { ...info, dodge: def.act.move }); }
    const guarding = def.guardUp && free(def);
    let total = 0, n = 0, boost = 1;
    for (const x of chain) { if (x.evade) { boost = 1.15; continue; } n++; let fade = 1; for (let i = 6; i < n; i++) fade *= 0.5; total += damage(att, def, x, (n > 1 ? 0.7 : 1) * fade * boost) * att.finMult; boost = 1; att.landed[x.id] = (att.landed[x.id] || 0) + 1; }
    if (guarding) total *= 0.5;
    def.hp -= total; att.score += total; def.act = null; def.buf = null; def.stun = 10 + n * 5;
    log(total > 14 ? 'big' : 'hit', att, { ...info, combo: parts }, { hits: n });
    if (def.hp <= 0) knock(att, def, last);
  }
  function knock(att, def, skill) {
    def.hp = 0; def.downs++; def.roundDowns++; att.score += 8;
    for (const f of list) { f.act = null; f.buf = null; f.stun = 0; f.plan = null; }
    log('down', att, null);
    if (def.roundDowns >= 3) return end(att, 'TKO', skill);
    // 일어나기: 직접 조작이면 연타 need 번, 엔진이면 맷집 · 다운 횟수로 정함
    const need = Math.max(6, 12 + (def.downs - 1) * 8 - Math.floor(def.stats.chin / 12));
    const up = rand() < 0.9 - (def.downs - 1) * 0.24 + def.stats.chin / 500 ? 5 + Math.floor(rand() * 4) : 0;
    s.phase = 'down'; s.down = { id: def.id, by: att.id, skill, t: 0, taps: 0, need, up };
  }
  function end(w, method, skill, more = {}) {
    s.phase = 'over';
    s.result = { winnerId: w.id, method, skill: method === '판정' ? null : skill?.name || null, round: s.round, time: method === '판정' ? ROUND_SEC : sec(), ...more };
    log('finish', w, skill && { att: w.id, cat: skill.cat, name: skill.name, move: skill.move });
  }

  // ── 엔진이 대신 싸우기: 능력치 · 숙련 · 전략대로
  function think(f) {
    const o = other(f), iq = f.stats.iq / 100, ev = (f.evade?.mastery || 0) / 100;
    if (o.act && o.act.kind !== 'dodge' && o.act.t === 1) { // 상대가 뻗기 시작 → 한 번만 판단. 똑똑할수록 빨리 알아챔
      const slowP = (o.act.wind - 4) * 0.02 + Math.min(4, o.same) * 0.2; // 큰 펀치 · 같은 펀치만 되풀이하면 잘 읽힘
      const r = rand(), pd = 0.06 + ev * 0.2 + iq * 0.1 + slowP, pg = 0.14 + ev * 0.14 + slowP + (f.guard === '하이가드' ? 0.1 : 0);
      f.plan = r < pd ? { k: 'd', at: s.tick + Math.max(1 + Math.floor((1 - iq) * 3), o.act.wind - 4) } : r < pd + pg ? { k: 'g', at: s.tick + 1 + Math.floor((1 - iq) * 2), off: s.tick + o.act.wind + 3 } : null;
    }
    if (f.plan?.k === 'd' && s.tick >= f.plan.at) { f.plan = null; if (free(f)) return dodge(f); }
    if (f.plan?.k === 'g') { f.guardUp = s.tick >= f.plan.at && s.tick < f.plan.off; if (s.tick >= f.plan.off) f.plan = null; else return; }
    f.guardUp = false;
    if (!free(f) || !f.attacks.length) return;
    if (finReady(f) && rand() < 0.04) return startFin(f);
    if (f.counter > 0 && rand() < 0.12 + iq * 0.25 + (f.style === '카운터' ? 0.2 : 0)) f.next = s.tick; // 피한 직후엔 바로 받아침
    if (s.tick < f.next || f.gas < 14) return;
    const k = weighted(f.attacks, (x) => (x.mastery + 5) * (f.focus.includes(x.low ? '바디' : '헤드') ? 1.6 : 1) * (f.style === '아웃복싱' ? (x.cat === 'jab' ? 1.6 : 0.8) : f.style === '인파이팅' && x.cat !== 'jab' ? 1.3 : 1));
    punch(f, k.cat);
    const base = { 인파이팅: 15, 아웃복싱: 18, 카운터: 22 }[f.style] || 18;
    f.next = s.tick + Math.round((base + rand() * 16) * (1.2 - f.stats.speed / 400) * (f.gas < 40 ? 1.5 : 1));
  }

  // ── 한 박자. keys = 이번 박자에 누른 버튼들
  s.step = (keys = '') => {
    if (s.phase === 'over') return;
    s.tick++;
    const me = s.human && F[s.human];
    if (s.phase === 'down') {
      const d = s.down, f = F[d.id];
      d.t++;
      if (f === me) { for (const k of keys) if (k === 't') d.taps++; else if (k === 'g' || k === 'r') doKey(f, k); } else if (me) for (const k of keys) if (k === 'g' || k === 'r') doKey(me, k);
      const count = Math.floor(d.t / COUNT_TICKS);
      if (f === me ? d.taps >= d.need : d.up && count >= d.up) {
        f.hp = Math.max(18, 40 - (f.downs - 1) * 9 + f.stats.chin / 10); f.gas = Math.min(100, f.gas + 20); other(f).gas = Math.min(100, other(f).gas + 20);
        s.phase = 'fight'; s.down = null; for (const x of list) x.next = s.tick + 14;
        return log('up', f, null);
      }
      if (count >= 10) { s.down = null; end(F[d.by], 'KO', d.skill); }
      return;
    }
    s.t++;
    if (me) for (const k of keys) doKey(me, k);
    // 두 선수 중 누가 먼저 움직이는지는 박자마다 번갈아 (한쪽만 유리하지 않게)
    const order = s.tick % 2 ? list : [list[1], list[0]];
    for (const f of order) if (f !== me) think(f);
    for (const f of order) {
      if (s.phase !== 'fight') break;
      if (f.counter > 0) f.counter--;
      if (f.stun > 0) { f.stun--; continue; }
      const x = f.act;
      if (!x) {
        f.gas = Math.min(100, f.gas + (f.guardUp ? 0.25 : 0.48) * (0.7 + f.stats.stamina / 160));
        if (f.buf) { const b2 = f.buf; f.buf = null; if (b2.till >= s.tick) doKey(f, b2.k); }
        continue;
      }
      x.t++;
      if (x.kind === 'dodge') { if (x.t >= x.len) f.act = null; continue; }
      if (x.t === x.wind) { if (x.kind === 'fin') landFin(f, other(f)); else land(f, other(f), x); }
      if (f.act === x && x.t >= x.wind + x.rest) f.act = null;
    }
    if (s.phase === 'fight' && s.t >= ROUND_TICKS) bell();
  };
  function bell() {
    s.roundScores.push([list[0].score, list[1].score]);
    log('bell', list[0].score === list[1].score ? null : list[0].score > list[1].score ? list[0] : list[1], null);
    if (s.round >= ROUNDS) return judge();
    s.round++; s.t = 0;
    for (const f of list) { f.gas = Math.min(100, f.gas + 45); f.hp = Math.min(100, f.hp + 6); f.score = 0; f.roundDowns = 0; f.act = null; f.buf = null; f.stun = 0; f.plan = null; f.counter = 0; f.next = s.tick + 12; }
    log('round', null, null);
  }
  function judge() { // 심판 셋이 라운드마다 10점 채점 (engine.js 판정과 같은 규칙)
    const cards = [0, 1, 2].map(() => { let x = 0, y = 0; for (const [p, q] of s.roundScores) { const i = p * (0.9 + rand() * 0.2), j = q * (0.9 + rand() * 0.2); if (Math.abs(i - j) < 1) { x += 10; y += 10; } else if (i > j) { x += 10; y += i - j > 25 ? 8 : 9; } else { y += 10; x += j - i > 25 ? 8 : 9; } } return [x, y]; });
    const wa = cards.filter(([x, y]) => x > y).length, wb = cards.filter(([x, y]) => y > x).length;
    if (wa === wb) return end(list[0].hp !== list[1].hp ? (list[0].hp > list[1].hp ? list[0] : list[1]) : rand() < 0.5 ? list[0] : list[1], '판정', null, { detail: '체력 우세', cards });
    end(wa > wb ? list[0] : list[1], '판정', null, { detail: Math.max(wa, wb) === 3 ? '만장일치' : Math.min(wa, wb) === 0 ? '다수' : '스플릿', cards });
  }
  log('round', null, null);
  return s;
}

// 버튼 기록 [[박자, '버튼들'], …] 으로 처음부터 끝까지. leftAt 박자부터는 엔진이 이어서 싸운다 (화면을 떠난 경우)
export function replay(setup, inputs, leftAt = null) {
  const s = createBout(setup);
  let i = 0;
  while (s.phase !== 'over') {
    if (leftAt !== null && s.tick >= leftAt && s.human) { handOver(s); }
    let keys = '';
    while (i < inputs.length && inputs[i][0] <= s.tick + 1) keys += inputs[i++][1];
    s.step(keys);
  }
  return s;
}
function handOver(s) { const f = s.F[s.human]; s.human = null; f.guardUp = false; f.buf = null; f.next = s.tick + 8; if (s.down?.id === f.id) s.down.up = Math.max(s.down.up || 0, 9); }
