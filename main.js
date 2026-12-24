import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { CONFIG } from './config.js';
import { initSurfaces, surface, setSurfaces } from './surfaces.js';
import { carpet, swatch } from './carpets.js';
import { buildScheme } from './schemes.js';
import { Partition, DOOR } from './partition.js';
import { buildTableware, clothGeometry } from './tableware.js';
import { setWash, washLevel, washMaterial, addWashCoord, buildWashLamps } from './wallwash.js';
import { RoomProbe, loadBaked, floorAO, vertexAO } from './baked.js';
import { buildDoors } from './doors.js';
import { LedScreen } from './screen.js';
import { trackKeys } from './keys.js';
import { buildStage, blackout } from './stage.js';
import { findEdges, buildNosing } from './nosing.js';
import { buildSeats } from './seats.js';

const $ = (s) => document.querySelector(s), V = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
const KINDS = ['ceil', 'wall', 'carpet3'];

// ---------- 算圖 ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x15161a);
const baseEnv = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environment = baseEnv;
const probe = new RoomProbe(renderer, scene); let probeDirty = false, probeL = 0; // 環境光探針 (web/baked.js);probeL = 環景平均亮度,0 = 還沒拍
const camera = new THREE.PerspectiveCamera(65, 1, 0.08, 220);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, 4, 4); gtao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.5, scale: 1.2, samples: 12 }); gtao.enabled = false; composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.25, 0.5, 1.0); composer.addPass(bloom); composer.addPass(new OutputPass());
const hemi = new THREE.HemisphereLight(0xfff4e6, 0xb9a288, 1), lights = new THREE.Group(); scene.add(hemi, lights);
const texDefs = {}; initSurfaces({ surfaces: { maps: texDefs } }, renderer);

let still = 1, cur = null, shadowDirty = true, mood = 'full', loadId = 0;
const glasses = new Set(), res = { q: CONFIG.quality.default, scale: 1, n: 0, t: 0 };
const isTouch = () => document.body.classList.contains('touch');
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch'); // 有觸控筆電:第一次用手指碰畫面時才切換 (見下方)
if (isTouch() && Math.min(innerWidth, innerHeight) < 600) document.body.classList.add('hide'); // 手機先收起面板
function resize() {
  const w = innerWidth, h = innerHeight, pr = CONFIG.quality.levels[res.q].pr * res.scale * (isTouch() ? Math.min(devicePixelRatio || 1, 1.6) : 1); // 手機螢幕像素密,乘上去才不會糊
  renderer.setPixelRatio(pr); renderer.setSize(w, h); composer.setPixelRatio(pr); composer.setSize(w, h); camera.aspect = w / h; camera.fov = Math.min(85, Math.max(65, 2 * Math.atan(0.466 / camera.aspect) * 180 / Math.PI)); /* 直式螢幕放大視野,左右至少約 50 度 */ camera.updateProjectionMatrix();
}
function setQuality(k) {
  const q = CONFIG.quality.levels[k]; res.q = k; res.scale = 1;
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) { rt.samples = q.msaa; rt.dispose(); }
  gtao.enabled = q.ao; setSurfaces(q.surf); glasses.forEach((m) => setGlass(m, q.glass && !(m.userData.lod && k !== 'high' && still < 0.25))); renderer.transmissionResolutionScale = q.glass || 1; lights.children.forEach((l) => { if (l.userData.caster) l.castShadow = q.shadows; }); shadowDirty = true;
  resize(); mark('#quality', k);
}

// ---------- 材質 ----------
const matCache = new Map(), glows = new Set();
// 玻璃:完全透明 + 折射 (transmission);「流暢」畫質改用一般半透明,省下重畫背景
function setGlass(m, on) { const t = on ? 1 : 0; if (m.transmission === t) return; m.transmission = t; m.transparent = !t; m.opacity = t ? 1 : m.userData.o; m.color.set(t ? m.userData.c : '#59636a'); /* 半透明模式用深色,杯身才不會像霧面 */ m.depthWrite = !!t; m.needsUpdate = true; }
function material(def, pattern) {
  const key = JSON.stringify([def, pattern]);
  if (matCache.has(key)) return matCache.get(key);
  let m;
  if (def.e) { m = new THREE.MeshBasicMaterial({ color: def.c }); m.userData.glow = new THREE.Color(def.c).multiplyScalar(def.e); glows.add(m); if (def.vc) m.vertexColors = true; m.side = def.vc ? THREE.DoubleSide : THREE.FrontSide; }
  else if (def.g) { // g = 玻璃厚度 (公尺)、o =「流暢」畫質的不透明度
    m = new THREE.MeshPhysicalMaterial({ color: def.c ?? '#ffffff', roughness: def.r ?? 0, metalness: 0, ior: 1.5, thickness: def.g, attenuationColor: new THREE.Color(def.tint ?? '#ffffff'), attenuationDistance: def.d ?? 1000, envMapIntensity: def.env ?? 1.5, transmission: 1 });
    m.userData.o = def.o ?? 0.15; m.userData.c = def.c ?? '#ffffff'; m.userData.lod = !!def.lod; glasses.add(m); setGlass(m, CONFIG.quality.levels[res.q].glass);
  } else {
    const Phys = def.sh || def.cc; // sh = 布料絨毛光澤、cc = 表面亮光漆
    m = new (Phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ ...(def.sh && { sheen: def.sh, sheenRoughness: 0.55, sheenColor: new THREE.Color(def.c).lerp(new THREE.Color('#ffffff'), 0.35) }), ...(def.cc && { clearcoat: def.cc, clearcoatRoughness: def.ccr ?? 0.12 }), color: def.c, roughness: def.r ?? 0.8, metalness: def.m ?? 0, side: THREE.DoubleSide, envMapIntensity: def.m ? 1.6 : 1 });
    if (def.wash) washMaterial(m, def.wash === 'attr'); // 要在 surface() 之前
    if (def.gain) m.color.multiplyScalar(def.gain); // 亮度補償
    if (def.vc) m.vertexColors = true; // 顏色再乘上造型自帶的頂點色
    if (def.ao) floorAO(m, def.ao); if (def.av) vertexAO(m); // 烘焙的遮蔽陰影
    if (def.o) { m.transparent = true; m.opacity = def.o; m.depthWrite = false; }
    if (def.s) { const k = `${def.s}|${def.size}|${def.k}`; texDefs[k] = { file: def.s, size: def.size, color: def.k ?? 0.85, bump: 0.8, rough: 0.8 }; surface(m, k, pattern && carpet(pattern)); }
  }
  if (def.clip) { m.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 0, -1), -def.clip)]; renderer.localClippingEnabled = true; } // 只畫 y > clip 的部分 (模型天花不伸進舞台)
  matCache.set(key, m); return m;
}
// 門板兩端的鋁製封邊,讓每片的分縫看得出來 (模型的門板是素面方塊)
function addEdges(node, x, { y0, y1 }) {
  for (const y of [y0 + 0.008, y1 - 0.008]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.113, 2.99, 0.016).translate(x, 1.5, -y), material({ c: '#8d9196', s: 'brushed', size: 0.5, r: 0.4, m: 0.8 })); m.receiveShadow = true; node.add(m); }
}

