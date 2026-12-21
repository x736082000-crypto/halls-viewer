// 踏步階角的金屬止滑條:直接從模型的踏面邊緣算出位置,模型改了會自動跟著對。座標用 SketchUp 的 (x, y, z) 公尺。
import * as THREE from 'three';

// 斷面 (u = 往踏步外、z = 高):由踏面後端 -> 踏面 (含兩道黑色止滑嵌條) -> 導角 -> 立面往下。[u, z, 這一段的材質]
const PROFILE = [[-0.05, 0], [-0.05, 0.004, 'metal'], [-0.040, 0.004, 'metal'], [-0.032, 0.004, 'grip'], [-0.024, 0.004, 'metal'], [-0.016, 0.004, 'grip'], [-0.004, 0.004, 'metal'], [0.004, -0.004, 'metal'], [0.004, -0.03, 'metal'], [0, -0.03, 'metal']];

function upTris(meshes) { // 所有朝上的三角形
  const out = [], v = new THREE.Vector3();
  for (const m of meshes) { const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map((k) => { v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld); return [v.x, -v.z, v.y]; });
      const z = t[0][2]; if (Math.abs(t[1][2] - z) + Math.abs(t[2][2] - z) < 1e-3 && Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0])) > 1e-6) out.push(t); } }
  return out;
}
const inTri = ([a, b, c], x, y) => { const s = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]), d = s(a, b), e = s(b, c), f = s(c, a); return (d >= 0 && e >= 0 && f >= 0) || (d <= 0 && e <= 0 && f <= 0); };

// steps = [{ meshes, x: 只裝在這些 |x| 範圍 (可省略) }]、solids = 用來判斷前方高度的所有物件
export function findEdges(steps, solids, [lo, hi] = [0.08, 0.2]) {
  const S = upTris(solids).map((t) => ({ t, z: t[0][2], b: [0, 1].map((k) => [Math.min(...t.map((q) => q[k])), Math.max(...t.map((q) => q[k]))]) }));
  // 前方地面高度;比踏面高 1.9 m 以上的是頭頂的樓板,不算 (柱子除外:z > 9)
  const height = (x, y, top) => S.reduce((h, s) => (s.z > h && (s.z < top || s.z > 9) && x >= s.b[0][0] && x <= s.b[0][1] && y >= s.b[1][0] && y <= s.b[1][1] && inTri(s.t, x, y) ? s.z : h), -9);
  const out = [];
  for (const { meshes, x: only } of steps) for (const t of upTris(meshes)) for (let k = 0; k < 3; k++) {
    let a = t[k], b = t[(k + 1) % 3]; const c = t[(k + 2) % 3], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.2) continue;
    if (a[0] > b[0]) [a, b] = [b, a];
    let n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; if (n[0] * (c[0] - a[0]) + n[1] * (c[1] - a[1]) > 0) n = n.map((v) => -v);  // 朝踏面外側
    if (Math.abs(n[1]) < 0.7) continue;                                                                                          // 側邊不裝
    const N = Math.ceil(L / 0.05), at = (f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    const ok = (i) => { const p = at((i + 0.5) / N), d = a[2] - height(p[0] + n[0] * 0.03, p[1] + n[1] * 0.03, a[2] + 1.9); return d > lo && d < hi && (!only || only.some(([u, v]) => Math.abs(p[0]) > u && Math.abs(p[0]) < v)); };
    for (let i = 0, s = -1; i <= N; i++) { const g = i < N && ok(i); if (g && s < 0) s = i; if (!g && s >= 0) { if ((i - s) * L / N > 0.15) out.push({ a: at(s / N), b: at(i / N), z: a[2], n }); s = -1; } }
  }
  return out;
}
export function buildNosing(edges, mats) {
  const P = { metal: [], grip: [] }, grp = new THREE.Group();
  for (const { a, b, z, n } of edges) for (let i = 1; i < PROFILE.length; i++) {
    const [u0, z0] = PROFILE[i - 1], [u1, z1, m] = PROFILE[i], q = (p, u, h) => [p[0] + n[0] * u, z + h, -(p[1] + n[1] * u)], A = q(a, u0, z0), B = q(b, u0, z0), C = q(b, u1, z1), D = q(a, u1, z1);
    P[m].push(...A, ...B, ...C, ...A, ...C, ...D);
  }
  for (const [m, p] of Object.entries(P)) { if (!p.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, mats[m]); o.receiveShadow = true; o.name = 'nosing_' + m; grp.add(o); }
  return grp;
}
