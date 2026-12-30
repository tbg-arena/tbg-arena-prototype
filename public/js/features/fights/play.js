// 직접 조작 경기 화면 (#/play/<콜아웃 id>): 도전을 수락한 회원이 싸운다. 상대는 능력치 · 기술 · 전략대로 엔진이 움직인다
// 규칙은 arena/bout.mjs (서버와 같은 파일). 여기서는 버튼을 누른 때만 적어 두었다가 끝나면 보내고, 결과는 서버가 다시 돌려 정한다
// 화면을 떠나면 그때까지의 기록을 보내고 나머지는 엔진이 이어서 싸운다
import { state } from '../../core/state.js';
import { $app, ask, avatar, esc, toast, vibrate } from '../../core/ui.js';
import { api } from '../../core/api.js';
import { addPage, go } from '../../core/router.js';
import { Arena } from '../../arena/arena.js';
import { SFX } from '../../arena/sfx.js';
import { boutMarkup, boutView, PUNCH_LABEL } from '../../arena/bout-view.js';
import { clock } from './components.js';

addPage('play', renderPlay);

async function renderPlay(id) {
  state.tab = 'play';
  const seq = state.seq;
  let c, foe;
  try {
    c = (await api('GET', '/api/callouts')).find((x) => x.id === id && x.status === 'playing');
    if (!c) { toast('이미 끝난 경기예요.', true); return go('#/callout'); }
    [foe, state.me] = await Promise.all([api('GET', `/api/members/${c.challengerId}`), api('GET', '/api/me')]);
  } catch (e) { toast(e.message, true); return go('#/callout'); }
  if (seq !== state.seq) return;
  document.body.classList.add('fight-mode');
  const me = state.me.member, them = foe.member || foe;
  const face = (p) => ({ name: esc(p.name), face: avatar(p) });
  $app.innerHTML = boutMarkup(face(me), face(them), '<div class="pf-bottom"><button class="link" id="pfLeave">나가기</button><button class="sound-btn" id="pfSnd"></button></div>');
  const $ = (q) => document.querySelector(q), over = $('#pfOver'), root = $('.pf');
  const arena = state.arena = new Arena($('#pfRing'), { ...me, id: 'me', name: '' }, { ...them, id: 'foe', name: '' }); // 이름은 위 코너에 있어서 링에는 안 씀 (예비 동작 신호를 가리지 않게)
  const snd = () => { $('#pfSnd').textContent = SFX.enabled ? '♪ ON' : '♪ OFF'; $('#pfSnd').classList.toggle('on', !!SFX.enabled); };
  snd(); $('#pfSnd').onclick = () => { SFX.toggle(); snd(); };
  const quit = () => go('#/callout');
  $('#pfLeave').onclick = quit;

  const canDo = new Set(state.me.skills.map((s) => s.category));
  over.innerHTML = `<div class="pf-card"><h2>${esc(them.name)}님과<br/>한 판</h2>
    <ul><li><b>톡</b> 왼쪽은 잽, 오른쪽은 스트레이트 · 원투</li><li><b>꾹</b> 누르고 있으면 바디</li><li><b>밀기</b> 옆으로 훅, 위로 어퍼컷</li><li><b>피하기</b> 머리 위에 느낌표가 뜨면 누르고 받아치면 피해 두 배</li><li><b>가드</b> 누르고 있는 동안 막아요. 쓰러지면 <b>연타</b>해서 일어나요</li></ul>
    <button class="btn primary block" id="pfGo">시작</button></div>`;

  $('#pfGo').onclick = async () => {
    $('#pfGo').disabled = true;
    let r;
    try { r = await api('POST', `/api/callouts/${id}/bout/start`); } catch (e) { toast(e.message, true); return quit(); }
    if (seq !== state.seq) return;
    if (r.done) { toast('앞서 나갔던 경기는 자동으로 치러졌어요.'); return go(`#/fight/${r.fightId}`); }
    over.innerHTML = ''; fight(r.setup);
  };

  function fight(setup) {
    const meId = setup.human, foeId = setup.a.id === meId ? setup.b.id : setup.a.id;
    let sent = false;
    const view = boutView(root, arena, setup, { canDo, onBreak: breakTime, onGone: () => abandon(), onFinish: () => finish() }), { s, inputs, me: M, foe: O } = view;

    // ── 보내기: 끝났을 때 한 번, 또는 화면을 떠날 때 (leftAt 부터 엔진이 이어서)
    const send = (leftAt) => { sent = true; return { inputs, ...(leftAt === undefined ? {} : { leftAt }) }; };
    const abandon = () => { // 응답을 기다릴 수 없을 때도 가도록 keepalive
      cleanup();
      if (sent) return;
      fetch(`/api/callouts/${id}/bout`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.token}` }, body: JSON.stringify(send(s.tick)) }).catch(() => {});
    };
    const onHide = () => { if (document.hidden) pause(); };
    window.addEventListener('pagehide', abandon); document.addEventListener('visibilitychange', onHide);
    const cleanup = () => { view.stop(); window.removeEventListener('pagehide', abandon); document.removeEventListener('visibilitychange', onHide); };
    $('#pfLeave').textContent = '코너에 맡기기';
    $('#pfLeave').onclick = async () => {
      const was = view.paused; view.pause();
      if (await ask('여기서 그만둘까요?\n남은 경기는 엔진이 내 실력대로 이어서 싸워요.', { ok: '맡기기' })) return finish(s.tick);
      if (!was) view.resume();
    };
    function pause() {
      if (view.paused || sent) return;
      view.pause();
      over.innerHTML = '<div class="pf-card"><h2>잠시 멈춤</h2><button class="btn primary block" id="pfGo">계속하기</button></div>';
      $('#pfGo').onclick = () => { over.innerHTML = ''; view.resume(); };
    }

    // 라운드 사이: 코너에서 펀치 기록
    function breakTime(e, go2) {
      const row = (label, a, b) => `<div><b class="px">${a}</b><span>${label}</span><b class="px">${b}</b></div>`;
      over.innerHTML = `<div class="pf-card"><h2>${e.r}라운드 끝</h2><div class="pf-cmp">${row('맞힌 펀치', M.hit, O.hit)}${row('던진 펀치', M.thrown, O.thrown)}${row('남은 체력', Math.round(M.hp), Math.round(O.hp))}</div><button class="btn primary block" id="pfGo">${e.r + 1}라운드</button></div>`;
      const next = () => { clearTimeout(t); if (over.querySelector('.pf-cmp')) go2(); }, t = setTimeout(next, 8000);
      $('#pfGo').onclick = next;
    }

    async function finish(leftAt) {
      if (sent) return;
      cleanup(); $('#pfPad').inert = true; $('#pfLeave').classList.add('hidden');
      const payload = send(leftAt); let r = null;
      while (!r) { // 연결이 끊겨도 기록이 사라지지 않게 다시 보낼 수 있게
        try { r = await api('POST', `/api/callouts/${id}/bout`, payload); } catch (e) {
          if (e.data) { toast(e.message, true); return quit(); }
          if (seq !== state.seq) return;
          await new Promise((ok) => { over.innerHTML = '<div class="pf-card"><h2>연결이 끊겼어요</h2><p>경기 기록은 남아 있어요.</p><button class="btn primary block" id="pfGo">다시 보내기</button></div>'; $('#pfGo').onclick = ok; });
        }
      }
      if (seq !== state.seq) return;
      if (leftAt === undefined) await new Promise((ok) => setTimeout(ok, r.result.method === '판정' ? 1600 : 2600)); // KO 연출을 보고 나서
      if (seq !== state.seq) return;
      const win = r.result.winnerId === meId, P = r.punches[meId], Q = r.punches[foeId], pct = (p) => (p.thrown ? Math.round(p.hit / p.thrown * 100) : 0);
      const row = (label, a, b) => `<div><b class="px ${a > b ? 'top' : ''}">${a}</b><span>${label}</span><b class="px ${b > a ? 'top' : ''}">${b}</b></div>`;
      over.innerHTML = ''; $('#pfPad').remove(); $('#pfTip').remove(); $('#pfGuide').remove(); $('.pf-bottom').remove();
      root.insertAdjacentHTML('beforeend', `<div class="pf-end"><h1 class="${win ? 'win' : ''}">${r.result.method === '판정' ? '판정' : r.result.method} ${win ? '승' : '패'}</h1>
        <div class="muted">${r.result.round}R ${clock(r.result.time)}${r.result.skill ? ` · ${esc(r.result.skill)}` : r.result.detail ? ` · ${esc(r.result.detail)}` : ''}</div>
        <div class="pf-cmp">${row('맞힌 펀치', P.hit, Q.hit)}${row('정확도 %', pct(P), pct(Q))}${Object.entries(PUNCH_LABEL).map(([k, l]) => row(l, P.by[k][0], Q.by[k][0])).join('')}${row('다운시킴', Q.downs, P.downs)}</div>
        <div class="pf-gain">랭킹 점수 <b class="px ${r.delta < 0 ? 'minus' : ''}">${r.delta >= 0 ? '+' : ''}${r.delta}</b>${r.coins ? `<i class="coin-ic"></i><b class="px">+${r.coins}</b>` : ''}</div>
        <div class="row"><button class="btn" id="pfHome">홈</button><button class="btn primary grow" id="pfReplay">중계로 다시 보기</button></div></div>`);
      arena.resize(); // 결과가 뜨면 링이 원래 크기로 줄어듦
      $('#pfHome').onclick = () => go('#/home'); $('#pfReplay').onclick = () => go(`#/fight/${r.fightId}`);
    }
  }
}