// 收邊門與門上固定板 (side:+1 = A、-1 = B 鏡射);面材跟著隔屏方案
function addDoor(S, side) {
  const hinge = new THREE.Group(), slab = (z0, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(DOOR.w, z1 - z0, DOOR.t).translate(side * DOOR.w / 2, (z0 + z1) / 2, DOOR.t / 2)); m.userData.role = 'screen'; m.castShadow = m.receiveShadow = true; return m; };
  const top = slab(...DOOR.lintel), edge = new THREE.Mesh(new THREE.BoxGeometry(0.012, DOOR.h - DOOR.z, DOOR.t + 0.004).translate(side * (DOOR.w - 0.005), (DOOR.z + DOOR.h) / 2, DOOR.t / 2), material({ c: '#8d9196', s: 'brushed', size: 0.5, r: 0.4, m: 0.8 }));
  hinge.add(slab(DOOR.z, DOOR.h), edge);
  for (const o of [hinge, top]) { o.position.set(side * DOOR.x, 0, -DOOR.y); S.root.add(o); }
  return hinge;
}

// ---------- 載入空間 ----------
// 把方塊類物件超出 y 的前段截掉 (模型裡多出來的部分;模型檔不動)
function trimFront(m, y) {
  const g = (m.geometry = m.geometry.clone()), p = g.attributes.position, inv = m.matrixWorld.clone().invert(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (-v.z < y) { v.z = -y; v.applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z); } }
  p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
}
const loader = new GLTFLoader(), spaces = {}, LM = THREE.DefaultLoadingManager;
let pending = false; LM.onStart = () => (pending = true); LM.onLoad = () => (pending = false);
async function texturesReady() { for (const t = performance.now(); pending && performance.now() - t < 10000;) await new Promise((r) => setTimeout(r, 50)); } // 最多等 10 秒
async function loadSpace(key) {
  if (spaces[key]) return spaces[key];
  const C = CONFIG.spaces[key];
  const [gltf, data] = await Promise.all([loader.loadAsync(`./model/${key}.glb`), fetch(`./model/${key}.json`).then((r) => { if (!r.ok) throw new Error(`${key}.json ${r.status}`); return r.json(); })]);
  const seatAO = await loadBaked(key);
  const S = { key, C, data: { ...data, front: C.stage?.front, zones: C.zones, columns: C.columnRects }, root: new THREE.Group(), floors: [], seats: [], ceil: [], top: [], pick: {}, built: {}, parts: [] };
  const inst = new Map(), panels = { A: [], B: [] }, names = gltf.parser.json.nodes.map((n) => n.name);
  gltf.scene.updateMatrixWorld(true);
  for (const node of [...gltf.scene.children]) {
    const name = names[gltf.parser.associations.get(node).nodes], meshes = []; node.traverse((o) => o.isMesh && meshes.push(o)); // 載入器會改節點名稱,所以查原始名稱
    if (C.hide?.test(name)) continue;
    if (name.startsWith('inst:')) { for (const m of meshes) { const id = m.geometry.uuid; if (!inst.has(id)) inst.set(id, { m, M: [] }); inst.get(id).M.push(node.matrixWorld.clone()); } continue; }
    for (const m of meshes) {
      const src = names && gltf.parser.json.materials[gltf.parser.associations.get(m.material).materials].name;
      const tr = C.trim?.find((t) => t.name.test(name)); if (tr) trimFront(m, tr.y);
      m.userData.src = src; m.userData.model = name; m.material = material({ ...(C.materials?.[src] ?? CONFIG.materials[src] ?? { c: '#888888' }), ...(C.floor.test(name) && { ao: key }), ...(C.stage && (C.ceilNodes.test(name) || C.hideTop.test(name)) && { clip: C.stage.front }) }); m.receiveShadow = true;
      if (C.wallTint.test(name) && src !== '玻璃') m.userData.role = 'wall';
      if (C.carpet.test(name) && !/踏鼻|階燈/.test(name)) m.userData.role = 'carpet3';
      if (C.doorLeaf?.test(name)) m.userData.role = 'door';
      if (C.columns?.test(name)) { m.userData.tinted = m.userData.role === 'wall'; m.userData.role = 'col'; m.userData.base = m.material; }
      if (C.screen?.test(name)) { S.led = new LedScreen(C.led); m.material = S.led.material; m.userData.role = null; }
    }
    S.root.add(node); node.updateMatrixWorld(true);
    if (C.floor.test(name)) S.floors.push(...meshes);
    if (C.ceilNodes.test(name)) { S.ceil.push(node); meshes.forEach((m) => { if (m.userData.src === '頂板') m.userData.role = 'ceil'; }); }
    if (C.hideTop.test(name)) S.top.push(node);
    if (C.pilaster?.test(name)) S.pil = node;
    const q = /^([AB])_.*格屏.*\/(.+)$/.exec(name);
    if (q) {
      meshes.forEach((m) => { m.userData.role = m.userData.src === '走道' ? 'screen' : null; m.castShadow = true; });
      if (q[2] !== '固定端') { const b = new THREE.Box3().setFromObject(node); const p = { node, y0: -b.max.z, y1: -b.min.z }; panels[q[1]].push(p); addEdges(node, (b.min.x + b.max.x) / 2, p); }
    }
  }
  for (const { m, M } of inst.values()) {
    const src = gltf.parser.json.materials[gltf.parser.associations.get(m.material).materials].name;
    const as = gltf.parser.associations.get(m), geo = C.tableware && src === C.tableware.cloth ? clothGeometry() : m.geometry, av = seatAO(as.meshes, as.primitives ?? 0, m.geometry.attributes.position.count);
    if (av && geo === m.geometry) geo.setAttribute('aAo', av);
    const I = new THREE.InstancedMesh(geo, material({ ...(C.materials?.[src] ?? CONFIG.materials[src] ?? { c: '#888888' }), ...(geo.attributes.aAo && { av: 1 }) }), M.length); M.forEach((x, i) => I.setMatrixAt(i, x));
    I.userData = { src, av: !!geo.attributes.aAo, base: I.material };
    I.castShadow = I.receiveShadow = true; I.computeBoundingSphere(); S.seats.push(I); S.root.add(I);
    if (C.seat && src === '寶藍布') { geo.computeBoundingBox(); const w = geo.boundingBox.max.x; (S.seatAt ??= []).push(...M.map((x) => ({ M: x, w }))); } // 椅位與半寬,給新座椅用
    if (C.seat) I.userData.seat = 'A';
    if (C.tableware && src === C.tableware.cloth) for (const t of buildTableware(M, C.tableware.mats, material)) { S.seats.push(t); S.root.add(t); }
  }
  if (C.doors) S.root.add(buildDoors(C.doors, { frame: material({ c: '#1b1c1f', r: 0.5, m: 0.4 }), handle: material({ c: '#8f9296', r: 0.4, m: 0.7 }) }));
  if (C.nosing) { // 踏步階角的金屬止滑條
    const all = []; S.root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.userData.model) all.push(o); });
    const edges = findEdges(C.nosing.steps.map(({ name, x }) => ({ x, meshes: all.filter((o) => name.test(o.userData.model)) })), all.filter((o) => C.nosing.solid.test(o.userData.model)));
    S.root.add((S.nosing = buildNosing(edges, { metal: material(C.nosing.metal), grip: material(C.nosing.grip) }))); S.nosing.userData.edges = edges;
  }
  if (C.wash) {
    const rail = (x, s) => ({ a: [x, 4.9], b: [x, 26.2], nrm: [s, 0], z1: 3.1 });
    const g = buildWashLamps(S.data.faces, { ...C.wash, rails: [rail(-14.47, -1), rail(-14.35, 1), rail(14.35, -1), rail(14.47, 1)] }, C.columnRects ?? [], { rim: material({ c: '#d9d3c8', r: 0.6 }), light: material(C.wash.light) }); S.root.add(g); S.top.push(g);
  }
  if (C.stage) { // 舞台天花與布簾 (web/stage.js):不屬於任何天花方案;模型原本伸進舞台的天花在隔間處切齊
    const g = buildStage(C.stage, material);
    S.root.add(g.fixed, g.top); S.stage = g; S.top.push(g.top);
    if (C.stage.black) blackout(S.root, C.stage.black, material, (o) => ['wall', 'col'].includes(o.userData.role));
  }
  if (C.partition) S.parts = [new Partition('A', 1, panels.A, addDoor(S, 1)), new Partition('B', -1, panels.B, addDoor(S, -1))];
  return (spaces[key] = S);
}

