// 演藝廳座椅 B:橘色布面 + 淺木殼 (依參考照片)。位置、朝向、寬度沿用模型原本的座椅,席數不變。
// 相鄰兩席共用扶手與腳架,排尾才有木側板;椅墊為收折狀態,寫字板收在扶手下 (坐者右手邊)。尺寸依照片比例與原座椅外形推估,不是廠商圖。
// 區域座標 (公尺):x = 左右、y = 高、z = 前 (往舞台);原點在椅位中心的地面
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const W = 0.27; // 基準半寬 (550 席距);600、650 席距用橫向縮放
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const shellZ = (y) => -0.105 - 0.118 * smooth((y - 0.48) / 0.52) - 0.012 * smooth((0.5 - y) / 0.16); // 椅背木殼的 S 形側面

// 由格點產生曲面;P[j][i] = [x, y, z],loop = 每一圈頭尾相接
function grid(P, loop, flip) {
  const n = P[0].length, ix = [];
  for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < (loop ? n : n - 1); i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n; ix.push(...(flip ? [a, d, b, a, c, d] : [a, b, d, a, d, c])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(2), 3)); g.setIndex(ix); g.computeVertexNormals(); return g.toNonIndexed();
}
const plain = (g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; };
const box = (x0, y0, z0, x1, y1, z1) => plain(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
// 側面輪廓 [z, y] 擠出成厚 t 的板,x 從 x0 開始
function plate(pts, x0, t) { const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y))); return plain(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x0, 0, 0)); }

// 軟墊:每層 { y, w 半寬, b 背面 z, f 正面 z, up 兩側上提 },圓角矩形一圈圈疊起來,頭尾收成圓邊
function cushion(L) {
  const ring = ({ y, w, b, f, up = 0 }) => { const r = Math.min(0.035, (f - b) * 0.48), p = [];
    const arc = (cx, cz, a0) => { for (let k = 0; k <= 2; k++) { const a = a0 + k * Math.PI / 4; p.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } };
    arc(w - r, b + r, -Math.PI / 2); arc(w - r, f - r, 0); p.push([w * 0.4, f + 0.008], [-w * 0.4, f + 0.008]); arc(-w + r, f - r, Math.PI / 2); arc(-w + r, b + r, Math.PI);
    return p.map(([x, z]) => [x, y + up * (x / w) ** 2, z]); };
  const R = L.map(ring), mid = (q) => { const c = [0, 1, 2].map((k) => q.reduce((s, v) => s + v[k], 0) / q.length); return q.map(() => c); };
  return grid([mid(R[0]), ...R, mid(R.at(-1))], true, true);
}

