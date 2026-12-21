// 活動隔屏:每片門板有前、後兩個吊點,沿模型裡的軌道滑行:主軌 → 轉彎段 → 收納軌,
// 進收納區前後吊點轉到收納副軌,門板轉 90° 後逐片並排疊放。尺寸全部量自 SketchUp 模型 (公尺,SketchUp 座標)。
import * as THREE from 'three';

const T = { x: 14.41, y0: 4.905, yBend: 26.255, r: 0.45, yStore: 26.705,  // 主軌中心線、轉彎起點、轉彎半徑、收納軌中心線
  pitch: 0.62, lead: 0.273,                 // 兩吊點間距 (= 兩道收納軌的距離);前吊點到門板前緣
  turn0: 15.5, turn1: 16.5,                 // 在收納軌的這段 x 範圍內轉 90°
  slot0: 18.7375, slot: 0.125 };            // 最裡面一片的中心、每片間隔
const SPEED = 2.4, GAP = 0.95, EASE = 0.9;  // 行進速度 m/s、前後兩片出發間隔 s、起步與煞停時間 s
// 收邊門:填滿 F209 牆端退縮出來的開口。鉸鏈 (x, y) 在牆端背面,往收納區翻 180° 貼到後牆背面;
// w / t / h = 門寬、厚 (同牆厚)、高;time = 開或關一次的秒數。收納時先開門再走門板,展開時順序相反。
export const DOOR = { x: 13.90, y: 26.39, w: 0.44, t: 0.12, h: 2.99, z: 0.005, lintel: [3.005, 3.1], time: 2 };
const smooth = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const L1 = T.yBend - T.y0, L2 = L1 + T.r * Math.PI / 2;

function track(s) {
  if (s <= L1) return [T.x, T.y0 + s];
  if (s >= L2) return [T.x + T.r + s - L2, T.yStore];
  const a = (s - L1) / T.r; return [T.x + T.r * (1 - Math.cos(a)), T.yBend + T.r * Math.sin(a)];
}
// 前吊點走到 s 時,門板的 [前吊點 x, y, 朝後吊點的方向 dx, dy]
export function pose(s) {
  const p = track(s);
  if (p[0] >= T.turn0 && s > L2) {
    const k = Math.min(1, (p[0] - T.turn0) / (T.turn1 - T.turn0)), a = k * k * (3 - 2 * k) * Math.PI / 2;
    return [...p, -Math.cos(a), Math.sin(a)];
  }
  let lo = s - T.pitch * 1.3, hi = s - T.pitch * 0.9;  // 後吊點也在同一條軌上,與前吊點直線距離固定
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2, q = track(m); if (Math.hypot(p[0] - q[0], p[1] - q[1]) > T.pitch) lo = m; else hi = m; }
  const q = track(lo), d = Math.hypot(q[0] - p[0], q[1] - p[1]);
  return [...p, (q[0] - p[0]) / d, (q[1] - p[1]) / d];
}
const travel = (t, S) => { // 等加速起步、等速、等減速煞停
  const e = Math.min(EASE, S / SPEED), D = S / SPEED + e;
  if (t <= 0) return 0; if (t >= D) return S;
  if (t < e) return SPEED * t * t / (2 * e);
  if (t > D - e) return S - SPEED * (D - t) ** 2 / (2 * e);
  return SPEED * (t - e / 2);
};

export class Partition {
  // side:+1 = A (右側 F210)、-1 = B (左側 F208,鏡射);panels:[{ node, y0, y1 }]
  constructor(name, side, panels, door) {
    this.name = name; this.side = side; this.t = 0; this.dir = 0; this.door = door;
    this.panels = panels.sort((a, b) => b.y1 - a.y1).map((p, i) => {   // 靠轉彎處的先走
      const s0 = p.y1 - T.lead - T.y0, s1 = L2 + (T.slot0 - i * T.slot) - (T.x + T.r);
      p.node.matrixAutoUpdate = false;
      return { ...p, len: p.y1 - p.y0, s0, S: s1 - s0, start: DOOR.time + i * GAP };
    });
    this.total = Math.max(...this.panels.map((p) => p.start + p.S / SPEED + EASE));
    this.apply();
  }
  get progress() { return this.t / this.total; }
  get label() { return this.t <= 0 ? '展開' : this.t >= this.total ? '已收納' : `${Math.round(this.progress * 100)}%`; }
  poses(t = this.t) { return this.panels.map((p) => ({ len: p.len, moved: t > p.start, p: pose(p.s0 + travel(t - p.start, p.S)) })); }
  doorAngle(t = this.t) { return smooth(t / DOOR.time) * Math.PI; }
  apply() {
    if (this.door) this.door.rotation.y = this.doorAngle() * this.side;
    const R = new THREE.Matrix4(), O = new THREE.Matrix4(), sd = this.side;
    this.poses().forEach(({ p: [x, y, dx, dy] }, i) => {
      const p = this.panels[i], h = Math.atan2(-dx, -dy) * sd;          // 0 = 展開時的方向
      O.makeTranslation(-T.x * sd, 0, p.y1 - T.lead);                   // 先把前吊點移到原點 (three 的 z = -y)
      R.makeRotationY(Math.PI + h).setPosition(x * sd, 0, -y);
      p.node.matrix.multiplyMatrices(R, new THREE.Matrix4().makeRotationY(Math.PI).multiply(O));
      p.node.matrixWorldNeedsUpdate = true;
    });
  }
  set(progress) { this.t = progress * this.total; this.dir = 0; this.apply(); }
  play(dir) { this.dir = dir; }
  tick(dt) {
    if (!this.dir) return false;
    this.t = Math.min(this.total, Math.max(0, this.t + this.dir * dt));
    if (this.t === 0 || this.t === this.total) this.dir = 0;
    this.apply(); return true;
  }
  doorCorners(t) { const a = this.doorAngle(t), c = Math.cos(a), s = Math.sin(a);
    return [[0, 0], [DOOR.w, 0], [DOOR.w, -DOOR.t], [0, -DOOR.t]].map(([u, v]) => [DOOR.x + u * c - v * s, DOOR.y + u * s + v * c]); }
  // 檢查用:回傳門板的平面四角 (A 側座標)
  corners(t) {
    return this.poses(t).map(({ len, p: [x, y, dx, dy] }) => { const w = 0.055, f = -T.lead, b = len - T.lead;
      return [[f, w], [f, -w], [b, -w], [b, w]].map(([u, v]) => [x + dx * u - dy * v, y + dy * u + dx * v]); });
  }
}
