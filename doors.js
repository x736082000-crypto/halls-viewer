// 門片:模型只有開口時補上關閉的門扇 (含黑框、拉把),並替模型裡的雙開門補中縫。門扇的 role = 'door',材質跟著牆面方案。
// 座標用 SketchUp 的 (x, y, z) 公尺;side = 朝觀眾席的方向 (+1 / -1)
import * as THREE from 'three';

export function buildDoors({ openings = [], seams = [] }, mats) {
  const grp = new THREE.Group(), F = 0.04, G = 0.004;
  const box = (o, m) => { // o = { u: 沿牆, v: 垂直牆面, z } 各 [起, 迄];axis = 牆面法線方向
    const [a, b] = o.axis === 'x' ? [o.v, o.u] : [o.u, o.v], g = new THREE.BoxGeometry(Math.abs(a[1] - a[0]), o.z[1] - o.z[0], Math.abs(b[1] - b[0])).translate((a[0] + a[1]) / 2, (o.z[0] + o.z[1]) / 2, -(b[0] + b[1]) / 2);
    const q = new THREE.Mesh(g, m ?? mats.frame); if (!m) q.userData.role = null; if (m === 'door') { q.material = mats.frame; q.userData.role = 'door'; } q.receiveShadow = true; grp.add(q); };
  for (const { axis, at, u: [u0, u1], z: [z0, z1], leaves, side } of openings) {
    for (const c of [[u0, u0 + F], [u1 - F, u1]]) box({ axis, u: c, v: [at - 0.06, at + 0.06], z: [z0, z1] });
    box({ axis, u: [u0 + F, u1 - F], v: [at - 0.06, at + 0.06], z: [z1 - F, z1] });
    const w = (u1 - u0 - 2 * F) / leaves;
    for (let i = 0; i < leaves; i++) { const a = u0 + F + i * w, b = a + w; box({ axis, u: [a + G, b - G], v: [at - 0.025, at + 0.025], z: [z0 + 0.008, z1 - F - G] }, 'door');
      const h = leaves > 1 ? (i ? a + 0.09 : b - 0.09) : b - 0.09, f = at + side * 0.075; box({ axis, u: [h - 0.012, h + 0.012], v: [f - 0.012, f + 0.012], z: [z0 + 0.85, z0 + 1.25] }, mats.handle);
      for (const k of [0.9, 1.2]) box({ axis, u: [h - 0.008, h + 0.008], v: [at + side * 0.025, f], z: [z0 + k - 0.008, z0 + k + 0.008] }, mats.handle); }
  }
  for (const { axis, at, u, z, side } of seams) box({ axis, u: [u - 0.003, u + 0.003], v: [at, at + side * 0.003], z });
  return grp;
}
