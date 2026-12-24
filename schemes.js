// 天花與牆面方案的造型。座標一律用 SketchUp 的 (x, y, z) 公尺,最後才換成 three.js 的 Y 朝上。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const rng = (s) => () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };
const V = (x, y, z) => new THREE.Vector3(x, z, -y);

// 把很多小零件依材質收集起來,最後每種材質合併成一個 mesh
export class Kit {
  constructor() { this.b = {}; }
  add(mat, g) { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); (this.b[mat] ??= []).push(g); }
  box(mat, x0, y0, z0, x1, y1, z1, M) {
    const g = new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0).translate((x0 + x1) / 2, (z0 + z1) / 2, M ? (y0 + y1) / 2 : -(y0 + y1) / 2);
    this.add(mat, M ? g.applyMatrix4(M) : g);   // 給 M 時:x = 沿牆、y = 出牆、z = 高
  }
  // 由函式產生的曲面 f(u, v) -> Vector3;flat = 折面
  // tone(u, v) = 頂點色 (同一材質的零件要嘛都給、要嘛都不給)
  surf(mat, nu, nv, f, flat, tone) {
    const p = [], ix = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(i / nu, j / nv).toArray());
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ix.push(a, b, d, a, d, c); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    if (tone) { const c = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = tone(i / nu, j / nv); c.push(q, q, q); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
    if (flat) g = g.toNonIndexed(); g.computeVertexNormals(); this.add(mat, g);
  }
  tris(mat, pts) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((v) => v.toArray()), 3)); g.computeVertexNormals(); this.add(mat, g); }
  build(material) {
    const grp = new THREE.Group();
    for (const [k, l] of Object.entries(this.b)) { const m = new THREE.Mesh(mergeGeometries(l), material(k)); m.receiveShadow = true; m.userData.mat = k; grp.add(m); }
    return grp;
  }
}

// ---------- 牆面 ----------
// 每段牆:M = 牆面座標 (x 沿牆、y 高、z 出牆);o = 沿牆的世界位置,讓相鄰牆段的紋理接得起來
function walls(data) {
  return data.faces.map((f) => {
    let { a, b } = f; const n = f.nrm; let t = [b[0] - a[0], b[1] - a[1]]; const L = Math.hypot(...t); t = t.map((v) => v / L);
    if (Math.abs(n[0] - t[1]) + Math.abs(n[1] + t[0]) > 0.1) { [a, b] = [b, a]; t = t.map((v) => -v); }
    const M = new THREE.Matrix4().makeBasis(V(t[0], t[1], 0), V(0, 0, 1), V(n[0], n[1], 0)).setPosition(V(a[0], a[1], 0));
    return { L, M, z0: Math.max(0, f.z0), z1: f.z1, o: a[0] * t[0] + a[1] * t[1], a, t, n, name: f.n };
  });
}
// 沿牆以固定間距排列;間距對齊世界座標,跨牆段連續
const along = (w, p, width, fn) => { for (let k = Math.ceil((w.o + width / 2) / p); k * p <= w.o + w.L - width / 2; k++) fn(k * p - w.o, k); };
// 把同一平面上首尾相接的牆段併成一段 (小廳的牆在模型裡是一片片 1.2 m 的壁板)
function joined(W) {
  const out = [], end = (w) => [w.a[0] + w.t[0] * w.L, w.a[1] + w.t[1] * w.L], near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01;
  for (const s of W) { let w = { ...s }, i;
    const mate = (o) => o.z0 === w.z0 && o.z1 === w.z1 && Math.hypot(o.n[0] - w.n[0], o.n[1] - w.n[1]) < 1e-3 && (near(end(o), w.a) || near(end(w), o.a));
    while ((i = out.findIndex(mate)) >= 0) { const [o] = out.splice(i, 1), f = near(end(o), w.a) ? o : w; w = { ...f, L: o.L + w.L }; }
    out.push(w); }
  return out;
}
const P3 = (w, x, y, d) => new THREE.Vector3(x, y, d).applyMatrix4(w.M);

