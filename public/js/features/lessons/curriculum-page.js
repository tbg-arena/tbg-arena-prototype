// 회원 커리큘럼 화면 (#/curriculum 진도 · #/curriculum/skills 기술, 기록 탭 '커리큘럼' · '최근 배운 기술' 칸에서 들어감)
//   [진도] 1주부터 이어진 길: 받은 주차 · 다음 수업 · 남은 주차
//   [기술] 분류별 기술 트리: 배운 기술은 불이 켜지고 숙련이 보임, 안 배운 기술은 몇 주차에 배우는지
// 주차 · 기술을 누르면 창: 내 캐릭터가 그 기술을 되풀이 (arena/combo-ring.js) + 코치 영상 + 수업 내용 · 지도 포인트
import { state } from '../../core/state.js';
import { $app, esc, toast, openModal, closeModal } from '../../core/ui.js';
import { api } from '../../core/api.js';
import { go, addPage } from '../../core/router.js';
import { comboRing } from '../../arena/combo-ring.js';
import { still } from '../../page-kit.js';
import { statIcon, gainChips } from '../fighter/components.js';
import { dayLabel } from '../conditioning/components.js';

addPage('curriculum', renderCurriculum, { needsId: false });

let view = 'road'; // 'road' 진도 · 'skills' 기술

// 분류 → 아이콘 (능력치 도트 그림을 빌려 씀): 펀치 = 글러브 · 디펜스 = 방패 · 스텝 = 번개 · 기술 없는 주차(이해 · 스파링) = 전구
const ICON = { jab: 'power', hook: 'power', uppercut: 'power', body: 'power', defense: 'chin', step: 'speed' };
const iconOf = (cat) => statIcon(ICON[cat] || 'iq');
const ORDER = ['jab', 'hook', 'uppercut', 'body', 'defense', 'step']; // 기술 트리 줄 순서
const COLS = 3; // 진도 길 한 줄 칸 수
// 기술이 없는 주차(이해 · 스파링)는 기본 공방을 돌려 보여 준다
const SPAR = [['jab', 'jab', '잽'], ['defense', 'slip', '슬립'], ['jab', 'onetwo', '원투'], ['step', 'back', '백스텝'], ['hook', 'hook', '훅']]
  .map(([category, move, name]) => ({ category, move, name }));

async function renderCurriculum(id) {
  state.tab = 'curriculum';
  if (id === 'skills' || id === 'road') view = id;
  const seq = state.seq;
  let me, weeks, got;
  try {
    [me, weeks, got] = await Promise.all([api('GET', '/api/me'), api('GET', '/api/curriculum'), api('GET', '/api/me/lessons')]);
  } catch (e) { toast(e.message, true); return go('#/conditioning'); }
  if (seq !== state.seq) return; // 그 사이 다른 화면으로 이동함
  state.meta.weeks = weeks;
  draw(model(me, weeks, got));
}

// 화면 데이터: 주차마다 받았는지 · 받은 날 · 다음 수업인지, 내 기술(이름 → 숙련)
function model(me, weeks, got) {
  const m = me.member;
  // 주차별 받은 날: 여러 번 받았으면 가장 최근 (null = 처음 로그인 때 직접 고른 지난 진도)
  const gotAt = new Map();
  for (const l of got) {
    const prev = gotAt.get(l.weekId);
    if (prev === undefined || (l.day && (prev === null || l.day > prev))) gotAt.set(l.weekId, l.day);
  }
  const next = m.lessonNext || 1;
  const list = weeks.map((w) => ({ ...w, done: gotAt.has(w.id), day: gotAt.get(w.id) ?? null, next: w.week === next }));
  return { m, weeks: list, mine: new Map(me.skills.map((s) => [s.name, s])), done: list.filter((w) => w.done).length, nextWeek: list.find((w) => w.next) };
}

function draw(d) {
  const total = d.weeks.length;
  $app.innerHTML = `
    <div class="topbar"><span style="width:60px"></span><div class="muted small">커리큘럼</div><span style="width:60px"></span></div>
    <div class="page no-tabs">
      <div class="card cw-head">
        <div class="tr-top">
          <div style="min-width:0"><h2>내 커리큘럼</h2>
            <div class="muted small">${d.nextWeek ? `다음 수업 <b>${d.nextWeek.week}주 · ${esc(d.nextWeek.title)}</b>` : '아직 주차가 없어요'}</div></div>
          <div class="tr-big"><b>${d.done}<small>/${total}</small></b><span>받은 주차</span></div>
        </div>
        <div class="cw-bar" aria-hidden="true">${d.weeks.map((w) => `<i class="${w.done ? 'on' : ''} ${w.next ? 'next' : ''}"></i>`).join('')}</div>
        ${d.m.laps ? `<div class="cw-laps"><span class="badge red">31주 완주 ×${d.m.laps}</span></div>` : ''}
      </div>
      <div class="seg two cw-tabs" role="tablist">
        ${[['road', '진도'], ['skills', '기술']].map(([k, t]) => `<button role="tab" data-cwview="${k}" class="${view === k ? 'on' : ''}" aria-selected="${view === k}">${t}</button>`).join('')}
      </div>
      ${view === 'road' ? roadView(d) : skillsView(d)}
    </div>
    <div class="backbar"><button class="btn block" id="back">← 돌아가기</button></div>`;
  document.getElementById('back').onclick = () => (history.length > 1 ? history.back() : go('#/conditioning'));
  document.querySelectorAll('[data-cwview]').forEach((b) => (b.onclick = () => { view = b.dataset.cwview; draw(d); })); // data-view 는 body 에 라우터가 씀
  document.querySelectorAll('[data-week]').forEach((b) => (b.onclick = () => weekSheet(d, Number(b.dataset.week), b.dataset.skill)));
  const road = document.querySelector('.cw-road');
  if (road) new ResizeObserver(() => drawLinks(road)).observe(road);
}

