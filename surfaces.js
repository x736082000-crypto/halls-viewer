// 真實材質貼圖:把 web/tex/ 裡烘焙好的貼圖 (顏色紋理 + 凹凸 + 粗糙度變化) 套到任何一個標準材質上。
// 模型絕大多數的面沒有貼圖座標 (UV),所以用「世界座標三向投影」:貼圖依實際尺寸 (公尺) 從 X / Y / Z 三個方向鋪上去再混合,
// 不需要重新拆 UV,牆面、地面、家具都能直接用。貼圖只負責紋理的深淺變化,顏色仍由 config.js 原本的色票決定。
// 設定在 config.js 的 CONFIG.surfaces;貼圖由 tools/bake_textures.py 產生。
import * as THREE from 'three';

let CFG = null, aniso = 4, enabled = true;
const loader = new THREE.TextureLoader(), cache = new Map(), mats = new Set();

export function initSurfaces(config, renderer) {
  CFG = config.surfaces; enabled = CFG.enabled !== false;
  aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
}
function tex(file, srgb) {
  if (!cache.has(file)) {
    const t = loader.load(`./tex/${file}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    cache.set(file, t);
  }
  return cache.get(file);
}

// 把貼圖 key (CONFIG.surfaces.maps 的名稱) 套到材質上;key 不存在就原樣傳回
// pattern:{ map, size } = 地毯圖案 (無縫貼圖,size = 一張鋪幾公尺),會乘上材質顏色
export function surface(mat, key, pattern) {
  const S = CFG?.maps[key];
  if (!S || !mat) return mat;
  let u = null; // 第一次真的要用到時才建立 (也才下載貼圖):「流暢」畫質不會白白下載
  const uniforms = () => (u ??= { uSfA: { value: tex(S.file + '_a', true) }, uSfN: { value: tex(S.file + '_n', false) },
                                  uSfP: { value: new THREE.Vector4(1 / S.size, S.color ?? 1, S.bump ?? 1, S.rough ?? 1) }, ...(pattern && { uSfC: { value: pattern.map }, uSfCs: { value: 1 / pattern.size } }) });
  const prevCompile = Object.hasOwn(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (sh, r) => { prevCompile?.call(mat, sh, r); if (enabled) patch(sh, uniforms(), !!S.rot, !!pattern); };
  mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + (enabled ? '|sf' + (S.rot ? 'r' : '') + (pattern ? 'p' : '') : '');
  mat.userData.surface = key; mat.needsUpdate = true; mats.add(mat);
  return mat;
}
// 整個功能開 / 關 (「流暢」畫質關掉,省下每個像素 6 次的貼圖取樣)
export function setSurfaces(on) {
  if (on === enabled) return;
  // dispose = 丟掉已編譯的 shader,下次算圖時整個重編 (只設 needsUpdate 的話 three.js 會沿用舊的 uniform 表,貼圖參數就接不上)
  enabled = on; mats.forEach((m) => m.dispose());
}
export const forgetSurfaces = (list) => list.forEach((m) => mats.delete(m));

function patch(sh, u, rot, pat) {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSfW;')
    .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
      vec4 sfP = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        sfP = instanceMatrix * sfP;
      #endif
      vSfW = (modelMatrix * sfP).xyz;`);
  // rot = 紋理轉 90° (例如木紋改成水平走向)
  const [ux, uy, uz] = rot ? ['q.yz', 'q.zx', 'q.yx'] : ['q.zy', 'q.xz', 'q.xy'];
  const [dx, dy, dz] = rot ? ['vec3(0.0, a.x, a.y)', 'vec3(b.y, 0.0, b.x)', 'vec3(c.y, c.x, 0.0)'] : ['vec3(0.0, a.y, a.x)', 'vec3(b.x, 0.0, b.y)', 'vec3(c.x, c.y, 0.0)'];
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSfW; uniform sampler2D uSfA, uSfN; uniform vec4 uSfP;' + (pat ? 'uniform sampler2D uSfC; uniform float uSfCs;' : ''))
    .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
      {
        vec3 g = inverseTransformDirection(normal, viewMatrix);            // 這個像素的世界座標法線 (已含正反面)
        vec3 w = pow(abs(g), vec3(6.0)); w /= (w.x + w.y + w.z);           // 三個投影方向的混合比例
        vec3 q = vSfW * uSfP.x;
        vec2 tx = ${ux}, ty = ${uy}, tz = ${uz};
        vec3 col = texture2D(uSfA, tx).rgb * w.x + texture2D(uSfA, ty).rgb * w.y + texture2D(uSfA, tz).rgb * w.z;
        ${pat ? 'vec3 pc = vSfW * uSfCs; diffuseColor.rgb *= texture2D(uSfC, pc.zy).rgb * w.x + texture2D(uSfC, pc.xz).rgb * w.y + texture2D(uSfC, pc.xy).rgb * w.z;' : ''}
        vec3 nx = texture2D(uSfN, tx).rgb, ny = texture2D(uSfN, ty).rgb, nz = texture2D(uSfN, tz).rgb;
        diffuseColor.rgb *= mix(vec3(1.0), col * 4.673, uSfP.y);           // 貼圖平均是中灰 (線性 0.214),乘回 1 倍
        roughnessFactor = clamp(roughnessFactor * mix(1.0, (nx.b * w.x + ny.b * w.y + nz.b * w.z) * 2.0, uSfP.w), 0.04, 1.0);
        vec2 a = nx.rg * 2.0 - 1.0, b = ny.rg * 2.0 - 1.0, c = nz.rg * 2.0 - 1.0;
        vec3 d = ${dx} * w.x + ${dy} * w.y + ${dz} * w.z;
        normal = normalize(normal + (viewMatrix * vec4(d, 0.0)).xyz * uSfP.z);
      }`);
}
