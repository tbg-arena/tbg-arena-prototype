// 직접 조작 경기의 화면과 조작: 경기 화면(features/fights/play.js)과 튜토리얼 훈련(js/tutorial.js)이 같이 쓴다
// 규칙은 bout.mjs. 여기는 손짓 · 버튼 · 키보드를 받아 규칙에 넘기고, 규칙이 적은 기록을 링 위 움직임으로 보여 준다
import { SFX } from './sfx.js';
import { boxingMove, DODGE_MOVE, handOf } from './moves.js';
import { createBout, TPS, ROUNDS, ROUND_TICKS, ROUND_SEC, COUNT_TICKS } from './bout.mjs';

export const clock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const vibrate = (p) => { try { navigator.vibrate?.(p); } catch {} };
export const PUNCH_LABEL = { jab: '잽', hook: '훅', uppercut: '어퍼', body: '바디' };
const KEY_OF = { jab: 'j', hook: 'h', uppercut: 'u', body: 'b' };
// 손짓: 톡 = 잽 (화면 왼쪽) · 스트레이트 (오른쪽), 꾹 누르기 = 바디, 옆으로 밀기 = 훅, 위로 밀기 = 어퍼컷 (아래로는 아무것도 안 나감)
// 바디를 대각선으로 두면 훅 · 어퍼컷 사이에 끼어 실제 폰에서 자꾸 다른 펀치로 나가서, 밀기는 두 방향만 쓴다
const SWIPE = 12, HOLD = 250; // 이만큼(px) 움직이면 밀기 · 이만큼(ms) 누르고 있으면 바디 (떼기 전에 바로 나감)
const gesture = (dx, dy) => (Math.abs(dx) >= Math.abs(dy) ? 'hook' : dy < 0 ? 'uppercut' : null);
const ARROW = (d) => `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true" ${d < 0 ? '' : 'style="transform:scaleX(-1)"'}><path d="M4 0h1v2h4v5H5v2H4V8H3V7H2V6H1V5H0V4h1V3h1V2h1V1h1z"/></svg>`;
const SHIELD = '<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><path d="M0 0h9v5H8v2H6v1H5v1H4V8H3V7H1V5H0z"/></svg>';
const KEYBOARD = { KeyJ: 'j', KeyU: 's', KeyK: 'h', KeyI: 'u', KeyL: 'b', KeyS: 'd', Space: 'f' }; // A 는 누르는 동안 가드


// 화면 틀. l · r = { name, face } (face = 얼굴 그림 HTML, name 은 이스케이프한 글자), bottom = 맨 아래 줄 HTML
export function boutMarkup(l, r, bottom = '') {
  const corner = (p, side) => `<div class="pf-side ${side}">${p.face}<div class="grow"><div class="pf-name"><b class="ellipsis">${p.name}</b><span class="pf-downs" id="dn-${side}"></span></div>
      <div class="pf-hp" id="hp-${side}"><i></i></div><div class="pf-gas" id="gas-${side}"><i></i></div></div></div>`;
  return `<div class="pf">
    <div class="pf-hud">${corner(l, 'l')}<div class="pf-clock"><span id="pfR">1R</span><b id="pfT">${clock(ROUND_SEC)}</b></div>${corner(r, 'r')}</div>
    <div class="pf-touch" id="pfTouch"><div class="ring pf-ring"><canvas id="pfRing"></canvas></div>
      <div class="pf-tip" id="pfTip" aria-live="polite"></div>
      <div class="pf-guide" id="pfGuide" aria-hidden="true"><span>톡<b>잽</b></span><span>↔<b>훅</b></span><span>↑<b>어퍼컷</b></span><span>꾹<b>바디</b></span><span>톡<b>스트레이트</b></span></div>
      <div class="pf-over" id="pfOver"></div></div>
    <div class="pf-pad" id="pfPad">
      <button class="pf-fin" data-key="f" disabled>필살기</button>
      <button class="pf-dodge" data-key="d" data-side="0" aria-label="왼쪽으로 피하기">${ARROW(-1)}피하기</button><button class="pf-guard" data-hold>${SHIELD}가드</button><button class="pf-dodge" data-key="d" data-side="1" aria-label="오른쪽으로 피하기">피하기${ARROW(1)}</button>
    </div>${bottom}</div>`;
}

