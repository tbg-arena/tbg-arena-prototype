// 회원 '출석' 화면 (#/attend, 홈의 출석 카드 · 기록 탭 훈련 카드로 들어옴)
// 체육관 안에서 '출석하기' → 이 기기 위치를 확인해 체육관 반경 안이면 출석 + 출석 기록 달력 (출석한 날을 누르면 그날 기록)
import { state } from '../../core/state.js';
import { $app, svg, toast, vibrate, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { go, addPage } from '../../core/router.js';
import { attendCalendar, bindAttendCalendar, weekCount } from './calendar.js';
import { locate } from './geo.js';
import { openDaySheet } from '../conditioning/day-sheet.js';

addPage('attend', renderAttend, { needsId: false });

const PIN = svg('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>');

const CHECK = svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>');

// 출석 보상 창: 받은 코인 + 운동 체크로 이어 주기 (r = POST /api/me/attend 응답)
function openReward(r) {
  openModal(`<div class="att-reward">
      <div class="att-stamp">${CHECK}</div>
      <h3>오늘 출석 완료!</h3>
      <div class="att-coin px">COIN +${r.coins}</div>
      <div class="muted small">누적 ${r.attendCount}회째 출석</div>
      <div class="small">운동이 끝나면 홈에서 한 만큼 기록하세요.<br/>코치가 확인하면 그만큼 능력치가 올라요.</div>
    </div><div class="row"><button class="btn grow" id="tn">지금 기록</button><button class="btn primary grow" id="x">확인</button></div>`, (el) => {
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('#tn').onclick = () => go('#/workout');
  });
}

async function renderAttend() {
  state.tab = 'attend';
  const seq = state.seq;
  let a;
  try { a = await api('GET', '/api/me/attendance'); } catch (e) { toast(e.message, true); return go('#/home'); }
  if (seq !== state.seq) return; // 그 사이 다른 화면으로 이동함
  $app.innerHTML = `
    <div class="topbar"><span style="width:60px"></span><div class="muted small">출석</div><span style="width:60px"></span></div>
    <div class="page no-tabs">
      ${checkCard(a)}
      <div class="section-title">출석 기록</div>
      <div class="card att-cal">${attendCalendar(a.days, a.today, undefined, true)}</div>
    </div>
    <div class="backbar"><button class="btn block" id="back">← 돌아가기</button></div>`;
  document.getElementById('back').onclick = () => (history.length > 1 ? history.back() : go('#/home'));
  bindAttendCalendar($app, a.days, a.today, { onPick: openDaySheet }); // 출석한 날을 누르면 그날 한 것 (기록 탭 달력과 같은 창)
  bindCheckIn(renderAttend);
  window.scrollTo(0, 0);
}

// 로그인 직후 홈 위에 뜨는 출석 창 (fighter/home.js). 출석하면 닫고 onDone (홈 새로 그리기)
export async function openAttendModal(onDone) {
  const a = await api('GET', '/api/me/attendance');
  if (a.attended) return;
  openModal(`${checkCard(a)}<button class="btn block" id="attClose" style="margin-top:10px">나중에 할게요</button>`, (el) => {
    el.querySelector('#attClose').onclick = closeModal;
    bindCheckIn(() => { closeModal(); onDone?.(); });
  });
}

function checkCard(a) {
  const sub = `누적 <b>${a.attendCount}</b>회 · 이번 주 <b>${weekCount(a.days, a.today)}</b>회`;
  if (a.attended) return `
    <div class="card att-now done">
      <div class="att-stamp">${CHECK}</div>
      <div><b class="att-title">오늘 출석 완료</b><div class="muted small">${sub}</div></div>
    </div>`;
  return `
    <div class="card att-now">
      <div><b class="att-title">체육관에 도착했나요?</b>
        <div class="muted small">${a.radius ? '체육관 안에서 누르면 위치를 확인해 출석돼요' : '아직 체육관 위치가 등록되지 않았어요. 코치에게 알려 주세요.'}</div></div>
      <button class="btn primary block att-btn" id="checkIn" ${a.radius ? '' : 'disabled'}>${PIN}<span>출석하기</span></button>
      <div class="att-msg" id="attMsg" role="alert"></div>
      <div class="muted small">${sub} · 운동을 기록하고 코치가 확인하면 능력치가 올라요</div>
    </div>`;
}

// onDone: 출석 성공 후 할 일 (출석 화면 다시 그리기 · 창 닫기)
function bindCheckIn(onDone) {
  const btn = document.getElementById('checkIn');
  if (!btn) return;
  const msg = document.getElementById('attMsg');
  btn.onclick = () => act(async () => {
    const label = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = `${PIN}<span>위치 확인 중…</span>`; msg.textContent = '';
    try {
      const pos = await locate();
      const r = await api('POST', '/api/me/attend', pos);
      await onDone();
      vibrate(40); openReward(r);
    } catch (e) {
      msg.textContent = e.message; // 체육관에서 멀어요 · 위치 권한 등은 토스트 대신 화면에 남겨 둠
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.innerHTML = label; }
    }
  });
}
