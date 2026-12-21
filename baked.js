// 烘焙光照:
//   1. 遮蔽陰影 (tools/bake_ao.py 離線烘焙):地坪用俯視圖、座椅與桌椅用頂點值,座位底下與牆腳會自然變暗
//   2. 環境光探針:在房間中央把目前的天花、牆面、地毯拍成環景,烘焙成 IBL (依粗糙度分級的反射 + 間接光)。換方案時重拍,所以反射與反彈光的顏色跟著變
import * as THREE from 'three';

const chain = (m, tag, fn) => { const c = Object.hasOwn(m, 'onBeforeCompile') ? m.onBeforeCompile : null, k = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
  m.onBeforeCompile = (sh, r) => { c?.call(m, sh, r); fn(sh); }; m.customProgramCacheKey = () => (k ? k.call(m) : '') + tag; };
// 間接光全部乘上遮蔽值;直接光只乘一部分 (多數聚光燈沒有各自的陰影)
const APPLY = (v, floor) => `#include <aomap_fragment>\n { float ao = mix(${floor}, 1.0, ${v}); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; float ad = mix(1.0, ao, 0.6); reflectedLight.directDiffuse *= ad; reflectedLight.directSpecular *= ad; }`;

const maps = new Map();
export async function loadBaked(key) {
  const j = await fetch(`./model/${key}_ao.json`).then((r) => { if (!r.ok) throw new Error(`${key}_ao.json ${r.status}`); return r.json(); });
  const t = new THREE.TextureLoader().load(`./model/${key}_ao.png`), [x0, y0, x1, y1] = j.rect; t.anisotropy = 4;
  maps.set(key, { uAoM: { value: t }, uAoR: { value: new THREE.Vector4(x0, -y1, 1 / (x1 - x0), 1 / (y1 - y0)) } });
  return (mesh, prim, count) => { const h = j.v[`${mesh}_${prim}`]; if (!h || h.length !== count * 2) return null; const a = new Uint8Array(count); for (let i = 0; i < count; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return new THREE.BufferAttribute(a, 1, true); };
}
export const floorAO = (m, key) => chain(m, '|aoF', (sh) => { Object.assign(sh.uniforms, maps.get(key));
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAoW;').replace('#include <project_vertex>', '#include <project_vertex>\n vAoW = (modelMatrix * vec4(transformed, 1.0)).xz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAoW; uniform sampler2D uAoM; uniform vec4 uAoR;').replace('#include <aomap_fragment>', APPLY('texture2D(uAoM, (vAoW - uAoR.xy) * uAoR.zw).r', '0.12')); });
export const vertexAO = (m) => chain(m, '|aoV', (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAo; varying float vAo;').replace('#include <project_vertex>', '#include <project_vertex>\n vAo = aAo;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAo;').replace('#include <aomap_fragment>', APPLY('sqrt(clamp(vAo, 0.0, 1.0))', '0.22')); });

export class RoomProbe {
  constructor(renderer, scene) {
    this.r = renderer; this.s = scene; this.rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }); this.cam = new THREE.CubeCamera(0.05, 120, this.rt); this.pm = new THREE.PMREMGenerator(renderer);
    // 第二道:把環景的彩度降低 (sat)。大面積紅地毯、藍座椅的反彈光只留一點,白天花才不會被染色
    this.rt2 = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }); this.cam2 = new THREE.CubeCamera(0.1, 10, this.rt2); this.s2 = new THREE.Scene();
    this.m2 = new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, uniforms: { map: { value: this.rt.texture }, sat: { value: 1 } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 d; uniform samplerCube map; uniform float sat; void main(){ vec3 c = min(textureCube(map, d).rgb, vec3(12.)); gl_FragColor = vec4(mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, sat), 1.); }' });
    this.s2.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), this.m2));
  }
  // hide = 拍攝時要藏起來的物件 (玻璃);回傳環境貼圖的平均亮度,呼叫端用來把整體曝光拉平
  capture(p, hide = [], sat = 0.35) {
    const { r, s } = this, vis = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false)); this.cam.position.copy(p); this.cam.update(r, s); hide.forEach((o, i) => (o.visible = vis[i]));
    let L = 0, n = 0; const buf = new Uint16Array(128 * 128 * 4), f = THREE.DataUtils.fromHalfFloat;
    for (let k = 0; k < 6; k++) { r.readRenderTargetPixels(this.rt, 0, 0, 128, 128, buf, k); for (let i = 0; i < buf.length; i += 4 * 13) { L += Math.min(2, 0.2126 * f(buf[i]) + 0.7152 * f(buf[i + 1]) + 0.0722 * f(buf[i + 2])); n++; } }
    this.env?.dispose(); this.env = (this.m2.uniforms.sat.value = sat, this.cam2.update(r, this.s2), this.pm.fromCubemap(this.rt2.texture)); s.environment = this.env.texture; return L / n;
  }
}
