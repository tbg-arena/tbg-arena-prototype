// 로그인 배경: 해 질 녘 체육관 앞. 불 켜진 창 안에서 두 선수가 경기 동작으로 스파링하고 눈이 내린다. openDoor() 를 부르면 문이 열린다
// 폭 260칸 고정, 높이는 화면 비율대로. 땅(인도)은 아래 입력칸 바로 위에 맞춘다
import { mkCanvas } from '../../arena/util.js';
import { dress, dressed, extra, sparring } from '../../arena/extras.js';
import { pen, poly, load, poseSrc, canvasOf, bricks, still, RED_BRICK } from '../../arena/pixel-kit.js';
import { renderBag } from '../room/art.js';

const W = 260;
const SNOW = Array.from({ length: 70 }, (_, i) => [(i * i * 37 + i * 53) % W, (i * 97) % 520, 8 + (i % 5) * 5, i % 4 ? 1 : 2]); // x, y, 속도, 크기
const NEON = { A: '0111010001111111000110001', R: '1111010001111101001010001', E: '1111110000111101000011111', N: '1000111001101011001110001' };

function backdrop(H, Y, logo, poses) {
  const c = mkCanvas(W, H), g = c.getContext('2d'), f = pen(g);
  g.imageSmoothingEnabled = false;
  // 하늘 · 달 · 먼 건물
  f(0, 0, W, H, '#5b3557'); f(0, Y - 300, W, 40, '#8a4658'); f(0, Y - 260, W, 40, '#c8694f');
  for (let i = 0; i < 46; i++) f((i * 71) % W, (i * i * 13) % Math.max(40, Y - 180), 1, 1, i % 3 ? '#c98a86' : '#ece9ff');
  const moon = Math.max(14, Y - 318); f(206, moon, 18, 18, '#ffeec2'); f(204, moon + 3, 22, 12, '#ffeec2'); f(210, moon + 4, 4, 4, '#e6d3a0');
  for (const [x, h, w] of [[0, 300, 34], [30, 272, 26], [60, 312, 30], [96, 280, 40], [140, 322, 24], [168, 286, 34], [206, 268, 28], [236, 298, 30]]) {
    f(x, Y - h, w, h, '#3b2338');
    for (let p = x + 4; p < x + w - 3; p += 6) for (let q = Y - h + 6; q < Y - 240; q += 8) if ((p * 7 + q * 3) % 5 < 2) f(p, q, 2, 3, (p + q) % 3 ? '#c79a4a' : '#e8b48a');
  }
  // 벽돌 건물 · 간판
  bricks(g, 0, Y - 240, W, 240, RED_BRICK);
  f(0, Y - 246, W, 8, '#2a1d1d'); f(0, Y - 238, W, 2, '#190f10'); f(0, Y - 248, W, 3, '#eef3fb'); for (let x = 0; x < W; x += 9) f(x, Y - 245, 4 + (x % 5), x % 3 ? 2 : 1, '#eef3fb');
  f(24, Y - 226, 212, 58, '#0f0c0d'); f(26, Y - 224, 208, 54, '#2b1c1c'); f(28, Y - 222, 204, 50, '#1a1213'); f(24, Y - 229, 212, 3, '#eef3fb'); f(60, Y - 168, 3, 6, '#190f10'); f(198, Y - 168, 3, 6, '#190f10');
  if (logo) g.drawImage(logo, 0, 0, 596, 206, 42, Y - 216, 110, 38);
  // 창틀 · 창턱 · 차양 · 문틀
  f(10, Y - 156, 170, 112, '#1d1414'); f(6, Y - 44, 178, 5, '#8c7565'); f(6, Y - 45, 178, 2, '#eef3fb'); f(10, Y - 39, 170, 3, '#3f211e');
  f(190, Y - 122, 60, 122, '#1d1414'); f(184, Y - 132, 72, 8, '#c73350'); for (let x = 184; x < 256; x += 12) f(x, Y - 132, 6, 8, '#f6ead6'); f(184, Y - 124, 72, 2, '#7a1a2b'); f(184, Y - 134, 72, 2, '#eef3fb');
  f(219, Y - 141, 2, 5, '#190f10'); f(214, Y - 138, 12, 3, '#ffd36b');
  // 창 아래 포스터 · 벤치 위 글러브
  poses.forEach((img, i) => { const x = 20 + i * 26; f(x, Y - 34, 20, 27, '#f6ead6'); f(x + 2, Y - 32, 16, 16, ['#24508c', '#c73350', '#d99c35'][i]); if (img) g.drawImage(img, i === 1 ? 14 : 12, i === 1 ? 10 : 4, 44, 40, x + 2, Y - 32, 16, 16); f(x + 3, Y - 13, 14, 2, '#241c1f'); f(x + 5, Y - 10, 10, 1, '#c73350'); });
  f(112, Y - 20, 52, 4, '#9a6a44'); f(112, Y - 21, 52, 1, '#eef3fb'); f(116, Y - 16, 3, 16, '#2b2a29'); f(157, Y - 16, 3, 16, '#2b2a29'); f(128, Y - 29, 14, 8, '#d12a48'); f(130, Y - 31, 8, 3, '#ef6a80'); f(139, Y - 27, 8, 6, '#8a1429');
  // 인도 · 차도 · 창문과 문에서 새는 불빛
  f(0, Y, W, H - Y, '#3d3236'); f(0, Y, W, 3, '#d5def0'); f(0, Y + 3, W, 16, '#8f8478'); for (let x = 0; x < W; x += 26) f(x, Y + 3, 1, 16, '#75695f'); f(0, Y + 19, W, 3, '#d8cbb8');
  poly(g, [[12, Y + 1], [178, Y + 1], [206, Y + 58], [-8, Y + 58]], 'rgba(255,200,110,.24)'); poly(g, [[194, Y + 1], [246, Y + 1], [262, Y + 64], [180, Y + 64]], 'rgba(255,200,110,.3)');
  return c;
}

