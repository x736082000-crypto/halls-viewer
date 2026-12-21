// 宴會圓桌的擺設細節:有垂墜皺褶的桌布、桌花、玻璃杯、刀叉、口布、椅背提把。
// 尺寸依模型桌組 (桌面高 0.75、桌布半徑 0.93、轉盤半徑 0.485、10 席),local 座標 = three.js (Y 朝上),桌心在原點;每種材質一個 InstancedMesh。
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const TOP = 0.75, TRAY = 0.785, SEATS = 10, A0 = Math.PI / 10; // 第一席在 18 度
const lathe = (pts, n) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
const plain = (g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; };

// 桌布:桌面平整,從桌緣往下皺褶漸深。最外不超過 0.94 m,避免碰到椅腳 (0.946 m)
export function clothGeometry() {
  const N = 180, prof = [[0.02, TOP], [0.5, TOP], [0.878, TOP], [0.893, 0.746], [0.9, 0.735]], rows = [0.68, 0.58, 0.44, 0.28, 0.12, 0.012], p = [], ix = [];
  const fold = (a) => (Math.sin(a * 23) + 0.55 * Math.sin(a * 37 + 1.3) + 0.4 * Math.sin(a * 11 + 0.6)) / 1.95;
  const ring = (f) => { for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, [r, y] = f(a); p.push(r * Math.cos(a), y, r * Math.sin(a)); } };
  prof.forEach((q) => ring(() => q)); rows.forEach((y) => { const t = (0.735 - y) / 0.723; ring((a) => [0.9 + 0.01 * t + 0.03 * Math.pow(t, 0.6) * fold(a), y]); });
  for (let j = 0; j < prof.length + rows.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; ix.push(a, b, b + N, a, b + N, a + N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  g.setAttribute('aAo', new THREE.BufferAttribute(new Float32Array(p.length / 3).map((_, i) => { const y = p[i * 3 + 1] / TOP; return y > 0.97 ? 0.92 : 0.12 + 0.6 * y; }), 1)); return g; // 桌布垂面被椅子圍住,越往下越暗
}

function parts() {
  const b = {}, add = (k, g) => (b[k] ??= []).push(plain(g));
  // ---- 每席 ----
  const glass = (h, r) => lathe([[0, 0.003], [r * 0.95, 0.002], [0.005, 0.009], [0.004, h * 0.45], [r * 0.55, h * 0.52], [r, h * 0.7], [r * 0.98, h * 0.84], [r * 0.82, h]], 12);
  for (let k = 0; k < SEATS; k++) {
    const R = new THREE.Matrix4().makeRotationY(A0 + k * Math.PI * 2 / SEATS), put = (m, g, x, y, z) => add(m, g.translate(x, y, z).applyMatrix4(R)); // x = 離桌心、z = 側向
    put('china', lathe([[0, 0.012], [0.055, 0.012], [0.082, 0.021], [0.084, 0.019], [0.06, 0.004]], 24), 0.69, TOP + 0.008, 0);                       // 疊放的小盤
    put('napkin', new THREE.ConeGeometry(0.058, 0.05, 4).scale(1, 1, 0.62), 0.69, TOP + 0.045, 0);                                                   // 口布
    put('napkin', new THREE.BoxGeometry(0.1, 0.008, 0.062), 0.69, TOP + 0.024, 0);
    put('glass', glass(0.2, 0.034), 0.587, TOP, -0.125); put('glass', glass(0.155, 0.031), 0.548, TOP, -0.192);                                       // 高腳杯、水杯
    for (const [z, blade] of [[-0.152, 1], [0.15, 0]]) { put('steel', new THREE.BoxGeometry(0.1, 0.004, 0.009), 0.765, TOP + 0.003, z); put('steel', new THREE.BoxGeometry(0.085, 0.003, blade ? 0.016 : 0.022), 0.675, TOP + 0.003, z); }  // 刀、叉
    const T = new THREE.Matrix4().makeRotationZ(-0.13), at = (m, g, y) => put(m, g.applyMatrix4(T), 1.4195, y, 0);                                    // 椅背提把 (椅背往外傾約 7 度)
    at('slot', new THREE.BoxGeometry(0.068, 0.03, 0.13), 0.824); at('steel', new THREE.BoxGeometry(0.073, 0.008, 0.136), 0.806);
  }
  // ---- 桌花 ----
  add('vase', lathe([[0, 0], [0.05, 0], [0.056, 0.012], [0.088, 0.05], [0.094, 0.08], [0.08, 0.115], [0.07, 0.125], [0.06, 0.115]], 28).translate(0, TRAY, 0));
  const c = TRAY + 0.165; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 24; i++) { // 白色圓形花:半球上均勻分布,表面做成一瓣瓣的凹凸
    const y = 1 - (i + 0.5) / 24 * 1.12, r = Math.sqrt(1 - y * y), a = i * 2.39996, g = new THREE.SphereGeometry(0.038 + rnd() * 0.006, 12, 8), q = g.attributes.position, tw = rnd() * 6;
    for (let k = 0; k < q.count; k++) { const x = q.getX(k), Y = q.getY(k), z = q.getZ(k), f = 1 + 0.09 * Math.sin(5 * Math.atan2(z, x) + tw + Y * 90); q.setXYZ(k, x * f, Y, z * f); }
    g.computeVertexNormals(); add('flower', g.translate(r * 0.112 * Math.cos(a), c + y * 0.1, r * 0.112 * Math.sin(a)));
  }
  add('leaf', new THREE.SphereGeometry(0.098, 12, 8).scale(1, 0.85, 1).translate(0, c, 0));
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + rnd() * 0.2; add('leaf', new THREE.OctahedronGeometry(1).scale(0.052, 0.004, 0.02).rotateZ(rnd() * 0.9 - 0.5).translate(0.135, c - 0.035 + rnd() * 0.05, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(a))); }
  return Object.fromEntries(Object.entries(b).map(([k, l]) => [k, k === 'slot' || k === 'steel' ? mergeGeometries(l) : mergeVertices(mergeGeometries(l), 1e-5)]));
}

export function buildTableware(matrices, mats, material) {
  return Object.entries(parts()).map(([k, g]) => {
    const I = new THREE.InstancedMesh(g, material(mats[k]), matrices.length); matrices.forEach((m, i) => I.setMatrixAt(i, m));
    I.receiveShadow = k !== 'glass'; I.castShadow = k === 'flower' || k === 'vase'; I.computeBoundingSphere(); I.userData.tableware = k; return I;
  });
}
