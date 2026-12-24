// 所有可調參數集中在這裡。位置一律用 SketchUp 座標 (x, y, z),單位公尺,Z 朝上。
// 材質寫法:c = 顏色、s = 紋理 (web/tex 的檔名)、size = 一張紋理鋪幾公尺、r = 粗糙度、m = 金屬度、e = 發光強度、k = 紋理深淺 (0 = 純色)
const OAK = { c: '#b09674', s: 'oak', size: 1.3, r: 0.6 }, WALNUT = { c: '#6b4630', s: 'walnut', size: 1.2, r: 0.55 }, BRASS = { c: '#b08a4e', s: 'brushed', size: 0.5, r: 0.35, m: 0.9 };
const VENEER = { c: '#b48d62', s: 'oak', size: 1.5, r: 0.55 }; // 大廳 A 牆面木皮
// 演藝廳座椅選單。A = 模型原座椅 (布色可由牆面方案的 seat 指定);B = web/seats.js,顏色固定、不跟著牆面方案
const SEATS = { A: { label: '原座椅' }, B: { label: '橘布木殼椅', mats: { cloth: { c: '#cf6c26', s: 'weave', size: 0.5, r: 0.95, sh: 0.18 }, wood: { c: '#d3b083', s: 'oak', size: 1.1, r: 0.5, k: 0.45 }, steel: { c: '#17181a', r: 0.45, m: 0.5 }, white: { c: '#e4e4e1', r: 0.4 } } } };
const MIRROR = { c: '#4a4d52', r: 0.04, m: 1 }; // 控制室觀景窗 = 黑色魔術鏡 (不透明、會反射觀眾席)
const CHAR = { c: '#423f3e', s: 'acoustic', size: 0.8, r: 0.9, k: 0.35 }; // 小廳 C 牆面
const WHITE = { c: '#e6e2da', s: 'smooth', size: 1.6, r: 0.9, k: 0.12 }, BLACK = { c: '#17181b', r: 0.95 }, WARM = { c: '#ffc98a', e: 3.2 }, COOL = { c: '#dfe9ff', e: 3 };

// 演藝廳舞台:亂尺木條地板,每條寬 120 mm、長 600-1800 mm,木紋沿舞台左右方向 (tools/bake_planks.py 產生,整張 4.8 m)
const STAGE = { 舞台: { c: '#8d6f55', s: 'planks', size: 4.8, r: 0.62 } };

// 岩棉吸音障板:型錄 50 mm 厚、1200 長、300 / 450 / 600 高;main = 障板、back = 背後頂板
const BAFFLE = { build: 'baffles', t: 0.05, len: 1.2, main: { c: '#d3d1cb', s: 'smooth', size: 1.6, r: 0.95, k: 0.15, vc: true }, back: { c: '#5c5c5a', r: 0.95 }, light: WARM };

// 舞台材質:隔間 (part) 之後會換成牆面方案的面材
const STAGE_MATS = { part: { c: '#b48d62', s: 'oak', size: 1.5, r: 0.55 }, ceil: { ...WHITE, c: '#faf7f0' }, dark: { c: '#121315', r: 1 }, metal: { c: '#26272a', r: 0.6 }, screen: { c: '#b4b4af', r: 0.95 }, can: { c: '#232323', r: 0.5, m: 0.4 }, light: { ...WARM, e: 5 }, curtain: { c: '#35363a', s: 'weave', size: 0.5, r: 0.95, sh: 0.2 } };