// arena = 선수 id 가 'me' · 'foe' 인 Arena, setup = createBout 재료, canDo = 배운 분류 Set
// onFinish() 끝남 · onBreak(e, next) 라운드 사이 · onTick(s) 한 박자마다 · onGone() 화면이 사라짐
export function boutView(root, arena, setup, { canDo, onFinish, onBreak, onTick, onGone }) {
  const $ = (q) => root.querySelector(q), over = $('#pfOver');
  const s = createBout(setup), meId = setup.human, foeId = setup.a.id === meId ? setup.b.id : setup.a.id;
  const M = s.F[meId], O = s.F[foeId], body = { [meId]: arena.f.me, [foeId]: arena.f.foe }, side = { [meId]: 'l', [foeId]: 'r' };
  const inputs = []; // [[박자, '버튼들'], …]
  let keys = '', stopped = false, paused = false, wait = 0, seen = 0, acc = 0, last = performance.now(), count = -1;
  const acts = { [meId]: null, [foeId]: null };
  const press = (k) => { if (!stopped && (!paused || k === 'r') && keys.length < 6) keys += k; }; // 가드 내리기는 멈춘 동안에도 받음 (가드가 올라간 채 굳지 않게)
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp);
  const stop = () => { stopped = true; window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); root.classList.remove('mash', 'counter'); };
  const pause = () => { paused = true; press('r'); };
  const resume = () => { paused = false; last = performance.now(); };

  // 보이는 모습만 정한다 (맞고 피하는 셈은 규칙이). 훅은 주먹이 도는 방향대로 (오른쪽으로 밀면 왼손, 왼쪽으로 밀면 오른손), 어퍼컷 · 바디는 누른 쪽 손 · 키보드는 번갈아
  let hand = null, dodgeSide = null; // 0 왼쪽 · 1 오른쪽
  const BACK = ['sway', 'back', 'roll', 'lstep', 'jump', 'side'], FRONT = ['slip', 'duck', 'weave', 'walk', 'pivot'];
  // 배운 회피가 누른 쪽으로 가는 동작이면 그대로, 아니면 왼쪽은 젖히기 · 오른쪽은 숙이기
  const dodgeLook = (move) => (dodgeSide === null || (dodgeSide ? FRONT : BACK).includes(move) ? move : dodgeSide ? 'duck' : 'sway');

  // ── 버튼 · 키보드
  const tap = () => { if (s.phase === 'down' && s.down.id === meId) { press('t'); vibrate(8); return true; } return false; };
  $('#pfPad').querySelectorAll('[data-key]').forEach((b) => (b.onpointerdown = (e) => { e.preventDefault(); if (b.dataset.side) dodgeSide = +b.dataset.side; if (!tap()) press(b.dataset.key); }));
  const hold = $('[data-hold]'), up = () => { if (hold.classList.contains('on')) { hold.classList.remove('on'); press('r'); } };
  hold.onpointerdown = (e) => { e.preventDefault(); if (tap()) return; try { hold.setPointerCapture(e.pointerId); } catch {} hold.classList.add('on'); press('g'); };
  hold.onpointerup = hold.onpointercancel = up;
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  // 링과 그 아래 전체가 손짓 판. 밀기는 손을 떼기 전에 바로 나가고, 손가락마다 따로 본다 (한 손 가드 + 한 손 펀치)
  const zone = $('#pfTouch'), fingers = new Map();
  const throwPunch = (cat, x, y, dx = 0) => {
    if (!cat) return;
    const right = x > zone.clientWidth / 2;
    touched = [x, y]; vibrate(6);
    if (!canDo.has(cat)) return pop(`${PUNCH_LABEL[cat]} 아직 안 배움`, 'no');
    hand = +(cat === 'hook' ? dx < 0 : right);
    press(cat === 'jab' && right ? 's' : KEY_OF[cat]);
  };
  let touched = [zone.clientWidth / 2, zone.clientHeight * 0.7];
  // 실제로 나간 기술 이름을 손가락 옆에 (pose 에서 부름)
  const pop = (text, cls = '') => {
    const [x, y] = touched, t = document.createElement('i'); t.className = `pf-pop ${cls}`; t.textContent = text;
    t.style.left = `${Math.min(zone.clientWidth - 60, Math.max(60, x))}px`; t.style.top = `${y - 34}px`;
    zone.append(t); setTimeout(() => t.remove(), 420);
  };
  const at = (e) => { const r = zone.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  zone.onpointerdown = (e) => {
    if (e.target.closest('button') || e.target.closest('.pf-card') || paused || stopped) return;
    e.preventDefault(); if (tap()) return;
    $('#pfGuide').classList.add('off');
    const [x, y] = at(e), p = { x, y, done: false };
    p.ring = document.createElement('i'); p.ring.className = 'pf-hold'; p.ring.style.left = `${x}px`; p.ring.style.top = `${y}px`; zone.append(p.ring); // 차오르는 표시: 다 차면 바디
    p.t = setTimeout(() => { p.ring.remove(); if (!p.done) { p.done = true; throwPunch('body', x, y); } }, HOLD);
    fingers.set(e.pointerId, p); try { zone.setPointerCapture(e.pointerId); } catch {}
  };
  zone.onpointermove = (e) => {
    const p = fingers.get(e.pointerId); if (!p || p.done) return;
    const [x, y] = at(e), dx = x - p.x, dy = y - p.y;
    if (Math.hypot(dx, dy) < SWIPE) return false;
    p.done = true; clearTimeout(p.t); p.ring.remove(); throwPunch(gesture(dx, dy), p.x, p.y, dx);
    return true;
  };
  zone.onpointerup = zone.onpointercancel = (e) => {
    const p = fingers.get(e.pointerId); if (!p) return;
    const swiped = e.type === 'pointerup' && zone.onpointermove(e); // 15px 안쪽은 폰이 이동 신호를 안 줘서, 떼는 자리도 본다
    clearTimeout(p.t); p.ring.remove(); fingers.delete(e.pointerId);
    if (!swiped && !p.done && e.type === 'pointerup') throwPunch('jab', p.x, p.y);
  };
  function onKey(e) {
    if (e.repeat || paused || e.target.tagName === 'INPUT' || document.querySelector('dialog.ask')) return;
    if (e.code === 'KeyA') { hold.classList.add('on'); return press('g'); }
    if (KEYBOARD[e.code]) { e.preventDefault(); if (!tap()) press(KEYBOARD[e.code]); }
  }
  function onKeyUp(e) { if (e.code === 'KeyA') up(); }

  // ── 연출: 규칙이 적은 기록(s.log)과 동작(act)을 링 위 움직임으로
  const kindOf = (k) => boxingMove(k) || { seq: [['jab', 0.2]], hit: 'hit', dy: 1 };
  function pose(fid) {
    const f = s.F[fid], b = body[fid], x = f.act;
    if (x && x !== acts[fid]) {
      acts[fid] = x; x.shown = false;
      if (x.kind === 'dodge') { const move = fid === meId ? dodgeLook(x.move) : x.move, m = DODGE_MOVE[move]; b.anim = { kind: move, t0: arena.gt, dur: 0.5 }; if (fid === meId) dodgeSide = null; if (m?.kx) b.kx = b.d * m.kx; if (m?.vy) b.vy = m.vy; }
      else if (fid === meId) { if (x.kind === 'punch') { // 내 펀치는 누르자마자 움직이기 시작해서, 닿는 순간(45%)만 규칙에 맞춘다
        const { seq } = kindOf(x.skill), sec = x.wind / TPS, lead = seq.length > 1 ? sec * 0.4 : 0; // 두 동작짜리(원투 …)는 앞 동작을 닿기 전 40% 안에
        b.hand = handOf(x.skill, x.cat === 'jab' || hand === null ? b.hand ^ 1 : hand); hand = null; pop(x.skill.name);
        b.anim = { kind: seq.at(-1)[0], t0: arena.gt + lead, dur: Math.max(lead ? 0 : seq[0][1], (sec - lead) / 0.45), hand: b.hand, lead: lead && [seq[0][0], lead] };
      } }
      else arena.text('!', b, '#ffcf6b', x.kind === 'fin' ? 2.2 : 1.5, -13); // 예비 동작 신호
    }
    if (x && x.kind !== 'dodge' && !x.shown) { // 닿는 순간(동작의 45%)이 규칙의 wind 와 맞게 시작
      const mv = x.kind === 'fin' ? null : kindOf(x.skill), [kind, d] = mv ? mv.seq.at(-1) : ['jab', 0.3], dur = Math.max(0.26, d), pre = mv?.seq.length > 1 ? 0.12 : 0;
      if (x.wind - x.t <= (dur * 0.45 + pre) * TPS + 1 && x.kind !== 'fin') { x.shown = true; if (fid !== meId) { const lead = Math.min(pre, Math.max(0, (x.wind - x.t) / TPS - dur * 0.45)); b.hand = handOf(x.skill, b.hand ^ 1); b.anim = { kind, t0: arena.gt + lead, dur, hand: b.hand, lead: lead && [mv.seq[0][0], lead] }; } arena.whoosh(b, mv.trail); arena.sfx('whoosh', 0); }
    }
    if (!x) acts[fid] = null;
    if (f.guardUp && !x && f.stun <= 0 && s.phase === 'fight') b.anim = { kind: 'block', t0: arena.gt - 0.12, dur: 0.35 };
  }
  let hp = { [meId]: 100, [foeId]: 100 };
  const ren = (e) => ({ ...e, by: e.by && (e.by === meId ? 'me' : 'foe'), act: e.act && { ...e.act, att: e.act.att === meId ? 'me' : 'foe' }, hp: { me: e.hp[meId], foe: e.hp[foeId] } });
  function show(e) {
    const att = e.act && body[e.act.att], def = att && (att === arena.f.me ? arena.f.foe : arena.f.me), lost = def && Math.round(hp[def === arena.f.me ? meId : foeId] - e.hp[def === arena.f.me ? meId : foeId]);
    if (e.act?.finisher && ['hit', 'big', 'miss', 'move'].includes(e.type)) { // 필살기는 중계와 같은 연출, 그동안 경기는 멈춰 둔다
      arena.play({ ...ren(e), type: e.type === 'hit' ? 'strike' : e.type, pos: 'stand', top: null }, { me: hp[meId], foe: hp[foeId] });
      wait = Math.max(wait, arena.busyLeft() + 250);
    } else if (e.type === 'hit' || e.type === 'big') {
      const mv = kindOf(e.act), big = e.type === 'big', [hx, hy] = arena.headPos(def), px = hx - def.d * 4, py = hy + (mv.dy || 1);
      def.anim = { kind: mv.hit, t0: arena.gt, dur: big ? 0.45 : 0.28 }; def.flash = big ? 0.1 : 0.06; def.kx = -def.d * (big ? 80 : 40);
      arena.stop = big ? 0.12 : 0.04; arena.shake = big ? 0.9 : 0.3; arena.burst(px, py, big); arena.spray(px, py, -def.d, big ? 12 : 5, ['#ffffff', '#ffcf6b', '#d12a48']);
      if (lost > 0) arena.num(`-${lost}`, px, py - 6, big);
      if (e.act.counter) arena.text('카운터!', att, '#ffcf6b', 1.1, -14); else if (big) arena.text('강타!', att, '#ffffff', 1.1, -14);
      arena.sfx(big ? 'big' : 'hit', big ? 1 : 0); if (def === arena.f.me) vibrate(big ? 60 : 20);
      const bar = $(`#hp-${def === arena.f.me ? 'l' : 'r'}`); bar.classList.remove('hurt'); void bar.offsetWidth; bar.classList.add('hurt');
    } else if (e.type === 'guard') {
      const [hx, hy] = arena.headPos(def); def.anim = { kind: e.act.guard, t0: arena.gt, dur: 0.3 }; def.kx = -def.d * 22; arena.shake = 0.12; arena.burst(hx - def.d * 6, hy + 2, false); arena.sfx('hit', 0);
    } else if (e.type === 'miss') { arena.text('피함', def, '#74d3c4', 0.9, -12); arena.sfx('miss', 0); }
    else if (e.type === 'down') {
      const d = body[e.by === meId ? foeId : meId]; d.down = true; d.tLying = 1; d.vy = -70; d.anim = null; arena.slowmo(0.35, 0.6); arena.stars(d, 5); arena.shake = 1.2; arena.flash = 0.5; arena.sfx('down', 2); arena.text('다운!', d, '#ffffff', 1.6, -16); vibrate([60, 40, 120]); count = -1;
    } else if (e.type === 'up') { const u = body[e.by]; u.down = false; u.tLying = 0; arena.stars(u, 0); over.innerHTML = ''; root.classList.remove('mash'); }
    else if (e.type === 'round') { if (!paused) roundStart(e.r); } // 라운드 사이 카드가 떠 있으면 카드를 닫을 때
    else if (e.type === 'bell') { arena.sfx('bell2', 2); if (e.r < ROUNDS) { paused = true; onBreak(e, () => { over.innerHTML = ''; resume(); roundStart(e.r + 1); }); } }
    hp = { ...e.hp };
  }
  function roundStart(r) { arena.banner(`ROUND ${r}`, 1.1, { sub: 'FIGHT!', bars: true }); arena.sfx('bell', 2); wait = Math.max(wait, 1100); }
  function hud() {
    $('#pfR').textContent = `${s.round}R`; $('#pfT').textContent = clock(Math.max(0, ROUND_SEC - Math.floor(s.t * ROUND_SEC / ROUND_TICKS)));
    for (const f of s.list) { const k = side[f.id], bar = $(`#hp-${k}`); bar.firstElementChild.style.width = `${Math.max(0, f.hp)}%`; bar.classList.toggle('low', f.hp <= 30); $(`#gas-${k} i`).style.width = `${f.gas}%`; $(`#dn-${k}`).textContent = '●'.repeat(Math.min(5, f.downs)); }
    const fin = $('.pf-fin'), on = s.phase === 'fight' && s.finReady(meId); fin.disabled = !on; fin.classList.toggle('on', on); fin.textContent = M.finUsed ? '필살기 씀' : M.finisher ? '필살기' : '필살기 없음';
    root.classList.toggle('counter', M.counter > 0);
    const tip = M.counter > 0 ? '지금 받아쳐요' : s.phase === 'down' ? '' : M.gas < 25 ? '숨이 차요. 잠깐 쉬어요' : on ? '필살기를 쓸 수 있어요' : M.same >= 2 ? '같은 펀치는 읽혀요' : '';
    if ($('#pfTip').textContent !== tip) $('#pfTip').textContent = tip;
    if (s.phase === 'down') {
      const n = Math.min(10, Math.floor(s.down.t / COUNT_TICKS)), mine = s.down.id === meId;
      if (n !== count) { count = n; over.innerHTML = `<div class="pf-count"><b class="px">${n || ''}</b>${mine ? '<span>연타해서 일어나기</span><s><i id="pfUp"></i></s>' : ''}</div>`; root.classList.toggle('mash', mine); }
      if (mine) $('#pfUp').style.width = `${Math.min(100, s.down.taps / s.down.need * 100)}%`;
    }
  }

  // ── 되풀이: 화면은 프레임마다, 규칙은 1초에 20박자
  (function frame(now) {
    if (stopped) return;
    if (!root.isConnected) { stop(); return onGone?.(); } // 다른 화면으로 감
    requestAnimationFrame(frame);
    const dt = Math.min(200, Math.max(0, now - last)); last = now;
    if (paused) return;
    if (wait > 0) { wait -= dt; return; }
    if (arena.stop > 0) return; // 맞는 순간 멈칫하는 동안은 규칙도 같이 멈춤
    acc += dt;
    while (acc >= 1000 / TPS && !paused && wait <= 0) {
      acc -= 1000 / TPS;
      if (keys) inputs.push([s.tick + 1, keys]);
      s.step(keys); keys = '';
      onTick?.(s);
      pose(meId); pose(foeId);
      while (seen < s.log.length) { const e = s.log[seen++]; if (e.type === 'finish') { arena.finish(ren(e), { ...s.result, winnerId: s.result.winnerId === meId ? 'me' : 'foe' }); hud(); over.innerHTML = ''; stop(); return onFinish(); } show(e); }
      hud();
    }
  }(performance.now()));
  return { s, me: M, foe: O, inputs, over, stop, pause, resume, get paused() { return paused; }, get stopped() { return stopped; },
    raise: () => { for (const b of Object.values(body)) { b.down = false; b.tLying = 0; arena.stars(b, 0); } over.innerHTML = ''; root.classList.remove('mash'); } }; // 훈련: 누운 선수를 바로 세움
}