const WALL = {
  none() {},
  // 直向木肋:深度沿牆起伏
  ribs(K, W, { pitch, width, depth, wave = 0 }) {
    for (const w of W) along(w, pitch, width, (x, k) => { const d = depth * (1 - wave * (0.5 + 0.5 * Math.sin(k * 0.21) * Math.cos(k * 0.077)));
      K.box('main', x - width / 2, 0, w.z0, x + width / 2, d, w.z1, w.M); });
  },
  // 連續波浪曲面
  wave(K, W, { depth }) {
    for (const w of W) { const nu = Math.max(2, Math.ceil(w.L / 0.16)), nv = Math.max(2, Math.ceil((w.z1 - w.z0) / 0.2));
      const d = (x, z) => 0.02 + depth * (0.5 + 0.5 * Math.sin((x + w.o) * 0.75 + 1.3 * Math.sin(z * 0.62)) * Math.cos(z * 0.9 + (x + w.o) * 0.13));
      const e = 0.0005; // 最外圈貼回牆面,把邊緣封起來
      K.surf('main', nu + 2, nv + 2, (u, v) => { const i = Math.round(u * (nu + 2)) - 1, j = Math.round(v * (nv + 2)) - 1, rim = i < 0 || j < 0 || i > nu || j > nv;
        const x = Math.min(nu, Math.max(0, i)) / nu * w.L, z = w.z0 + Math.min(nv, Math.max(0, j)) / nv * (w.z1 - w.z0); return P3(w, x, z, rim ? e : d(x, z)); });
    }
  },
  // 岩棉吸音板:直向貼牆,每一直條同色、深淺交錯,板縫露出深色底;板位對齊世界座標,跨牆段連續
  // w 板寬、h 板高、depth 板厚、joint 縫寬、order 顏色順序 (循環)
  slabs(K, W, { w: pw, h, depth, joint, order }) {
    const cuts = (from, len, p) => { const c = [0]; for (let k = Math.ceil((from + 0.1) / p); k * p < from + len - 0.1; k++) c.push(k * p - from); return [...c, len]; }; // 剩不到 100 mm 的窄條併入相鄰的板
    for (const w of W) { const X = cuts(w.o, w.L, pw), Z = cuts(w.z0, w.z1 - w.z0, h), g = joint / 2;
      for (let i = 1; i < X.length; i++) { const k = Math.floor((w.o + (X[i - 1] + X[i]) / 2) / pw), n = order.length;
        for (let j = 1; j < Z.length; j++) K.box(order[((k % n) + n) % n], X[i - 1] + g, 0, w.z0 + Z[j - 1] + g, X[i] - g, depth, w.z0 + Z[j] - g, w.M); } }
  },
  // 大廳 A:木皮大板。每跨略帶斜度 (靠舞台側凸出),跨間留深色縫,每跨再分數片;band 範圍內,中段是沖孔吸音板
  // bay 跨寬、split 片寬、d0 / d1 後側與舞台側的凸出、reveal 跨縫、seam 板縫、wash 頂部洗牆光強度
  // band:y0-y1 前後範圍、lo = 下緣高度折線 [[y, z], ...]、h 帶高、rim 沖孔區四周留邊
  // top:天花高度 (不寫 = 大廳的天花高度線)、lamp:洗牆燈 [離牆, 半徑]
  veneer(K, W, { bay, split, d0, d1, reveal, seam, wash, band, top: flat, lamp = [0.38, 0.05] }, data) {
    const top = flat ? [[0, flat], [99, flat]] : ceilLine(data);
    for (const w of joined(W)) { const n = Math.max(1, Math.round(w.L / bay)), L = w.L / n, side = Math.abs(w.t[1]) > 0.5, Y = (x) => w.a[1] + w.t[1] * x;
      for (let i = 0; i < n; i++) { const X0 = i * L + reveal / 2, X1 = (i + 1) * L - reveal / 2, XL = X1 - X0, m = (X0 + X1) / 2;
        const D = (x) => { const f = (x - X0) / XL; return side ? d0 + (d1 - d0) * (w.t[1] < 0 ? f : 1 - f) : d0; }, zt = Math.min(w.z1, lerpAt(top, Y(m)));
        const glow = (x, z) => { const h = Math.max(0, zt - z), s = (x - m) / (0.3 + 0.42 * h); return 0.86 + wash * Math.exp(-h / 1.9) * Math.exp(-s * s); }; // 燈在跨中央上方,往下散開
        // 一片板:左右 xa-xb、上下緣是折線函式
        const piece = (mat, xa, xb, lo, hi) => { const P = (u, v, k) => { const x = xa + (xb - xa) * u, z = lo(x) + (hi(x) - lo(x)) * v; return [P3(w, x, z, D(x) * k), glow(x, z)]; }, nv = Math.max(1, Math.ceil((hi(xa) - lo(xa)) / 0.35)), nu = xb - xa > 0.3 ? 5 : 1;
          K.surf(mat, nu, nv, (u, v) => P(u, v, 1)[0], false, (u, v) => P(u, v, 1)[1]);
          if (mat !== 'main') return;
          for (const u of [0, 1]) K.surf('main', 1, nv, (k, v) => P(u, v, k)[0], false, (k, v) => P(u, v, 1)[1] * 0.8);
          for (const v of [0, 1]) K.surf('main', nu, 1, (u, k) => P(u, v, k)[0], false, (u) => P(u, v, 1)[1] * 0.8); };
        const c = (z) => () => z, g = seam / 2, k = Math.max(1, Math.round(XL / split)), holes = band && side && Math.abs(w.n[0]) > 0.99 && Y(m) > band.y0 && Y(m) < band.y1 && lerpAt(band.lo, Y(m)) > w.z0 + 0.1;
        for (let j = 0; j < k; j++) { const xa = X0 + XL * j / k + (j ? g : 0), xb = X0 + XL * (j + 1) / k - (j < k - 1 ? g : 0);
          if (!holes) { piece('main', xa, xb, c(w.z0), c(w.z1)); continue; }
          const lo = (x) => lerpAt(band.lo, Y(x)), hi = (x) => lo(x) + band.h, r = band.rim, o = (f, q) => (x) => f(x) + q;
          piece('main', xa, xb, c(w.z0), o(lo, -g)); piece('main', xa, xb, o(hi, g), c(w.z1));                       // 沖孔帶的下方與上方
          piece('main', xa, xb, o(lo, g), o(lo, r)); piece('main', xa, xb, o(hi, -r), o(hi, -g));                     // 沖孔區的四邊留邊
          piece('main', xa, xa + r, o(lo, r), o(hi, -r)); piece('main', xb - r, xb, o(lo, r), o(hi, -r));
          piece('perf', xa + r, xb - r, o(lo, r), o(hi, -r)); }
        if (wash) { const q = P3(w, m, zt - 0.015, lamp[0]); K.add('light', new THREE.CylinderGeometry(lamp[1], lamp[1], 0.02, 14).translate(q.x, q.y, q.z)); }
      } }
  },
  // 錯縫布面板:三種色階、厚薄不一
  bricks(K, W, { w: pw, h, depth }) {
    for (const w of W) for (let j = 0; w.z0 + j * h < w.z1 - 0.05; j++) {
      const y0 = w.z0 + j * h + 0.008, y1 = Math.min(w.z1, w.z0 + (j + 1) * h) - 0.008, row = Math.round((w.z0 + j * h) / h), off = (row % 2) * pw / 2;
      for (let k = Math.floor((w.o - off) / pw); k * pw + off < w.o + w.L; k++) {
        const x0 = Math.max(0, k * pw + off - w.o) + 0.008, x1 = Math.min(w.L, (k + 1) * pw + off - w.o) - 0.008, q = Math.abs((k * 7 + row * 5) % 6);
        if (x1 - x0 > 0.03) K.box(['main', 'main', 'main', 'alt', 'alt', 'accent'][q], x0, 0, y0, x1, depth * (0.55 + 0.45 * ((q * 3) % 4) / 3), y1, w.M);
      } }
  },
  // 小廳 C:深色沖孔吸音板,上下兩段,四周留實邊;頂部洗牆光;壁掛喇叭
  // w 板寬、split 上下段分縫高度、depth 板厚、joint 縫寬、rim 沖孔區留邊、y0 沖孔從這裡開始 (舞台內用素板)、top 天花高度、lamp 洗牆燈 [離牆, 半徑]、speakers 喇叭 [[y, z], ...]
  charcoal(K, W, { w: pw, split, depth: d, joint, rim, y0, top, wash, lamp, speakers }) {
    for (const w of joined(W)) { const n = Math.max(1, Math.round(w.L / pw)), a = w.L / n, g = joint / 2, zt = Math.min(top, w.z1), nl = Math.max(1, Math.round(w.L / (2 * pw))), lit = w.L > 1 && w.z1 > top - 0.1, side = Math.abs(w.n[0]) > 0.99;
      const glow = (x, z) => { if (!lit) return 1; const h = Math.max(0, zt - z), c = w.L / nl; let q = 0; for (let i = 0; i < nl; i++) { const s = (x - (i + 0.5) * c) / (0.25 + 0.4 * h); q += Math.exp(-s * s); } return 0.9 + wash * q * Math.exp(-h / 1.3); };
      const face = (mat, xa, xb, za, zb, e) => K.surf(mat, Math.max(1, Math.ceil((xb - xa) / 0.15)), Math.max(1, Math.ceil((zb - za) / 0.2)), (u, v) => P3(w, xa + (xb - xa) * u, za + (zb - za) * v, e), false, (u, v) => glow(xa + (xb - xa) * u, za + (zb - za) * v));
      const Z = [w.z0, ...(split > w.z0 + 0.2 && split < w.z1 - 0.2 ? [split] : []), w.z1];
      for (let i = 0; i < n; i++) for (let j = 1; j < Z.length; j++) { const xa = i * a + g, xb = (i + 1) * a - g, za = Z[j - 1] + g, zb = Z[j] - g, y = w.a[1] + w.t[1] * (xa + xb) / 2;
        K.box('edge', xa, 0, za, xb, d - 0.002, zb, w.M); face('main', xa, xb, za, zb, d);
        if (y > y0 && xb - xa > 0.4 && zb - za > 0.4) face('perf', xa + rim, xb - rim, za + rim, zb - rim, d + 0.002); }
      if (lit) for (let i = 0; i < nl; i++) { const q = P3(w, (i + 0.5) * w.L / nl, zt - 0.012, lamp[0]); if (-q.z > y0) K.add('light', new THREE.CylinderGeometry(lamp[1], lamp[1], 0.016, 14).translate(q.x, q.y, q.z)); }
      if (side) for (const [y, z] of speakers) { const x = (y - w.a[1]) * w.t[1]; if (x < 0.2 || x > w.L - 0.2 || z > w.z1 || z - 0.25 < w.z0) continue; K.box('speaker', x - 0.03, d, z - 0.05, x + 0.03, d + 0.1, z + 0.05, w.M);
        K.add('speaker', new THREE.BoxGeometry(0.24, 0.42, 0.2).rotateX(0.14).translate(x, z, d + 0.2).applyMatrix4(w.M)); K.add('grille', new THREE.BoxGeometry(0.2, 0.38, 0.006).translate(0, 0, 0.103).rotateX(0.14).translate(x, z, d + 0.2).applyMatrix4(w.M)); } }
  },
  // 木皮壁板,板縫嵌金屬條,底部深色踢腳
  panels(K, W, { w: pw, depth }) {
    for (const w of W) { const n = Math.max(1, Math.round(w.L / pw)), a = w.L / n, low = w.z0 < 0.05, y0 = low ? 0.12 : w.z0;
      if (low) K.box('dark', 0, 0, 0, w.L, depth * 0.6, 0.12, w.M);
      for (let i = 0; i < n; i++) { K.box('main', i * a + 0.01, 0, y0, (i + 1) * a - 0.01, depth, w.z1, w.M); if (i) K.box('accent', i * a - 0.01, 0, y0, i * a + 0.01, depth * 0.7, w.z1, w.M); } }
  },
  // 布面軟包
  pads(K, W, { cell, depth }) {
    for (const w of W) { const low = w.z0 < 0.05, y0 = low ? 0.12 : w.z0, nu = Math.max(1, Math.round(w.L / cell)), nv = Math.max(1, Math.round((w.z1 - y0) / cell)), a = w.L / nu, b = (w.z1 - y0) / nv;
      if (low) K.box('accent', 0, 0, 0, w.L, depth * 0.5, 0.12, w.M);
      const q = (t) => 1 - Math.abs(2 * t - 1) ** 7, s = (t) => 0.5 + 0.5 * Math.sin((t - 0.5) * Math.PI); // 四周圓、中間平
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) K.surf('main', 8, 8, (u, v) => P3(w, (i + s(u)) * a, y0 + (j + s(v)) * b, depth * (q(s(u)) * q(s(v))) ** 0.5)); }
  },
  // 半圓直紋板,腰線嵌金屬條
  flutes(K, W, { pitch, line }) {
    const r = pitch * 0.46;
    for (const w of W) { const low = w.z0 < 0.05, y0 = low ? 0.12 : w.z0;
      if (low) K.box('accent', 0, 0, 0, w.L, r * 0.9, 0.12, w.M);
      along(w, pitch, pitch * 0.9, (x) => K.surf('main', 7, 1, (u, v) => { const a = Math.PI * (1 - u); return P3(w, x + r * Math.cos(a), y0 + v * (w.z1 - y0), r * Math.sin(a) + 0.002); }));
      if (w.z0 < line && w.z1 > line) K.box('accent', 0, 0, line - 0.015, w.L, r + 0.012, line + 0.015, w.M); }
  },
};

