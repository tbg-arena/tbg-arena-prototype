// 탭 위 그림 띠 (260×96): 콜아웃 = 청코너 · 홍코너, 기록 = 훈련장, 랭킹 = 시상대, 커리어 = 트로피 벽
// 선수는 모두 실제 회원이 입은 모습 (figure.js baseURL). 화면은 bandView(글자)로 자리를 만들고 mountBand 로 그린다
import { mkCanvas } from '../../arena/util.js';
import { baseURL } from '../../arena/figure.js';
import { pen, poly, load, canvasOf, person, bricks, loop, still, RED_BRICK } from '../../arena/pixel-kit.js';
import { renderBag, renderFurniture, renderTrophy } from '../room/art.js';

const W = 260, H = 96;
export const bandView = (inner = '') => `<div class="band"><canvas id="bandCv" width="${W}" height="${H}" aria-hidden="true"></canvas>${inner}</div>`;

const ropes = (f, y, gap, x = 0, w = W) => ['#faefe6', '#d12a48', '#faefe6'].forEach((k, i) => f(x, y + i * gap, w, 1, k));
const lamp = (g, x, bottom, half) => { const f = pen(g); f(x, 0, 1, 5, '#0c0d1c'); f(x - 6, 5, 13, 3, '#e8b64c'); f(x - 4, 8, 9, 1, '#fff3d0'); poly(g, [[x - 5, 9], [x + 6, 9], [x + half, bottom], [x - half, bottom]], 'rgba(255,226,160,.16)'); };