function shell() { // 木殼:12 mm 曲面合板,上緣小圓角
  const T = 0.013, Y = [0.34, 0.41, 0.48, 0.55, 0.62, 0.69, 0.76, 0.83, 0.9, 0.95, 0.975, 0.988, 0.995], hw = (y) => W - 0.003 - (y > 0.965 ? 0.03 - Math.sqrt(Math.max(0, 0.0009 - (y - 0.965) ** 2)) : 0);
  const face = (d) => Y.map((y) => [-1, 1].map((s) => [s * hw(y), y, shellZ(y) + d])), F = face(0), B = face(-T), side = (i) => Y.map((_, j) => [F[j][i], B[j][i]]);
  return [grid(F, false), grid(B, false, true), grid(side(1), false), grid(side(0), false, true), grid([F.at(-1), B.at(-1)], false), grid([F[0], B[0]], false, true)];
}
function parts() {
  const back = [0.45, 0.462, 0.5, 0.58, 0.66, 0.74, 0.82, 0.9, 0.945, 0.957].map((y, i, a) => { const e = i === 0 || i === a.length - 1 ? 0.016 : 0; return { y, w: 0.243 - e, b: shellZ(y) + 0.001, f: shellZ(y) + 0.066 - e * 1.6 - 0.012 * smooth((y - 0.7) / 0.25) }; });
  const seat = [[0.2, 0.02, 0.018], [0.213, 0.006, 0.006], [0.25, 0, 0], [0.36, 0, 0], [0.48, 0, 0], [0.585, 0, 0], [0.618, 0.004, 0.008], [0.632, 0.018, 0.024]].map(([y, e, d]) => ({ y, w: 0.226 - e, b: -0.03 + d, f: 0.155 - 0.05 * smooth((y - 0.3) / 0.33) - d, up: 0.055 * smooth((0.42 - y) / 0.2) }));
  const arm = (() => { const s = new THREE.Shape(), a = 0.028, z0 = -0.1, z1 = 0.222, r = 0.014; // 扶手面板 (俯視輪廓,前端圓角)
    s.moveTo(-a, -z0); s.lineTo(-a, -z1 + r); s.quadraticCurveTo(-a, -z1, -a + r, -z1); s.lineTo(a - r, -z1); s.quadraticCurveTo(a, -z1, a, -z1 + r); s.lineTo(a, -z0);
    return plain(new THREE.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: false, curveSegments: 3 }).rotateX(-Math.PI / 2).rotateY(0).translate(0, 0.612, 0)); })();
  return {
    seat: { cloth: [cushion(back), cushion(seat)], wood: shell() },
    stand: { // 腳架:立柱、底座、椅墊轉軸
      steel: [box(-0.017, 0.03, -0.062, 0.017, 0.612, 0.012), plate([[-0.165, 0], [0.145, 0], [0.145, 0.014], [0.03, 0.04], [-0.08, 0.04], [-0.165, 0.014]], -0.03, 0.06), box(-0.03, 0.33, -0.02, 0.03, 0.38, 0.03), box(-0.014, 0.585, 0.012, 0.014, 0.612, 0.2)],
      wood: [arm],
    },
    end: { wood: [plate([[-0.06, 0.25], [0.12, 0.25], [0.205, 0.61], [-0.1, 0.61]], 0, 0.016)] },
    tablet: { // 收起的白色寫字板與轉軸
      white: [plate([[0.075, 0.2], [0.165, 0.2], [0.19, 0.24], [0.172, 0.36], [0.195, 0.47], [0.232, 0.56], [0.222, 0.588], [0.05, 0.588], [0.04, 0.5], [0.062, 0.36]], 0.018, 0.012)],
      steel: [plain(new THREE.CylinderGeometry(0.021, 0.021, 0.036, 10).rotateZ(Math.PI / 2).translate(0.014, 0.583, 0.196))],
    },
  };
}
// 遮蔽陰影 (頂點值):越靠地面、越靠兩席之間越暗
function shade(g) { const p = g.attributes.position, a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { const y = p.getY(i); a[i] = Math.min(1, 0.22 + 0.78 * smooth(y / 0.72)) * (p.getZ(i) > -0.09 && y < 0.6 && Math.abs(p.getX(i)) > 0.2 ? 0.7 : 1); } g.setAttribute('aAo', new THREE.BufferAttribute(a, 1)); return g; }

// list = [{ M 椅位矩陣, w 半寬 }];回傳可直接加進場景的 InstancedMesh
export function buildSeats(list, mats, material) {
  const P = parts(), at = list.map(({ M, w }) => ({ M, w, inv: M.clone().invert(), p: new THREE.Vector3().setFromMatrixPosition(M) })), v = new THREE.Vector3();
  const next = (s, dir) => { for (const o of at) { if (o === s || Math.abs(o.p.y - s.p.y) > 0.02) continue; v.copy(o.p).applyMatrix4(s.inv); if (v.x * dir > 0.4 && v.x * dir < s.w + o.w + 0.06 && Math.abs(v.z) < 0.12) return v.x; } return null; };
  const put = (M, x, sx = 1) => M.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0, 0)).multiply(new THREE.Matrix4().makeScale(sx, 1, 1));
  const I = { seat: [], stand: [], end: [], tablet: [] };
  for (const s of at) {
    I.seat.push(put(s.M, 0, s.w / W));
    const l = next(s, -1), r = next(s, 1), xl = l === null ? -s.w + 0.008 : l / 2, xr = s.w - 0.008;
    I.stand.push(put(s.M, xl)); I.tablet.push(put(s.M, xl)); // 每席的左腳架;右邊的由鄰席提供
    if (l === null) I.end.push(put(s.M, xl - 0.033));
    if (r === null) { I.stand.push(put(s.M, xr)); I.end.push(put(s.M, xr + 0.017)); }
  }
  const out = [];
  for (const [k, set] of Object.entries(P)) for (const [mat, L] of Object.entries(set)) {
    const m = new THREE.InstancedMesh(shade(mergeGeometries(L)), material({ ...mats[mat], av: 1 }), I[k].length); I[k].forEach((x, i) => m.setMatrixAt(i, x));
    m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); m.userData = { seat: 'B', part: `${k}.${mat}` }; out.push(m);
  }
  return out;
}