// ---------- 天花 ----------
const rowsOf = (data) => { const m = new Map(); for (const c of data.ceil) if (c.n.startsWith('反射板')) m.set(c.min[1], c); return [...m.values()].sort((a, b) => a.min[1] - b.min[1]); };
const lerpAt = (L, y) => { let i = 1; while (i < L.length - 1 && L[i][0] < y) i++; const [a, za] = L[i - 1], [b, zb] = L[i]; return za + (zb - za) * Math.min(1, Math.max(0, (y - a) / (b - a))); }; // 折線 [[y, 值], ...] 內插
const ceilLine = (data) => rowsOf(data).flatMap((r) => [[r.min[1], r.z0], [r.max[1], r.z1]]); // 大廳天花底的高度線
// 牆邊的暗架平頂,內緣藏間接照明。rects = 平頂範圍、edges = 內緣線 [x0, y0, x1, y1, 往內的方向 x, y]、t 板厚、
// cove = [光帶寬, 高於板底]、bay 洗牆嵌燈間距、cut = 不裝燈的範圍
function coveRing(K, data, L, z, { rects, edges, t, cove: [cw, ch], bay, cut = [], pots = [] }) {
  const cuts = (a, b) => [a, ...L.map((q) => q[0]).filter((y, i, l) => y > a + 0.01 && y < b - 0.01 && l.indexOf(y) === i).sort((p, q) => p - q), b], P = (x, y, h) => V(x, y, z(y) + h);
  const quad = (m, a, b, c, d) => K.tris(m, [a, b, c, a, c, d]);
  for (const [x0, y0, x1, y1] of rects) { const Y = cuts(y0, y1);
    for (let i = 1; i < Y.length; i++) { const a = Y[i - 1], b = Y[i]; quad('border', P(x0, a, 0), P(x0, b, 0), P(x1, b, 0), P(x1, a, 0)); quad('border', P(x0, a, t), P(x1, a, t), P(x1, b, t), P(x0, b, t));
      for (const x of [x0, x1]) quad('border', P(x, a, 0), P(x, b, 0), P(x, b, t), P(x, a, t)); }
    for (const y of [y0, y1]) quad('border', P(x0, y, 0), P(x1, y, 0), P(x1, y, t), P(x0, y, t)); }
  for (const [x0, y0, x1, y1, dx, dy] of edges) { const Y = y1 > y0 ? cuts(y0, y1) : [y0, y1]; // 光帶:靠平頂最亮,往內漸暗
    for (let i = 1; i < Y.length; i++) K.surf('cove', 8, 1, (u, v) => { const o = cw * u - 0.06; return P((y1 > y0 ? x0 : x0 + (x1 - x0) * v) + dx * o, (y1 > y0 ? Y[i - 1] + (Y[i] - Y[i - 1]) * v : y0) + dy * o, ch); }, false, (u) => Math.exp(-3.2 * u) * (1 - u)); }
  for (const [x, y] of pots) K.add('light', new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14).translate(x, z(y) + 0.004, -y)); // 平頂嵌燈
  for (const s of joined(walls(data))) { const n = Math.max(1, Math.round(s.L / bay)); for (let i = 0; i < n; i++) { const q = P3(s, (i + 0.5) * s.L / n, 0, 0.42), y = -q.z; if (y > data.front + 0.3 && s.z1 > 9 && !inRect(cut, q.x, y)) K.add('light', new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14).translate(q.x, z(y) + 0.004, q.z)); } }
}
const inRect = (Z, x, y, m = 0) => Z.some(([x0, y0, x1, y1]) => x > x0 + m && x < x1 - m && y > y0 + m && y < y1 - m);

