// 회원 랭킹 탭
import { esc, pixIcon, avatar, record } from '../../core/ui.js';
import { api } from '../../core/api.js';
import { memberTab } from '../../core/tabs.js';
import { bandView, mountBand } from './bands.js';
import { tierMark } from './components.js';

memberTab({
  id: 'rank', order: 30, label: '랭킹',
  icon: pixIcon(['............', '###.####.###', '###########.', '####.##.####', '###.####.###', '###.####.###', '####.##.####', '.###########', '###.####.###', '............']),
  load: async () => ({ members: await api('GET', '/api/members') }),
  view: ({ me, members }) => rankView(me, members),
  bind: ({ members }) => { mountBand('rank', members.filter(played).slice(0, 3)); },
});

// 0경기 회원은 '배치 전': 서버가 경기 뛴 회원 뒤로 정렬해 보내므로 순위 번호 없이 맨 아래에 모아 보여준다
const played = (o) => o.wins + o.losses + o.draws > 0;

function rankView(me, members) {
  const ranked = members.filter(played).length;
  const item = (o, i) => `
      <div class="list-item ${o.id === me.member.id ? 'me' : ''}" ${o.id === me.member.id ? '' : `data-go="#/fighter/${o.id}" style="cursor:pointer"`}>
        ${i < ranked ? `<div class="rank r${i + 1}">${i + 1}</div>` : '<div class="rank">-</div>'}
        ${avatar(o)}
        <div class="grow" style="min-width:0"><div class="lname ellipsis">${esc(o.name)}${tierMark(o)} ${o.titles.length ? '<span class="badge solid">TITLE</span>' : ''}</div>
          <div class="muted small">${i < ranked ? `${record(o)} · ` : ''}전투력 ${o.power}</div></div>
        ${i < ranked ? `<div class="center"><b class="pts">${o.points}</b><div class="muted px" style="font-size:12px">PTS</div></div>` : '<span class="badge">배치 전</span>'}
      </div>`;
  return `${bandView()}
    ${podium(members.slice(0, Math.min(3, ranked)), me.member.id)}
    ${ranked ? members.slice(0, ranked).map(item).slice(3).join('') : '<div class="card empty">아직 경기를 치른 회원이 없어요.</div>'}
    ${ranked < members.length ? `<div class="section-title">배치 전 <span class="muted">${members.length - ranked}명 · 첫 경기를 치르면 순위가 매겨져요</span></div>
    ${members.slice(ranked).map((o, j) => item(o, ranked + j)).join('')}` : ''}
    ${myBar(me, members, ranked)}`;
}

// 상위 3명: 그림 띠의 시상대 아래 이름 · 점수 (가운데가 1위). 누르면 선수 분석 (나는 분석할 수 없어서 링크 없음)
function podium(top, myId) {
  if (!top.length) return '';
  return `<div class="podium">${[1, 0, 2].map((i) => (top[i] ? `
    <div class="pod p${i + 1}" ${top[i].id === myId ? 'style="cursor:default"' : `data-go="#/fighter/${top[i].id}"`}><span class="px">${i + 1}위</span><b class="ellipsis">${esc(top[i].name)}${tierMark(top[i])}</b><em class="px">${top[i].points}</em></div>` : '<div></div>')).join('')}</div>`;
}

// 내 순위: 목록 어디를 보고 있어도 탭바 위에 붙어 있고, 바로 콜아웃으로 이어진다
function myBar(me, members, ranked) {
  const i = members.findIndex((o) => o.id === me.member.id);
  if (i < 0 || members.length < 2) return '';
  const mine = members[i];
  const goal = i >= ranked ? '첫 경기를 치르면 순위에 올라요'
    : i === 0 ? (ranked > 1 ? `1위 지키는 중 · 2위와 ${mine.points - members[1].points}pt 차이` : '1위 · 아직 혼자 순위에 있어요')
    : `${i}위와 ${members[i - 1].points - mine.points}pt 차이 · 이기면 올라가요`;
  return `<div class="mybar">
    <div class="mybar-no px">${i < ranked ? i + 1 : '-'}</div>
    <div class="grow" style="min-width:0"><b>나 · ${i < ranked ? `${mine.points}pt` : '배치 전'}</b><div class="small ellipsis muted">${goal}</div></div>
    <button class="btn sm primary" data-go="#/callout">도전</button>
  </div>`;
}
