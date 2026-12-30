// 홈의 체육관 장면: 260×226 도트 그림 + 누르는 자리 (샌드백 = 기록, 링 = 콜아웃, 화이트보드 = 필살기, 달력 = 출석, 문 = 마이룸, 코너 의자 = 전략)
// 회원은 이미 있는 정면 그림(img/pose)만 쓴다. 뒤쪽 물건은 조금 어둡게.
// 뒤에서는 코치(신 등급 회원)가 링에서 회원의 미트를 받아 주고, 다른 회원이 샌드백을 친다 (경기와 같은 옆모습 시트, 각자 입은 옷)
import { mkCanvas } from '../../arena/util.js';
import { baseURL } from '../../arena/figure.js';
import { dress, extra, frameAt, HITS, lengthOf, rest } from '../../arena/extras.js';
import { pen, poly, load, poseSrc, canvasOf, dim, person, loop, still } from '../../arena/pixel-kit.js';
import { renderBag, renderFurniture } from '../room/art.js';

const W = 260, H = 226, FLOOR = 122; // FLOOR = 벽과 바닥이 만나는 줄
const RING = { x: 62, w: 128, y: 122 };

let art = null; // 한 번만 준비: { logo, poster, bags, floor: [가구] }
const prepare = () => (art ||= (async () => {
  const [logo, poster] = await Promise.all(['/logo.png', poseSrc('F-bra-ponytail')].map(load));
  const leather = (body, band, more) => dim(canvasOf(renderBag({ body, band, surface: 'leather', ...more })), 0.85);
  const furniture = (o) => dim(canvasOf(renderFurniture(o)), 0.8);
  return {
    logo, poster,
    bags: [[44, 48, leather('#343237', '#c69942', { mark: 'champion', ink: '#d9ae49' })]],
    floor: [[2, 166, furniture({ style: 'weights', body: '#2f3336', accent: '#9d3746' })], [2, 199, furniture({ style: 'rower', body: '#2f3336', accent: '#9d3746' })], [194, 163, furniture({ style: 'sofa', body: '#6b4a3c' })]],
  };
})());

