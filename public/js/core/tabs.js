// 탭 화면 틀 (회원 / 코치): 상단바 + 탭바, 데이터 불러오기, 4초마다 새로고침
// 각 기능이 자기 탭을 등록한다. 탭을 추가해도 이 파일은 고칠 필요 없다.
//
//   memberTab({
//     id: 'shop', order: 50, label: '상점', icon: svg('<path d="..."/>'),
//     load: async () => ({ items: await api('GET', '/api/shop') }), // 이 탭에 필요한 데이터 (선택)
//     view: (data) => html,   // data = 회원: { me, ...load 결과 } / 코치: { signups, feedback, ...load 결과 }
//     bind: (data) => {},     // 그린 뒤 버튼 연결 (선택)
//     dot: (data) => 3,       // 탭 아이콘 위 빨간 숫자 (선택)
//     poll: false,            // 4초 자동 새로고침 끄기 (선택, 입력 폼이 많은 탭)
//   });
//
// order 가 가장 작은 탭이 첫 화면이다.
import { state } from './state.js';
import { $app, esc, toast, vibrate, modalOpen, poll } from './ui.js';
import { api } from './api.js';
import { go, bindGo, logout, setRoleHome, loadFail } from './router.js';

const TABS = { member: [], coach: [] };
const tabsOf = (role) => TABS[role].slice().sort((a, b) => a.order - b.order);
export const memberTab = (def) => { TABS.member.push(def); };
export const coachTab = (def) => { TABS.coach.push(def); };
// 위쪽 오른쪽 아이콘 버튼 (예: 공지 종 — features/notices). addTopButton({ order, html: (role, data) => '<button data-go="#/...">…</button>' })
// data = 그 탭이 불러온 데이터 (회원: { me, … } / 코치: { signups, … }). data-go 를 달면 누를 때 그 화면으로
const TOP = [];
export const addTopButton = (def) => { TOP.push(def); };
const topButtons = (role, data) => TOP.slice().sort((a, b) => (a.order || 0) - (b.order || 0)).map((t) => t.html(role, data) || '').join('');

function shell(tabs, active, inner, opts = {}) {
  return `
    <div class="topbar">
      <div class="logo"><img src="/logo.png" alt="TBG" /><span class="arena-tag">${opts.coach ? 'COACH' : 'ARENA'}</span></div>
      <div class="top-right">
        ${opts.top || ''}
        ${opts.coins != null ? `<button class="coin" data-go="#/shop" aria-label="코인 ${opts.coins} · 상점 열기">COIN <b>${opts.coins}</b></button>` : ''}
        <button class="link" id="logout">로그아웃</button>
      </div>
    </div>
    <div class="page">${inner}</div>
    <nav class="tabbar"><div class="inner">
      ${tabs.map((t) => `<button data-tab="${t.id}" class="${t.id === active ? 'on' : ''}" ${t.id === active ? 'aria-current="page"' : ''}>${t.icon || ''}${t.label}${t.dot ? `<span class="dot">${t.dot}</span>` : ''}</button>`).join('')}
    </div></nav>`;
}
function bindShell() {
  document.getElementById('logout').onclick = () => logout();
  document.querySelectorAll('.tabbar button').forEach((b) => (b.onclick = () => go(`#/${b.dataset.tab}`)));
}
const tabButtons = (role, data) => tabsOf(role).map((t) => ({ id: t.id, icon: t.icon, label: t.label, dot: t.dot?.(data) }));

// ───────── 회원 ─────────
export async function renderMember(tab) {
  tab = tab || tabsOf('member')[0]?.id;
  state.tab = tab;
  const def = TABS.member.find((t) => t.id === tab);
  const load = async () => {
    const [me, extra] = await Promise.all([api('GET', '/api/me'), def?.load ? def.load() : null]);
    return { me, ...extra };
  };
  let data;
  try { data = await load(); } catch (e) { return state.tab === tab ? loadFail(e.message) : undefined; }
  if (state.tab !== tab) return;
  if (data.me.member.needsSetup) return go('#/setup'); // 처음 로그인: 배운 주차부터 고르기 (features/lessons/setup.js)
  draw(data);

  let lastSig = JSON.stringify(data);
  poll(async () => {
    if (modalOpen() || state.tab !== tab || document.activeElement?.type === 'search') return; // 검색 중엔 입력이 끊기지 않게
    try {
      const d = await load();
      if (state.tab !== tab) return;
      if (d.me.unseenFights.length > data.me.unseenFights.length) { vibrate([80, 60, 80]); toast(`${d.me.unseenFights[0].name}님과의 경기가 치러졌어요!`); }
      const s = JSON.stringify(d);
      if (s !== lastSig) { lastSig = s; data = d; draw(d); }
    } catch {}
  }, 4000);

  function draw(d) {
    const { me } = d;
    state.me = me;
    // 아직 안 본 경기가 있으면 홈 탭 위에만 중계 보기 배너 (다른 탭은 커리어 탭 숫자 점으로)
    // 하나 보면 다음 경기가 같은 모양으로 떠서 '안 사라진다'고 보이므로, 여러 개면 몇 경기 남았는지 같이 보여 준다
    const unseen = me.unseenFights, more = unseen.length > 1 ? `<div class="small" style="opacity:.7;font-weight:700">안 본 경기 ${unseen.length}개 · 하나씩 차례로 열려요</div>` : '';
    let inner = tab === 'home' && unseen.length
      ? `<div class="banner" data-go="#/fight/${unseen[0].id}"><div class="grow" style="min-width:0">${esc(unseen[0].name)}님과 경기 성사! 중계 보기${more}</div><span>→</span></div>` : '';
    if (def) inner += def.view(d);
    $app.innerHTML = shell(tabButtons('member', d), tab, inner, { coins: me.member.coins ?? 0, top: topButtons('member', d) }); // 코인은 어느 탭에서나 위에 보임
    bindShell();
    bindGo();
    def?.bind?.(d);
  }
}

// ───────── 코치 ─────────
export async function renderCoach(tab) {
  tab = tab || tabsOf('coach')[0]?.id;
  state.tab = tab;
  const def = TABS.coach.find((t) => t.id === tab);
  const load = async () => {
    // 가입 신청 · 피드백할 운동은 탭 숫자 표시에 쓰여서 모든 코치 탭에서 불러온다
    const [signups, feedback, extra] = await Promise.all([api('GET', '/api/coach/signups'), api('GET', '/api/coach/feedback'), def?.load ? def.load() : null]);
    return { signups, feedback, ...extra };
  };
  let data;
  try { data = await load(); } catch (e) { return state.tab === tab ? loadFail(e.message) : undefined; }
  if (state.tab !== tab) return;
  draw(data);
  if (def?.poll !== false) {
    let lastSig = JSON.stringify(data);
    poll(async () => {
      if (modalOpen() || state.tab !== tab || document.activeElement?.type === 'search') return; // 검색 중엔 입력이 끊기지 않게
      try {
        const d = await load();
        if (state.tab !== tab) return;
        const s = JSON.stringify(d);
        if (s !== lastSig) { lastSig = s; draw(d); }
      } catch {}
    }, 4000);
  }

  function draw(d) {
    const inner = def ? def.view(d) : '';
    $app.innerHTML = shell(tabButtons('coach', d), tab, inner, { coach: true, top: topButtons('coach', d) });
    bindShell();
    bindGo();
    def?.bind?.(d);
  }
}

setRoleHome('member', renderMember);
setRoleHome('coach', renderCoach);