const CEIL = {
  // 大廳 A:矩形漂浮天花。全部同一尺寸的岩棉板,不裁切;每 group 排留一道燈槽,燈具只裝在槽內
  // size = 板 [左右, 前後, 厚]、gap = 板縫 [左右, 前後]、slot = 燈槽寬、drop = 板底低於原天花線、clear = 離側牆、skip = 不裝的範圍、pot = 筒燈 [半徑, 長]、bar = 線燈長
  islands(K, data, { size: [w, d, t], gap: [gx, gy], group, slot, y0, y1, half, clear, drop, skip: skip0 = [], pot: can, bar, shift = 0, ring }) {
    const skip = [...skip0, [-99, -9, 99, data.front ?? -9]];
    const L = ceilLine(data), z = (y) => lerpAt(L, y) - drop, G = group * d + (group - 1) * gy, n = Math.floor((y1 - y0 + slot) / (G + slot)), s = (y0 + y1 - n * (G + slot) + slot) / 2 + shift;
    if (ring) coveRing(K, data, L, z, ring);
    const wall = (y) => { let x = half; for (const { a, b, nrm } of data.faces) if (Math.abs(nrm[0]) > 0.5 && y >= Math.min(a[1], b[1]) && y <= Math.max(a[1], b[1])) x = Math.min(x, Math.abs(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]))); return x - clear; };
    const hit = (x0, a, x1, b) => skip.some((k) => x0 < k[2] && x1 > k[0] && a < k[3] && b > k[1]), m = Math.floor((2 * half + gx) / (w + gx) / 2) * 2, xs = Array.from({ length: m }, (_, i) => (i - (m - 1) / 2) * (w + gx));
    let count = 0;
    for (let g = 0; g < n; g++) { const g0 = s + g * (G + slot);
      for (let r = 0; r < group; r++) { const a = g0 + r * (d + gy), b = a + d, W = Math.min(wall(a), wall(b)), za = z(a), zb = z(b);
        for (const x of xs) { if (Math.abs(x) + w / 2 > W || hit(x - w / 2, a, x + w / 2, b)) continue; count++;
          K.add('main', new THREE.BoxGeometry(w, t, d).rotateX(Math.atan2(zb - za, d)).translate(x, (za + zb) / 2 + t / 2, -(a + b) / 2)); } }
      if (g === n - 1) break; const y = g0 + G + slot / 2, W = Math.min(wall(y - slot / 2), wall(y + slot / 2)), Z = z(y);                         // 燈槽:線燈對齊板中心、筒燈對齊板縫
      for (const x of xs) if (Math.abs(x) + w / 2 <= W && !hit(x - bar / 2, y - 0.1, x + bar / 2, y + 0.1)) { K.box('light', x - bar / 2, y - 0.025, Z + 0.02, x + bar / 2, y + 0.025, Z + 0.03); K.box('can', x - bar / 2 - 0.01, y - 0.035, Z + 0.03, x + bar / 2 + 0.01, y + 0.035, Z + 0.09); }
      for (let i = 0; i <= m; i++) { const x = (i - m / 2) * (w + gx); if (Math.abs(x) + can[0] > W || hit(x - 0.1, y - 0.1, x + 0.1, y + 0.1)) continue; K.add('can', new THREE.CylinderGeometry(can[0], can[0], can[1], 18).translate(x, Z + can[1] / 2, -y)); K.add('light', new THREE.CylinderGeometry(can[0] * 0.72, can[0] * 0.72, 0.006, 16).translate(x, Z - 0.001, -y)); } }
    K.count = count;
  },
  // 大廳 A:正方形漂浮板 (唯一規格、不裁切) + 牆邊同高程的暗架平頂收邊
  // size 板邊長、t 板厚、gap 間隔、edge 收邊寬 [左右與後側的下限, 舞台側]、omit 不裝板的範圍 (改做收邊)、cut 不做天花的範圍、every 每幾排一道燈、bay 洗牆燈間距 (與牆面跨距相同)
  tiles(K, data, { size: w, t, gap, edge, half, back, drop, omit = [], cut = [], every, pot: can, bar, bay }) {
    const L = ceilLine(data), z = (y) => lerpAt(L, y) - drop, F = data.front, p = w + gap, nx = Math.floor((2 * (half - edge[0]) - gap) / p), Y0 = F + edge[1] + gap, ny = Math.floor((back - edge[0] - Y0) / p + 1e-6);
    const X = Array.from({ length: nx }, (_, i) => (i - (nx - 1) / 2) * p - w / 2), Y = Array.from({ length: ny }, (_, j) => Y0 + j * p), hit = (R, x0, y0, x1, y1) => R.some((k) => x0 < k[2] && x1 > k[0] && y0 < k[3] && y1 > k[1]);
    const on = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && !hit(omit, X[i], Y[j], X[i] + w, Y[j] + w); let count = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (on(i, j)) { count++; const a = Y[j], za = z(a), zb = z(a + w);
      K.add('main', new THREE.BoxGeometry(w, t, w).rotateX(Math.atan2(zb - za, w)).translate(X[i] + w / 2, (za + zb) / 2 + t / 2, -(a + w / 2))); }
    // 收邊:扣掉每片板外擴一個間隔的範圍,剩下的都是平頂
    const uniq = (l) => [...new Set(l.map((v) => +v.toFixed(4)))].sort((a, b) => a - b), GX = uniq([-half, half, ...X.flatMap((x) => [x - gap, x, x + w, x + w + gap]), ...cut.flatMap((c) => [c[0], c[2]])]);
    const GY = uniq([F, back, ...Y.flatMap((y) => [y - gap, y, y + w, y + w + gap]), ...cut.flatMap((c) => [c[1], c[3]]), ...L.map((q) => q[0])].filter((y) => y >= F && y <= back));
    const open = (x, y) => { for (let j = 0; j < ny; j++) if (y > Y[j] - gap && y < Y[j] + w + gap) for (let i = 0; i < nx; i++) if (x > X[i] - gap && x < X[i] + w + gap && on(i, j)) return true; return hit(cut, x, y, x, y); };
    const quad = (a, b, c, d) => K.tris('border', [a, b, c, a, c, d]), slab = (x0, x1, y0, y1) => { const q = (x, y, h) => V(x, y, z(y) + h);
      quad(q(x0, y0, 0), q(x0, y1, 0), q(x1, y1, 0), q(x1, y0, 0)); quad(q(x0, y0, t), q(x1, y0, t), q(x1, y1, t), q(x0, y1, t));
      quad(q(x0, y0, 0), q(x1, y0, 0), q(x1, y0, t), q(x0, y0, t)); quad(q(x1, y1, 0), q(x0, y1, 0), q(x0, y1, t), q(x1, y1, t)); quad(q(x0, y1, 0), q(x0, y0, 0), q(x0, y0, t), q(x0, y1, t)); quad(q(x1, y0, 0), q(x1, y1, 0), q(x1, y1, t), q(x1, y0, t)); };
    for (let j = 1; j < GY.length; j++) for (let i = 1, s = null; i <= GX.length; i++) { const solid = i < GX.length && !open((GX[i - 1] + GX[i]) / 2, (GY[j - 1] + GY[j]) / 2); if (solid && s === null) s = GX[i - 1]; if (!solid && s !== null) { slab(s, GX[i - 1], GY[j - 1], GY[j]); s = null; } }
    // 燈具都在間隔裡:線燈與筒燈沿左右方向交錯,對齊板中心
    for (let j = every - 1; j < ny - 1; j += every) { const y = Y[j] + w + gap / 2, Z = z(y);
      for (let i = 0; i < nx; i++) { if (!on(i, j) || !on(i, j + 1)) continue; const x = X[i] + w / 2;
        if (i % 2 === 0) { K.box('light', x - bar / 2, y - 0.025, Z + 0.02, x + bar / 2, y + 0.025, Z + 0.03); K.box('can', x - bar / 2 - 0.01, y - 0.035, Z + 0.03, x + bar / 2 + 0.01, y + 0.035, Z + 0.09); }
        else { K.add('can', new THREE.CylinderGeometry(can[0], can[0], can[1], 18).translate(x, Z + can[1] / 2, -y)); K.add('light', new THREE.CylinderGeometry(can[0] * 0.72, can[0] * 0.72, 0.006, 18).translate(x, Z - 0.003, -y)); } } }
    for (const s of joined(walls(data))) { const n = Math.max(1, Math.round(s.L / bay)); for (let i = 0; i < n; i++) { const q = P3(s, (i + 0.5) * s.L / n, 0, 0.38), y = -q.z; if (y > F + 0.2 && s.z1 > 9) K.add('wash', new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14).translate(q.x, z(y) + 0.004, q.z)); } } // 收邊裡的洗牆嵌燈
    K.count = count;
  },
  // 大廳 B:三列弧形帆板
  sails(K, data, { sag }) { const R = rowsOf(data), X = [-14.15, -5.2, 5.2, 14.15];
    for (const [i, r] of R.entries()) for (let c = 0; c < 3; c++) { const x0 = X[c] + 0.06, x1 = X[c + 1] - 0.06, y0 = r.min[1] + 0.1, y1 = r.max[1] - 0.1, S = r.min[1] > 30 ? sag * 0.6 : sag;
      const f = (d) => (u, v) => V(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, r.z0 + (r.z1 - r.z0) * v - S * Math.sin(Math.PI * v) * (0.72 + 0.28 * Math.sin(Math.PI * u)) + d);
      K.surf('main', 14, 10, f(0)); K.surf('main', 14, 10, f(0.06));
      for (const v of [0, 1]) K.surf('main', 14, 1, (u, h) => f(h * 0.06)(u, v));
      if (i) K.box('light', x0 + 0.3, r.min[1] - 0.05, r.z0 + 0.06, x1 - 0.3, r.min[1], r.z0 + 0.09); } },
  // 大廳 C / 小廳 B:垂直懸吊的岩棉吸音障板,長邊沿舞台左右方向 (與舞台平行),端部照牆面裁切
  // h 板高、t 板厚、len 板長、pitch 排距、top 板頂高度 (不寫 = 跟著模型的天花高度線)、lamp 每幾排一道線燈、skip 不裝的範圍 [x0, y0, x1, y1]
  baffles(K, data, { h, t, len, pitch, y0: from, y1, half, margin, gap, top, lamp, skip = [] }) {
    const y0 = Math.max(from, (data.front ?? 0) + 0.02);
    const L = top == null ? ceilLine(data) : [[y0, top], [y1, top]];
    const line = (y) => lerpAt(L, y);
    const span = (y) => { let x = [-half, half]; // 這一排左右牆面之間的範圍
      for (const { a, b, nrm } of data.faces) { if (Math.abs(nrm[0]) < 0.5 || y < Math.min(a[1], b[1]) - t || y > Math.max(a[1], b[1]) + t) continue;
        for (const e of [y - t / 2, y + t / 2]) { const f = Math.min(1, Math.max(0, (e - a[1]) / (b[1] - a[1]))), q = a[0] + (b[0] - a[0]) * f; if (nrm[0] > 0) x[0] = Math.max(x[0], q); else x[1] = Math.min(x[1], q); } }
      let S = [[x[0] + margin, x[1] - margin]];
      for (const [a, c, b, d] of skip) if (y > c && y < d) S = S.flatMap(([p, q]) => [[p, Math.min(q, a)], [Math.max(p, b), q]].filter(([p, q]) => q - p > 0.15));
      return S; };
    const ys = [y0, ...L.map((p) => p[0]).filter((y) => y > y0 && y < y1), y1];                       // 背後的頂板
    for (let i = 1; i < ys.length; i++) K.surf('back', 1, 1, (u, v) => { const y = ys[i - 1] + (ys[i] - ys[i - 1]) * v; return V(half * (2 * u - 1), y, line(y) + gap); });
    const n = Math.floor((y1 - y0 - t) / pitch), s = (y0 + y1 - n * pitch) / 2, m = len + 0.002, r = rng(9);
    for (let j = 0; j <= n; j++) { const y = s + j * pitch, z = Math.min(line(y - t / 2), line(y + t / 2));
      for (const [a, b] of span(y)) for (let k = Math.floor(a / m - 0.5); (k - 0.5) * m < b; k++) { const p = Math.max(a, (k - 0.5) * m + 0.001), q = Math.min(b, (k + 0.5) * m - 0.001); if (q - p <= 0.15) continue;
        const B = new THREE.BoxGeometry(q - p, h, t).toNonIndexed(), P = B.attributes.position, tone = 0.97 + 0.06 * r(); // 頂點色:越靠近頂板越暗 (板與板之間照不到光),每塊深淺略有不同
        B.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: P.count * 3 }, (_, i) => tone * (P.getY(i / 3 | 0) > 0 ? 0.3 : 1)), 3)); K.add('main', B.translate((p + q) / 2, z - h / 2, -y)); }
      if (j < n && j % lamp === lamp >> 1) { const yl = y + pitch / 2, zl = line(yl) - h + 0.04; for (const [a, b] of span(yl)) K.box('light', a + 0.2, yl - 0.025, zl, b - 0.2, yl + 0.025, zl + 0.04); } }
  },
  // 小廳 A:保留模型的橫向吸音板,板縫加線燈
  strips(K, data) { const S = data.ceil.filter((c) => c.n === '吸音板').sort((a, b) => a.min[1] - b.min[1]);
    for (let i = 1; i < S.length; i++) K.box('light', -6.1, S[i].min[1] - 0.02, 4.05, 6.1, S[i].min[1] - 0.005, 4.075); },
  // 小廳 C:橫向整片平頂 + 黑色燈槽。n 平頂片數、slot 槽寬、z 板底、t 板厚、back 槽底高、pot 筒燈半徑、xs 成對筒燈的左右位置、dots 平頂嵌燈的左右位置
  bays(K, data, { n, slot, half, y1, z, t, back, pot: r, xs, dots }) { const y0 = data.front ?? 0, d = (y1 - y0 - (n - 1) * slot) / n, disc = (m, x, y, q, a, b) => K.add(m, new THREE.CylinderGeometry(q, q, b - a, 18).translate(x, (a + b) / 2, -y));
    for (let j = 0; j < n; j++) { const a = y0 + j * (d + slot); K.box('main', -half, a, z, half, a + d, z + t); for (const x of dots) disc('light', x, a + d / 2, 0.035, z - 0.004, z + 0.002);
      if (j === n - 1) break; const y = a + d + slot / 2; K.box('dark', -half, a + d, back - 0.004, half, a + d + slot, back); for (const e of [a + d, a + d + slot - 0.004]) K.box('dark', -half, e, z + 0.001, half, e + 0.004, back - 0.004);
      for (const x of xs) for (const s of [-0.085, 0.085]) { disc('can', x + s, y, r, z + 0.012, back - 0.004); disc('light', x + s, y, r * 0.75, z + 0.008, z + 0.012); } } },
  // 小廳 (停用):六角吸音雲
  hexes(K, data, { r: R }) { const r = rng(5), dx = R * 1.5, dy = R * Math.sqrt(3);
    for (let i = -Math.ceil(6.25 / dx); i <= 6.25 / dx + 1; i++) for (let j = 0; j <= 22.8 / dy + 1; j++) { const x = i * dx, y = j * dy + (i & 1) * dy / 2; if (Math.abs(x) > 6.25 - R || y < R + (data.front ?? 0) || y > 22.8 - R) continue;
      const q = r(), z = 4.0 + 0.035 * r(), hex = (rr, h, zz) => new THREE.CylinderGeometry(rr, rr, h, 6, 1).rotateY(Math.PI / 6 + Math.PI / 3).translate(x, zz + h / 2, -y);
      if (q > 0.86) { K.add('light', hex(R * 0.9, 0.012, z)); K.add('dark', hex(R * 0.96, 0.03, z + 0.012)); } else K.add(q > 0.55 ? 'alt' : q > 0.42 ? 'accent' : 'main', hex(R * 0.96, 0.045, z)); } },
  // 宴會廳 A:保留模型的吸音板,側邊燈槽
  coves(K, data, _, Z = data.zones) { for (const [x0, y0, x1, y1] of Z) for (const x of [x0 + 1.3, x1 - 1.3]) K.box('light', x - 0.02, y0 + 0.1, 3.17, x + 0.02, y1 - 0.1, 3.19); },
  // 宴會廳 B:漂浮天花板。四周留白色邊板,中間是黑色凹槽 (露出模型 3.2 m 的暗槽底) 裡懸浮的大板,縫隙裡裝筒燈
  // border = 邊板寬、cell = 每片大約 [左右, 前後]、gap = 板縫、z = 板底高、t = 板厚
  floating(K, data, { border: b, cell, gap, z, t, lamp: can, dot }, Z = data.zones) {
    const col = data.columns ?? [], disc = (m, x, y, r, z0, z1, n = 14) => K.add(m, new THREE.CylinderGeometry(r, r, z1 - z0, n).translate(x, (z0 + z1) / 2, -y));
    for (const [x0, y0, x1, y1] of Z) {
      const X0 = x0 + b, X1 = x1 - b, Y0 = y0 + b, Y1 = y1 - b, e = 0.003;
      for (const r of [[x0 + e, y0 + e, X0, y1 - e], [X1, y0 + e, x1 - e, y1 - e], [X0, y0 + e, X1, Y0], [X0, Y1, X1, y1 - e]]) K.box('main', r[0], r[1], 3.1, r[2], r[3], 3.195);
      const nx = Math.round((X1 - X0) / cell[0]), ny = Math.round((Y1 - Y0) / cell[1]), w = (X1 - X0 - gap) / nx, d = (Y1 - Y0 - gap) / ny;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) K.box('main', X0 + gap + i * w, Y0 + gap + j * d, z, X0 + (i + 1) * w, Y0 + (j + 1) * d, z + t);
      const fix = (x, y) => { disc('can', x, y, can[0], can[1], 3.195); disc('light', x, y, can[0] * 0.72, can[1] - 0.003, can[1] + 0.002); };
      for (let i = 0; i <= nx; i++) for (let j = 0; j < ny; j++) for (const f of [0.25, 0.75]) fix(X0 + gap / 2 + i * w, Y0 + gap / 2 + (j + f) * d);  // 前後向的縫:每片兩盞
      for (let j = 1; j < ny; j += 2) for (let i = 0; i < nx; i++) fix(X0 + gap / 2 + (i + 0.5) * w, Y0 + gap / 2 + j * d);                          // 左右向的縫:隔縫一盞
      for (const x of [x0 + b / 2, x1 - b / 2]) K.box('can', x - 0.035, Y0, 3.097, x + 0.035, Y1, 3.102);                                             // 邊板上的線型出風口
      const spot = (x, y) => { if (!col.some((c) => x > c[0] - 0.1 && x < c[2] + 0.1 && y > c[1] - 0.1 && y < c[3] + 0.1)) disc('light', x, y, dot, 3.096, 3.102, 10); };
      const m = Math.round((y1 - y0) / 1.5), n = Math.round((X1 - X0) / 1.5);
      for (let k = 0; k < m; k++) for (const x of [X0 - 0.3, X1 + 0.3]) spot(x, y0 + (k + 0.5) / m * (y1 - y0));
      for (let k = 0; k < n; k++) for (const y of [y0 + b / 2, y1 - b / 2]) spot(X0 + (k + 0.5) / n * (X1 - X0), y);
    }
  },
  // 宴會廳 C:斜向菱格格柵,交點嵌燈
  lattice(K, data, { cell }, Z = data.zones) { for (const [x0, y0, x1, y1] of Z) {
    for (const s of [1, -1]) for (let k = Math.ceil((s > 0 ? y0 - x1 : y0 + x0) / cell); k * cell < (s > 0 ? y1 - x0 : y1 + x1); k++) { const c = k * cell; // y = s·x + c
      const xs = [(y0 - c) / s, (y1 - c) / s].sort((a, b) => a - b), a = Math.max(x0, xs[0]) + 0.03, b = Math.min(x1, xs[1]) - 0.03; if (b - a < 0.1) continue;
      const L = (b - a) * Math.SQRT2, xm = (a + b) / 2; K.add('main', new THREE.BoxGeometry(L, 0.085, 0.05).rotateY(s * Math.PI / 4).translate(xm, 3.1425 + (s > 0 ? 0 : 0.002), -(s * xm + c))); }
    for (let i = Math.ceil(x0 / cell * 2); i * cell / 2 < x1; i++) for (let j = Math.ceil(y0 / cell * 2); j * cell / 2 < y1; j++) if ((i + j) % 2 && inRect([[x0, y0, x1, y1]], i * cell / 2, j * cell / 2, 0.3))
      { const x = i * cell / 2, y = j * cell / 2; K.add('light', new THREE.CylinderGeometry(0.045, 0.045, 0.015, 14).translate(x, 3.185, -y)); K.add('accent', new THREE.CylinderGeometry(0.075, 0.075, 0.02, 14, 1, true).translate(x, 3.185, -y)); } } },
};
export function buildScheme(kind, def, data, material) {
  const K = new Kit(), Y = data.front;
  if (kind === 'ceil' && Y) data = { ...data, ceil: data.ceil.filter((c) => c.max[1] > Y + 0.5).map((c) => (c.min[1] >= Y ? c : { ...c, min: [c.min[0], Y, c.min[2]], z0: c.z0 + (c.z1 - c.z0) * (Y - c.min[1]) / (c.max[1] - c.min[1]) })) }; // 舞台範圍不屬於天花方案
  if (kind === 'wall') WALL[def.build](K, walls(data), def, data); else CEIL[def.build](K, data, def);
  const g = K.build(material); g.userData.count = K.count; return g;
}