const BACK = {
  callout(g) {
    const f = pen(g);
    poly(g, [[0, 0], [140, 0], [118, H], [0, H]], '#24508c'); poly(g, [[140, 0], [W, 0], [W, H], [118, H]], '#a3243c');
    poly(g, [[0, 0], [60, 0], [38, H], [0, H]], '#1e4478'); poly(g, [[212, 0], [W, 0], [W, H], [190, H]], '#8b1c32');
    poly(g, [[138, 0], [142, 0], [120, H], [116, H]], '#f2c063');
    ropes(f, 30, 14); f(0, 78, W, 18, '#d8d4cd'); f(0, 78, W, 2, '#85817b');
    f(8, 24, 5, 58, '#17305a'); f(8, 24, 5, 6, '#7db3ee'); f(247, 24, 5, 58, '#5c1020'); f(247, 24, 5, 6, '#ff8596');
  },
  record(g) {
    const f = pen(g);
    f(0, 0, W, 70, '#c2833f'); f(0, 0, W, 6, '#7a4a26');
    for (let x = 0; x < W; x += 20) f(x, 6, 1, 64, '#b4783a');
    f(0, 46, W, 2, '#f1e4cc'); f(0, 48, W, 22, '#e6d3ae'); for (let x = 10; x < W; x += 20) f(x, 48, 1, 22, '#d3bd92');
    f(0, 70, W, 26, '#b4774c'); for (let y = 76; y < H; y += 7) f(0, y, W, 1, '#945d39'); f(0, 69, W, 2, '#6b4227');
    f(96, 12, 44, 26, '#5c3a26'); f(98, 14, 40, 22, '#24463a'); for (let i = 0; i < 3; i++) f(102, 18 + i * 5, [26, 18, 30][i], 1, '#dfe9d6');
    lamp(g, 40, 90, 34); lamp(g, 184, 92, 42);
    poly(g, [[156, 82], [214, 82], [222, 94], [148, 94]], '#c93350');
  },
  rank(g) {
    const f = pen(g);
    f(0, 0, W, H, '#4a1f33'); for (let i = 0; i < 60; i++) f((i * 71) % W, (i * i * 13) % 70, i % 5 ? 1 : 2, 1, ['#f2c063', '#7db3ee', '#ff8596', '#fffaf0'][i % 4]);
    for (const [x, s] of [[0, 1], [W, -1]]) for (let i = 0; i < 4; i++) poly(g, [[x + s * i * 9, 0], [x + s * (i + 1) * 9, 0], [x + s * (i * 6 + 6), H], [x + s * i * 6, H]], i % 2 ? '#a3243c' : '#c73350');
    f(0, 0, W, 7, '#7d1a2e'); for (let x = 0; x < W; x += 12) f(x + 2, 7, 8, 3, '#7d1a2e');
    poly(g, [[118, 0], [142, 0], [182, H], [78, H]], 'rgba(255,236,170,.2)');
    [[40, 82, 60, '#9aa7bd', '#c9d4e6'], [100, 74, 60, '#d99c35', '#ffd98a'], [160, 87, 60, '#a8683f', '#d39364']].forEach(([x, y, w, k, top]) => { f(x, y, w, H - y, k); f(x, y, w, 2, top); });
  },
  career(g) {
    const f = pen(g);
    bricks(g, 0, 0, W, 74, RED_BRICK); f(0, 0, W, 4, '#3a2422'); f(0, 74, W, 22, '#8a5a3a'); f(0, 74, W, 2, '#c08a58'); for (let y = 82; y < H; y += 7) f(0, y, W, 1, '#6f4529');
    f(124, 50, 122, 4, '#c08a58'); f(124, 54, 122, 2, '#5c3a26'); f(132, 56, 3, 6, '#5c3a26'); f(236, 56, 3, 6, '#5c3a26');
    [['cup', 'gold', 132], ['belt', 'gold', 154], ['medal', 'silver', 182], ['cup', 'silver', 202], ['belt', 'bronze', 222]].forEach(([kind, tier, x]) => { const c = canvasOf(renderTrophy({ kind, tier })); g.drawImage(c, x, 50 - c.height); });
    for (const [x, k] of [[132, '#24508c'], [160, '#c2833f'], [188, '#d99c35'], [216, '#a3243c']]) { f(x, 10, 20, 20, '#3a2422'); f(x + 2, 12, 16, 16, k); f(x + 6, 16, 8, 6, '#fffaf0'); f(x + 5, 24, 10, 1, '#fffaf0'); }
    lamp(g, 58, 90, 40);
    poly(g, [[24, 84], [92, 84], [100, 94], [16, 94]], '#24508c');
  },
};
const props = {
  record: () => [[22, 6, canvasOf(renderBag({ body: '#c73350', band: '#2c262c', surface: 'leather' }))], [58, 2, canvasOf(renderBag({ body: '#e8b64c', band: '#343237', surface: 'leather' }))], [214, 64, canvasOf(renderFurniture({ style: 'weights', body: '#2f3336', accent: '#c73350' }))]],
};
// 선 자리 [x, 발 높이, 왼쪽을 봄] — people 순서대로
const SPOTS = { callout: [[66, 92, true], [158, 92]], record: [[166, 92]], rank: [[112, 88], [52, 95], [172, 98]], career: [[40, 92]] };

const backs = new Map();
export async function mountBand(kind, people) {
  const cv = document.getElementById('bandCv');
  if (!cv) return;
  if (!backs.has(kind)) {
    const c = mkCanvas(W, H), g = c.getContext('2d');
    g.imageSmoothingEnabled = false; BACK[kind](g);
    for (const [x, y, img] of props[kind]?.() || []) g.drawImage(img, x, y);
    backs.set(kind, c);
  }
  cv.getContext('2d').drawImage(backs.get(kind), 0, 0); // 선수 그림을 기다리는 동안 까맣게 비지 않게 배경부터
  const imgs = await Promise.all(people.slice(0, SPOTS[kind].length).map((p) => p && load(baseURL(p))));
  if (!cv.isConnected) return;
  const g = cv.getContext('2d');
  loop(cv, 480, (tick) => {
    g.imageSmoothingEnabled = false; g.drawImage(backs.get(kind), 0, 0);
    imgs.forEach((img, i) => { const [x, y, flip] = SPOTS[kind][i]; person(g, img, x, y + (still() ? 0 : (tick + i) % 2), flip); });
  });
}