// ---------- 方案 ----------
const setRole = (role, mat) => cur.root.traverse((o) => { if (o.isMesh && o.userData.role === role) o.material = mat; });
function pick(kind, k) {
  const S = cur; if (!S.C[kind][k]) k = setOf(S.C, k, kind); /* 舊網址可能指到已刪除的款式 */ const def = S.C[kind][k]; S.pick[kind] = k;
  if (kind === 'carpet3') setRole(kind, material({ c: def.tone ?? '#ffffff', s: 'carpet', size: 0.9, r: 1, ao: S.key, gain: CONFIG.probe.carpet }, { type: def.type, colors: def.colors, src: def.src, size: def.size }));
  else {
    const ww = kind === 'wall' && S.C.wash, W = (d, v = true) => (ww && !d.e && !d.m ? { ...d, wash: v } : d); // 洗牆燈照得到的牆面材質
    if (!S.built[kind + k]) { S.root.add((S.built[kind + k] = buildScheme(kind, def, S.data, (n) => material(W(def[n], 'attr'), def[n].pattern)))); if (kind === 'wall' && S.C.stage?.black) blackout(S.built[kind + k], S.C.stage.black, material, () => true); if (ww) addWashCoord(S.built[kind + k], S.data.faces); }
    if (def.tint) setRole(kind, material({ ...W(def.tint), ...(kind === 'ceil' && S.C.stage && { clip: S.C.stage.front }) }));
    if (kind === 'ceil') showCeil($('#showCeil').checked);
    else { for (const [i, g] of Object.entries(S.built)) if (i.startsWith('wall')) g.visible = i === kind + k; S.root.traverse((o) => { if (o.userData.role === 'col') o.material = def.column ? material(def.column) : o.userData.tinted && def.tint ? material(def.tint) : o.userData.base; }); if (C_DOOR(S.C)) setRole('door', material(def.door ?? (def.main ? { ...def.main, vc: undefined } : def.tint))); if (S.pil) S.pil.visible = !!def.keepPilaster; if (def.screen) setRole('screen', material(W(def.screen))); }
  }
  if (kind === 'wall') { // 牆面方案可以指定座椅布面 (seat) 的顏色;沒寫就用原色
    for (const I of S.seats) if (I.userData.base) { const c = def.seat?.[I.userData.src]; I.material = c ? material({ ...(S.C.materials?.[I.userData.src] ?? CONFIG.materials[I.userData.src]), c, ...(I.userData.av && { av: 1 }) }) : I.userData.base; }
  }
  mark('#' + kind, k); mark('#sets', [...'ABC'].find((q) => KINDS.every((x) => S.pick[x] === setOf(S.C, q, x))) ?? null); probeDirty = true; setMood(mood); shadowDirty = true; saveHash();
}
const setOf = (C, k, kind) => C.sets?.[k]?.[kind] ?? k; // 整套方案 k 在這一項用哪一款
const C_DOOR = (C) => C.doors || C.doorLeaf; // 有要跟著牆面換材質的門片 (不寫 def.door 時,用牆面的主材質)
function showCeil(on) {
  $('#showCeil').checked = on; const S = cur, keep = !!S.C.ceil[S.pick.ceil]?.keep;
  S.top.forEach((n) => (n.visible = on)); S.ceil.forEach((n) => (n.visible = on && keep));
  for (const [i, g] of Object.entries(S.built)) if (i.startsWith('ceil')) g.visible = on && i === 'ceil' + S.pick.ceil;
}
const showSeats = (on) => { $('#showSeats').checked = on; cur.seats.forEach((s) => (s.visible = on && (!s.userData.seat || s.userData.seat === cur.pick.seat))); shadowDirty = true; };
// 座椅款式 (只有演藝廳有):A = 模型原座椅、B = web/seats.js。與「整套方案」無關,切換方案不會改座椅
function pickSeat(k) {
  const S = cur, D = S.C.seat; if (!D) return; if (!D[k]) k = 'A'; S.pick.seat = k;
  if (D[k].mats && !S.seats.some((s) => s.userData.seat === k)) for (const m of buildSeats(S.seatAt, D[k].mats, material)) { S.seats.push(m); S.root.add(m); }
  showSeats($('#showSeats').checked); mark('#seat', k); probeDirty = true; saveHash();
}

