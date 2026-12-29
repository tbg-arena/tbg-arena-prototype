// 회원 '오늘 운동 기록' 화면 (#/workout, 홈의 큰 버튼 · 출석 보상 창에서 들어옴)
import { state } from '../../core/state.js';
import { $app, ask, toast, vibrate } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { go, addPage } from '../../core/router.js';
import { mountEditor } from './editor.js';

addPage('workout', renderWorkout, { needsId: false });

async function renderWorkout() {
  state.tab = 'workout';
  const seq = state.seq;
  let w;
  try { w = await api('GET', '/api/me/workout'); } catch (e) { toast(e.message, true); return go('#/home'); }
  if (seq !== state.seq) return; // 그 사이 다른 화면으로 이동함
  if (!w.attended || w.done) { toast(w.done ? '코치가 확인한 기록이에요.' : '오늘 출석한 뒤에 기록할 수 있어요.', true); return go('#/home'); }
  $app.innerHTML = `
    <div class="topbar"><span style="width:60px"></span><div class="muted small">오늘 운동 기록</div><span style="width:60px"></span></div>
    <div class="page no-tabs">
      <div class="muted small">실제로 한 만큼만 적어 주세요. 코치가 확인하면 능력치가 올라요.<br/>능력치 하나는 하루 +1까지 오르니 골고루 하면 더 좋아요.</div>
      <div id="ed"></div>
    </div>
    <div class="backbar"><div class="row"><button class="btn" id="back">← 나가기</button><button class="btn primary grow" id="save" style="justify-content:center">저장</button></div></div>`;
  const box = document.getElementById('ed'), value = mountEditor(box, w);
  // 적기 시작하면 방문 기록을 한 칸 쌓아서, 휴대폰 뒤로 가기도 화면을 떠나기 전에 물어보게 한다
  let dirty = false, asking = false;
  const guard = () => history.pushState({ workout: true }, '');
  const leave = () => { dirty = false; window.removeEventListener('popstate', onPop); if (history.state?.workout) location.replace('#/home'); else go('#/home'); };
  const tryLeave = async () => {
    if (asking) return false;
    asking = true;
    const ok = !dirty || await ask('저장하지 않고 나갈까요?\n적은 내용이 사라져요.', { ok: '나가기' });
    asking = false;
    if (ok) leave();
    return ok;
  };
  function onPop() {
    if (!box.isConnected || location.hash !== '#/workout') return window.removeEventListener('popstate', onPop);
    guard(); tryLeave();
  }
  box.addEventListener('input', () => { if (dirty) return; dirty = true; guard(); window.addEventListener('popstate', onPop); });
  document.getElementById('back').onclick = tryLeave;
  document.getElementById('save').onclick = () => act(async () => {
    await api('POST', '/api/me/workout', value());
    vibrate(40); toast('기록했어요! 코치가 확인하면 능력치가 올라요.'); leave();
  });
  window.scrollTo(0, 0);
}
