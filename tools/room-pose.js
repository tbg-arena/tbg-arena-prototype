// AI 로 받은 히트맨 그림체 동작 그림(마젠타 배경 · 가로로 칸이 늘어선 큰 그림) → 히트맨 시트와 같은 102×67 칸 띠 PNG
//   node tools/room-pose.js <받은 그림.png> <내보낼 파일.png> [가장 큰 칸 키, 기본 42]
//   칸 나누기: 그림이 없는 세로 줄이 20점 이상 이어지면 칸 경계 / 크기: 가장 큰 칸 키가 서기 칸 키(42점)가 되게 줄임
//     서 있지 않은 동작은 키를 직접 줌 (앉기 ≈ 32, 눕기 ≈ 14 — 결과를 보고 서기 캐릭터와 크기가 맞게 조정)
//   점 하나 = 줄인 크기 칸 안에서 가장 많은 색 (히트맨 11색 + 덤벨 회색 중 가장 가까운 색으로 맞춤) — 그래야 customize 가 회원 옷 색으로 바꿔 칠함
//   발 기준점(발 가운데 · 바닥 다음 줄)은 칸마다 CW/2, 61 에 맞춘다 (scene.js 가 시트와 같은 방법으로 다시 잰다)
const fs = require('fs');
const zlib = require('zlib');

const CW = 102, CH = 67, TALL = 42, FOOT_Y = 61, GAP = 20;
const PALETTE = [
  '#181526', '#ffce93', '#dd855c', '#b74f49', '#b51d38', '#7d1b49', '#225c99', '#1e2370', '#b9d3d6', '#87a0ae', '#faefe6', // 히트맨 11색
  '#2c2f33', '#4b5054', '#7b8185', // 덤벨 (customize 가 건드리지 않는 회색)
].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const BG = [255, 0, 255];

function decode(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG 가 아님');
  let w, h, type, idat = [];
  for (let p = 8; p < buf.length;) {
    const len = buf.readUInt32BE(p), name = buf.toString('ascii', p + 4, p + 8), body = buf.subarray(p + 8, p + 8 + len);
    if (name === 'IHDR') {
      w = body.readUInt32BE(0); h = body.readUInt32BE(4); type = body[9];
      if (body[8] !== 8 || ![2, 6].includes(type) || body[12]) throw new Error('8비트 RGB · RGBA, 인터레이스 없는 PNG 만 됨');
    }
    if (name === 'IDAT') idat.push(body);
    p += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, stride = w * bpp, raw = zlib.inflateSync(Buffer.concat(idat)), out = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      line[i] = (line[i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
    }
    for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) out[(y * w + x) * 4 + k] = k < bpp ? line[x * bpp + k] : 255;
    prev = line;
  }
  return { w, h, data: out };
}
function encode({ w, h, data }) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) data.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const crc = (b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4), r = Buffer.alloc(4), td = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); r.writeUInt32BE(crc(td)); return Buffer.concat([l, td, r]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// 가장 가까운 색 번호 (-1 = 배경)
const near = (r, g, b) => {
  let best = -1, bd = (r - BG[0]) ** 2 + (g - BG[1]) ** 2 + (b - BG[2]) ** 2;
  PALETTE.forEach(([pr, pg, pb], i) => { const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2; if (d < bd) { bd = d; best = i; } });
  return best;
};

function convert(img, tall = TALL) {
  const { w, h, data } = img, idx = new Int8Array(w * h);
  for (let i = 0; i < w * h; i++) idx[i] = near(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  const used = (x) => { for (let y = 0; y < h; y++) if (idx[y * w + x] >= 0) return true; return false; };
  // 칸 나누기
  const frames = [];
  for (let x = 0, run = GAP; x < w; x++) {
    if (used(x)) { if (run >= GAP) frames.push({ l: x, r: x }); frames.at(-1).r = x; run = 0; } else run++;
  }
  for (const f of frames) {
    f.t = h; f.b = -1;
    for (let y = 0; y < h; y++) for (let x = f.l; x <= f.r; x++) if (idx[y * w + x] >= 0) { f.t = Math.min(f.t, y); f.b = Math.max(f.b, y); }
  }
  const s = Math.max(...frames.map((f) => f.b - f.t + 1)) / tall;
  const out = { w: CW * frames.length, h: CH, data: Buffer.alloc(CW * frames.length * CH * 4) };
  frames.forEach((f, n) => {
    // 발 가운데: 바닥에서 점 3줄 높이 안의 그림 가로 평균
    let sx = 0, c = 0;
    for (let y = Math.round(f.b - 3 * s); y <= f.b; y++) for (let x = f.l; x <= f.r; x++) if (idx[y * w + x] >= 0) { sx += x; c++; }
    const fx = sx / c, fy = f.b + 1;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const x0 = fx + (x - CW / 2) * s, y0 = fy + (y - FOOT_Y) * s, votes = new Map();
      for (let yy = Math.floor(y0); yy < y0 + s; yy++) for (let xx = Math.floor(x0); xx < x0 + s; xx++) {
        if (xx < f.l - 2 || xx > f.r + 2 || yy < 0 || yy >= h) continue; // 옆 칸 그림은 안 셈
        const k = idx[yy * w + xx]; votes.set(k, (votes.get(k) || 0) + 1);
      }
      const k = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1;
      if (k < 0) continue;
      const o = (y * out.w + n * CW + x) * 4;
      out.data[o] = PALETTE[k][0]; out.data[o + 1] = PALETTE[k][1]; out.data[o + 2] = PALETTE[k][2]; out.data[o + 3] = 255;
    }
  });
  return { out, frames: frames.length, scale: s };
}

if (require.main === module) {
  const [src, dst, tall] = process.argv.slice(2);
  if (!src || !dst) { console.error('사용법: node tools/room-pose.js <받은 그림.png> <내보낼 파일.png>'); process.exit(1); }
  if (tall && !(Number(tall) > 0)) { console.error('키는 양수 (점 단위)'); process.exit(1); }
  const { out, frames, scale } = convert(decode(fs.readFileSync(src)), tall ? Number(tall) : TALL);
  fs.writeFileSync(dst, encode(out));
  console.log(`${frames}칸 · 줄임 ${scale.toFixed(2)}배 → ${dst} (${out.w}×${out.h})`);
}
module.exports = { decode, encode, convert };