// ── 진도: 3칸씩 지그재그로 이어진 길 (칸 위치는 grid, 잇는 선은 그린 뒤 칸 자리를 재서 svg 로)
function roadView({ weeks }) {
  if (!weeks.length) return '<div class="card empty">아직 커리큘럼이 없어요.</div>';
  return `<div class="card cw-road">
    <svg class="cw-links" aria-hidden="true"></svg>
    ${weeks.map((w, i) => {
      const r = Math.floor(i / COLS), c = r % 2 ? COLS - 1 - (i % COLS) : i % COLS;
      const st = w.next ? 'next' : w.done ? 'done' : 'todo'; // 클래스는 is- 를 붙여 씀 (.todo 는 retro.css 의 공용 카드)
      const say = st === 'next' ? '다음 수업' : st === 'done' ? '배움' : '아직';
      return `<button class="cw-node is-${st}" data-week="${w.week}" style="grid-row:${r + 1};grid-column:${c + 1}" aria-label="${w.week}주 ${esc(w.title)}, ${say}">
        ${st === 'next' ? '<em class="px">NEXT</em>' : ''}<span class="cw-tile">${iconOf(w.skillCat)}<b class="px">${w.week}</b></span>
        <span class="cw-name">${esc(w.title)}</span>
      </button>`;
    }).join('')}
  </div>
  <div class="cw-legend small"><span><i class="is-done"></i>배움</span><span><i class="is-next"></i>다음 수업</span><span><i class="is-todo"></i>남은 주차</span></div>`;
}

// 칸 가운데끼리 잇는다. 같은 줄은 곧게, 줄이 바뀌면 바깥으로 돌아 내려가는 ㄷ자 (아래 칸 이름을 가리지 않게)
function drawLinks(road) {
  if (!road.isConnected) return;
  const svg = road.querySelector('.cw-links'), box = road.getBoundingClientRect();
  const nodes = [...road.querySelectorAll('.cw-node')];
  const at = nodes.map((n) => {
    const t = n.querySelector('.cw-tile').getBoundingClientRect();
    return { x: t.left + t.width / 2 - box.left, y: t.top + t.height / 2 - box.top, half: t.width / 2 };
  });
  svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  svg.innerHTML = at.slice(1).map((b, i) => {
    const a = at[i], on = nodes[i].classList.contains('is-done') ? 'on' : ''; // 받은 주차에서 나가는 선은 진하게
    if (Math.abs(a.y - b.y) < 2) return `<path class="${on}" d="M${a.x} ${a.y}H${b.x}"/>`;
    const right = a.x > box.width / 2, edge = right ? Math.min(box.width - 3, a.x + a.half + 14) : Math.max(3, a.x - a.half - 14);
    return `<path class="${on}" d="M${a.x} ${a.y}H${edge}V${b.y}H${b.x}"/>`;
  }).join('');
}

// ── 기술 트리: 분류마다 한 줄. 커리큘럼에 나오는 기술(이름이 같으면 처음 나오는 주차) + 코치가 따로 넣어 준 기술
function skillsView({ weeks, mine }) {
  const C = state.meta.categories || {};
  const seen = new Set(), by = {};
  for (const w of weeks) for (const s of w.moves || []) {
    if (seen.has(s.name)) continue;
    seen.add(s.name);
    (by[s.category] ||= []).push({ ...s, week: w.week });
  }
  const extra = [...mine.values()].filter((s) => !seen.has(s.name));
  const chip = (s) => {
    const my = mine.get(s.name);
    return `<button class="cw-skill ${my ? 'on' : ''}" data-week="${s.week}" data-skill="${esc(s.name)}" aria-label="${esc(s.name)}, ${my ? `숙련 ${my.mastery}` : `${s.week}주에 배워요`}">
      ${esc(s.name)}${my ? `<span class="px">${my.mastery}</span>` : `<small>${s.week}주</small>`}</button>`;
  };
  const rows = ORDER.filter((k) => by[k]?.length).map((k) => {
    const list = by[k], n = list.filter((s) => mine.has(s.name)).length;
    return `<div class="card cw-cat">
      <div class="cw-cat-head">${iconOf(k)}<b>${esc(C[k]?.label || k)}</b><span class="grow"></span><span class="px cw-count">${n}<small>/${list.length}</small></span></div>
      <div class="cw-meter" aria-hidden="true"><i style="width:${Math.round((n / list.length) * 100)}%"></i></div>
      <div class="cw-skills">${list.map(chip).join('')}</div>
    </div>`;
  });
  if (extra.length) rows.push(`<div class="card cw-cat">
      <div class="cw-cat-head"><b>그 밖에 배운 기술</b><span class="grow"></span><span class="px cw-count">${extra.length}</span></div>
      <div class="cw-skills">${extra.map((s) => `<span class="cw-skill on">${esc(s.name)}<span class="px">${s.mastery}</span></span>`).join('')}</div>
    </div>`);
  return (rows.join('') || '<div class="card empty">아직 커리큘럼에 기술이 없어요.</div>');
}