function drawBack(a, attended) {
  const c = mkCanvas(W, H), g = c.getContext('2d'), f = pen(g);
  g.imageSmoothingEnabled = false;
  // 벽돌 벽 · 아래쪽 판자벽 · 천장
  f(0, 0, W, FLOOR, '#7d4540');
  for (let y = 10, r = 0; y < 92; y += 5, r++) {
    f(0, y, W, 1, '#673733');
    for (let x = r % 2 ? 0 : 6; x < W; x += 12) { f(x, y, 1, 5, '#673733'); const q = (x * 7 + y * 13) % 11; if (q < 2) f(x + 1, y + 1, 11, 4, q ? '#8b5049' : '#713d39'); }
  }
  f(0, 92, W, FLOOR - 92, '#2c545a'); f(0, 92, W, 2, '#d9b98a'); f(0, 94, W, 1, '#1d3c41');
  for (let x = 0; x < W; x += 13) { f(x, 95, 1, FLOOR - 95, '#234950'); f(x + 1, 95, 1, FLOOR - 95, '#376970'); }
  f(0, FLOOR - 4, W, 4, '#1b2f33');
  f(0, 0, W, 10, '#2b1d1f'); f(0, 9, W, 1, '#170f11'); f(0, 3, W, 2, '#5d5a5c'); f(0, 5, W, 1, '#3a3839');
  for (let x = 20; x < W; x += 55) f(x, 1, 4, 6, '#7b7678');
  // 마룻바닥
  for (let y = FLOOR, i = 0; y < H; i++) {
    const h = 4 + Math.floor(i / 3);
    f(0, y, W, h, ['#a06a45', '#97623f', '#a56f49'][i % 3]); f(0, y, W, 1, '#7f5034');
    for (let x = (i * 47) % 70; x < W; x += 70) f(x, y, 1, h, '#7f5034');
    y += h;
  }
  // 창밖 저녁 도시
  f(5, 15, 52, 33, '#3a2422'); f(7, 17, 48, 29, '#e58c5a'); f(7, 17, 48, 8, '#7a5a8c'); f(7, 25, 48, 6, '#c06f74');
  for (const [x, y, w] of [[8, 34, 7], [15, 30, 6], [21, 36, 8], [29, 28, 5], [34, 33, 9], [43, 31, 6], [49, 36, 6]]) {
    f(x, y, w, 46 - y, '#3b2f4f');
    for (let p = x + 1; p < x + w - 1; p += 2) for (let q = y + 2; q < 45; q += 3) if ((p * q) % 5 < 2) f(p, q, 1, 1, '#ffd98a');
  }
  f(22, 17, 2, 29, '#3a2422'); f(38, 17, 2, 29, '#3a2422'); f(7, 31, 48, 1, '#3a2422'); f(3, 48, 56, 3, '#d9b98a'); f(3, 51, 56, 1, '#54302d');
  // 로고 (글자 부분만) · 선수 포스터 · 라운드 시계 2:47
  if (a.logo) g.drawImage(a.logo, 0, 0, 596, 206, 67, 15, 44, 15);
  f(117, 15, 22, 29, '#4b2a28'); f(116, 14, 22, 29, '#f1e4cc'); f(118, 16, 18, 18, '#225c99');
  if (a.poster) g.drawImage(a.poster, 12, 4, 44, 40, 118, 16, 18, 18);
  f(119, 36, 16, 2, '#241c1f'); f(121, 39, 12, 1, '#b51d38');
  f(67, 36, 41, 14, '#3a3839'); f(68, 37, 39, 12, '#120e10');
  const digit = { 2: '111001111100111', 4: '101101111001001', 7: '111001001001001', ':': '000010000010000' };
  [...'2:47'].forEach((ch, i) => [...digit[ch]].forEach((v, j) => { if (+v) f(72 + i * 8 + (j % 3) * 2, 38 + Math.floor(j / 3) * 2, 2, 2, '#ff6d62'); }));
  // 화이트보드 (콤보 그림) · 달력 (오늘 출석하면 도장)
  f(143, 14, 44, 29, '#4b2a28'); f(142, 13, 44, 29, '#b8c0c2'); f(144, 15, 40, 24, '#f7f7f1');
  ['#2f72b8', '#2f72b8', '#c92a46', '#c92a46'].forEach((k, i) => { f(146 + i * 8, 18, 4, 4, k); if (i < 3) f(150 + i * 8, 19, 4, 1, '#5b5759'); });
  [28, 34, 20, 30].forEach((w, i) => f(146, 25 + i * 3, w, 1, '#8b9196')); f(146, 41, 8, 1, '#c92a46'); f(156, 41, 8, 1, '#2f72b8');
  f(194, 20, 16, 22, '#4b2a28'); f(193, 19, 16, 22, '#f1e4cc'); f(193, 19, 16, 5, '#c92a46');
  for (let n = 0; n < 20; n++) f(194 + (n % 5) * 3, 26 + Math.floor(n / 5) * 4, 2, 2, attended && n === 13 ? '#c92a46' : '#cbb893');
  // 링 뒤쪽 (색은 경기장 링과 같음 — arena.js ST)
  const { x: L, w: RW, y: B } = RING;
  f(L, B + 8, RW, 18, '#1b1a1a'); f(L, B + 8, RW, 1, '#faefe6'); f(L, B + 10, RW, 1, '#b51d38'); f(L, B + 25, RW, 2, '#0f0e0e');
  for (let x = L + 5; x < L + RW - 4; x += 12) if (Math.abs(x + 3 - L - RW / 2) > 18) f(x, B + 18, 6, 1, '#333130');
  if (a.logo) g.drawImage(a.logo, 0, 0, 596, 206, L + RW / 2 - 13, B + 14, 26, 9);
  poly(g, [[L + 10, B - 8], [L + RW - 10, B - 8], [L + RW, B + 8], [L, B + 8]], '#cfccc7');
  poly(g, [[L + 10, B - 8], [L + RW - 10, B - 8], [L + RW - 9, B - 6], [L + 9, B - 6]], '#85817b');
  for (const x of [L + 9, L + RW - 12]) { f(x, B - 46, 3, 40, '#2b2a29'); f(x, B - 46, 3, 3, '#85817b'); }
  ['#d9cfc8', '#b51d38', '#d9cfc8'].forEach((k, i) => f(L + 12, B - 41 + i * 11, RW - 24, 1, k));
  // 문 (마이룸)
  f(207, 31, 48, 91, '#2a1b17'); f(209, 33, 44, 89, '#4d3226'); f(212, 36, 38, 86, '#6b412d'); f(218, 36, 32, 86, '#80503a'); f(218, 36, 1, 86, '#a06a4c'); f(249, 36, 1, 86, '#52301f');
  f(223, 42, 22, 24, '#52301f'); f(224, 43, 20, 22, '#c79a5c'); f(224, 43, 20, 5, '#d8b174'); f(233, 43, 2, 22, '#52301f'); f(224, 53, 20, 2, '#52301f');
  f(223, 86, 22, 28, '#6b412d'); f(224, 87, 20, 1, '#52301f'); f(224, 113, 20, 1, '#96614a'); f(222, 72, 3, 5, '#e0b04a'); f(222, 76, 3, 1, '#8f6c30');
  f(226, 72, 18, 8, '#b9ab93'); f(228, 75, 14, 2, '#7a2536'); f(212, 124, 40, 8, '#5b2430'); f(214, 126, 36, 4, '#74303d');
  // 내 자리 매트
  poly(g, [[86, 186], [176, 186], [186, 220], [76, 220]], '#7c1a2c'); poly(g, [[88, 188], [174, 188], [183, 217], [79, 217]], '#a32a40'); poly(g, [[94, 191], [168, 191], [175, 213], [87, 213]], '#96243a');
  // 코너 의자 · 물통 · 글러브 · 줄넘기
  f(214, 204, 18, 3, '#c92a46'); f(214, 207, 18, 1, '#7c1226'); f(216, 208, 2, 12, '#b8c0c2'); f(228, 208, 2, 12, '#7b8488'); f(218, 213, 10, 1, '#7b8488');
  f(236, 210, 11, 10, '#e8b64c'); f(244, 210, 3, 10, '#a87722'); f(235, 209, 13, 2, '#ffe3a0'); f(238, 204, 2, 5, '#f7f7f1'); f(242, 205, 2, 4, '#8fc0d8');
  f(178, 205, 9, 5, '#c92a46'); f(180, 203, 5, 2, '#e35a70'); f(184, 209, 9, 5, '#a11a33'); f(177, 209, 3, 3, '#f1e4cc');
  f(58, 176, 1, 14, '#241c1f'); f(59, 190, 12, 1, '#241c1f'); f(57, 174, 3, 4, '#e8b64c'); f(71, 188, 4, 3, '#e8b64c');
  for (const x of [34, 126, 214]) { f(x, 6, 1, 5, '#170f11'); f(x - 5, 11, 11, 3, '#2f6a70'); f(x - 3, 9, 7, 2, '#2f6a70'); f(x - 4, 14, 9, 1, '#fff0c0'); }
  // 전체를 살짝 어둡게 (내 선수가 먼저 보이게) + 내 자리 조명
  const out = dim(c, 0.86), o = out.getContext('2d');
  poly(o, [[121, 15], [133, 15], [182, 216], [80, 216]], 'rgba(255,236,205,.1)'); pen(o)(123, 14, 9, 1, '#fff0c0');
  return out;
}

