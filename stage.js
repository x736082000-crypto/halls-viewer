// 舞台模型:倒吊輕隔間、舞台天花、布幕、三層布簾、桁架。獨立於天花方案之外,切換方案時不會變動。
// 尺寸依 CAD 立面圖 (中榮演講廳1125.dwg),布簾樣式依 3D 示意圖。座標為 SketchUp 的 (x, y, z) 公尺。
import * as THREE from 'three';
import { Kit } from './schemes.js';

// 打褶的布:沿 x 方向波浪起伏,上緣收緊、下緣略開。[x0, x1, y, 下緣, 上緣, 摺深]
function drape([x0, x1, y, z0, z1, amp], pleat, rand) {
  const X = [], p = [], ix = [], Z = [0, 0.04, 0.3, 0.6, 0.9, 1];
  for (let x = x0; x < x1;) { const w = pleat * (0.8 + 0.4 * rand()), d = 0.75 + 0.4 * rand(); for (let i = 0; i < 10 && x + w * i / 10 <= x1; i++) X.push([x + w * i / 10, -d * Math.cos(2 * Math.PI * i / 10)]); x += w; }
  X.push([x1, -1]); const n = X.length;
  for (const t of Z) for (const [x, d] of X) p.push(x, z0 + (z1 - z0) * t, -(y + amp * (1 - 0.3 * t) * d));
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, c = a + n; ix.push(a + 1, a, c, a + 1, c, c + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

// 把世界座標的三角形沿 y = Y 切開,傳回 [觀眾席側, 舞台側] 兩個幾何 (沒有就是 null)
function splitAt(geo, Y) {
  const g = geo.index ? geo.toNonIndexed() : geo, names = Object.keys(g.attributes), A = names.map((k) => g.attributes[k]), out = [{}, {}].map(() => names.map(() => []));
  const get = (i) => A.map((a) => Array.from({ length: a.itemSize }, (_, c) => a.getComponent(i, c))), P = names.indexOf('position'), D = (v) => -v[P][2] - Y;
  const mix = (a, b, t) => a.map((x, k) => x.map((q, c) => q + (b[k][c] - q) * t));
  for (let i = 0; i < A[P].count; i += 3) { const T = [get(i), get(i + 1), get(i + 2)];
    [1, -1].forEach((s, side) => { const poly = []; T.forEach((a, k) => { const b = T[(k + 1) % 3], da = D(a) * s, db = D(b) * s; if (da >= 0) poly.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) poly.push(mix(a, b, da / (da - db))); });
      if (poly.every((v) => Math.abs(D(v)) < 1e-6) && side) return;
      for (let k = 1; k < poly.length - 1; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) v.forEach((x, n) => out[side][n].push(...x)); }); }
  return out.map((o) => { if (!o[P].length) return null; const r = new THREE.BufferGeometry(); names.forEach((k, n) => r.setAttribute(k, new THREE.Float32BufferAttribute(o[n], A[n].itemSize))); return r; });
}
// 舞台內 (y < black.y) 的牆面改成黑色:root 底下符合 test 的網格沿布簾線切開,內側換材質;舞台內的燈具拿掉
export function blackout(root, { y, mat }, material, test) {
  root.updateMatrixWorld(true); const L = []; root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && test(o)) L.push(o); });
  for (const m of L) { const w = m.geometry.clone().applyMatrix4(m.matrixWorld), inv = m.matrixWorld.clone().invert(), [front, back] = splitAt(w, y); if (!back) continue;
    if (m.userData.mat !== 'light') { const b = new THREE.Mesh(back.applyMatrix4(inv), material(mat)); b.receiveShadow = true; b.userData = { ...m.userData, role: 'black', mat: 'black' }; b.position.copy(m.position); b.quaternion.copy(m.quaternion); b.scale.copy(m.scale); m.parent.add(b); }
    if (front) m.geometry = front.applyMatrix4(inv); else m.parent.remove(m); }
}

