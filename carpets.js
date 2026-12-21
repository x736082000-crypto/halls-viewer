// 地毯圖案:用 canvas 畫出上下左右都能無縫接續的貼圖,顏色在 config.js 設定。
import * as THREE from 'three';
const N = 1024, TAU = Math.PI * 2;
const rng = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0, (s ^ (s >>> 13)) >>> 0) / 4294967296);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

const draw = {
  // 流線波紋
  wave(g, c, r) {
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = c[1 + i % (c.length - 1)]; g.lineWidth = 3 + 9 * r(); g.globalAlpha = 0.35 + 0.5 * r();
      const y0 = i / 26 * N, a = 46, p = i * 0.22;
      for (const o of [-N, 0, N]) { g.beginPath(); for (let x = -8; x <= N + 8; x += 8) g.lineTo(x, y0 + o + a * Math.sin(x / N * TAU + p) + a * 0.5 * Math.sin(x / N * TAU * 2 - p * 2)); g.stroke(); }
    }
  },
  // 碎點短線
  fleck(g, c, r) {
    for (let i = 0; i < 1500; i++) {
      const x = r() * N, y = r() * N, l = 10 + 40 * r(), a = r() < 0.75 ? 0.5 : 2.1;
      g.strokeStyle = c[1 + Math.floor(r() * (c.length - 1))]; g.lineWidth = 2 + 4 * r(); g.globalAlpha = 0.35 + 0.6 * r();
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + l * Math.cos(a), y + oy + l * Math.sin(a)); g.stroke(); }
    }
  },
  // 同心圓交疊
  ring(g, c) {
    const s = N / 4;
    for (let j = -1; j <= 9; j++) for (let i = -1; i <= 5; i++) {
      const x = (i + (j & 1) / 2) * s, y = j * s / 2;
      for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x, y, s * 0.5 * (1 - k * 0.19), 0, TAU); g.fillStyle = c[k % c.length]; g.fill(); }
    }
  },
  // 沖孔板:圓孔 8 x 8,colors = [板面 (白 = 不改變木色), 孔]
  holes(g, c) { const s = N / 8; g.fillStyle = c[1]; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { g.beginPath(); g.arc((i + 0.5) * s, (j + 0.5) * s, s * 0.25, 0, TAU); g.fill(); } },
  // 菱格線
  diamond(g, c) {
    const s = N / 4; g.globalAlpha = 0.9;
    for (const [w, col, o] of [[26, c[1], 0], [5, c[2], 0], [4, c[2], s / 2]]) { g.lineWidth = w; g.strokeStyle = col;
      for (let i = -5; i <= 9; i++) for (const d of [1, -1]) { g.beginPath(); g.moveTo(i * s + o, d > 0 ? 0 : N); g.lineTo(i * s + o + N, d > 0 ? N : 0); g.stroke(); } }
  },
  // 雲紋:週期性的正弦疊加,分層上色
  cloud(g, c, r) {
    const im = g.getImageData(0, 0, N, N), C = c.map(rgb), W = Array.from({ length: 14 }, () => [Math.round(r() * 8 - 4), Math.round(r() * 8 - 4), r() * TAU, 0.4 + r()]);
    const tb = W.map(([a, b, p]) => [Float32Array.from({ length: N }, (_, x) => a * x / N * TAU + p), Float32Array.from({ length: N }, (_, y) => b * y / N * TAU)]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = 0; for (let k = 0; k < 14; k++) v += W[k][3] * Math.sin(tb[k][0][x] + tb[k][1][y]);
      const q = (v * 0.22 + 8) * C.length / 2, i = Math.floor(q), f = Math.min(1, Math.max(0, (q - i - 0.42) / 0.16)), A = C[i % C.length], B = C[(i + 1) % C.length], o = (y * N + x) * 4;
      for (let k = 0; k < 3; k++) im.data[o + k] = A[k] + (B[k] - A[k]) * f;
    }
    g.putImageData(im, 0, 0);
  },
};
const cache = new Map();
const setup = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export function carpet({ type, colors, src, size }) {
  const key = src ?? type + colors;
  if (!cache.has(key) && type === 'image') cache.set(key, setup(new THREE.TextureLoader().load(src)));   // 型錄實品圖
  if (!cache.has(key)) {
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d', { willReadFrequently: type === 'cloud' }); g.fillStyle = colors[0]; g.fillRect(0, 0, N, N); draw[type](g, colors, rng(7));
    cache.set(key, setup(new THREE.CanvasTexture(cv)));
  }
  return { map: cache.get(key), size };
}
// 面板上的小色樣
export const swatch = (def) => def.src ?? carpet(def).map.image.toDataURL('image/jpeg', 0.6);