// ── 훈련하는 사람들이 되풀이하는 순서 (arena/extras.js 동작)
const MITT = [...rest(700), ...HITS.jab, ...HITS.two, ...rest(900), ...HITS.jab, ...HITS.jab, ...HITS.two, ...HITS.hook, ...rest(1200), ...HITS.two, ...HITS.upper, ...rest(600)];
const BAG = [...rest(500), ...HITS.jab, ...HITS.jab, ...HITS.two, ...rest(700), ...HITS.hook, ...HITS.two, ...rest(1000), ...HITS.jab, ...HITS.two, ...HITS.hook];
const at = (script, t) => frameAt(script, t % lengthOf(script)) || script[0];

function draw(g, a, back, me, cast, now) {
  const f = pen(g), t = still() ? 0 : now, { x: L, w: RW, y: B } = RING, mitt = at(MITT, t), bag = at(BAG, t + 900);
  g.imageSmoothingEnabled = false; g.drawImage(back, 0, 0);
  extra(g, cast.mates[0], 104, B + 3, mitt);
  extra(g, cast.coach, 150, B + 3 + (mitt[3] ? 0 : Math.floor(t / 420) % 2), ['parry1', mitt[3] ? 1 : 0], true);
  for (const x of [L, L + RW - 4]) { f(x, B - 42, 4, 50, '#2b2a29'); f(x, B - 42, 4, 4, '#b51d38'); }
  ['#d9cfc8', '#b51d38', '#d9cfc8'].forEach((k, i) => f(L + 4, B - 35 + i * 13, RW - 8, 1, k));
  for (const [x, y, img] of a.bags) { f(x + 14, 10, 1, y - 8, '#6b6864'); g.drawImage(img, x + (bag[3] && cast.mates[1] ? 2 : 0), y); }
  extra(g, cast.mates[1], 24, 132, bag);
  for (const [x, y, img] of a.floor) g.drawImage(img, x, y);
  person(g, me, 113, 215 + Math.floor(t / 480) % 2);
}