// newCast(): 새 선수 둘을 돌려주는 함수 (login.js). 반환 { openDoor }
export async function mountStreet(cv, form, newCast) {
  const [logo, ...poses] = await Promise.all(['/logo.png', ...['F-bra-ponytail', 'M-bare-mohawk', 'M-tee'].map(poseSrc)].map(load));
  const bag = canvasOf(renderBag({ body: '#c73350', band: '#2c262c', surface: 'leather' }));
  const spar = sparring();
  let cast = newCast(), next = null, back = null, H = 0, Y = 0, opened = 0, ticks = 0;
  const g = cv.getContext('2d'), f = pen(g);
  const fit = () => {
    const w = cv.clientWidth, h = Math.max(1, Math.round(cv.clientHeight / w * W)), y = h - Math.round(form.offsetHeight / w * W) - 20;
    if (h === H && y === Y) return;
    H = cv.height = h; Y = y; cv.width = W; back = backdrop(H, Y, logo, poses);
  };
  function draw(now) {
    if (!cv.clientWidth) return;
    fit();
    const calm = still(), s = calm ? { pose: [['idle', 0], ['idle', 2]], move: [0, 0], hit: -1, n: 0 } : spar(now);
    g.imageSmoothingEnabled = false; g.drawImage(back, 0, 0);
    // 네온 ARENA (가끔 지직)
    const off = !calm && now % 6400 < 260 && Math.floor(now / 65) % 2;
    const dots = (paint) => [...'ARENA'].forEach((ch, i) => [...NEON[ch]].forEach((v, j) => +v && paint(160 + i * 14 + (j % 5) * 2, Y - 202 + Math.floor(j / 5) * 2)));
    if (!off) dots((x, y) => f(x - 2, y - 2, 6, 6, 'rgba(255,60,90,.13)'));
    dots((x, y) => f(x, y, 2, 2, off ? '#5b2833' : '#ff7a90'));
    // 창 안: 샌드백 · 링 · 스파링
    g.save(); g.beginPath(); g.rect(14, Y - 152, 162, 104); g.clip(); g.translate(14, Y - 152);
    bricks(g, 0, 0, 162, 70, ['#b56a4c', '#98553c', '#c27a59', '#a65f44']); f(0, 0, 162, 7, '#fff0c4'); f(0, 7, 162, 2, '#e0aa62'); f(0, 66, 162, 14, '#c2833f'); f(0, 66, 162, 1, '#f1d8a4'); f(0, 80, 162, 24, '#d8d4cd'); f(0, 80, 162, 2, '#85817b');
    g.drawImage(bag, 8, 12); f(22, 6, 1, 8, '#3a3634'); ['#faefe6', '#d12a48', '#faefe6'].forEach((k, i) => f(34, 40 + i * 12, 128, 1, k)); f(34, 34, 3, 48, '#2b2a29'); f(34, 34, 3, 4, '#d12a48');
    // 창 안은 가까이 보이니 두 배로. 맞는 순간엔 번쩍
    const X = [66, 136], foot = 101;
    for (const i of s.by === 0 ? [1, 0] : [0, 1]) extra(g, cast[i], X[i] + (i ? -1 : 1) * s.move[i] * 2, foot, s.pose[i], i === 1, 2);
    if (s.hit >= 0) { const x = X[s.hit] + (s.hit ? -14 : 14), y = 36; f(x - 1, y - 8, 3, 17, '#fff8e8'); f(x - 8, y - 1, 17, 3, '#fff8e8'); f(x - 4, y - 4, 9, 9, '#ffd36b'); }
    if (s.n && s.n % 12 === 0 && !next) next = newCast(); // 열두 번 주고받을 때마다 다른 두 사람으로 (옷을 다 입힌 뒤에 바꿈)
    poly(g, [[0, 0], [30, 0], [0, 40]], 'rgba(255,255,255,.12)'); poly(g, [[44, 0], [60, 0], [0, 80], [0, 58]], 'rgba(255,255,255,.08)');
    g.restore();
    f(54, Y - 152, 2, 104, '#1d1414'); f(120, Y - 152, 2, 104, '#1d1414'); f(14, Y - 126, 162, 2, '#1d1414');
    // 문: 열릴수록 문짝이 얇아지고 안쪽 불빛이 보임
    const o = opened ? Math.min(1, (now - opened) / 420) : 0, dw = Math.max(4, Math.round(52 * (1 - o))), q = (x, y, w, h, k) => f(194 + Math.round(x * dw / 52), Y + y, Math.max(1, Math.round(w * dw / 52)), h, k);
    f(194, Y - 118, 52, 118, '#ffdf9e'); f(194, Y - 118, 52, 6, '#fff4d4'); f(194, Y - 26, 52, 26, '#d39a62');
    f(194, Y - 118, dw, 118, '#c2833f'); f(194, Y - 118, 1, 118, '#e3b06a');
    if (dw > 30) { q(8, -108, 36, 42, '#7a4a26'); q(10, -106, 32, 38, '#ffcf73'); q(10, -106, 32, 8, '#fff0c4'); q(25, -106, 2, 38, '#7a4a26'); q(10, -88, 32, 2, '#7a4a26'); q(8, -46, 36, 36, '#a96f33'); q(8, -46, 36, 1, '#7a4a26'); q(6, -58, 4, 7, '#ffd36b'); }
    if (o) poly(g, [[194, Y], [246, Y], [246 + o * 40, H], [194 - o * 60, H]], `rgba(255,223,158,${0.4 * o})`);
    SNOW.forEach(([x, y, v, z], i) => { const t = calm ? 0 : now / 1000; f(Math.round((x + Math.sin(t * 0.7 + i) * 4 + W) % W), Math.round((y + t * v) % H), z, z, z > 1 ? '#ffffff' : '#d5def0'); });
  }
  (function step() {
    if (!cv.isConnected) return;
    const now = performance.now();
    if (++ticks % 3 === 0 && !(next && document.activeElement?.tagName === 'INPUT')) dress(next || cast); // 옷 입히기는 잠깐 멈칫할 수 있어서, 번호를 적는 동안엔 사람을 안 바꿈
    if (next && next.every(dressed)) { cast = next; next = null; }
    draw(now);
    setTimeout(step, still() && cast.every(dressed) ? 1000 : 50);
  })();
  return { openDoor: () => new Promise((done) => { opened = performance.now(); setTimeout(done, still() ? 0 : 560); }) };
}
