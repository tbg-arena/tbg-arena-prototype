// 도트 장면 도구 (홈 체육관 · 탭 위 그림 띠 · 로그인 거리가 같이 씀)
import { mkCanvas } from './util.js';

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const pen = (g) => (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
export const poly = (g, points, color) => { g.fillStyle = color; g.beginPath(); points.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); };

// 그림 불러오기: 같은 주소는 한 번만 (탭이 4초마다 다시 그려져도 깜빡이지 않게)
const images = new Map();
export function load(src) {
  if (!images.has(src)) images.set(src, new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => { images.delete(src); done(null); }; i.src = src; }));
  return images.get(src);
}
export const poseSrc = (name) => `/img/pose/${name}.png`;
// room/art.js 가 돌려주는 점 배열 → canvas
export const canvasOf = ({ w, h, data }) => { const c = mkCanvas(w, h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0); return c; };
// 어둡게: 색은 그대로 두고 밝기만 k 배 (투명한 곳은 그대로)
export function dim(src, k) {
  const c = mkCanvas(src.width, src.height), g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(14,11,10,${1 - k})`; g.fillRect(0, 0, c.width, c.height);
  return c;
}
// 정면 그림(img/pose, figure.js baseURL): 그림의 한 점이 2칸이라 절반 크기로 그리면 장면과 점 크기가 같다. y = 발 높이
export function person(g, img, x, y, flip) {
  if (!img) return;
  const w = img.width >> 1, h = img.height >> 1;
  pen(g)(x + 3, y - 2, 31, 3, 'rgba(20,10,8,.4)');
  g.save(); if (flip) { g.translate(x * 2 + w, 0); g.scale(-1, 1); } g.drawImage(img, x, y - h, w, h); g.restore();
}
export function bricks(g, x0, y0, w, h, [wall, line, light, dark]) {
  const f = pen(g);
  g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  f(x0, y0, w, h, wall);
  for (let y = y0, r = 0; y < y0 + h; y += 6, r++) {
    f(x0, y, w, 1, line);
    for (let x = x0 - (r % 2 ? 0 : 7); x < x0 + w; x += 14) { f(x, y, 1, 6, line); const q = (x * 7 + y * 13) % 17; if (q === 1 || q === 2) f(x + 1, y + 1, 13, 5, q > 1 ? light : dark); }
  }
  g.restore();
}
export const RED_BRICK = ['#8a4038', '#6d302b', '#9c4d43', '#783630'];

// 화면에 붙은 동안만 되풀이해서 그리기 (화면을 다시 그리면 앞 canvas 는 떨어져 나가 저절로 멈춤)
export function loop(cv, ms, draw) {
  let tick = 0;
  draw(tick);
  if (still()) return;
  const id = setInterval(() => { if (!cv.isConnected) return clearInterval(id); draw(++tick); }, ms);
}