// ---------- 燈光 ----------
let screenLight = null;
function buildLights(L) {
  lights.children.forEach((l) => l.dispose?.()); lights.clear(); const sh = CONFIG.quality.levels[res.q].shadows;
  const add = (p, t, pow, ang, kind, caster) => {
    const s = new THREE.SpotLight(kind === 'stage' ? 0xfff1dd : 0xffe3bf, 0, 0, ang, 0.9, 2); s.position.copy(V(p)); s.target.position.copy(V(t)); s.userData = { pow, kind, caster };
    if (caster) { s.castShadow = sh; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0006; s.shadow.normalBias = L.shadowBias ?? 0.03; s.shadow.camera.near = 0.3; }
    lights.add(s, s.target);
  };
  L.room.forEach((p, i) => add(p, [p[0], p[1] + 0.01, 0], L.power, L.angle, 'room', i < 4));
  L.stage.forEach(([x, y, z, tx, ty]) => add([x, y, z], [tx, ty, 0.6], L.stagePower, L.stageAngle ?? 0.75, 'stage', false));
  if (L.screen) { add(L.screen.p, L.screen.t, L.screen.power, L.screen.angle, 'screen', false); screenLight = lights.children.at(-2); } else screenLight = null; // LED 幕的光
}
function setMood(k) {
  if (cur.C.wash) setWash(cur.C.wash);
  mood = k; const M = CONFIG.moods[k];
  const amb = cur.C.lights.amb * M.amb; hemi.intensity = amb * (probeL ? CONFIG.probe.hemi : 1); scene.environmentIntensity = probeL ? CONFIG.probe.level * amb / probeL : 0.28 * M.amb; // 依環景平均亮度拉平,換方案不會忽明忽暗
  lights.children.forEach((l) => { if (l.isSpotLight) l.intensity = l.userData.pow * (M[l.userData.kind] ?? 1); });
  if (cur.C.wash) washLevel(M.wash);
  glows.forEach((m) => m.color.copy(m.userData.glow).multiplyScalar(M.line)); mark('#moods', k);
}

