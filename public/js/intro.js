// 게임 소개 페이지 (/intro): 게임의 링 · 방 · 캐릭터 모듈을 그대로 불러 만져 보게 한다 (로그인 없음, 저장하는 것 없음)
//   방문자가 고른 모습(me)이 기술 링 · 마이룸에 이어진다. 상점 옷 중 타사 브랜드 상품은 여기 쓰지 않는다
import { Arena } from './arena/arena.js';
import { figureURL } from './arena/figure.js';
import { mountRoom, decorArtsOf } from './features/room/scene.js';
import { roomHits, placeHits, bindHits } from './features/room/furniture.js';

const $ = (id) => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const json = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(url)))).catch(() => null);
const [meta, roomItems] = await Promise.all([json('/api/meta'), json('/api/room-items')]);

// ── 선수: 부위별 상품 id → 게임과 같은 look (lib/shop/model.js lookFor 와 같은 모양)
const wardrobe = meta?.wardrobe || [];
const BASE = ['shirt-basic-navy', 'trunks-basic-navy', 'shoes-basic'];
const lookFrom = (ids) => ids.reduce((look, id) => {
  const it = wardrobe.find((w) => w.id === id);
  if (it) { Object.assign(look, it.look); if (it.art) look.arts[it.slot] = it.art; }
  return look;
}, { arts: {} });
const HAIR = {
  M: [['hair-default', '기본'], ['hair-buzz', '스포츠머리'], ['hair-mohawk', '모히칸'], ['hair-bandana-m', '두건']],
  F: [['hair-default', '단발'], ['hair-ponytail', '포니테일'], ['hair-bun', '똥머리'], ['hair-cornrow', '콘로우']],
};
const GLOVES = [['gloves-basic-white', '흰 글러브'], ['gloves-basic-black', '검정 글러브']];
const me = { gender: 'M', hair: 'hair-default', gloves: 'gloves-basic-white' };
let n = 0; // 모습이 바뀔 때마다 새 id
const fighter = (p = me) => ({ id: `intro-${n++}`, gender: p.gender, look: lookFrom([...BASE, p.hair, p.gloves]) });
const rival = () => fighter({ gender: 'M', hair: 'hair-buzz', gloves: 'gloves-basic-black' });

// 버튼 묶음: items = [[값, 이름]], on(값) = 켜짐, pick(값)
function choices(box, items, on, pick) {
  box.replaceChildren(...items.map(([v, label]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; b.dataset.v = v;
    b.onclick = () => { pick(v); paintChoices(box, on); };
    return b;
  }));
  paintChoices(box, on);
}
const paintChoices = (box, on) => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(!!on(b.dataset.v))));

// 화면 밖이면 링을 멈춤 (배터리)
const stop = (a) => { a.running = false; clearTimeout(a.demoTimer); };
const run = (a, auto) => { if (a.running) return; a.running = true; a.last = performance.now(); requestAnimationFrame((t) => a.loop(t)); if (auto) a.demoTick(); };
const whenSeen = (el, seen, gone) => new IntersectionObserver((es) => (es.at(-1).isIntersecting ? seen() : gone?.()), { rootMargin: '120px' }).observe(el);

// 문장마다 .s 로 감싸 넣음 (휴대폰에서 문장이 새 줄에서 시작하게, css .s)
const say = (el, text) => el.replaceChildren(...text.split(/(?<=\.) /).flatMap((s) => { const e = document.createElement('span'); e.className = 's'; e.textContent = s; return [e, ' ']; }));

// ── 첫 화면: 자동 스파링. 동작 줄이기 설정이면 멈춘 채로 시작
{
  const ring = new Arena($('fight'), fighter(), rival(), { demo: true });
  const btn = $('pause');
  let paused = still, seen = true;
  const apply = () => { if (paused || !seen) stop(ring); else run(ring, true); btn.textContent = paused ? '화면 움직이기' : '화면 멈추기'; };
  btn.onclick = () => { paused = !paused; apply(); };
  if (still) setTimeout(apply, 1500); else apply(); // 그림을 다 불러온 한 장면은 보이게
  whenSeen($('fight'), () => { seen = true; if (!still) apply(); }, () => { seen = false; apply(); });
}

// ── 기술: 누르면 내 선수가 그 기술을 친다
const MOVES = [
  ['jab', '잽', 'jab', '앞손으로 빠르게. 잘 맞지만 피해는 작아요.'],
  ['onetwo', '원투', 'jab', '잽 다음 바로 뒷손. 두 번 이어 칩니다.'],
  ['hook', '훅', 'hook', '팔을 굽혀 옆에서. KO로 이어지기 쉬워요.'],
  ['uppercut', '어퍼컷', 'uppercut', '아래에서 위로. 가장 세지만 빗나가기 쉬워요.'],
  ['liver', '리버샷', 'body', '몸통을 쳐서 상대의 체력을 깎아요.'],
  ['slip', '슬립', 'defense', '상대 펀치를 흘려보내요. 디펜스 숙련이 높을수록 덜\u00a0맞아요.'],
];
let tryRing = null, tried = 'jab';
function hit(move) {
  tried = move;
  const [, , cat, text] = MOVES.find((m) => m[0] === move);
  say($('moveSay'), text);
  if (!tryRing) return;
  const [a, b] = tryRing.fighters, act = cat === 'defense' ? { att: b.id, cat: 'jab', name: '', move: 'jab', dodge: move } : { att: a.id, cat, name: '', move };
  tryRing.play({ type: cat === 'defense' ? 'miss' : 'strike', act, pos: 'stand', top: null });
}
function mountTry() {
  tryRing?.destroy();
  tryRing = new Arena($('try'), fighter(), rival(), {});
  tryRing.demo = true; // 소리 없이
}
choices($('moveList'), MOVES, (v) => v === tried, hit);
say($('moveSay'), MOVES[0][3]);
mountTry();
whenSeen($('try'), () => run(tryRing), () => stop(tryRing));

