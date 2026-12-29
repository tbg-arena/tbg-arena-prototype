// 회원 첫 진도 설정 (#/setup): 처음 로그인하면 3단계로 내 선수를 맞춘다 (한 번만, 이후엔 코치만 바꿈)
//   1. 진도: 몇 주차까지 배웠나   2. 배운 기술: 그중 안 배운 주차 빼기   3. 능력치: 고른 주차만큼 올라간 값에서 조절
// 고른 주차의 기술이 내 기술로 들어가고, 다음 수업은 그다음 주차부터 이어진다
import { state } from '../../core/state.js';
import { $app, esc, toast } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { go, addPage, loadFail } from '../../core/router.js';
import { STAT_LABEL } from '../fighter/components.js';
import { figureURL } from '../../arena/figure.js';

addPage('setup', renderSetup, { needsId: false });

const STEPS = ['진도', '배운 기술', '능력치'];
const RANGE = 20; // 능력치를 움직일 수 있는 폭: 주차로 오른 값 ±20 (서버 lessons/routes.js 의 SETUP_STAT_RANGE 와 같게)

async function renderSetup() {
  state.tab = 'setup';
  const seq = state.seq;
  let weeks, me;
  try { [weeks, me] = await Promise.all([api('GET', '/api/curriculum'), api('GET', '/api/me')]); } catch (e) { return loadFail(e.message); }
  if (seq !== state.seq) return;
  if (!me.member.needsSetup) return go('#/home'); // 이미 설정함 (주소로 직접 들어온 경우)

  const base = me.member.statsRaw;
  const s = { step: 0, upto: 0, off: new Set(), stats: null, statsFor: null };
  const picked = () => weeks.slice(0, s.upto).map((w) => w.week).filter((w) => !s.off.has(w));
  // 고른 주차만큼 오른 능력치 (서버 addStats 와 같은 상한 99)
  const preview = () => Object.fromEntries(Object.entries(base).map(([k, v]) =>
    [k, Math.round(Math.min(Math.max(99, v), v + picked().reduce((t, w) => t + (weeks[w - 1]?.stats?.[k] || 0), 0)))]));

  const views = [
    // 1. 진도
    () => {
      const w = weeks[s.upto - 1];
      return `
        <div class="su-q">몇 주차까지 배웠어요?</div>
        <div class="card su-week">
          <button class="btn" data-d="-1" aria-label="한 주 줄이기" ${s.upto ? '' : 'disabled'}>−</button>
          <div class="grow center">${s.upto ? `<div class="su-num px">${s.upto}주</div><div class="ellipsis">${esc(w.title)}</div>` : '<div class="su-num px">0</div><div>아직 안 배웠어요</div>'}</div>
          <button class="btn" data-d="1" aria-label="한 주 늘리기" ${s.upto < weeks.length ? '' : 'disabled'}>＋</button>
        </div>
        <input type="range" id="su-upto" min="0" max="${weeks.length}" value="${s.upto}" aria-label="배운 마지막 주차" />
        <div class="muted small center">전체 ${weeks.length}주 과정 · 모르겠으면 코치에게 물어보세요</div>`;
    },
    // 2. 배운 기술 (주차 칩: 누르면 빼기 / 다시 넣기)
    () => s.upto ? `
        <div class="su-q">이 중 안 배운 게 있으면 눌러서 빼 주세요</div>
        <div class="lchips">${weeks.slice(0, s.upto).map((w) => `
          <button class="lchip ${s.off.has(w.week) ? 'off' : ''}" data-w="${w.week}" aria-pressed="${!s.off.has(w.week)}">${w.week}주 · ${esc(w.skill ? [w.skill, ...w.also].join(' · ') : w.title)}</button>`).join('')}</div>
        <div class="muted small center" style="margin-top:16px">${picked().length}개 주차를 넣어요 · 오래전에 배운 기술일수록 숙련이 조금 더 높게 들어가요</div>`
      : '<div class="su-q">처음이시군요!</div><div class="card empty">1주차 수업부터 하나씩 기술이 생겨요.<br/>다음으로 넘어가 능력치만 확인해 주세요.</div>',
    // 3. 능력치
    () => `
        <div class="su-q">내 능력치를 맞춰 주세요</div>
        <div class="su-me"><div class="fig-box"><img src="${figureURL(me.member)}" alt="" /></div>
          <div class="muted small">배운 주차만큼 올라가 있어요. 실제 실력에 맞게 ±${RANGE}까지 조절하세요.<br/>나중엔 코치만 바꿀 수 있어요.</div></div>
        <div class="card stat-grid">${Object.entries(STAT_LABEL).map(([k, [ic, lb]]) => `
          <label class="statrow"><span class="sl"><i>${ic}</i>${lb}</span><input type="range" min="${Math.max(0, s.base[k] - RANGE)}" max="${Math.min(100, s.base[k] + RANGE)}" value="${s.stats[k]}" data-stat="${k}" aria-label="${lb}" /><b>${s.stats[k]}</b></label>`).join('')}</div>`,
  ];

  function draw() {
    // 능력치는 3단계에 들어올 때만 계산, 고른 주차가 그대로면 손으로 맞춘 값을 유지
    // s.base = 주차로 오른 값 (막대 범위 기준), s.stats = 회원이 맞춘 값
    if (s.step === 2 && s.statsFor !== picked().join()) { s.base = preview(); s.stats = { ...s.base }; s.statsFor = picked().join(); }
    const last = s.step === STEPS.length - 1;
    $app.innerHTML = `
      <div class="topbar"><span style="width:60px">${s.step ? '<button class="link" id="su-back">← 이전</button>' : ''}</span>
        <div class="muted small">${s.step + 1} / ${STEPS.length} · ${STEPS[s.step]}</div><span style="width:60px"></span></div>
      <div class="su-bar" aria-hidden="true">${STEPS.map((_, i) => `<i class="${i <= s.step ? 'on' : ''}"></i>`).join('')}</div>
      <div class="page no-tabs su-page">${views[s.step]()}</div>
      <div class="backbar"><button class="btn primary block" id="su-next">${last ? '시작하기' : '다음 →'}</button></div>`;
    bind();
    window.scrollTo(0, 0);
  }

  function bind() {
    const $ = (q) => document.querySelector(q);
    const setUpto = (v) => { s.upto = Math.max(0, Math.min(weeks.length, v)); s.off.clear(); draw(); };
    document.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => setUpto(s.upto + +b.dataset.d)));
    const r = $('#su-upto');
    if (r) {
      // 끄는 중엔 숫자 · 주차 이름만 바꾸고(다시 그리면 막대를 놓침), 놓으면 반영
      r.oninput = () => {
        const v = +r.value;
        $('.su-num').textContent = v ? `${v}주` : '0';
        $('.su-num').nextElementSibling.textContent = v ? weeks[v - 1].title : '아직 안 배웠어요';
      };
      r.onchange = () => setUpto(+r.value);
    }
    document.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => {
      const w = +b.dataset.w;
      s.off.has(w) ? s.off.delete(w) : s.off.add(w);
      draw();
    }));
    document.querySelectorAll('[data-stat]').forEach((el) => (el.oninput = () => {
      s.stats[el.dataset.stat] = +el.value;
      el.nextElementSibling.textContent = el.value;
    }));
    if ($('#su-back')) $('#su-back').onclick = () => { s.step--; draw(); };
    $('#su-next').onclick = () => {
      if (s.step < STEPS.length - 1) { s.step++; return draw(); }
      act(async () => {
        const r2 = await api('POST', '/api/me/setup', { weeks: picked(), stats: s.stats });
        toast(r2.given ? `${r2.given}개 주차를 넣었어요. 준비 끝!` : '1주차부터 시작해요!');
        go('#/home');
      });
    };
  }

  draw();
}