export const CONFIG = {
  // 環境光探針:hemi = 保留多少均勻補光、sat = 反彈光的彩度、carpet = 地毯亮度補償 (對型錄色)、level = 烘焙環境光的強度
  probe: { hemi: 0.5, level: 0.24, sat: 0.2, carpet: 1.6 },
  eyeHeight: 1.6,
  startMode: 'walk', // 開啟時的操作模式:walk 行走 / orbit 環繞
  orbitRadius: 3, // 室內環繞的最大半徑 (公尺);鏡頭可活動的範圍在各空間的 room
  // 拖曳左右方向是否對調 (兩種模式各自設定)。環繞:true = 往右拖視線往左轉;行走:true = 往右拖視線往右轉
  invertX: { orbit: true, walk: true },
  // 未指定時,模型材質 (SketchUp 材質名稱) 的質感
  materials: {
    寶藍布: { c: '#27477f', s: 'weave', size: 0.5, r: 0.95, sh: 0.18 }, 藍色座面: { c: '#31589b', s: 'weave', size: 0.5, r: 0.95, sh: 0.18 }, 墨灰: { c: '#2b2d31', r: 0.7 }, 黑鋼: { c: '#1b1c1f', r: 0.45, m: 0.6 },
    舞台: { c: '#8d6f55', s: 'oak', size: 1.6, r: 0.5 }, 踏步: { c: '#4a4c52', s: 'carpet', size: 0.9, r: 1 }, 走道: { c: '#6a6d74', s: 'carpet', size: 0.9, r: 1 }, 石灰白: { c: '#cfcbc2', s: 'plaster', size: 2.4, r: 0.9, k: 0.35 },
    牆: { c: '#bdb8ae', s: 'smooth', size: 1.6, r: 0.92, k: 0.12 }, 頂板: WHITE, 陰影: { c: '#1d1e21', r: 0.95 }, 玻璃: { c: '#ffffff', g: 0.02, tint: '#cfe6dd', d: 0.12, o: 0.12, lod: 1 },
    象牙桌布: { c: '#e9e1d0', s: 'linen', size: 0.45, r: 0.95 }, 摩卡布: { c: '#7b5f4c', s: 'linen', size: 0.45, r: 0.95 }, 胡桃木: WALNUT, 白瓷: { c: '#f3f1ec', r: 0.25 }, 銅邊: BRASS, 煙灰轉盤: { c: '#3a3c3f', r: 0.3, cc: 1, ccr: 0.04 },
  },
  quality: {
    default: 'medium',
    levels: { low: { label: '流暢', pr: 0.85, msaa: 0, shadows: false, ao: false, surf: false, glass: 0 }, medium: { label: '均衡', pr: 1, msaa: 4, shadows: true, ao: false, surf: true, glass: 0.5 }, high: { label: '高畫質', pr: 1.5, msaa: 4, shadows: true, ao: true, surf: true, glass: 1 } },
  },
  moods: { // room = 觀眾席照明、stage = 舞台照明、line = 天花線燈、wash = 洗牆燈、amb = 環境光
    full: { label: '全亮', room: 1, stage: 0.7, line: 1, amb: 1, wash: 1 }, show: { label: '演出 / 致詞', room: 0.16, stage: 1.5, line: 0.3, amb: 0.3, wash: 0.45 }, calm: { label: '氛圍', room: 0.45, stage: 0.5, line: 0.9, amb: 0.5, wash: 1 },
  },
  spaces: {
    // ================= 大型演藝廳 =================
    main: {
      // 舞台 (web/stage.js)。CAD:倒吊輕隔間離後牆 6.9 m、下緣 7.00 m;前方平頂 8.50 m 到 y = 11.46;布幕 9.6 x 5.4 m。布簾位置與桁架前後位置為假設
      // front = 天花方案從這裡開始;valances = 橫眉、legs = 側簾 (左右對稱):[x0, x1, y, 下緣, 上緣, 摺深]
      // black = 舞台內的牆面 (最外層布簾以內) 一律黑色,不跟著牆面方案
      stage: { black: { y: 6.66, mat: { c: '#0d0d0f', r: 0.95 } }, front: 11.51, part: { x: 10.05, y: [6.89, 6.99], z: [7, 8.56], panel: 2.5 }, shell: { x: 10.05, z0: 8.4, z: 9.6 }, slabs: [[-14.2, 6.99, 8.5, 14.2, 11.51, 8.52], [-14.2, 11.46, 7.7, 14.2, 11.51, 8.52]], lamps: [{ y: 9.2, z: 8.5, n: 8, pitch: 2.6 }],
        truss: { x: 6, z: 7.6, y: [1.9, 2.7, 4.9, 5.7] }, screen: { rect: [-4.8, 0.7, 4.8, 6.1], y: 0.28 }, pleat: 0.19, mats: STAGE_MATS,
        valances: [[-9.7, 9.7, 6.72, 6.45, 7.75, 0.055], [-8.6, 8.6, 4.3, 6.22, 7.75, 0.055], [-6.6, 6.6, 0.8, 6.14, 7.7, 0.05]], legs: [[8.95, 9.62, 6.6, 0.315, 7.7, 0.07], [7.35, 8.45, 4.18, 0.315, 7.7, 0.07], [4.95, 6.55, 0.62, 0.315, 7.7, 0.07]] },
      // 走道踏步的金屬止滑條 (踏面 50、立面 30 mm,含兩道黑色止滑嵌條);x = 只裝在這些 |x| 範圍 (後排平台只有走道要裝)
      trim: [{ name: /四樓側台/, y: 35.35 }], // 側台只保留上層入口門前的平台,前面懸空的 4 m 不要
      nosing: { steps: [{ name: /^_03_|^_10_.*三樓向上/ }, { name: /^_04_.*控制室前階/, x: [[3.5, 4.35]] }, { name: /^_04_.*後排踏步/, x: [[5.25, 6.35], [12.5, 14.2]] }], solid: /^_(01|02|03|04|05|10|11)_/, metal: { c: '#8f9296', r: 0.6, m: 0.5 }, grip: { c: '#1b1c1e', r: 0.95 } },
      // 門片:模型只有開口、沒有門扇,由 web/doors.js 依開口尺寸補上
      doors: { openings: [...[-1, 1].flatMap((s) => [[[10.37, 12.37], [0, 2.2]], [[33.44, 35.44], [0, 2.2]], [[35.44, 37.84], [6.15, 8.35]]].map(([u, z]) => ({ axis: 'x', at: s * 14.275, u, z, leaves: 2, side: -s }))), { axis: 'y', at: 40.645, u: [-4.35, -3.35], z: [6.71, 8.91], leaves: 1, side: -1 }] },
      probe: [0, 22, 5.6], // 環景拍攝點
      seat: SEATS, materials: { ...STAGE, 玻璃: MIRROR },
      label: '大型演藝廳', sub: '模型實際 902 席 · 28.4 × 43.3 m', floor: /^_0[123]_|^_04_.*(基座|踏步|階|地板)|^_05_.*(台面|單階)|^_07_.*(四樓走道|平台)|^_10_/,
      carpet: /^_0[123]_/, wallTint: /^_0[56]_.*\/.*(牆|入口|封板|門楣)/, ceilNodes: /^_08_/, columns: /^_11_|^_04_.*(控制室側牆|門側|門楣|窗側牆|窗下牆|窗上牆)/, hideTop: /^_0[89]_/, pilaster: /分節/,
      lights: { amb: 1.4, room: [[-7, 17, 6.6], [7, 17, 6.6], [-7, 27, 6.8], [7, 27, 6.8], [-7, 37, 8.8], [7, 37, 8.8]], power: 270, angle: 1.15, stage: [[-6, 13, 6.2, -2, 4], [6, 13, 6.2, 2, 4], [0, 14, 6.2, 0, 3]], stageAngle: 0.8, stagePower: 380 },
      room: { x: 13.7, y: [0.5, 42.7], stage: [6.8, 8.8], back: [40.2, 5.5], top: [[0, 5.9], [7, 6.1], [12, 6.4], [43, 8.3]] },
      views: [{ label: '觀眾席', p: [0, 26.6, 4.75], t: [0, 2, 3.4] }, { label: '後排', p: [-6.5, 37, 7.6], t: [2, 4, 3.4] }, { label: '舞台看觀眾席', p: [0, 3, 2.1], t: [0, 32, 5] }, { label: '側牆立面', p: [8, 13.2, 1.9], t: [-14.2, 21, 4.6] }, { label: '天花', p: [-6, 26.6, 4.6], t: [2, 12, 7.9] }, { label: '俯瞰', p: [0, 52, 26], t: [0, 24, 1], top: true }],
      ceil: {
        // ROCKFON 岩棉吸音板 40 mm,全部 2360 x 1160 mm。板縫左右 240、前後 180 mm;每 3 排一道 450 mm 燈槽。板底比原天花線低 250 mm,順著原本的坡度
        A: { label: '矩形漂浮天花', build: 'islands', size: [2.36, 1.16, 0.04], gap: [0.24, 0.18], group: 3, slot: 0.45, y0: 0.4, y1: 42.9, half: 14.2, clear: 0.5, drop: 0.25, pot: [0.06, 0.2], bar: 1.2, shift: -0.875,
          // 牆邊暗架平頂:從木皮面往內 1 m (結構牆起 1.1 m),內緣藏間接照明;後段中央是控制室
          ring: { t: 0.06, cove: [0.6, 0.17], bay: 2.6, cut: [[-5.4, 39.4, 5.4, 43.4]], rects: [[-14.2, 11.51, -13.1, 43.32], [13.1, 11.51, 14.2, 43.32], [-13.1, 11.51, 13.1, 12.2], [-13.1, 42.2, -5.3, 43.32], [5.3, 42.2, 13.1, 43.32], [-5.08, 39.5, 5.08, 40.45], [-5.08, 38.16, -2.72, 39.5], [2.72, 38.16, 5.08, 39.5]],
            edges: [[-13.1, 12.2, -13.1, 42.2, 1, 0], [13.1, 12.2, 13.1, 42.2, -1, 0], [-13.1, 12.2, 13.1, 12.2, 0, 1], [-13.1, 42.2, -5.3, 42.2, 0, -1], [5.3, 42.2, 13.1, 42.2, 0, -1], [-2.72, 39.5, 2.72, 39.5, 0, -1]] },
          skip: [[-99, 11, 99, 12.3], [-5.3, 40.45, 5.3, 43.4], [-5.31, 38.78, -4.2, 39.8], [4.2, 38.78, 5.31, 39.8], ...[-1, 1].flatMap((s) => [[11, 8.4, 14.3, 8.95], [12.95, 12.2, 14.3, 13.6], [12.95, 21, 14.3, 22.4], [12.95, 29.8, 14.3, 31.2], [12.95, 38.6, 14.3, 40]].map(([a, c, b, d]) => [Math.min(s * a, s * b), c, Math.max(s * a, s * b), d]))],
          main: { c: '#faf7f0', s: 'smooth', size: 1.6, r: 0.95, k: 0.15 }, border: { c: '#faf7f0', s: 'smooth', size: 1.6, r: 0.95, k: 0.15 }, cove: { c: '#ffcf96', e: 2.4, vc: 1 }, can: { c: '#232323', r: 0.5, m: 0.4 }, light: { ...WARM, e: 5 } },
        B: { label: '弧形帆板', build: 'sails', sag: 0.42, main: WHITE, light: WARM },
        // 450 高:燈具在 6.9 m,用 600 會包住燈。skip = 控制室與結構柱
        C: { ...BAFFLE, label: '岩棉障板', h: 0.45, pitch: 0.45, y0: 0.1, y1: 43.2, half: 14.16, margin: 0.35, gap: 0.06, lamp: 6, skip: [[-5.3, 40.4, 5.3, 43.4], ...[-1, 1].flatMap((s) => [[13.85, 12.87], [13.85, 21.67], [13.85, 30.47], [13.9, 39.27], [4.8, 39.27]].map(([x, y]) => [s * x - 0.6, y - 0.55, s * x + 0.6, y + 0.55]))] },
      },
      wall: {
        // 沖孔吸音板只到座位中段 (y = 30 m 的柱子),下緣順著座位坡度往後升高;孔徑約 50、孔距 100 mm。column = 結構柱與控制室外牆包同色木皮
        A: { label: '木皮沖孔板', build: 'veneer', bay: 2.6, split: 0.88, d0: 0.06, d1: 0.22, reveal: 0.05, seam: 0.008, wash: 1.5, band: { y0: 8.5, y1: 30.1, lo: [[8.5, 2.6], [13.3, 2.6], [30.1, 4.9]], h: 1.7, rim: 0.08 },
          tint: { c: '#2a1e15', r: 0.95 }, column: VENEER, main: { ...VENEER, vc: true }, perf: { ...VENEER, vc: true, pattern: { type: 'holes', colors: ['#ffffff', '#1c130c'], size: 0.8 } }, light: { ...WARM, e: 5 } },
        // 初版的橡木直肋:肋寬 70、間距 180 mm,深度沿牆在約 60-170 mm 之間起伏
        B: { label: '木格柵', build: 'ribs', pitch: 0.18, width: 0.07, depth: 0.17, wave: 0.65, tint: { c: '#3a2c22', r: 0.95 }, main: OAK },
        // 型錄:40 mm 厚、寬 600、長 1200-2400;main 淺灰、alt 中灰、accent 深灰
        C: { label: '岩棉直條板', build: 'slabs', w: 0.6, h: 2.4, depth: 0.04, joint: 0.01, order: ['main', 'alt', 'main', 'accent', 'alt', 'main', 'accent', 'main', 'alt', 'accent'], tint: { c: '#2f3135', r: 0.95 },
          main: { c: '#cfd0d0', s: 'acoustic', size: 0.8, r: 0.95, k: 0.5 }, alt: { c: '#b3b6b8', s: 'acoustic', size: 0.8, r: 0.95, k: 0.5 }, accent: { c: '#8d9195', s: 'acoustic', size: 0.8, r: 0.95, k: 0.5 } },
      },
      carpet3: {
        // 型錄 BON-014「1629 Ink 墨韵」(欄位說明見宴會廳地毯)
        A: { label: '1629070 墨藍灰', type: 'image', src: './tex/ink_1629070.jpg', size: 2.6, tone: '#95aac7' },
        B: { label: '1629020 米灰', type: 'image', src: './tex/ink_1629020.jpg', size: 2.6, tone: '#9daabc' },
        C: { label: '1629040 藍白', type: 'image', src: './tex/ink_1629040.jpg', size: 2.6, tone: '#98acc6' },
      },
    },
    // ================= 小型演藝廳 =================
    small: {
      // 舞台:CAD 倒吊輕隔間離後牆 4.85 m、寬 9.5 m、下緣 3.90 m,前方天花 4.00 m。LED 幕沿用模型
      stage: { front: 4.95, part: { x: 4.75, y: [4.85, 4.95], z: [3.9, 5.6], panel: 1.2 }, returns: [[-4.75, 3.9, 3.9, -4.65, 4.85, 5.6], [4.65, 3.9, 3.9, 4.75, 4.85, 5.6]], shell: { x: 4.75, z0: 3.95, z: 5.55 }, slabs: [[-6.25, 3.9, 4, -4.75, 4.95, 4.04], [4.75, 3.9, 4, 6.25, 4.95, 4.04]],
        truss: { x: 3, z: 4.7, y: [1.4, 3.2, 4.1] },
        // 布簾框:從舞台斜側牆 walls [前端 x, y, 後端 x, y] 垂直接出,at = 離側牆前端、w = 寬、t = 厚、z = [台面, 分縫, 橫樑底, 橫樑頂];
        // drape = 框後的布簾 [離框背, 超出框邊, 上緣, 摺深]
        frame: { walls: [[-4.622, 3.9, -3.504, 0], [4.672, 3.9, 3.554, 0]], at: 0.1, w: 0.75, t: 0.2, z: [0.3, 2.44, 3.66, 4.3], drape: [0.1, 0.22, 4.25, 0.045] },
        pleat: 0.14, valances: [[-3.75, 3.75, 3.68, 3.56, 4.25, 0.04]], legs: [[2.97, 3.42, 0.45, 0.315, 4.25, 0.045]],
        mats: { ...STAGE_MATS, curtain: { c: '#1b2136', s: 'weave', size: 0.5, r: 0.95, sh: 0.2 } } },
      sets: { C: { carpet3: 'A' } }, // 整套 C 搭配墨藍灰地毯 (最接近示意圖);地毯三色仍可單獨選
      doorLeaf: /\/AL$|\/隔音門$|\/FD17_橫拉門$|\/後門$/, // 跟著牆面方案換材質的門扇
      doors: { seams: [{ axis: 'x', at: -6.3, u: 6.1, z: [0, 2.2], side: 1 }, { axis: 'x', at: 6.3, u: 6.75, z: [0, 2.2], side: -1 }] }, // 雙開門中縫
      hide: /階燈|嵌燈/, // 模型裡有、但網頁不顯示的物件:踏步立面的階燈、天花燈槽裡的方形嵌燈 (已改為線燈)
      probe: [0, 11, 2.7],
      seat: SEATS, materials: { ...STAGE, 玻璃: MIRROR }, label: '小型演藝廳', sub: '模型實際 237 席 · 12.5 × 22.8 m', floor: /^_01_|^_02_.*(木台|側階)|^_04_.*階地|^_05_.*平台/,
      carpet: /^_01_|^_04_.*階地/, wallTint: /^_0(2|2B|3|5)_.*\/.*(牆|壁|過梁|門楣|窗)/, ceilNodes: /^_06_.*(吸音板|嵌燈)/, hideTop: /^_06_/, pilaster: /分縫/, columns: /^_05_.*窗上/, screen: /LED/,
      // LED 幕:rect = 畫面範圍 [x0, z0, x1, z1]、glow = 發光強度;要播自己的影片時填 video: './media/檔名.mp4' (H.264,建議 1920 x 1080 以內)
      led: { rect: [-2.88, 0.55, 2.88, 3.75], glow: 1.5, video: null },
      lights: { shadowBias: 0.008, amb: 1.05, room: [[-3, 7, 8], [3, 7, 8], [-3, 16, 8.5], [3, 16, 8.5]], power: 270, angle: 1.0, stage: [[-3, 9, 7, -1, 2], [3, 9, 7, 1, 2]], stagePower: 200, screen: { p: [0, 0.15, 2.3], t: [0, 7, 0.4], power: 90, angle: 1.35 } },
      room: { x: 5.95, y: [0.4, 22.5], stage: [3.9, 3.2], top: [[0, 3.4], [5, 3.5], [23, 3.6]] },
      views: [{ label: '觀眾席', p: [0, 18.3, 2.7], t: [0, 1, 1.9] }, { label: '入口', p: [5.2, 7.4, 1.6], t: [-4, 1, 2] }, { label: '舞台看觀眾席', p: [0, 1.6, 1.9], t: [0, 17, 1.8] }, { label: '側牆立面', p: [4.6, 6, 1.6], t: [-6.2, 12, 2.1] }, { label: '天花', p: [0, 18.6, 2.4], t: [0, 9, 3.7] }, { label: '俯瞰', p: [0, 28, 13], t: [0, 12.5, 0], top: true }],
      ceil: {
        A: { label: '橫向吸音板', build: 'strips', keep: true, tint: WHITE, light: WARM },
        // 300 高:淨高只有 4.0 m,且板底要高於 LED 幕頂 3.75 m。skip = 後方兩樘門 (高 3.88 m) 的門扇範圍
        B: { ...BAFFLE, label: '岩棉障板', h: 0.3, pitch: 0.3, y0: 0.45, y1: 22.75, half: 6.24, margin: 0.2, gap: 0.01, top: 4.065, lamp: 6, skip: [[-5.7, 21.5, -4.2, 23], [4.2, 21.5, 5.7, 23]] },
        // 依示意圖:白色橫向平頂 7 片、250 mm 黑色燈槽,槽內成對筒燈
        C: { label: '平頂黑燈槽', build: 'bays', n: 7, slot: 0.25, half: 6.25, y1: 22.8, z: 4, t: 0.06, back: 4.078, pot: 0.05, xs: [-4.8, -2.4, 0, 2.4, 4.8], dots: [-3.6, 0, 3.6], main: { c: '#dcd8d0', s: 'smooth', size: 1.6, r: 0.92, k: 0.1 }, dark: { c: '#08090a', r: 1 }, can: { c: '#141416', r: 0.5, m: 0.4 }, light: { c: '#ffe0b8', e: 6 } },
      },
      wall: {
        A: { label: '分縫布面', build: 'none', keepPilaster: true, tint: { c: '#8b8f98', s: 'linen', size: 0.6, r: 0.95 } },
        // 與大廳 A 同款。座椅離牆只有 150 mm,所以凸出不超過 90 mm;沖孔帶只到座位中段 (約 y = 15 m),下緣高於椅背並順坡升高。孔徑約 40、孔距 80 mm
        B: { label: '木皮沖孔板', build: 'veneer', bay: 2.6, split: 0.88, d0: 0.03, d1: 0.09, reveal: 0.04, seam: 0.008, wash: 1.1, top: 4, lamp: [0.15, 0.03], band: { y0: 3.9, y1: 15, lo: [[3.9, 1.4], [9.5, 1.4], [15.5, 2.25]], h: 1.1, rim: 0.06 },
          tint: { c: '#2a1e15', r: 0.95 }, column: VENEER, main: { ...VENEER, vc: true }, perf: { ...VENEER, vc: true, pattern: { type: 'holes', colors: ['#ffffff', '#1c130c'], size: 0.64 } }, light: { ...WARM, e: 5 } },
        // 依示意圖:炭黑沖孔吸音板,分縫高度 2.44 m (CAD);孔距 50 mm;喇叭數量與位置為示意
        C: { label: '炭黑沖孔板', build: 'charcoal', seat: { 寶藍布: '#1b2740', 藍色座面: '#212f4c' }, w: 1.2, split: 2.44, depth: 0.045, joint: 0.012, rim: 0.05, y0: 4, top: 4, wash: 1.5, lamp: [0.3, 0.03], speakers: [[8.2, 3.15], [13, 3.3], [17.8, 3.45]], tint: { c: '#0e0e0f', r: 1 }, column: CHAR, door: { ...CHAR, c: '#2f2d2c' }, edge: CHAR,
          main: { ...CHAR, vc: true }, perf: { ...CHAR, vc: true, pattern: { type: 'holes', colors: ['#ffffff', '#0a0a0a'], size: 0.4 } }, speaker: { c: '#0f1011', r: 0.6 }, grille: { c: '#1a1b1d', r: 0.9 }, light: { c: '#ffe0b8', e: 6 } },
      },
      carpet3: {
        // 型錄 BON-014「1629 Ink 墨韵」(欄位說明見宴會廳地毯)
        A: { label: '1629070 墨藍灰', type: 'image', src: './tex/ink_1629070.jpg', size: 2.6, tone: '#607fa4' },
        B: { label: '1629020 米灰', type: 'image', src: './tex/ink_1629020.jpg', size: 2.6, tone: '#7a889c' },
        C: { label: '1629040 藍白', type: 'image', src: './tex/ink_1629040.jpg', size: 2.6, tone: '#7189a8' },
      },
    },
    // ================= 宴會廳 =================
    banquet: {
      // 洗牆燈 (web/wallwash.js):pitch 燈距、off 離牆、z 燈高、power 亮度、base 牆面底光比例;columns = 不照洗牆光的柱子
      wash: { pitch: 1.2, off: 0.35, z: 3.09, power: 1.5, base: 0.66, c: '#ffd3a0', light: { ...WARM, e: 6 } }, columns: /^_03_/,
      probe: [0, 14, 2.1],
      // 餐桌擺設 (web/tableware.js):cloth = 要換成垂墜桌布的模型材質
      tableware: { cloth: '象牙桌布', mats: { china: { c: '#d2cfc8', r: 0.3, cc: 1, ccr: 0.05 }, napkin: { c: '#a8967f', s: 'linen', size: 0.45, r: 0.95 }, glass: { c: '#ffffff', g: 0.012, o: 0.16, env: 2, lod: 1 }, steel: { c: '#e2e4e6', r: 0.3, m: 0.75 }, slot: { c: '#1d1a18', r: 0.9 }, vase: { c: '#141518', r: 0.35, cc: 1, ccr: 0.04 }, flower: { c: '#c9c6b8', r: 0.85 }, leaf: { c: '#38522f', r: 0.8 } } },
      materials: { 摩卡布: { c: '#76675b', s: 'linen', size: 0.45, r: 0.95, sh: 0.2 }, 象牙桌布: { c: '#beb6a8', s: 'linen', size: 0.45, r: 0.95 }, 白瓷: { c: '#cfccc5', r: 0.3, cc: 1, ccr: 0.05 } }, // 餐椅布面灰褐色;桌布與瓷盤壓低亮度,避免過曝
      columnRects: [-14.35, 13.35].flatMap((x) => [1.97, 10.77, 19.57].map((y) => [x, y, x + 1, y + 0.9])),
      label: '宴會廳', sub: 'F208 / F209 / F210 · 72 桌 720 席', floor: /^_0[12]_/, carpet: /^_01_/, wallTint: /^_0[34]_/, ceilNodes: /^_06_.*(吸音板|邊板)/, hideTop: /^_06_|吊軌/, partition: true,
      zones: [[-29.7, 4.89, -14.47, 26.27], [-14.35, 2.05, 14.35, 26.27], [14.47, 4.89, 29.73, 26.27]],
      lights: { amb: 1.35, room: [[-22, 11, 9], [-22, 20, 9], [22, 11, 9], [22, 20, 9], [-7, 9, 9], [7, 9, 9], [-7, 20, 9], [7, 20, 9]], power: 400, angle: 1.05, stage: [[-4, 10, 8, -2, 1.5], [4, 10, 8, 2, 1.5]], stagePower: 260 },
      room: { x: 29.4, y: [0.5, 28.0], top: [[0, 2.7], [33, 2.7]] },
      views: [{ label: '全廳', p: [27.5, 24.6, 1.75], t: [-10, 9, 1.4] }, { label: '餐桌擺設', p: [-25.35, 12.25, 1.4], t: [-27.03, 10.49, 0.8] }, { label: '主舞台', p: [0, 25, 1.7], t: [0, 0, 1.5] }, { label: '隔屏收納區', p: [16.9, 20.6, 1.7], t: [15.2, 27, 1.4] }, { label: '隔屏立面', p: [24.5, 6, 2], t: [14.4, 17, 1.3] }, { label: '牆面立面', p: [-22, 14, 1.6], t: [-29.7, 20, 1.5] }, { label: '隔屏俯瞰', p: [21.5, 32.5, 8.5], t: [16.2, 25, 0.6], top: true }, { label: '全區俯瞰', p: [0, 41, 27], t: [0, 16, 0], top: true }],
      sets: { C: { ceil: 'A' } }, // 天花只有 A、B 兩款,整套 C 搭配方格吸音板
      ceil: {
        A: { label: '方格吸音板', build: 'coves', keep: true, tint: WHITE, light: WARM },
        // 漂浮天花板:邊板底 3.1 m;板底 3.0 m、厚 100 mm,板縫 350 mm;lamp = 筒燈 [半徑, 燈底高]、dot = 邊板小嵌燈半徑
        B: { label: '漂浮天花板', build: 'floating', border: 1.25, cell: [4.3, 3.1], gap: 0.35, z: 3.0, t: 0.1, lamp: [0.05, 3.04], dot: 0.028, main: { c: '#e4dcd0', s: 'smooth', size: 1.6, r: 0.9, k: 0.12 }, light: { ...WARM, e: 5 }, can: { c: '#2a2522', r: 0.5, m: 0.4 } },
      },
      wall: { // screen = 活動隔屏的表面
        A: { label: '米白直紋', build: 'flutes', pitch: 0.12, line: 1.0, tint: { c: '#dcd7cb', s: 'smooth', size: 1.6, r: 0.9, k: 0.12 }, main: { c: '#e7e2d8', r: 0.75 }, accent: BRASS, screen: { c: '#cbb089', s: 'oak', size: 1.3, r: 0.6 } },
        B: { label: '香檳軟包', build: 'pads', cell: 0.75, depth: 0.05, tint: { c: '#cdbb9d', s: 'linen', size: 0.6, r: 0.95 }, main: { c: '#d3bf9f', s: 'linen', size: 0.45, r: 0.95 }, accent: BRASS, screen: { c: '#c7b18f', s: 'linen', size: 0.45, r: 0.95 } },
        C: { label: '胡桃木壁板', build: 'panels', w: 1.2, depth: 0.035, tint: { c: '#8a6a52', s: 'walnut', size: 1.2, r: 0.7 }, main: { ...WALNUT, c: '#a5805f' }, accent: BRASS, dark: BLACK, screen: { ...WALNUT, c: '#ad8866' } },
      },
      carpet3: {
        // 型錄 BON-012「1625 Nebula 星云」實品色塊 (tools/bake_carpets.py 產生);size = 整張貼圖鋪幾公尺;
        // tone = 顏色校正 (越深越暗),讓「全亮」燈光下的地毯接近型錄顏色
        A: { label: '1625010 土黃', type: 'image', src: './tex/nebula_1625010.jpg', size: 4, tone: '#a6a6a6' },
        B: { label: '1625110 深藍', type: 'image', src: './tex/nebula_1625110.jpg', size: 4, tone: '#70d8e0' },
        C: { label: '1625180 酒紅', type: 'image', src: './tex/nebula_1625180.jpg', size: 4, tone: '#a0a0a0' },
      },
    },
  },
};
