// 防穿牆:由模型實際的牆、柱、門算出人可以站的範圍 (10 cm 格),行走與環繞模式共用。
// 作法:把站立高度 1.0-1.6 m 碰得到的直立面畫進格子 -> 往外擴 R -> 從起始視角往外填滿,填得到的格子才是室內。
// 座椅、桌椅、布簾不擋;活動隔屏會動,所以每次用目前狀態判斷。
import * as THREE from 'three';
const G = 0.1, R = 0.35; // 格子大小、離牆最近距離 (含最厚 0.22 m 的牆面造型)

export class Walkable {
  // floors = 地坪網格、solids = 會擋人的網格、seed = [x, y] 起點、block = 額外不可進入的矩形、gates = [{ x, y0, y1, shut() }] 會動的隔屏
  constructor(floors, solids, seed, block = [], gates = []) {
    const bb = new THREE.Box3(); floors.forEach((m) => bb.expandByObject(m)); this.x0 = bb.min.x - 1; this.y0 = -bb.max.z - 1; this.gates = gates;
    const w = (this.w = Math.ceil((bb.max.x - bb.min.x + 2) / G)), h = (this.h = Math.ceil((bb.max.z - bb.min.z + 2) / G)), H = new Float32Array(w * h).fill(-99), W = new Uint8Array(w * h), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    const tris = (m, fn) => { m.updateWorldMatrix(true, false); const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count, at = (v, i) => v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld);
      for (let i = 0; i < n; i += 3) { at(A, i); at(B, i + 1); at(C, i + 2); const ux = B.x - A.x, uy = B.y - A.y, uz = B.z - A.z, vx = C.x - A.x, vy = C.y - A.y, vz = C.z - A.z, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l > 1e-9) fn(Math.abs(ny) / l, ny); } };
    for (const m of floors) tris(m, (up, ny) => { // 地面高度
      if (up < 0.5) return; const D = -ny, i0 = this.i(Math.min(A.x, B.x, C.x)), i1 = this.i(Math.max(A.x, B.x, C.x)), j0 = this.j(-Math.max(A.z, B.z, C.z)), j1 = this.j(-Math.min(A.z, B.z, C.z));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = this.x0 + (i + 0.5) * G, z = -(this.y0 + (j + 0.5) * G), b = ((x - A.x) * (C.z - A.z) - (C.x - A.x) * (z - A.z)) / D, c = ((B.x - A.x) * (z - A.z) - (x - A.x) * (B.z - A.z)) / D;
        if (b >= -0.01 && c >= -0.01 && b + c <= 1.01) { const y = A.y + b * (B.y - A.y) + c * (C.y - A.y), k = j * w + i; if (y > H[k]) H[k] = y; } } });
    for (const m of solids) tris(m, (up) => { // 直立面:每 0.4 m 高切一刀
      if (up > 0.7) return; const lo = Math.min(A.y, B.y, C.y), hi = Math.max(A.y, B.y, C.y);
      for (let s = Math.ceil(lo / 0.4) * 0.4; s <= hi; s += 0.4) { const q = [];
        for (const [P, Q] of [[A, B], [B, C], [C, A]]) if ((P.y <= s) !== (Q.y <= s)) { const t = (s - P.y) / (Q.y - P.y); q.push(P.x + (Q.x - P.x) * t, -(P.z + (Q.z - P.z) * t)); }
        if (q.length < 4) continue; const n = Math.ceil(Math.hypot(q[2] - q[0], q[3] - q[1]) / 0.05) || 1;
        for (let k = 0; k <= n; k++) { const i = this.i(q[0] + (q[2] - q[0]) * k / n), j = this.j(q[1] + (q[3] - q[1]) * k / n); if (i < 0 || j < 0 || i >= w || j >= h) continue; const c = j * w + i, g = H[c] < -50 ? near(H, w, h, i, j) : H[c]; if (s >= g + 0.99 && s <= g + 1.61) W[c] = 1; } } });
    const F = (this.free = new Uint8Array(w * h)), ok = new Uint8Array(w * h), n = Math.ceil(R / G), disc = []; for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) if (Math.hypot(a, b) * G <= R) disc.push([a, b]);
    for (let k = 0; k < ok.length; k++) ok[k] = H[k] > -50 ? 1 : 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (W[j * w + i]) for (const [a, b] of disc) if (i + a >= 0 && i + a < w && j + b >= 0 && j + b < h) ok[(j + b) * w + i + a] = 0;
    for (const [a, b, c, d] of block) for (let j = this.j(b); j <= this.j(d); j++) for (let i = this.i(a); i <= this.i(c); i++) ok[j * w + i] = 0;
    const st = [this.j(seed[1]) * w + this.i(seed[0])]; while (st.length) { const k = st.pop(); if (!ok[k] || F[k]) continue; F[k] = 1; st.push(k + 1, k - 1, k + w, k - w); }
  }
  i(x) { return Math.floor((x - this.x0) / G); } j(y) { return Math.floor((y - this.y0) / G); }
  ok(x, y) { const i = this.i(x), j = this.j(y); return i >= 0 && j >= 0 && i < this.w && j < this.h && this.free[j * this.w + i] === 1 && !this.gates.some((g) => Math.abs(x - g.x) < R && y > g.y0 && y < g.y1 && g.shut()); }
  // 最近的可站位置 (已在室內就原樣傳回)
  nearest(x, y) {
    if (this.ok(x, y)) return [x, y]; let best = null, d = 1e9;
    for (let r = 1; r < Math.max(this.w, this.h) && r * G < d + G; r++) for (let a = -r; a <= r; a++) for (const [p, q] of [[a, -r], [a, r], [-r, a], [r, a]]) { const X = this.x0 + (this.i(x) + p + 0.5) * G, Y = this.y0 + (this.j(y) + q + 0.5) * G, l = Math.hypot(X - x, Y - y); if (l < d && this.ok(X, Y)) { d = l; best = [X, Y]; } }
    return best ?? [x, y]; }
  // 從 (x, y) 走 (dx, dy):碰到牆就沿牆滑
  slide(x, y, dx, dy) {
    [x, y] = this.nearest(x, y); const n = Math.ceil(Math.hypot(dx, dy) / 0.06); dx /= n || 1; dy /= n || 1;
    for (let k = 0; k < n; k++) { if (this.ok(x + dx, y + dy)) { x += dx; y += dy; } else if (Math.abs(dx) >= Math.abs(dy) ? this.ok(x + dx, y) : !this.ok(x, y + dy) && this.ok(x + dx, y)) x += dx; else if (this.ok(x, y + dy)) y += dy; else break; }
    return [x, y]; }
}
function near(H, w, h, i, j) { let g = -99; for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) if (i + a >= 0 && i + a < w && j + b >= 0 && j + b < h) g = Math.max(g, H[(j + b) * w + i + a]); return g; }