// 누르는 자리 [이름, 자리, 버튼 속성, 빨간 점] — 이름표는 자리 아래 가운데, side 가 있으면 그쪽 끝에 (내 선수를 안 가리게)
const spot = ([label, [x, y, w, h], attr, dot, side = '']) => `<button class="gym-spot ${side}" ${attr} style="left:${(x / W) * 100}%;top:${(y / H) * 100}%;width:${(w / W) * 100}%;height:${(h / H) * 100}%"><span>${label}${dot ? '<i role="img" aria-label="할 일 있음"></i>' : ''}</span></button>`;
export const gymScene = (m, pendingForMe) => {
  const canLog = m.attended && !m.workoutDone;
  return `<div class="gym"><canvas id="gymCv" width="${W}" height="${H}" aria-hidden="true"></canvas>${[
    ['기록', [2, 58, 62, 92], `data-go="${canLog ? '#/workout' : '#/conditioning'}"`, canLog && !m.workout, 'l'],
    ['콜아웃', [66, 78, 120, 70], 'data-go="#/callout"', pendingForMe, 'l'],
    ['필살기', [140, 11, 48, 42], 'data-go="#/combos"', false],
    ['출석', [187, 16, 24, 48], 'data-go="#/attend"', !m.attended],
    ['마이룸', [207, 31, 48, 92], 'data-go="#/room"', false],
    ['전략', [200, 192, 58, 33], 'id="editStrategy"', false],
  ].map(spot).join('')}</div>`;
};

let last = null; // 마지막으로 그린 체육관
export async function mountGym(m, cast = { coach: null, mates: [] }) {
  const cv = document.getElementById('gymCv');
  if (!cv) return;
  if (last) cv.getContext('2d').drawImage(last, 0, 0); // 다시 그릴 때 비지 않게 앞 장면부터
  const [a, me] = await Promise.all([prepare(), load(baseURL(m))]);
  if (!cv.isConnected) return; // 그 사이 다시 그렸거나 다른 화면으로 감
  const back = drawBack(a, m.attended), g = cv.getContext('2d'), all = [cast.coach, ...cast.mates];
  loop(cv, 60, (tick) => { if (tick % 4 === 1) dress(all, 0.9); draw(g, a, back, me, cast, performance.now()); }); last = cv;
}