// ── 하루: 켠 것만큼 숫자가 오름 (예시 값 — 출석은 다섯 가지 모두, 수업은 주차마다, 운동은 종목마다: lib/attendance · lessons · conditioning)
const STATS = [['power', '파워', 31], ['speed', '스피드', 28], ['stamina', '체력', 34], ['iq', 'IQ', 25], ['chin', '맷집', 29]];
const DAY = [
  ['attend', '출석', { power: 1, speed: 1, stamina: 1, iq: 1, chin: 1 }, '출석하면 다섯 가지가 모두 조금씩 올라요.'],
  ['lesson', '훅 수업', { power: 1.5, speed: 0.5 }, '훅 수업에선 ‘훅’ 기술을 얻고 파워와 스피드가 올라요.'],
  ['work', '덤벨 스쿼트', { power: 0.5 }, '무게를 드는 운동은 파워를 올려요.'],
];
const did = new Set(['attend']);
function paintDay() {
  const up = Object.fromEntries(STATS.map(([k]) => [k, DAY.reduce((s, [id, , g]) => s + (did.has(id) ? g[k] || 0 : 0), 0)]));
  $('stats').innerHTML = STATS.map(([k, label, v]) => `<div><dt>${label}</dt><dd>${Math.floor(v + up[k])}</dd><dd class="up">${up[k] ? `+${up[k]}` : ''}</dd></div>`).join('');
  const lines = DAY.filter(([id]) => did.has(id)).map((d) => d[3]);
  say($('daySay'), lines.join(' ') || '아무것도 안 한 날엔 그대로예요.');
}
choices($('dayList'), DAY, (v) => did.has(v), (v) => { if (!did.delete(v)) did.add(v); paintDay(); });
paintDay();

// ── 모습 고르기 → 그림 · 기술 링 · 마이룸에 반영
let room = null;
function dressed() {
  $('figure').src = figureURL(fighter());
  const seen = tryRing.running;
  mountTry(); if (!seen) stop(tryRing);
  room?.set({ who: fighter() });
}
const hairs = () => choices($('hairList'), HAIR[me.gender], (v) => v === me.hair, (v) => { me.hair = v; dressed(); });
choices($('whoList'), [['M', '남자 선수'], ['F', '여자 선수']], (v) => v === me.gender, (v) => { me.gender = v; me.hair = 'hair-default'; hairs(); dressed(); });
hairs();
choices($('gloveList'), GLOVES, (v) => v === me.gloves, (v) => { me.gloves = v; dressed(); });
$('figure').src = figureURL(fighter());

// ── 마이룸: 서버의 꾸미기 상품 그림(/api/room-items)으로 게임과 같은 방
if (roomItems) {
  const of = (kind) => roomItems.filter((it) => it.kind === kind);
  const decor = { theme: of('theme')[0], cabinet: of('cabinet')[0], bag: of('bag')[0], furniture: of('furniture') };
  // 배치: 침대는 왼쪽 벽을 따라, 소파는 진열장 밑, 덤벨은 창 밑에 붙이고 가운데 매트는 샌드백 자리로 (dir 3 = 머리가 안쪽)
  const SPOTS = {
    cabinet: { x: 68, floor: 0, dir: 0 }, bag: { x: 76, floor: 172, dir: 0 },
    'furniture-bed': { x: 8, floor: 136, dir: 3 }, 'furniture-sofa': { x: 76, floor: 124, dir: 0 },
    'furniture-weights': { x: 180, floor: 124, dir: 0 }, 'furniture-rower': { x: 28, floor: 188, dir: 0 },
  };
  const SHELF = [null, 'gold', null, 'silver', null, 'bronze'].map((tier) => tier && { kind: 'cup', tier, real: true });
  const arts = () => decorArtsOf(decor, roomItems, {}, SPOTS);
  const stage = $('stage');
  stage.insertAdjacentHTML('beforeend', roomHits());
  whenSeen(stage, () => { room ||= mountRoom($('roomCv'), { who: fighter(), decor: arts(), shelf: SHELF, combo: null }); });
  placeHits(stage, arts());
  bindHits(stage, { arts, tap: (kind, b) => (kind === 'bag' ? room?.punch() : kind === 'char' ? room?.shadow() : room?.poke(b.dataset.furniture)) });
  choices($('themeList'), of('theme').map((it) => [it.id, it.name]), (v) => v === decor.theme.id, (v) => { decor.theme = of('theme').find((it) => it.id === v); room?.set({ decor: arts() }); });
} else $('room').hidden = true; // 서버에 연결 안 되면 빈 방 대신 숨김