// 拍環景 -> 烘焙成環境光。固定用「全亮」拍,各燈光模式只調強度
function bakeProbe() {
  const m = mood, glass = []; probeDirty = false; probeL = 0; scene.environment = baseEnv; setMood('full'); renderer.shadowMap.needsUpdate = true;
  cur.root.traverse((o) => { if (o.isMesh && glasses.has(o.material)) glass.push(o); });
  probeL = Math.max(0.02, probe.capture(V(cur.C.probe), glass, CONFIG.probe.sat)); setMood(m); shadowDirty = true;
}

// ---------- 視角與操作 ----------
const orbit = new OrbitControls(camera, renderer.domElement); orbit.enableDamping = true; orbit.dampingFactor = 0.12; orbit.minDistance = 0.3; orbit.maxDistance = 90;
if (CONFIG.invertX.orbit) { const f = orbit._rotateLeft; orbit._rotateLeft = (a) => f.call(orbit, -a); } // OrbitControls 沒有單獨反轉左右的設定
const keys = trackKeys((e) => { // 傳回 false = 不當成移動鍵
  if (e.code === 'KeyH') { if (!e.repeat) document.body.classList.toggle('hide'); return false; }
  if (/SELECT|INPUT/.test(e.target.tagName)) return false;
  if (/^Arrow|^Key[WASD]$/.test(e.code) && mode === 'orbit') { pref = 'walk'; setMode('walk'); }
}), joy = { x: 0, y: 0, id: null }, ray = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
let mode = 'orbit', pref = CONFIG.startMode, /* 使用者選的模式:切換視角、空間時沿用 */ fly = null, yaw = 0, pitch = 0, flying = false; // flying = 用 Q / E 調過高度:走動時維持該高度,按 F 才回到地面
function setMode(m) {
  mode = m; fly = null; flying = false; orbit.enabled = m === 'orbit'; document.body.classList.toggle('walk', m === 'walk'); $('#mOrbit').classList.toggle('on', m === 'orbit'); $('#mWalk').classList.toggle('on', m === 'walk');
  const d = camera.getWorldDirection(new THREE.Vector3());
  if (m === 'walk') { yaw = Math.atan2(-d.x, -d.z); pitch = Math.asin(d.y); if (over) goView(0, 'walk', true); } // 從俯瞰進入行走:先回到室內
  else enterOrbit(d, 5);
  $('#hint').textContent = m === 'walk' ? '拖曳轉頭 · W A S D 或方向鍵行走 · Q 上升 / E 下降 · F 回到地面 · Shift 加速' : '拖曳旋轉 · 滾輪前進後退 · 右鍵平移 · Q 上升 / E 下降';
}
// 環繞:繞著視線前方最多 CONFIG.orbitRadius 公尺的一點轉,鏡頭一律留在室內 (不穿出牆面、天花與展開的隔屏);滾輪 / 雙指 = 沿視線前進後退。
// 只有「俯瞰」類視角 (top) 例外,本來就要從外面往下看。
// space.room = { x 半寬, y: [前, 後], stage: [舞台深度, 該處半寬], back: [後方中央房間的 y, 半寬], top: [[y, 最高鏡頭高度], ...] }
let hold = null, over = false; // hold = { r 半徑, last 上一格的距離 },null = 不限制;over = 目前是俯瞰視角
const lim = (y, x) => { // 該位置可以活動的範圍 (模型座標)
  const R = cur.C.room, T = R.top; let i = 1; while (i < T.length - 1 && T[i][0] < y) i++; const [a, za] = T[i - 1], [b, zb] = T[i], hw = R.stage && y < R.stage[0] ? R.stage[1] : R.x;
  let x0 = -hw, x1 = hw, y1 = R.y[1]; const w = 14.1; // w = 隔屏中心線往內
  if (R.back) { if (y > R.back[0]) { if (x > 0) x0 = R.back[1]; else x1 = -R.back[1]; } else if (Math.abs(x) < R.back[1]) y1 = R.back[0]; }
  cur.parts.forEach((p, k) => { if (p.progress >= 1) return; const s = k ? -1 : 1; if (x * s > w + 0.3) { if (s > 0) x0 = w + 0.6; else x1 = -w - 0.6; } else if (s > 0) x1 = Math.min(x1, w); else x0 = Math.max(x0, -w); });
  return { x0, x1, y0: R.y[0], y1, z1: za + (zb - za) * Math.min(1, Math.max(0, (y - a) / (b - a))) }; };
const E = 1e-4, inRoom = (p) => { const L = lim(-p.z, p.x); return p.x >= L.x0 - E && p.x <= L.x1 + E && -p.z >= L.y0 - E && -p.z <= L.y1 + E && p.y <= L.z1 + E; };
const pullIn = (p) => { const L = lim(-p.z, p.x); return p.set(Math.min(L.x1, Math.max(L.x0, p.x)), Math.min(L.z1, p.y), Math.min(-L.y0, Math.max(-L.y1, p.z))); };
function reach(p, d, max) { // 從 p 往 d 方向最多走 max,不出界的距離 (每 0.15 m 檢查一次)
  const q = new THREE.Vector3(), ok = (s) => inRoom(q.copy(p).addScaledVector(d, s)), n = Math.ceil(max / 0.15); let a = 0, b = max, hit = false;
  for (let k = 1; k <= n; k++) { const s = max * k / n; if (!ok(s)) { b = s; hit = true; break; } a = s; } if (!hit) return max;
  for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m; } return a; }