// 傳回 { fixed: 布幕與布簾、top: 天花部分 (跟著「顯示天花」開關) }
export function buildStage(C, material) {
  const F = new Kit(), T = new Kit(), { part: P, shell: S } = C; let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // 倒吊輕隔間:分片留縫,面材跟著牆面方案
  const n = Math.max(1, Math.round(2 * P.x / P.panel)), w = 2 * P.x / n; for (let i = 0; i < n; i++) T.box('part', -P.x + i * w + 0.003, P.y[0], P.z[0], -P.x + (i + 1) * w - 0.003, P.y[1], P.z[1]);
  for (const b of C.returns ?? []) T.box('part', ...b);
  for (const b of C.slabs) T.box('ceil', ...b);
  // 隔間後方沒有天花:深色噴漆的結構空間
  T.box('dark', -S.x, 0, S.z, S.x, P.y[0], S.z + 0.05); T.box('dark', -S.x, -0.05, S.z0, S.x, 0, S.z);
  for (const s of [-1, 1]) T.box('dark', Math.min(s * S.x, s * (S.x + 0.05)), 0, S.z0, Math.max(s * S.x, s * (S.x + 0.05)), P.y[0], S.z);
  // 舞台前天花的燈槽:線燈與筒燈
  for (const L of C.lamps ?? []) for (let i = 0; i < L.n; i++) { const x = (i - (L.n - 1) / 2) * L.pitch;
    T.box('can', x - 0.61, L.y - 0.035, L.z - 0.07, x + 0.61, L.y + 0.035, L.z); T.box('light', x - 0.6, L.y - 0.025, L.z - 0.08, x + 0.6, L.y + 0.025, L.z - 0.07); }
  for (const y of C.truss.y) { const { x, z } = C.truss; for (const d of [0, 0.3]) T.box('metal', -x, y - 0.025, z + d, x, y + 0.025, z + d + 0.05); for (let i = 0; i <= x * 4; i++) T.box('metal', -x + i * 0.5 - 0.012, y - 0.012, z, -x + i * 0.5 + 0.012, y + 0.012, z + 0.3); }
  if (C.screen) { const [x0, z0, x1, z1] = C.screen.rect, y = C.screen.y; F.box('metal', x0 - 0.08, y - 0.16, z0 - 0.08, x1 + 0.08, y - 0.02, z1 + 0.08); F.box('screen', x0, y - 0.08, z0, x1, y, z1); }
  if (C.frame) { // 布簾框:兩側垂直於舞台斜側牆,上方橫樑相連;面材跟著牆面方案
    const { walls, at, w: fw, t, z: [z0, zj, zh, zt], drape: [gap, over, top, amp] } = C.frame, E = [];
    walls.forEach(([ax, ay, bx, by]) => { const L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dy = (by - ay) / L, s = Math.sign(ax), Z = new THREE.Vector3(dx, 0, -dy), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3().crossVectors(Y, Z);
      const M = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(ax + dx * at, 0, -(ay + dy * at)), R = (a, b) => (s < 0 ? [a, b] : [-b, -a]), [x0, x1] = R(-0.03, fw); // 區域座標:x = 離側牆、y = 往舞台後方
      for (const [a, b] of [[z0, zj - 0.003], [zj + 0.003, zh - 0.003], [zh + 0.003, zt]]) F.box('part', x0, 0, a, x1, t, b, M);
      const [c0, c1] = R(0.08, fw + over); F.add('curtain', drape([c0, c1, -(t + gap), z0 + 0.015, top, amp], C.pleat, rand).applyMatrix4(M));
      const f = new THREE.Vector3(s < 0 ? fw : -fw, 0, 0).applyMatrix4(M), k = new THREE.Vector3(s < 0 ? fw : -fw, 0, t).applyMatrix4(M); E.push({ x: (f.x + k.x) / 2, y0: -k.z, y1: -f.z }); });
    const xm = (E[0].x + E[1].x) / 2; for (const [a, b] of [[E[0].x, xm - 0.003], [xm + 0.003, E[1].x]]) F.box('part', a, E[0].y0, zh + 0.003, b, E[0].y1, zt);
  }
  for (const d of C.valances ?? []) F.add('curtain', drape(d, C.pleat, rand));
  for (const [a, b, ...r] of C.legs ?? []) for (const s of [-1, 1]) F.add('curtain', drape([Math.min(s * a, s * b), Math.max(s * a, s * b), ...r], C.pleat, rand));
  const out = { fixed: F.build((k) => material(C.mats[k])), top: T.build((k) => material(C.mats[k])) };
  out.fixed.traverse((o) => { if (o.isMesh && o.userData.mat === 'curtain') o.castShadow = true; }); for (const g of [out.fixed, out.top]) g.traverse((o) => { if (o.isMesh && o.userData.mat === 'part') { o.userData.role = 'door'; o.castShadow = g === out.fixed; } });
  out.fixed.name = 'stage_curtain'; out.top.name = 'stage_ceiling'; return out;
}
