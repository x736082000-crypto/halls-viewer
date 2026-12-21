// 舞台 LED 幕:會動、會發光的畫面。預設是程式即時產生的流動光帶 (不用下載);config 的 led.video 填影片路徑就改播影片。
// 畫面的平均顏色同時交給一盞燈,讓舞台地板與側牆跟著變色。
import * as THREE from 'three';

const PALETTE = [['#0b3fd0', '#19c8ff'], ['#4a1fd6', '#ff4fb0'], ['#0a6f8f', '#4dffc8'], ['#b0381a', '#ffc04a']].map((p) => p.map((c) => new THREE.Color(c)));
const FRAG = /* glsl */`
  uniform float t, glow, vid; uniform vec3 a, b; uniform sampler2D map; varying vec2 u;
  float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  void main(){
    if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
    if (vid > .5) { gl_FragColor = vec4(texture2D(map, u).rgb * glow, 1.); return; }
    vec2 p = vec2((u.x - .5) * 1.8, u.y - .5);
    vec3 c = mix(a, b, .5 + .5 * sin(p.x * 1.6 + t * .23)) * (.10 + .16 * smoothstep(.9, 0., length(p + vec2(.35 * sin(t * .17), .15 * cos(t * .21)))));
    for (int i = 0; i < 7; i++) {                                        // 流動光帶
      float k = float(i), y = .30 * sin(p.x * (1.5 + k * .22) + t * (.32 + k * .045) + k * .9) * cos(p.x * .8 - t * .19 + k * .35) + (k - 3.) * .035;
      float d = abs(p.y - y), w = .004 + .010 * (.5 + .5 * sin(p.x * 2.3 - t * .7 + k * 1.7));
      vec3 q = mix(a, b, k / 6.);
      c += q * (w / (d + .006)) * .34 + q * exp(-d * 9.) * .10;
    }
    for (int i = 0; i < 2; i++) {                                        // 緩慢上升的光點
      float s = 13. + float(i) * 9.; vec2 g = vec2(p.x * s + float(i) * 3.7, p.y * s - t * (.5 + .3 * float(i))), id = floor(g), f = fract(g) - .5; float r = h(id);
      c += mix(b, vec3(1.), .5) * step(.86, r) * smoothstep(.16, 0., length(f - (vec2(h(id + 3.1), h(id + 7.7)) - .5) * .6)) * (.5 + .5 * sin(t * (1. + r * 2.) + r * 40.)) * .9;
    }
    gl_FragColor = vec4(c * glow, 1.);
  }`;

export class LedScreen {
  constructor({ rect: [x0, z0, x1, z1], glow, video }) {
    this.time = 0; this.color = new THREE.Color(); this.level = 1;
    this.material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fragmentShader: FRAG, uniforms: { t: { value: 0 }, glow: { value: glow }, vid: { value: 0 }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, map: { value: null }, r: { value: new THREE.Vector4(x0, z0, x1, z1) } },
      vertexShader: 'uniform vec4 r; varying vec2 u; void main(){ vec4 w = modelMatrix * vec4(position, 1.); u = vec2((r.z - w.x) / (r.z - r.x), (w.y - r.y) / (r.w - r.y)); gl_Position = projectionMatrix * viewMatrix * w; }' });
    if (video) this.play(video);
    this.tick(0);
  }
  play(src) { // 影片讀不到時,維持程式畫面
    const v = Object.assign(document.createElement('video'), { src, muted: true, loop: true, playsInline: true, crossOrigin: 'anonymous' });
    v.oncanplay = () => { if (this.video) return; this.video = v; const m = new THREE.VideoTexture(v); m.colorSpace = THREE.SRGBColorSpace; this.material.uniforms.map.value = m; this.material.uniforms.vid.value = 1; };
    v.onerror = () => console.warn('LED 影片讀取失敗,改用程式畫面:', src); v.play().catch(() => {});
    const c = document.createElement('canvas'); c.width = c.height = 4; this.g = c.getContext('2d', { willReadFrequently: true });
  }
  tick(dt) {
    const U = this.material.uniforms; this.time += dt; U.t.value = this.time;
    if (this.video) { // 影片:每 0.2 秒取一次平均色給燈光
      if (this.time - (this.last ?? -1) < 0.2) return; this.last = this.time; this.g.drawImage(this.video, 0, 0, 4, 4); const d = this.g.getImageData(0, 0, 4, 4).data, s = [0, 0, 0];
      for (let i = 0; i < 64; i++) if (i % 4 < 3) s[i % 4] += d[i] / 4080; this.color.setRGB(...s, THREE.SRGBColorSpace); this.level = 1; return;
    }
    const n = PALETTE.length, q = this.time / 14, i = Math.floor(q) % n, f = THREE.MathUtils.smoothstep(q % 1, 0.6, 1), A = PALETTE[i], B = PALETTE[(i + 1) % n];  // 每 14 秒換一組色
    U.a.value.lerpColors(A[0], B[0], f); U.b.value.lerpColors(A[1], B[1], f);
    this.color.lerpColors(U.a.value, U.b.value, 0.5 + 0.2 * Math.sin(this.time * 0.6)); this.level = 0.9 + 0.1 * Math.sin(this.time * 0.9);
  }
}