function enterOrbit(d, dist) { // d = 視線方向、dist = 原本到目標的距離
  if (over) { hold = null; orbit.target.copy(camera.position).addScaledVector(d, dist); return; }
  pullIn(camera.position); const r = Math.max(0.4, reach(camera.position, d, Math.min(dist, CONFIG.orbitRadius)));
  hold = { r, last: r }; orbit.target.copy(camera.position).addScaledVector(d, r);
}
function tickOrbit(ground) {
  if (!hold) { orbit.update(); return; }
  const d = new THREE.Vector3(), c = camera.position, t = orbit.target, aim = () => { d.subVectors(t, c); const l = d.length(); d.divideScalar(l || 1); return l; };
  orbit.update(); const go = (hold.last - aim()) * 12 / Math.max(1, hold.last); // 縮放量改成前進的距離 (滾輪一格約 0.6 m)
  if (Math.abs(go) > 0.005) { c.copy(t).addScaledVector(d, -hold.last); c.addScaledVector(d, Math.sign(go) * reach(c, d.clone().multiplyScalar(Math.sign(go)), Math.abs(go))); hold.r = Math.max(0.4, reach(c, d, CONFIG.orbitRadius)); t.copy(c).addScaledVector(d, hold.r); }
  pullIn(t); c.copy(t).addScaledVector(d, -reach(t, d.clone().negate(), hold.r)); // 平移也不出界
  const g = ground(); if (g !== undefined) c.y = Math.min(lim(-c.z, c.x).z1, Math.max(c.y, g + 0.3));
  hold.last = c.distanceTo(t); if (hold.last > 0.01) camera.lookAt(t);
}
function goView(i, next, instant = false) {
  const v = cur.C.views[i]; next ??= v.top ? 'orbit' : pref; over = !!v.top; hold = null; if (mode === 'walk') setMode('orbit');
  showCeil(!v.top); fly = { p0: camera.position.clone(), p1: V(v.p), t0: orbit.target.clone(), t1: V(v.t), k: instant ? 1 : 0, next }; orbit.enabled = false; mark('#views', i);
  if (instant) tickCamera(0); // 立刻就位,不等下一格
}
function tickCamera(dt) {
  keys.check();
  if (fly) {
    fly.k = Math.min(1, fly.k + dt / 1.3); const e = fly.k * fly.k * (3 - 2 * fly.k), { t1, next } = fly;
    camera.position.lerpVectors(fly.p0, fly.p1, e); orbit.target.lerpVectors(fly.t0, t1, e); camera.lookAt(orbit.target);
    if (fly.k === 1) { setMode(next); if (next === 'orbit') { const d = t1.clone().sub(camera.position), l = d.length(); enterOrbit(d.divideScalar(l), l); } }
    return;
  }
  const on = (...c) => c.some((k) => keys.has(k)), dy = (on('KeyQ') - on('KeyE')) * (on('ShiftLeft', 'ShiftRight') ? 5 : 2) * dt; // Q 上升、E 下降
  const ground = (y = 30) => { ray.set(new THREE.Vector3(camera.position.x, y, camera.position.z), DOWN); return ray.intersectObjects(cur.floors, false)[0]?.point.y; };
  const roof = () => { // 上方最近的天花 (關掉「天花」顯示就不擋)
    const L = [...cur.top, ...cur.ceil, ...Object.entries(cur.built).filter(([k]) => k.startsWith('ceil')).map(([, g]) => g)].filter((o) => o.visible);
    ray.set(camera.position, UP); return ray.intersectObjects(L, true)[0]?.point.y ?? 99; };
  if (dy) { flying = true; const y0 = camera.position.y, y = Math.min(30, dy > 0 ? Math.max(y0, roof() - 0.25) : 30, Math.max((ground() ?? 0) + 0.3, y0 + dy)); camera.position.y = y; if (mode === 'orbit') orbit.target.y += y - y0; } // 最低離地 0.3 m
  if (mode === 'orbit') { tickOrbit(ground); return; }
  if (on('KeyF')) flying = false;
  const f = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') - joy.y, r = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + joy.x, v = (on('ShiftLeft', 'ShiftRight') ? 6 : 2.6) * dt;
  camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.position.x += (-Math.sin(yaw) * f + Math.cos(yaw) * r) * v; camera.position.z += (-Math.cos(yaw) * f - Math.sin(yaw) * r) * v;
  if (flying) { const g = ground(); if (g !== undefined) camera.position.y = Math.max(camera.position.y, g + 0.3); return; }
  const h = ground(camera.position.y); if (h !== undefined) camera.position.y += (h + CONFIG.eyeHeight - camera.position.y) * Math.min(1, dt * 8);
}
{ const el = renderer.domElement; let d = null;
  const grab = (o, e) => { try { o.setPointerCapture(e.pointerId); } catch {} };
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !isTouch()) { document.body.classList.add('touch'); resize(); } }, true);
  el.addEventListener('pointerdown', (e) => { if (fly) setMode(fly.next); if (mode === 'walk' && !d) { d = [e.clientX, e.clientY, e.pointerId]; grab(el, e); } }, true); // 記住是哪一根手指:一手搖桿、一手轉頭
  el.addEventListener('pointermove', (e) => { if (!d || e.pointerId !== d[2]) return; const k = e.pointerType === 'touch' ? 1.5 : 1; yaw += (e.clientX - d[0]) * (CONFIG.invertX.walk ? -0.0035 : 0.0035) * k; pitch = Math.max(-1.4, Math.min(1.4, pitch + (e.clientY - d[1]) * 0.0035 * k)); d = [e.clientX, e.clientY, d[2]]; });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (d && e.pointerId === d[2]) d = null; });
  // 觸控:左下搖桿 = W A S D、右下按鍵 = Q / F / E
  const J = $('#joy'), mv = (e) => { const b = J.getBoundingClientRect(), R = 40; let x = e.clientX - b.x - b.width / 2, y = e.clientY - b.y - b.height / 2; const l = Math.max(1, Math.hypot(x, y) / R); x /= l; y /= l; joy.x = x / R; joy.y = y / R; J.firstChild.style.transform = `translate(${x}px,${y}px)`; };
  const end = (e) => { if (e && e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; J.firstChild.style.transform = ''; J.classList.remove('on'); };
  J.addEventListener('pointerdown', (e) => { if (joy.id !== null) return; joy.id = e.pointerId; J.classList.add('on'); grab(J, e); mv(e); e.preventDefault(); }); J.addEventListener('pointermove', (e) => e.pointerId === joy.id && mv(e));
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) J.addEventListener(t, end);
  for (const [id, code] of [['#vUp', 'KeyQ'], ['#vFloor', 'KeyF'], ['#vDown', 'KeyE']]) { const b = $(id); b.addEventListener('pointerdown', (e) => { if (fly) setMode(fly.next); keys.add(code); grab(b, e); e.preventDefault(); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => keys.delete(code)); }
  addEventListener('blur', () => { d = null; end(); }); for (const o of [J, $('#vbtn')]) o.addEventListener('contextmenu', (e) => e.preventDefault());
  // 面板往左滑即可收起 (滑桿、選單上的拖曳不算);滑不到一半會彈回
  const Pn = $('#panel'); let sw = null;
  Pn.addEventListener('touchstart', (e) => { sw = e.touches.length === 1 && !e.target.closest('input, select') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, on: false } : null; }, { passive: true });
  Pn.addEventListener('touchmove', (e) => { if (!sw) return; const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
    if (!sw.on) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } if (dx > -12) return; sw.on = true; }
    sw.dx = Math.min(0, dx); Pn.style.transform = `translateX(${sw.dx}px)`; Pn.style.opacity = 1 + sw.dx / 260; }, { passive: true });
  for (const t of ['touchend', 'touchcancel']) Pn.addEventListener(t, () => { if (sw?.on && sw.dx < -70) document.body.classList.add('hide'); sw = null; Pn.style.transform = Pn.style.opacity = ''; }); }

