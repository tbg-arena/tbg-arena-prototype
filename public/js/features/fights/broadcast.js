// 경기 중계 화면 (#/fight/<id>): 도트 애니메이션 + 체력바 + 해설 피드 + 결과
import { state } from '../../core/state.js';
import { $app, esc, avatar, toast, vibrate } from '../../core/ui.js';
import { api } from '../../core/api.js';
import { addPage, go } from '../../core/router.js';
import { Arena } from '../../arena/arena.js';
import { SFX } from '../../arena/sfx.js';
import { clock } from './components.js';
import { tierMark } from '../fighter/components.js';
import { shareStory } from './story.js';
import { figureURL } from '../../arena/figure.js';

const POS_LABEL = { clinch: '클린치', ground: '그라운드' }; // 예전(MMA) 경기 다시보기용

addPage('fight', renderFight);

async function renderFight(id) {
  state.tab = 'fight';
  const seq = state.seq;
  document.body.classList.add('fight-mode');
  let f;
  try { f = await api('GET', `/api/fights/${id}`); } catch (e) { toast(e.message, true); return go('#/'); }
  if (state.role === 'member') state.me = await api('GET', '/api/me').catch(() => state.me); // 매번 새로: 남은 안 본 경기 (이 경기는 방금 본 것으로 처리됨)
  if (seq !== state.seq) return; // 그 사이 다른 화면으로 이동함
  const myId = state.me?.member?.id;
  // look: 장착한 장비 색 (상점)
  const A = { id: f.a, name: f.aName, power: f.powerA, gender: f.aGender, look: f.aLook, tier: f.aTier };
  const B = { id: f.b, name: f.bName, power: f.powerB, gender: f.bGender, look: f.bLook, tier: f.bTier };
  const [L, R] = f.b === myId ? [B, A] : [A, B];
  let i = 0, speed = [1, 3, 8].find((s) => s === Number(localStorage.getItem('tbg_speed'))) || 1; // 마지막에 고른 배속
  const nameOf = (id) => (id === f.a ? f.aName : f.bName);

  $app.innerHTML = `<div class="dark">
    <div class="topbar"><button class="link" id="back">← 나가기</button><div class="logo"><img src="/logo.png" alt="TBG" /><span class="arena-tag">LIVE</span></div><button class="sound-btn" id="snd"></button></div>
    <div class="arena">
      <div class="fighters">
        ${[L, R].map((p, k) => `
          <div class="fighter-wrap ${k ? 'right' : 'left'}">
            <div class="fighter ${k ? 'right' : 'left'}">
              ${avatar(p, '', k ? 'R' : 'L')}
              <div class="meta"><div class="fname ellipsis">${esc(p.name)}${tierMark(p)}${p.id === myId ? ' <span class="muted small">(나)</span>' : ''}</div>
              <div class="pw">PWR ${p.power}</div></div>
            </div>
            <div class="hp"><i id="hp-${p.id}" style="width:100%"></i></div>
          </div>`).join('<div class="vs">VS</div>')}
      </div>
      <div class="scoreboard"><span id="rnd">1R</span><b id="clk">${clock(f.roundSec || 300)}</b><span id="pos" class="badge" style="display:none"></span></div>
      <div class="ring"><canvas id="ring"></canvas>${entrance([L, R])}${f.taunt ? `<div class="taunt hidden" id="taunt"><span>도전장</span><b>${esc(nameOf(f.taunt.by))}</b><p>“${esc(f.taunt.text)}”</p></div>` : ''}</div>
      <div id="result"></div>
      <div class="rounds" id="rounds" aria-hidden="true"></div>
      <div class="caption" id="caption" aria-live="polite"></div>
      <div class="feed hidden" id="feed"></div>
      <div class="row" id="ctrl"><button class="btn" id="spd">${speed}배속</button><button class="btn" id="log" aria-expanded="false">전체 문구</button><button class="btn primary grow" id="skip">결과 보기</button></div>
    </div></div>`;
  const arena = state.arena = new Arena(document.getElementById('ring'), L, R);
  arena.speed = speed;
  let prevHp = null;

  const leave = () => (history.length > 1 ? history.back() : go('#/'));
  document.getElementById('back').onclick = leave;
  const $snd = document.getElementById('snd');
  const sndLabel = () => { const on = SFX.enabled; $snd.classList.toggle('on', !!on); $snd.innerHTML = on ? '♪ ON' : '♪ OFF'; };
  sndLabel();
  $snd.onclick = () => { SFX.toggle(); sndLabel(); vibrate(15); };
  document.getElementById('spd').onclick = (e) => { speed = speed === 1 ? 3 : speed === 3 ? 8 : 1; localStorage.setItem('tbg_speed', speed); e.target.textContent = `${speed}배속`; if (arena) arena.speed = speed; };
  document.getElementById('skip').onclick = () => { clearTimeout(state.playTimer); document.getElementById('entrance')?.remove(); document.getElementById('taunt')?.remove(); while (i < f.events.length) show(f.events[i++], true); if (arena) arena.silent = true; arena?.snap(f.events[f.events.length - 1], f.result); end(); document.getElementById('result').scrollIntoView({ block: 'nearest' }); };

  const $feed = document.getElementById('feed'), $cap = document.getElementById('caption'), $rounds = document.getElementById('rounds');
  document.getElementById('log').onclick = (ev) => { const open = $feed.classList.toggle('hidden') === false; $cap.classList.toggle('hidden', open); ev.target.textContent = open ? '접기' : '전체 문구'; ev.target.setAttribute('aria-expanded', open); };
  // 라운드 진행 막대 + 다운된 때 표시
  const maxR = Math.max(3, ...f.events.map((e) => e.r)), len = f.roundSec || 300;
  $rounds.innerHTML = Array.from({ length: maxR }, () => '<s><i></i></s>').join('');
  function show(e, silent) {
    if (!silent) arena?.play(e, prevHp, f.result);
    prevHp = e.hp;
    for (const p of [L, R]) {
      const el = document.getElementById(`hp-${p.id}`);
      const v = Math.max(0, e.hp[p.id]) / f.maxHp * 100;
      el.style.width = v + '%';
      el.parentElement.classList.toggle('low', v <= 30);
    }
    document.getElementById('rnd').textContent = `${e.r}R`;
    document.getElementById('clk').textContent = clock(Math.max(0, (f.roundSec || 300) - e.t));
    const posEl = document.getElementById('pos');
    posEl.textContent = POS_LABEL[e.pos] || '';
    posEl.style.display = POS_LABEL[e.pos] ? '' : 'none';
    posEl.className = 'badge ' + (e.pos === 'ground' ? 'solid' : e.pos === 'clinch' ? 'red' : '');
    const side = e.by ? (e.by === L.id ? 'l' : 'r') : 'c';
    $feed.insertAdjacentHTML('afterbegin', `<div class="ev ${e.type} ${side}"><span class="t">${e.type === 'round' ? '' : `${e.r}R ${clock(Math.max(0, (f.roundSec || 300) - e.t))}`}</span>${esc(e.text)}</div>`);
    $cap.textContent = e.text;
    $cap.className = `caption ${['big', 'down', 'finish', 'sub'].includes(e.type) || e.act?.finisher ? 'key' : ''} ${$feed.classList.contains('hidden') ? '' : 'hidden'}`;
    $rounds.querySelectorAll('i').forEach((el, k) => { el.style.width = `${k + 1 < e.r ? 100 : k + 1 === e.r ? Math.min(100, (e.t / len) * 100) : 0}%`; });
    if (e.type === 'down') $rounds.insertAdjacentHTML('beforeend', `<b class="${side}" style="left:${((e.r - 1 + Math.min(1, e.t / len)) / maxR) * 100}%"></b>`);
    if (!silent && ['big', 'down', 'finish', 'sub'].includes(e.type)) {
      vibrate(e.type === 'finish' ? [120, 60, 200] : 50);
      $app.querySelector('.fighters').classList.remove('flash'); void $app.offsetWidth; $app.querySelector('.fighters').classList.add('flash');
    }
  }
  function end() {
    document.getElementById('ctrl').remove(); $cap.remove(); $feed.classList.remove('hidden');
    const r = f.result;
    const isPlayer = myId === f.a || myId === f.b;
    const win = r.winnerId === myId;
    const wname = r.winnerId ? (r.winnerId === f.a ? f.aName : f.bName) : null;
    const text = !r.winnerId ? '무승부' : isPlayer ? `${/KO/.test(r.method) ? `${esc(r.method)} ` : ''}${win ? '승' : '패'}` : `${esc(wname)} 승`;
    const d = isPlayer ? f.delta?.[myId] : null;
    const coin = isPlayer ? f.coins?.[myId] : null; // 이 경기에서 받은 코인 (상점)
    const next = isPlayer ? state.me?.unseenFights?.find((x) => x.id !== f.id) : null;
    const oppId = f.a === myId ? f.b : f.a;
    const cards = r.cards ? r.cards.map((c) => (f.a === L.id ? c : [c[1], c[0]]).join('-')).join(', ') : ''; // 채점: 왼쪽 선수 점수가 앞
    document.getElementById('result').innerHTML = `
      <div class="card result">
        <div class="big ${isPlayer && !win && r.winnerId ? 'lose' : 'win'}">${text}</div>
        <div style="margin-top:6px;font-weight:800">${esc(r.method)}${r.skill ? ` · ${esc(r.skill)}` : ''}${r.detail ? ` (${esc(r.detail)})` : ''}</div>
        <div class="muted small">${r.round}R ${clock(r.time)}${cards ? ` · 채점 ${cards}` : ''}</div>
        ${d != null ? `<div class="${d >= 0 ? 'delta-up' : 'delta-down'}" style="margin-top:8px;font-weight:800">랭킹 점수 ${d >= 0 ? '+' : ''}${d}${coin ? ` · 코인 +${coin}` : ''}</div>` : ''}
        ${isPlayer ? '<button class="btn block" style="margin-top:14px" id="story">결과 이미지 저장</button>' : ''}
        ${isPlayer ? `<button class="btn block" style="margin-top:8px" id="again">${esc(nameOf(oppId))}에게 다시 도전</button>` : ''}
        ${next ? `<button class="btn primary block" style="margin-top:8px" id="next">다음 경기 보기 · ${esc(next.name)}</button>` : ''}
        <button class="btn ${next ? '' : 'primary'} block" style="margin-top:${isPlayer ? 8 : 14}px" id="back2">돌아가기</button>
      </div>`;
    document.getElementById('back2').onclick = leave;
    if (isPlayer) document.getElementById('again').onclick = () => go(`#/fighter/${oppId}`); // 분석 화면에서 콜아웃
    if (next) document.getElementById('next').onclick = () => location.replace(`#/fight/${next.id}`); // 돌아가기가 앞 경기로 가지 않게 기록을 바꿔 끼움
    if (isPlayer) document.getElementById('story').onclick = (e) => {
      e.target.disabled = true;
      shareStory({
        arena, L, R, result: r, clock: `${r.round}R ${clock(r.time)}`, cards, delta: d,
        date: new Date(f.createdAt || Date.now()).toLocaleDateString('ko-KR'),
      }).catch((err) => toast(err.message, true)).finally(() => { e.target.disabled = false; });
    };
  }
  function step() {
    if (state.tab !== 'fight') return;
    if (i >= f.events.length) return end();
    const e = f.events[i++];
    show(e);
    const base = ({ finish: 1800, big: 1400, down: 1600, sub: 1500, round: 1300 }[e.type] || 900) + (e.act?.finisher ? 1600 : 0); // 필살기는 연타·마무리 연출 시간만큼 더
    // 긴 콤보는 정해진 간격보다 연출이 길어서, 끝나기 전에 다음 공방이 겹치지 않도록 남은 연출만큼 더 기다린다
    state.playTimer = setTimeout(step, Math.max(base / speed, (arena?.busyLeft?.() || 0) + 120 / speed));
  }
  // 입장: 양 선수가 입은 모습을 정면 전신으로 잠깐 보여 준 뒤 → 도전장(있으면) → 경기 시작
  const begin = () => {
    const t = document.getElementById('taunt');
    if (!t) return step();
    // 도전장 한마디: 링 위에 잠깐 띄운 뒤 경기 시작 (피드엔 남기지 않음 — 해설 톤과 섞임)
    t.classList.remove('hidden');
    state.playTimer = setTimeout(() => { t.remove(); step(); }, 2800);
  };
  state.playTimer = setTimeout(() => { document.getElementById('entrance')?.remove(); begin(); }, 2400);
}

// 입장 장면: 두 선수를 정면 전신으로 (옷 · 글러브 · 복싱화가 보이는 자리 — 상점 장비가 남에게 보이는 곳)
const entrance = (ps) => `<div class="entrance" id="entrance">${ps.map((p, k) => `
  <div class="ent ${k ? 'r' : 'l'}"><img src="${figureURL(p, 2)}" alt="" /><b class="ellipsis">${esc(p.name)}</b></div>`).join('<span class="ent-vs px">VS</span>')}</div>`;