// ── 주차 창: 동작 되풀이 · 코치 영상 · 수업 내용 · 지도 포인트 · 배우는 기술 · 오르는 능력치
function weekSheet(d, week, pick) {
  const w = d.weeks.find((x) => x.week === week);
  if (!w) return;
  const C = state.meta.categories || {};
  const moves = w.moves?.length ? w.moves : null;
  const status = w.next ? '다음 수업' : w.done ? (w.day ? `${dayLabel(w.day)} 배움` : '처음 설정 때 배움') : '아직 안 배움';
  const gains = gainChips(w.stats);
  let cur = Math.max(0, moves ? moves.findIndex((s) => s.name === pick) : 0);
  openModal(`
    <h3 class="cw-h"><span class="cw-wk px">${w.week}주</span>${esc(w.title)}</h3>
    <div class="cw-tags"><span class="badge line">${w.skillCat ? esc(C[w.skillCat]?.label || '') : '이해 · 스파링'}</span><span class="badge ${w.done || w.next ? 'solid' : ''}">${status}</span></div>
    <div class="cw-stage dark">
      <canvas aria-label="${esc(moves ? moves[cur].name : '스파링')} 동작"></canvas>
      ${moves && moves.length > 1 ? `<div class="cw-moves">${moves.map((s, i) => `<button type="button" data-mv="${i}">${esc(s.name)}</button>`).join('')}</div>` : ''}
      <div class="cw-stage-foot"><button type="button" class="btn sm" data-replay>다시 보기</button></div>
    </div>
    ${w.video ? `<div class="cw-k">코치 영상</div>${videoBlock(w.video)}` : ''}
    ${w.content ? `<div class="cw-k">수업 내용</div><p class="cw-p">${esc(w.content)}</p>` : ''}
    ${w.points?.length ? `<div class="cw-k">지도 포인트</div><ol class="cw-points">${w.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>` : ''}
    ${moves ? `<div class="cw-k">배우는 기술</div><div class="cw-skills">${moves.map((s) => { const my = d.mine.get(s.name); return `<span class="cw-skill ${my ? 'on' : ''}">${esc(s.name)}${my ? `<span class="px">${my.mastery}</span>` : ''}</span>`; }).join('')}</div>` : ''}
    ${gains ? `<div class="cw-k">오르는 능력치</div><div class="ts-gains">${gains}</div>` : ''}
    <div class="row sheet-act"><button type="button" class="btn grow" id="x">닫기</button></div>`, (el) => {
    const canvas = el.querySelector('canvas');
    const ring = comboRing(canvas, d.m, state.meta);
    let timer = null, n = 0;
    const end = () => { clearInterval(timer); ring.destroy(); };
    const show = () => {
      if (!canvas.isConnected) return end(); // 창이 닫힘
      ring.hit(moves ? moves[cur] : SPAR[n++ % SPAR.length]);
      el.querySelectorAll('[data-mv]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.mv) === cur)));
    };
    // 움직임 줄이기를 켠 사람은 누를 때만 한 번
    const loop = () => { clearInterval(timer); show(); if (!still) timer = setInterval(show, 1900); };
    setTimeout(loop, 300); // 창이 올라온 뒤에 (링 크기가 정해진 다음)
    el.querySelectorAll('[data-mv]').forEach((b) => (b.onclick = () => { cur = Number(b.dataset.mv); loop(); }));
    el.querySelector('[data-replay]').onclick = loop;
    el.querySelector('#x').onclick = closeModal;
  });
}

// 코치 영상: 유튜브는 창 안에서 재생 (youtube-nocookie) · 영상 파일은 <video> · 그 밖(인스타 등)은 새 창 링크
const YT = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/;
export function videoBlock(url) {
  if (!/^https:\/\//.test(url)) return '';
  const yt = url.match(YT);
  if (yt) return `<div class="cw-video ${/\/shorts\//.test(url) ? 'tall' : ''}"><iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&playsinline=1" title="코치 영상" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
  if (/\.(mp4|webm|mov|m4v)(?:[?#]|$)/i.test(url)) return `<video class="cw-video" src="${esc(url)}" controls playsinline preload="metadata"></video>`;
  return `<a class="btn block" href="${esc(url)}" target="_blank" rel="noopener noreferrer">코치 영상 보기 ↗</a>`;
}
