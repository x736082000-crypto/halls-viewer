// 洗牆燈:天花邊緣一排嵌燈往下照,在牆上形成一道道弧形光斑。
// 光斑在牆面材質的 shader 裡依「世界座標」計算 (幾十盞真的燈會太慢),所以隔屏移動時光斑留在原位、門片從光下經過。
// 只照指定的牆面材質 (def.wash = true),不會照亮地毯和餐桌。
import * as THREE from 'three';

const U = { uWw: { value: new THREE.Vector4(1.2, 0.35, 3.09, 0) }, uWwC: { value: new THREE.Color() }, uWwB: { value: 1 } };
let power = 0;
export function setWash({ pitch, off, z, power: p, c, base }) { U.uWw.value.set(pitch, off, z, 0); U.uWwC.value.set(c); U.uWwB.value = base; power = p; }
export const washLevel = (k) => { U.uWw.value.w = power * k; };

// attr = 幾何自帶沿牆座標 (web 產生的造型牆,有圓弧面);沒有時由面的朝向判斷 (模型的平牆與隔屏)
export function washMaterial(m, attr) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec4 vWw; ${attr ? 'attribute float washS;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n vWw = vec4((modelMatrix * vec4(transformed, 1.0)).xyz, ${attr ? 'washS' : '0.0'});`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vWw; uniform vec4 uWw; uniform vec3 uWwC; uniform float uWwB;')
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
      {
        vec3 wn = abs(inverseTransformDirection(nonPerturbedNormal, viewMatrix));
        float s = ${attr ? 'vWw.w' : 'wn.x > wn.z ? -vWw.z : vWw.x'}, h = max(uWw.z - vWw.y, 0.0), d = uWw.y, e = 0.0, k0 = floor(s / uWw.x);
        for (int i = -1; i <= 2; i++) {                                   // 最近的四盞
          float ds = s - (k0 + float(i)) * uWw.x, r = sqrt(ds * ds + h * h + d * d);
          float cone = smoothstep(0.875, 0.985, (h * 0.966 + d * 0.259) / r);   // 光束朝牆傾斜 15 度、半角約 29 度
          e += cone * pow(d / (r * r * r), 0.55);
        }
        e *= step(wn.y, 0.7) * (1.0 - step(26.5, -vWw.z) * step(9.4, abs(vWw.x)));  // 水平面、收納區裡的隔屏不照
        totalEmissiveRadiance += diffuseColor.rgb * uWwC * e * uWw.w; diffuseColor.rgb *= uWwB;                 // 壓低牆面底光,光斑才有層次
      }`);
  };
  m.customProgramCacheKey = () => (attr ? '|wwA' : '|ww');
}

// 造型牆的每個頂點記下沿牆座標 (找最近的牆段)
export function addWashCoord(group, faces) {
  group.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, S = new Float32Array(p.count);
    // 以三角形中心找牆段:同一片的三個頂點一定屬於同一道牆,轉角才不會錯亂 (Kit 產生的幾何沒有索引)
    for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = -(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3; let best = 1e9, side = false;
      for (const f of faces) { const tx = f.b[0] - f.a[0], ty = f.b[1] - f.a[1], L = Math.hypot(tx, ty), u = ((x - f.a[0]) * tx + (y - f.a[1]) * ty) / L, q = Math.max(0, -u, u - L) * 3 + Math.abs((x - f.a[0]) * f.nrm[0] + (y - f.a[1]) * f.nrm[1]); if (q < best) { best = q; side = Math.abs(f.nrm[0]) > 0.5; } }
      for (let k = i; k < i + 3; k++) S[k] = side ? -p.getZ(k) : p.getX(k); }
    o.geometry.setAttribute('washS', new THREE.BufferAttribute(S, 1)); });
}

// 天花上的燈具:牆段前方、隔屏軌道兩側各一排;柱子的位置跳過
export function buildWashLamps(faces, { pitch, off, z, rails }, columns, mats) {
  const P = new Map(), put = (x, y) => { if (!columns.some((c) => x > c[0] - 0.08 && x < c[2] + 0.08 && y > c[1] - 0.08 && y < c[3] + 0.08)) P.set(x.toFixed(2) + ',' + y.toFixed(2), [x, y]); };
  for (const { a, b, nrm: n, z1 } of [...faces, ...rails]) { if (z1 < 3) continue;
    const i = Math.abs(n[0]) > 0.5 ? 1 : 0, [lo, hi] = [a[i], b[i]].sort((p, q) => p - q), at = a[1 - i] + n[1 - i] * off;
    for (let k = Math.ceil((lo + 0.01) / pitch); k * pitch < hi; k++) i ? put(at, k * pitch) : put(k * pitch, at); }
  const M = [...P.values()].map(([x, y]) => new THREE.Matrix4().makeTranslation(x, z, -y)), grp = new THREE.Group();
  for (const [g, m] of [[new THREE.CylinderGeometry(0.052, 0.052, 0.012, 16), mats.rim], [new THREE.CylinderGeometry(0.034, 0.034, 0.016, 14), mats.light]]) { const I = new THREE.InstancedMesh(g, m, M.length); M.forEach((q, i) => I.setMatrixAt(i, q)); I.computeBoundingSphere(); grp.add(I); }
  return grp;
}