// ---------- 介面 ----------
function mark(sel, k) { document.querySelectorAll(sel + ' button').forEach((b) => { const on = b.dataset.k === String(k); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
const btn = (box, k, html, fn) => { const b = document.createElement('button'); b.dataset.k = k; b.innerHTML = html; b.onclick = fn; $(box).append(b); return b; };
const LAYOUTS = [['3', '三廳 (全展開)', 0, 0], ['2A', '收 A:F209+F210', 1, 0], ['2B', '收 B:F208+F209', 0, 1], ['1', '一大廳 (全收納)', 1, 1]];
function buildPanel(S) {
  const C = S.C; $('#title').textContent = C.label; $('#sub').textContent = C.sub; ['sets', ...KINDS, 'seat', 'views', 'parts'].forEach((i) => ($('#' + i).innerHTML = ''));
  for (const k of 'ABC') {
    btn('#sets', k, k, () => KINDS.forEach((x) => pick(x, setOf(C, k, x))));
    for (const x of KINDS) { if (!C[x][k]) continue; const b = btn('#' + x, k, `<b>${k}</b>${C[x][k].label}`, () => pick(x, k)); if (x === 'carpet3') { const i = document.createElement('i'); i.style.backgroundImage = `url(${swatch(C[x][k])})`; b.prepend(i); } }
  }
  $('#seatBox').hidden = !C.seat; for (const [k, d] of Object.entries(C.seat ?? {})) btn('#seat', k, `<b>${k}</b>${d.label}`, () => pickSeat(k));
  C.views.forEach((v, i) => btn('#views', i, v.label, () => goView(i)));
  $('#partBox').hidden = !S.parts.length;
  for (const p of S.parts) {
    const d = document.createElement('div'); d.className = 'part';
    d.innerHTML = `<div><span>${p.name} 隔屏 · ${p.panels.length} 片</span><span></span></div><div class="row"><button>▶ 收納</button><button>◀ 展開</button><button>■ 停</button></div><input type="range" min="0" max="1" step="0.001" aria-label="${p.name} 隔屏收納進度">`;
    const [a, b, c] = d.querySelectorAll('button'), r = d.querySelector('input'), tag = d.querySelector('div span:last-child');
    a.onclick = () => p.play(1); b.onclick = () => p.play(-1); c.onclick = () => p.play(0); r.oninput = () => { p.set(+r.value); p.ui(); shadowDirty = true; };
    p.ui = () => { r.value = p.progress; tag.textContent = p.label; mark('#layouts', LAYOUTS.find((l) => S.parts.every((q, i) => q.progress === l[2 + i]))?.[0]); };
    $('#parts').append(d);
  }
  S.parts[0]?.ui(); S.parts[1]?.ui();
}
for (const [k, C] of Object.entries(CONFIG.spaces)) btn('#tabs', k, C.label, () => go(k));
for (const [k, M] of Object.entries(CONFIG.moods)) btn('#moods', k, M.label, () => setMood(k));
for (const [k, q] of Object.entries(CONFIG.quality.levels)) btn('#quality', k, q.label, () => { res.manual = true; setQuality(k); });
for (const [k, l, ...to] of LAYOUTS) btn('#layouts', k, l, () => cur.parts.forEach((p, i) => p.play(to[i] ? 1 : -1)));
$('#showCeil').onchange = (e) => showCeil(e.target.checked); $('#showSeats').onchange = (e) => showSeats(e.target.checked);
$('#mOrbit').onclick = () => setMode((pref = 'orbit')); $('#mWalk').onclick = () => setMode((pref = 'walk')); $('#hide').onclick = $('#close').onclick = $('#toggle').onclick = () => document.body.classList.toggle('hide');
addEventListener('resize', () => { resize(); if (cur) composer.render(); });

// 網址記住目前的空間與方案,可直接分享:#banquet-A-B-C (空間-天花-牆面-地毯);演藝廳選座椅 B 時多一段:#main-A-A-A-B
function saveHash() { const p = KINDS.map((x) => cur.pick[x]); if (p.every(Boolean)) history.replaceState(null, '', `#${cur.key}-${p.join('-')}${cur.C.seat && cur.pick.seat && cur.pick.seat !== 'A' ? '-' + cur.pick.seat : ''}`); }
async function go(key, picks) {
  const id = ++loadId, L = $('#loading'); L.style.display = ''; L.textContent = `載入${CONFIG.spaces[key].label}…`; await new Promise((r) => setTimeout(r, 30));
  let S; try { S = await loadSpace(key); } catch (e) { console.error(e); L.textContent = '模型載入失敗,請重新整理頁面。'; return; }
  if (id !== loadId) return;
  if (cur) scene.remove(cur.root);
  cur = S; scene.add(S.root); buildPanel(S); buildLights(S.C.lights);
  const p = picks ?? KINDS.map((x) => S.pick[x] ?? 'A'); const seat = picks?.[3] ?? S.pick.seat ?? 'A'; KINDS.forEach((x, i) => pick(x, p[i]));
  showSeats(true); pickSeat(seat); goView(0, undefined, true); mark('#tabs', key);
  L.textContent = '載入材質中…'; composer.render(); await texturesReady(); if (id !== loadId) return; bakeProbe(); L.style.display = 'none'; // 先算一格觸發貼圖下載,到齊才顯示
}

// 玻璃:「均衡」畫質在視角移動時用一般半透明,停下 0.25 秒後才算折射
const lastCam = new THREE.Matrix4();
function tickGlass(dt) {
  const was = still; still = lastCam.elements.every((v, i) => Math.abs(v - camera.matrixWorld.elements[i]) < 5e-4) ? still + dt : 0; /* 緩停的微小移動不算 */ lastCam.copy(camera.matrixWorld);
  if (res.q === 'medium' && (was < 0.25) !== (still < 0.25)) glasses.forEach((m) => m.userData.lod && setGlass(m, still >= 0.25));
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now; if (!cur) return;
  tickCamera(dt); camera.updateMatrixWorld(); tickGlass(raw); let moved = false; for (const p of cur.parts) if (p.tick(dt * +$('#speed').value)) { p.ui(); moved = true; }
  if (cur.led) { cur.led.tick(Math.min(1, raw)); if (screenLight) { screenLight.color.copy(cur.led.color); screenLight.intensity = screenLight.userData.pow * cur.led.level; } }
  if (probeDirty && !pending && $('#loading').style.display === 'none') bakeProbe();
  if (moved || shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
  composer.render();
  res.n++; res.t += raw;
  if (res.t >= 1) { // 每秒統計一次;太慢就自動降解析度 (低於 5 fps 多半是分頁在背景被瀏覽器節流,不算)
    const fps = res.n / res.t, o = res.scale;
    if (res.t < 1.6 && fps > 5) { if (fps < 25) res.scale = Math.max(0.5, o * 0.85); else if (fps > 52 && o < 1) res.scale = Math.min(1, o * 1.12); if (o !== res.scale) { resize(); composer.render(); } /* 改尺寸會清空畫布,立刻補畫避免閃黑 */ else if (isTouch() && !res.manual && res.q !== 'low' && res.scale <= 0.5 && fps < 20) setQuality('low'); } // 手機平板降到最低解析度仍太慢:自動改「流暢」
    $('#fps').textContent = `${fps.toFixed(0)} fps · ${renderer.domElement.width}×${renderer.domElement.height}`; res.n = res.t = 0;
  }
}
setQuality(res.q); requestAnimationFrame(frame);
{ const h = /^#(\w+)-([ABC])-([ABC])-([ABC])(?:-([AB]))?$/.exec(location.hash), ok = h && CONFIG.spaces[h[1]]; go(ok ? h[1] : 'main', ok ? h.slice(2) : undefined); }
window.__app = { orbit, get mode() { return mode; }, get flying() { return !!fly; }, inRoom, scene, camera, renderer, composer, get cur() { return cur; }, goView, pick, go, bakeProbe, get probeL() { return probeL; } }; // 檢查用
