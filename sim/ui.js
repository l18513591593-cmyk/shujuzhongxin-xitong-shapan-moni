
/* ==================== 0. 工具 ==================== */
const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const f2 = v => (v || 0).toFixed(2);
const f1 = v => (Math.round((v || 0) * 10) / 10).toFixed(1);
const sleep = ms => new Promise(r => setTimeout(r, Math.max(8, ms)));
const pad2 = n => (n < 10 ? '0' : '') + n;
const svgEl = $('#slg');

/* 构建缓冲：每个系统 build 时往 B 里推 */
let B = null;
function beginBuild(){ B = { z: [], w: [], b: [], d: [], t: [] }; return B; }
function endBuild(){
  $('#gZone').innerHTML = B.z.join('');
  $('#gWire').innerHTML = B.w.join('');
  $('#gBus').innerHTML  = B.b.join('');
  $('#gDev').innerHTML  = B.d.join('');
  $('#gLab').innerHTML  = B.t.join('');
  fitView();
}
/* 自动取景：按实际内容包围盒（分区/导线/母排/开关/文字 全图层并集）设定 viewBox */
function fitView(){
  const svg = svgEl;
  if (!svg) return;
  let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9, any = false;
  ['gZone', 'gWire', 'gBus', 'gDev', 'gLab'].forEach(id => {
    const g = document.getElementById(id);
    if (!g) return;
    let b = null;
    try { b = g.getBBox(); } catch(e){ return; }
    if (!b || (!b.width && !b.height)) return;
    any = true;
    x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + b.width); y2 = Math.max(y2, b.y + b.height);
  });
  if (!any || x2 - x1 < 40 || y2 - y1 < 40) return;
  const padX = 18, padT = 52, padB = 34;
  VB = {
    x: Math.round(x1 - padX),
    y: Math.round(y1 - padT),
    w: Math.round(x2 - x1 + padX * 2),
    h: Math.round(y2 - y1 + padT + padB)
  };
  VB0 = Object.assign({}, VB);
  applyVB();
}

/* ==================== 1. SVG 图元 ==================== */
function wire(x1, y1, x2, y2, lv, extra){
  return '<line class="wire ' + (extra || '') + '" data-lv="' + (lv || '') + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>';
}
function poly(pts, lv, extra){
  return '<polyline class="wire ' + (extra || '') + '" data-lv="' + (lv || '') + '" points="'
    + pts.map(p => p[0] + ',' + p[1]).join(' ') + '"/>';
}
function busLine(x1, x2, y, lv){
  return '<line class="bus" data-lv="' + lv + '" x1="' + x1 + '" y1="' + y + '" x2="' + x2 + '" y2="' + y + '"/>';
}
function cbV(id, x, y, extra){
  return '<g class="dev" data-id="' + id + '"' + (extra || '') + '>'
    + '<rect class="hit" x="' + (x - 15) + '" y="' + (y - 17) + '" width="30" height="38" rx="3"/>'
    + '<rect class="cb-box" x="' + (x - 11) + '" y="' + (y - 12) + '" width="22" height="24" rx="1.5"/>'
    + '<line class="blade" x1="' + x + '" y1="' + (y + 9) + '" x2="' + x + '" y2="' + (y - 9) + '"/>'
    + '<circle cx="' + x + '" cy="' + (y + 9) + '" r="1.5" fill="#9fb2c0"/>'
    + '<circle class="pulse-ring" cx="' + x + '" cy="' + y + '" r="12"/>'
    + '</g>';
}
function cbH(id, x, y, extra){
  return '<g class="dev" data-id="' + id + '"' + (extra || '') + '>'
    + '<rect class="hit" x="' + (x - 17) + '" y="' + (y - 15) + '" width="34" height="30" rx="3"/>'
    + '<rect class="cb-box" x="' + (x - 11) + '" y="' + (y - 10) + '" width="22" height="20" rx="1.5"/>'
    + '<line class="blade-h" x1="' + (x - 7) + '" y1="' + y + '" x2="' + (x + 7) + '" y2="' + y + '"/>'
    + '<circle cx="' + (x - 7) + '" cy="' + y + '" r="1.5" fill="#9fb2c0"/>'
    + '<circle class="pulse-ring" cx="' + x + '" cy="' + y + '" r="12"/>'
    + '</g>';
}
function isoV(x, y){
  return '<g class="iso">'
    + '<rect class="iso-box" x="' + (x - 8) + '" y="' + (y - 9) + '" width="16" height="18" rx="1.5"/>'
    + '<line x1="' + x + '" y1="' + (y - 5) + '" x2="' + x + '" y2="' + (y + 4) + '" stroke="#9fb2c0" stroke-width="1.6"/>'
    + '<circle cx="' + x + '" cy="' + (y + 6) + '" r="1.7" fill="#9fb2c0"/>'
    + '<line x1="' + (x - 4) + '" y1="' + (y - 7) + '" x2="' + (x + 4) + '" y2="' + (y - 7) + '" stroke="#63798c" stroke-width="1"/>'
    + '</g>';
}
function gndSym(x, y){
  return '<g class="gnd">'
    + '<line x1="' + x + '" y1="' + y + '" x2="' + x + '" y2="' + (y + 8) + '"/>'
    + '<line x1="' + (x - 7) + '" y1="' + (y + 8) + '" x2="' + (x + 7) + '" y2="' + (y + 8) + '"/>'
    + '<line x1="' + (x - 4) + '" y1="' + (y + 12) + '" x2="' + (x + 4) + '" y2="' + (y + 12) + '"/>'
    + '</g>';
}
function tfSym(x, y, r, col){
  const R = r || 11, c = col || '#5b87a3';
  return '<circle cx="' + x + '" cy="' + (y - R) + '" r="' + R + '" fill="none" stroke="' + c + '" stroke-width="1.5"/>'
    + '<circle cx="' + x + '" cy="' + (y + R) + '" r="' + R + '" fill="none" stroke="' + c + '" stroke-width="1.5"/>';
}
function txt(x, y, s, cls, anchor, size, extra){
  return '<text x="' + x + '" y="' + y + '" class="lbl ' + (cls || '') + '"'
    + (anchor ? ' text-anchor="' + anchor + '"' : '')
    + (size ? ' font-size="' + size + '"' : '')
    + (extra || '') + '>' + s + '</text>';
}
function pipe(pts, cls){
  return '<polyline class="pipe ' + (cls || '') + '" data-pipe="' + (cls || '') + '" points="'
    + pts.map(p => p[0] + ',' + p[1]).join(' ') + '"/>';
}

/* ==================== 2. 系统注册表 ==================== */
const SYS = {};
let CUR = 'mv';

/* 每个系统重绘前先把「中压母线到底有没有压」算一遍。
   低压、UPS 的电源侧判据现在都挂在 ST.bus 上，跳过中压页直接看别的系统时，
   ST.bus 可能还停在上一次的状态——先算一次，保证看到的是当下开关位置的真相。 */
function syncPower(){ updateGenBus(); solve(); }

function regSys(k, o){
  const p = o.paint;
  if (typeof p === 'function') o.paint = function(){ syncPower(); return p.apply(this, arguments); };
  SYS[k] = Object.assign({ key: k }, o);
}

/* ==================== 3. 中压 · 全局状态 ==================== */
const ST = {
  mode: 'M2',
  stat: 'auto',
  speed: 2.2,
  grid: { A: { live: true, kv: 10.5 }, B: { live: true, kv: 10.5 } },
  bus:  { A: { live: true, kv: 10.5, amp: 0 }, B: { live: true, kv: 10.5, amp: 0 } },
  genbus: { A: { live: false, kv: 0, count: 0 }, B: { live: false, kv: 0, count: 0 } },
  busy: false,
  genFail: {},
  seqName: '',
  forbid: {}
};
let SEQ = { active: false, start: 0 };
const lc = () => SEQ.active ? (performance.now() - SEQ.start) / 1000 * ST.speed : -1;
async function wait(sec){ await sleep(sec * 1000 / ST.speed); }

/* ==================== 4. 设备模型 ==================== */
const DEV = {}, LIST = [];
function defDev(o){
  const d = Object.assign({ closed:false, truck:'work', earth:false, kind:'cb' }, o);
  DEV[d.id] = d; LIST.push(d); return d;
}
defDev({ id:'Q1',  cab:'1AH2',  name:'1# 市电进线',  bus:'A',  kind:'grid'  });
defDev({ id:'Q2',  cab:'2AH2',  name:'2# 市电进线',  bus:'B',  kind:'grid'  });
defDev({ id:'Q3',  cab:'1AH4',  name:'Ⅰ段油机进线', bus:'A',  kind:'genin' });
defDev({ id:'Q4',  cab:'2AH4',  name:'Ⅱ段油机进线', bus:'B',  kind:'genin' });
defDev({ id:'Q5',  cab:'1AH13', name:'中压母联',     bus:'AB', kind:'tie'   });
defDev({ id:'Q5G', cab:'ML-A/B',name:'柴发母联',     bus:'G',  kind:'gentie'});

const FEEDERS = [
  { id:'1AH6',  tf:'1A-TM1', amp:46, bus:'A' },
  { id:'1AH7',  tf:'1A-TM2', amp:46, bus:'A' },
  { id:'1AH8',  tf:'1A-TM3', amp:46, bus:'A' },
  { id:'1AH9',  tf:'1A-TM4', amp:46, bus:'A' },
  { id:'1AH10', tf:'1A-TM5', amp:46, bus:'A' },
  { id:'1AH11', tf:'1A-TM6', amp:46, bus:'A' },
  { id:'2AH6',  tf:'1B-TM1', amp:48, bus:'B' },
  { id:'2AH7',  tf:'1B-TM2', amp:48, bus:'B' },
  { id:'2AH8',  tf:'1B-TM3', amp:48, bus:'B' },
  { id:'2AH9',  tf:'1B-TM4', amp:48, bus:'B' },
  { id:'2AH10', tf:'1B-TM5', amp:48, bus:'B' },
  { id:'2AH11', tf:'1B-TM6', amp:48, bus:'B' }
];
FEEDERS.forEach(f => defDev({ id:f.id, cab:f.id, name:'馈线 → ' + f.tf, bus:f.bus, kind:'feed', tf:f.tf, amp:f.amp }));
const FEED_A = FEEDERS.filter(f => f.bus === 'A').map(f => f.id);
const FEED_B = FEEDERS.filter(f => f.bus === 'B').map(f => f.id);

const GENS = [
  { id:'G1', seg:'A', x:300,  cap:'9×1800kW' },
  { id:'G2', seg:'A', x:410,  cap:'' },
  { id:'G3', seg:'A', x:520,  cap:'' },
  { id:'G4', seg:'B', x:920,  cap:'9×1800kW' },
  { id:'G5', seg:'B', x:1030, cap:'' },
  { id:'G6', seg:'B', x:1140, cap:'' }
];
const GEN = {};
GENS.forEach(g => {
  GEN[g.id] = { state:'stop', rpm:0, kv:0, closed:false, t:0, sync:0 };
  defDev({ id:g.id + 'C', cab:g.id + '出口', name:g.id + ' 出口断路器', bus:'G', kind:'genout', gen:g.id });
});
const segOf = { Q1:'A', Q3:'A', Q2:'B', Q4:'B' };

/* ==================== 5. 中压布局 ==================== */
const L = {
  gridX: { A: 95, B: 1345 },
  isoY: 158, gridCbY: 262,
  genUnitY: 110, genCbY: 185, genBusY: 225,
  genBusA: { x1: 150, x2: 672 }, genBusB: { x1: 768, x2: 1290 }, genTieX: 720,
  genInX: { A: 215, B: 1225 }, genIsoY: 288, genInCbY: 356,
  busY: 490, busA: { x1: 95, x2: 672 }, busB: { x1: 768, x2: 1345 },
  tieX: 720, tieY: 562, tieZone: { x1: 662, x2: 778, y1: 524, y2: 606 },
  feedX: { A:[290,360,430,500,570,640], B:[800,870,940,1010,1080,1150] },
  feedCbY: 552, feedTfY: 612, feedLblY: 650
};

/* ==================== 6. 潮流求解 ==================== */
function solve(){
  const g = ST.grid;
  const q1 = DEV.Q1.closed && g.A.live;
  const q2 = DEV.Q2.closed && g.B.live;
  const tie = DEV.Q5.closed;
  const gt  = DEV.Q5G.closed;

  const gLiveA = ST.genbus.A.live || (gt && ST.genbus.B.live);
  const gLiveB = ST.genbus.B.live || (gt && ST.genbus.A.live);

  let aLive = false, bLive = false;
  for (let i = 0; i < 4; i++){
    aLive = q1 || (DEV.Q3.closed && gLiveA) || (tie && bLive);
    bLive = q2 || (DEV.Q4.closed && gLiveB) || (tie && aLive);
  }
  ST.bus.A.live = aLive;
  ST.bus.B.live = bLive;
  ST.bus.A.kv = aLive ? 10.5 : 0;
  ST.bus.B.kv = bLive ? 10.5 : 0;

  const loadOf = seg => FEEDERS.filter(f => f.bus === seg && DEV[f.id].closed)
                                .reduce((s, f) => s + f.amp, 0);
  const hasSrcA = q1 || (DEV.Q3.closed && gLiveA);
  const hasSrcB = q2 || (DEV.Q4.closed && gLiveB);
  const la = aLive ? loadOf('A') : 0;
  const lb = bLive ? loadOf('B') : 0;

  let q5amp = 0;
  if (tie){
    if (hasSrcA && !hasSrcB) q5amp = lb;
    else if (hasSrcB && !hasSrcA) q5amp = la;
  }
  ST.q5amp = q5amp;
  ST.bus.A.amp = aLive ? (hasSrcA ? la : q5amp) : 0;
  ST.bus.B.amp = bLive ? (hasSrcB ? lb : q5amp) : 0;
  if (tie && hasSrcA && !hasSrcB) ST.bus.A.amp = la + lb;
  if (tie && hasSrcB && !hasSrcA) ST.bus.B.amp = la + lb;

  ST.path = {
    A: { grid: q1, gen: DEV.Q3.closed && gLiveA },
    B: { grid: q2, gen: DEV.Q4.closed && gLiveB }
  };
}

/* 母线实际电源来源：把「经母联转供」也传递进来。
   只看开关位置、不看电压——开关在合位就等于这条通路成立，这正是互斥判据必须的严格口径。
   上一版的漏洞就在这里：只查本段进线开关，Q1 分位就当作"本段没电源"，
   可实际上 2# 市电早已经过 Q5 把 Ⅰ段母线顶起来了。 */
function busSrc(seg){
  const A = seg === 'A';
  const tie = DEV.Q5.closed;
  return {
    grid: (A ? DEV.Q1.closed : DEV.Q2.closed) || (tie && (A ? DEV.Q2.closed : DEV.Q1.closed)),
    gen : (A ? DEV.Q3.closed : DEV.Q4.closed) || (tie && (A ? DEV.Q4.closed : DEV.Q3.closed))
  };
}

/* 两路电源被直接并联 = 短路。这是"不该出现的状态"的精确判据，用于兜底告警。 */
function illegalParallel(){
  const q1 = DEV.Q1.closed, q2 = DEV.Q2.closed, q3 = DEV.Q3.closed,
        q4 = DEV.Q4.closed, q5 = DEV.Q5.closed;
  if (q5) return (q1 && q2) || (q3 && q4) || ((q1 || q2) && (q3 || q4));
  return (q1 && q3) || (q2 && q4);
}

function updateGenBus(){
  const tie = DEV.Q5G.closed;
  const onA = GENS.filter(g => g.seg === 'A' && GEN[g.id].state === 'on');
  const onB = GENS.filter(g => g.seg === 'B' && GEN[g.id].state === 'on');
  const anyOn = (onA.length + onB.length) > 0;
  const avg = arr => arr.length ? arr.reduce((s, g) => s + GEN[g.id].kv, 0) / arr.length : 0;
  const kvA = avg(onA), kvB = avg(onB);

  /* 先把两段各自的"本段有源"算成局部量，再统一赋值。
     原来在 forEach 里直接读写 other.live：A 段先算时借到了 B 段上一次的 live=true，
     接着 B 段又借到刚被写活的 A 段——两段互相传染，机组全停之后并机母线仍然显示 10.50kV，
     非得把 Q5G 分开才恢复。这是自引用环，不是取电逻辑。 */
  ['A','B'].forEach(seg => {
    const on = seg === 'A' ? onA : onB;
    const otherKv = seg === 'A' ? kvB : kvA;
    const gb = ST.genbus[seg];
    gb.count = on.length;
    /* 合上柴发母联后，两段并机母线并联，可用机组 = 两段之和（这就是"借用别段柴发"） */
    gb.avail = tie ? (onA.length + onB.length) : on.length;
    gb.tied  = tie && anyOn;
    /* 母联合位 = 两段并联成一个电气节点：只要这套并机系统里还有一台机组在并网，两段都有压。
       反过来说，一台机组都不剩，两段都必须归零——并联不能凭空造出电源。 */
    gb.live = on.length > 0 || (tie && anyOn && otherKv > 0.02);
    gb.kv = on.length ? avg(on) : (gb.live ? otherKv : 0);
  });
}

/* ==================== 7. 中压绘制 ==================== */
function genUnit(g){
  const x = g.x, y = L.genUnitY, w = 44, h = 27;
  return '<g class="dev gen" data-id="' + g.id + '" data-gen="' + g.id + '">'
    + '<rect class="hit" x="' + (x - w - 5) + '" y="' + (y - h - 5) + '" width="' + (2 * w + 10) + '" height="' + (2 * h + 10) + '" rx="4"/>'
    + '<rect class="gen-body" x="' + (x - w) + '" y="' + (y - h) + '" width="' + (2 * w) + '" height="' + (2 * h) + '" rx="2"/>'
    + '<circle cx="' + (x - 28) + '" cy="' + y + '" r="10" fill="none" stroke="#33604d" stroke-width="1.1"/>'
    + '<g class="gen-rotor">'
    + '<line x1="' + (x - 28) + '" y1="' + (y - 6) + '" x2="' + (x - 28) + '" y2="' + (y + 6) + '" stroke="#54997c" stroke-width="2" stroke-linecap="round"/>'
    + '<line x1="' + (x - 34) + '" y1="' + y + '" x2="' + (x - 22) + '" y2="' + y + '" stroke="#54997c" stroke-width="2" stroke-linecap="round"/>'
    + '</g>'
    + '<text x="' + (x - 8) + '" y="' + (y - 10) + '" font-family="Microsoft YaHei" font-size="11" font-weight="600" fill="#b0ccbe" data-gn="' + g.id + '">' + g.id + '</text>'
    + '<text x="' + (x - 8) + '" y="' + (y + 2) + '" class="lbl" font-size="8" fill="#779383" data-rpm="' + g.id + '">0 rpm</text>'
    + '<text x="' + (x - 8) + '" y="' + (y + 14) + '" class="lbl" font-size="8" fill="#779383" data-gkv="' + g.id + '">0.00kV</text>'
    + '<circle cx="' + (x + 33) + '" cy="' + (y - 19) + '" r="2.6" fill="#2a3a34" data-gled="' + g.id + '"/>'
    + '</g>';
}

function mvBuild(){
  beginBuild();
  const z = B.z, w = B.w, b = B.b, d = B.d, t = B.t;

  /* ---------- 柴发并机室 ---------- */
  z.push('<rect class="zone" x="126" y="64" width="1188" height="196" rx="4"/>');
  z.push('<text class="zone-t" x="140" y="56">G3 动力楼 · 柴发并机室　27 × 1800kW（A / B / C 三段，每段 9 台）</text>');

  /* ---------- 市电电源 ---------- */
  [['A', '1# 市电', 'start', 1, 'Q1', '1AH1', '1AH2', 'Ⅰ段进线'],
   ['B', '2# 市电', 'end', -1, 'Q2', '2AH1', '2AH2', 'Ⅱ段进线']].forEach(p => {
    const k = p[0], x = L.gridX[k], an = p[2], dir = p[3];
    t.push('<text id="gsrc' + k + '" x="' + x + '" y="30" text-anchor="' + an + '" class="lbl strong" font-size="9.5">' + p[1] + '　10.5kV / 50Hz</text>');
    t.push('<circle cx="' + (x - dir * 9) + '" cy="44" r="2.8" fill="#e54040" data-gridled="' + k + '"/>');
    w.push(wire(x, 38, x, L.isoY - 9, 'gd' + k, 'flow'));
    w.push(wire(x, L.isoY + 9, x, L.gridCbY - 11, 'gd' + k));
    w.push(wire(x, L.gridCbY + 11, x, L.busY, 'q' + (k === 'A' ? '1' : '2') + 'o'));
    d.push(isoV(x, L.isoY));
    t.push(txt(x + dir * 12, L.isoY + 3, p[5], 'val', an, 8));
    d.push(cbV(p[4], x, L.gridCbY));
    t.push(txt(x + dir * 15, L.gridCbY - 4, p[4], 'strong', an, 9.6));
    t.push(txt(x + dir * 15, L.gridCbY + 8, p[6], 'val', an, 8.2));
    t.push(txt(x + dir * 15, L.gridCbY + 19, p[7], 'val', an, 8.2));
    t.push(txt(x + dir * 15, L.gridCbY + 31, '0.0A', 'val', an, 8.2, ' data-amp="' + p[4] + '"'));
  });

  /* ---------- 柴发机组 ---------- */
  GENS.forEach(g => {
    d.push(genUnit(g));
    w.push(wire(g.x, L.genUnitY + 27, g.x, L.genCbY - 11, 'gc' + g.id));
    d.push(cbV(g.id + 'C', g.x, L.genCbY));
    t.push(txt(g.x - 13, L.genCbY + 3, g.id + '出口', 'val', 'end', 6.8));
    t.push(txt(g.x, L.genUnitY + 42, '停', 'val', 'middle', 7, ' data-gst="' + g.id + '"'));
    w.push(wire(g.x, L.genCbY + 11, g.x, L.genBusY, 'gb' + g.seg));
  });
  t.push(txt(410, L.genUnitY - 40, 'A 段 9 台', 'strong', 'middle', 8));
  t.push(txt(1030, L.genUnitY - 40, 'B 段 9 台', 'strong', 'middle', 8));

  /* ---------- 并机母线 + 柴发母联 ---------- */
  b.push(busLine(L.genBusA.x1, L.genBusA.x2, L.genBusY, 'gbA'));
  b.push(busLine(L.genBusB.x1, L.genBusB.x2, L.genBusY, 'gbB'));
  w.push(wire(L.genBusA.x2, L.genBusY, L.genTieX - 12, L.genBusY, 'gtL'));
  w.push(wire(L.genTieX + 12, L.genBusY, L.genBusB.x1, L.genBusY, 'gtR'));
  d.push(cbH('Q5G', L.genTieX, L.genBusY));
  t.push(txt(L.genTieX, L.genBusY - 32, 'Q5G 柴发母联', 'strong', 'middle', 8));
  t.push(txt(L.genTieX, L.genBusY - 20, '两侧有压可合 · 不参与五选二', 'val', 'middle', 6.6));

  /* ---------- 油机进线 Q3 / Q4 ---------- */
  [['A', 'Q3', '1AH4', '3'], ['B', 'Q4', '2AH4', '4']].forEach(p => {
    const k = p[0], x = L.genInX[k], dir = k === 'A' ? 1 : -1;
    const an = dir === 1 ? 'start' : 'end';
    w.push(wire(x, L.genBusY, x, L.genIsoY - 9, 'gi' + k));
    w.push(wire(x, L.genIsoY + 9, x, L.genInCbY - 11, 'gi' + k));
    w.push(wire(x, L.genInCbY + 11, x, L.busY, 'gi' + k + '2'));
    d.push(isoV(x, L.genIsoY));
    d.push(cbV(p[1], x, L.genInCbY));
    d.push(gndSym(x + dir * -17, L.genInCbY + 6));
    t.push(txt(x + dir * 15, L.genInCbY - 4, p[1], 'strong', an, 9.6));
    t.push(txt(x + dir * 15, L.genInCbY + 8, p[2], 'val', an, 8.2));
    t.push(txt(x + dir * 15, L.genInCbY + 19, '油机进线', 'val', an, 8.2));
    t.push(txt(x + dir * 15, L.genInCbY + 31, '0.0A', 'val', an, 8.2, ' data-amp="' + p[1] + '"'));
    t.push(txt(x, L.genIsoY + 26, k === 'A' ? '1AH3' : '2AH3', 'val', 'middle', 7));
  });

  /* ---------- 主母线 ---------- */
  b.push(busLine(L.busA.x1, L.busA.x2, L.busY, 'busA'));
  b.push(busLine(L.busB.x1, L.busB.x2, L.busY, 'busB'));
  t.push(txt(383, L.busY - 13, '10kV Ⅰ 段母线', 'strong', 'middle', 11.5, ' letter-spacing="1.5"'));
  t.push(txt(1057, L.busY - 13, '10kV Ⅱ 段母线', 'strong', 'middle', 11.5, ' letter-spacing="1.5"'));
  t.push(txt(383, L.busY + 16, '主母线 1250A', 'val', 'middle', 7.4));
  t.push(txt(1057, L.busY + 16, '主母线 1250A', 'val', 'middle', 7.4));

  /* ---------- 中压母联：正交走线 ---------- */
  w.push(wire(L.busA.x2, L.busY, L.busA.x2, L.tieY, 'tl'));
  w.push(wire(L.busA.x2, L.tieY, L.tieX - 11, L.tieY, 'tl'));
  w.push(wire(L.tieX + 11, L.tieY, L.busB.x1, L.tieY, 'tr'));
  w.push(wire(L.busB.x1, L.tieY, L.busB.x1, L.busY, 'tr'));
  d.push(cbH('Q5', L.tieX, L.tieY));
  z.push('<rect class="zone" x="' + L.tieZone.x1 + '" y="' + L.tieZone.y1 + '" width="'
    + (L.tieZone.x2 - L.tieZone.x1) + '" height="' + (L.tieZone.y2 - L.tieZone.y1) + '" rx="3"/>');
  t.push(txt(L.tieX, L.tieY - 24, 'Q5 母联 · 1AH13', 'strong', 'middle', 8.4));
  t.push(txt(L.tieX, L.tieY + 24, '0.0A', 'val', 'middle', 7.6, ' data-amp="Q5"'));

  /* ---------- 馈线 ---------- */
  FEEDERS.forEach(f => {
    const idx = FEEDERS.filter(x => x.bus === f.bus).indexOf(f);
    const x = L.feedX[f.bus][idx];
    const lv = 'fd:' + f.id;
    w.push(wire(x, L.busY, x, L.feedCbY - 11, lv));
    d.push(cbV(f.id, x, L.feedCbY));
    w.push(wire(x, L.feedCbY + 11, x, L.feedTfY - 13, lv));
    t.push(tfSym(x, L.feedTfY));
    t.push(txt(x, L.feedLblY, f.id, 'strong', 'middle', 10));
    t.push(txt(x, L.feedLblY + 12, f.tf, '', 'middle', 8.6));
    t.push(txt(x, L.feedLblY + 23, '分位', 'val', 'middle', 8.2, ' data-fv="' + f.id + '"'));
  });



  /* ---------- 运行方式牌 ---------- */
  t.push('<rect x="470" y="268" width="500" height="176" rx="3" fill="rgba(12,20,28,.94)" stroke="#31485a" stroke-width="1"/>');
  t.push('<rect x="470" y="268" width="500" height="20" rx="3" fill="rgba(58,102,140,.2)"/>');
  t.push(txt(486, 282, '运 行 方 式 · RUN MODE', 'val', 'start', 8, ' letter-spacing="1.8"'));
  t.push('<text id="modeMain" x="486" y="322" font-family="Microsoft YaHei" font-size="19" font-weight="600" fill="#7fe0ff">2N 正常方式</text>');
  t.push('<text id="modeSub" x="486" y="342" class="lbl" font-size="9.6" fill="#8ba0b0">双路市电分段运行</text>');
  t.push('<circle id="modeDot" cx="946" cy="314" r="5" fill="#2ed47f"/>');
  t.push('<line x1="486" y1="354" x2="954" y2="354" stroke="#22323e" stroke-width="1"/>');
  t.push('<text x="486" y="369" class="lbl" font-size="8" fill="#4d6578" letter-spacing="1.4">当 前 动 作 · ACTION</text>');
  t.push('<text id="modeAct" x="486" y="388" font-family="Microsoft YaHei" font-size="11" font-weight="600" fill="#ffc65c">等待故障注入</text>');
  t.push('<text id="modeLine1" x="486" y="408" class="lbl" font-size="8.6" fill="#6a8398">Q1 ●　Q2 ●　Q3 ○　Q4 ○　Q5 ○　Q5G ○</text>');
  t.push('<text id="modeLine2" x="486" y="426" class="lbl" font-size="8.6" fill="#6a8398">柴发 A 0/9 并机　B 0/9 并机</text>');

  endBuild();
}

/* ==================== 8. 中压渲染 ==================== */
function setTxt(sel, v){
  const e = $(sel);
  if (e && e.textContent !== v) e.textContent = v;
}
function num(id, v, live){
  const e = $(id);
  if (!e) return;
  if (e.textContent !== v) e.textContent = v;
  e.classList.toggle('hot', !!live);
  e.classList.toggle('dead', !live);
}

/* 导线着色判据表：只认物理电位，不认路径 */
const LV_ON = {
  gdA: () => ST.grid.A.live,
  gdB: () => ST.grid.B.live,
  q1o: () => ST.bus.A.live,
  q2o: () => ST.bus.B.live,
  busA: () => ST.bus.A.live,
  busB: () => ST.bus.B.live,
  gbA: () => ST.genbus.A.live,
  gbB: () => ST.genbus.B.live,
  giA: () => ST.genbus.A.live,
  giB: () => ST.genbus.B.live,
  giA2: () => ST.bus.A.live,
  giB2: () => ST.bus.B.live,
  gtL: () => ST.genbus.A.live,
  gtR: () => ST.genbus.B.live,
  tl: () => ST.bus.A.live,
  tr: () => ST.bus.B.live
};
function lvOn(k){
  if (!k) return false;
  if (k.slice(0, 2) === 'gc'){
    const id = k.slice(2), g = GEN[id];
    if (!g) return false;
    const seg = id === 'G1' || id === 'G2' || id === 'G3' ? 'A' : 'B';
    return (g.closed && g.kv > 9) || ST.genbus[seg].live;
  }
  if (k.slice(0, 3) === 'fd:'){
    const d = DEV[k.slice(3)];
    if (!d) return false;
    return d.closed && (d.bus === 'A' ? ST.bus.A.live : ST.bus.B.live);
  }
  const f = LV_ON[k];
  return f ? f() : false;
}

function modeCardText(){
  const q1 = DEV.Q1.closed, q2 = DEV.Q2.closed, q5 = DEV.Q5.closed;
  const genRun = GENS.some(g => GEN[g.id].state !== 'stop');
  /* 开关在合位 ≠ 有电。
     柴发停机后出口断路器可能还挂着合位（正常操作就是先停机再分闸），
     只看开关位置会得出「柴发分段带载」这种假状态——母线其实 0.00kV。
     所以柴发进线必须再叠一层「本段并机母线确实有压」。 */
  const q3 = DEV.Q3.closed && ST.genbus.A.live;
  const q4 = DEV.Q4.closed && ST.genbus.B.live;
  const liveA = ST.bus.A.live, liveB = ST.bus.B.live;
  if (illegalParallel()) return ['非同期并列 · 短路', '两路电源被直接并联，环流冲击', '#ff5c5c', '#ff3b3b'];
  /* 两段母线全黑：先落到这里，不允许再往下走进任何"带载"分支 */
  if (!liveA && !liveB){
    return genRun
      ? ['柴发启动中 · 母线未建压', '机组已启机，等并机建压 + 出口合闸，两段仍 0.00kV', '#7fe0ff', '#4da3ff']
      : ['全站失压 · 无可用电源', '市电与柴发都没送电，两段母线 0.00kV', '#ff5c5c', '#ff5c5c'];
  }
  if (q3 && q4)        return ['柴发分段带载', 'A / B 段柴发各带一段母线', '#6ee6a8', '#2ed47f'];
  if (q3 && q5 && liveB) return ['柴发带全站', 'A 段柴发经母联带两段', '#ffc65c', '#ffb020'];
  if (q4 && q5 && liveA) return ['柴发带全站', 'B 段柴发经母联带两段', '#ffc65c', '#ffb020'];
  if (q3 && q2)        return ['混合供电 · Ⅰ段柴发', 'Ⅰ段柴发带载，Ⅱ段市电带载', '#7fe0ff', '#4da3ff'];
  if (q4 && q1)        return ['混合供电 · Ⅱ段柴发', 'Ⅱ段柴发带载，Ⅰ段市电带载', '#7fe0ff', '#4da3ff'];
  if (q3)              return ['Ⅰ 段柴发带载', liveB ? 'Ⅱ 段仍有电' : 'Ⅱ 段失压', '#ffc65c', '#ffb020'];
  if (q4)              return ['Ⅱ 段柴发带载', liveA ? 'Ⅰ 段仍有电' : 'Ⅰ 段失压', '#ffc65c', '#ffb020'];
  if (q1 && q2 && q5)  return ['合环运行', '两侧进线与母联同时合闸', '#ff5c5c', '#ff5c5c'];
  if (q1 && q5)        return ['母联转供运行', '1# 市电经母联带两段', '#ffc65c', '#ffb020'];
  if (q2 && q5)        return ['母联转供运行', '2# 市电经母联带两段', '#ffc65c', '#ffb020'];
  if (q1 && q2)        return ['2N 正常方式', '双路市电分段运行', '#7fe0ff', '#2ed47f'];
  if (q1)              return ['Ⅰ 段单路供电', liveB ? 'Ⅱ 段经母联转供' : 'Ⅱ 段进线分位', '#ffc65c', '#ffb020'];
  if (q2)              return ['Ⅱ 段单路供电', liveA ? 'Ⅰ 段经母联转供' : 'Ⅰ 段进线分位', '#ffc65c', '#ffb020'];
  if (genRun)          return ['柴发启动中', '等待并机建压后送 1AH4 / 2AH4', '#7fe0ff', '#4da3ff'];
  return ['全站失电', '等待市电或柴发恢复', '#ff5c5c', '#ff5c5c'];
}

/* 阶段卡不能只由场景脚本写死：手动分合开关、柴发停机、母联自投之后都必须跟着实际状态走。
   场景执行中（ST.busy）由 runScene 的脚本自己写进度，这里不覆盖。 */
function mvPhaseSync(){
  if (CUR !== 'mv' || ST.busy) return;
  const q = id => DEV[id].closed;
  const genRun = GENS.some(g => GEN[g.id].state !== 'stop');
  const q3L = q('Q3') && ST.genbus.A.live, q4L = q('Q4') && ST.genbus.B.live;
  const liveA = ST.bus.A.live, liveB = ST.bus.B.live;
  if (!liveA && !liveB){
    /* 柴发已经并机建压、但进线柜分着，跟"机组还在启动"是两件事，必须分开说。
       前者是「有源不送」，后者是「还没源」，现场处理动作完全不同。 */
    const genBusLive = ST.genbus.A.live || ST.genbus.B.live;
    if (genRun && genBusLive) phase('柴发运行 · 中压母线失压', '并机母线有压，但柴发进线 1AH4 / 2AH4 分位，母线未受电', 'bad');
    else if (genRun) phase('柴发启动中 · 母线未建压', '机组已启机，等并机建压 + 出口合闸', 'warn');
    else phase('全站失压 · 无可用电源', '两段母线 0.00kV · 市电与柴发均未供电', 'bad');
    return;
  }
  if (liveA && liveB){
    if (q3L && q4L) phase('柴发分段带载', 'A / B 段柴发各带一段母线', 'warn');
    else if (q('Q5')) phase('两段并列运行', '母联 Q5 合位，两段母线同源', 'warn');
    else phase('待机 · 双路市电正常', '2N 分段运行，Q1 / Q2 合位，母联 Q5 分位', 'ok');
    return;
  }
  const isA = liveA, lb = isA ? 'Ⅰ' : 'Ⅱ', other = isA ? 'Ⅱ' : 'Ⅰ';
  const src = isA ? (q3L ? '柴发' : q('Q1') ? '1# 市电' : '母联转供')
                  : (q4L ? '柴发' : q('Q2') ? '2# 市电' : '母联转供');
  phase(lb + ' 段单电源供电', lb + ' 段由' + src + '带载 · ' + other + ' 段失压', 'warn');
}

function mvPaint(){
  updateGenBus();
  solve();
  document.body.classList.toggle('boom', illegalParallel());

  $$('#slg [data-lv]').forEach(n => {
    const on = lvOn(n.dataset.lv);
    if (n.classList.contains('live') !== on) n.classList.toggle('live', on);
  });

  /* 合位但带不出电 =「有开关、没电源」。柜体必须转灰，否则中压全黑时进线柜还是一排红框，
     跟现场站在柜前看到的（合着闸、验电笔不亮）完全反着来。 */
  const busOk = k => k === 'AB' ? (ST.bus.A.live || ST.bus.B.live)
    : k === 'G' ? (ST.genbus.A.live || ST.genbus.B.live)
    : !!(ST.bus[k] && ST.bus[k].live);

  LIST.forEach(d => {
    const g = $('#slg .dev[data-id="' + d.id + '"]');
    if (!g || g.classList.contains('gen')) return;
    if (g.classList.contains('cl') !== !!d.closed) g.classList.toggle('cl', !!d.closed);
    if (g.classList.contains('op') === !!d.closed) g.classList.toggle('op', !d.closed);
    if (g.classList.contains('earth') !== !!d.earth) g.classList.toggle('earth', !!d.earth);
    g.classList.toggle('dead', !!d.closed && !busOk(d.bus));
  });

  GENS.forEach(g => {
    const s = GEN[g.id];
    const grp = $('#slg .gen[data-gen="' + g.id + '"]');
    if (grp){
      grp.classList.toggle('run', s.state !== 'stop');
      grp.classList.toggle('on', s.state === 'on');
      grp.classList.toggle('sync', s.state === 'sync');
      grp.classList.toggle('crank', s.state === 'crank');
    }
    setTxt('[data-rpm="' + g.id + '"]', Math.round(s.rpm) + ' rpm');
    setTxt('[data-gkv="' + g.id + '"]', f2(s.kv) + 'kV');
    setTxt('[data-gst="' + g.id + '"]', s.state === 'stop' ? '停'
      : s.state === 'crank' ? '盘车'
      : s.state === 'sync' ? '同期'
      : s.state === 'on' ? '并机' : '运转');
    const led = $('[data-gled="' + g.id + '"]');
    if (led) led.setAttribute('fill',
      s.state === 'on' ? '#5fd39a' : s.state === 'stop' ? '#2a3a34' : '#ffb020');
  });

  num('#vA', ST.bus.A.live ? f2(ST.bus.A.kv) : '0.00', ST.bus.A.live);
  num('#vB', ST.bus.B.live ? f2(ST.bus.B.kv) : '0.00', ST.bus.B.live);
  num('#iA', ST.bus.A.live ? f1(ST.bus.A.amp) : '0.0', ST.bus.A.live);
  num('#iB', ST.bus.B.live ? f1(ST.bus.B.amp) : '0.0', ST.bus.B.live);
  num('#vGA', ST.genbus.A.live ? f2(ST.genbus.A.kv) : '0.00', ST.genbus.A.live);
  num('#vGB', ST.genbus.B.live ? f2(ST.genbus.B.kv) : '0.00', ST.genbus.B.live);

  const ampQ = {
    Q1: DEV.Q1.closed ? ST.bus.A.amp : 0,
    Q2: DEV.Q2.closed ? ST.bus.B.amp : 0,
    Q3: DEV.Q3.closed ? ST.bus.A.amp : 0,
    Q4: DEV.Q4.closed ? ST.bus.B.amp : 0,
    Q5: ST.q5amp || 0
  };
  $$('#slg [data-amp]').forEach(n => {
    setTxt('[data-amp="' + n.dataset.amp + '"]', f1(ampQ[n.dataset.amp]) + 'A');
  });

  FEEDERS.forEach(f => {
    const d = DEV[f.id];
    const live = (f.bus === 'A' ? ST.bus.A.live : ST.bus.B.live);
    const g = $('#slg .dev[data-id="' + f.id + '"]');
    if (g) g.classList.toggle('dead', !live);
    setTxt('[data-fv="' + f.id + '"]',
      !d.closed ? '分位' : (live ? f1(f.amp) + 'A' : '失压'));
    const n = $('[data-fv="' + f.id + '"]');
    if (n){
      n.classList.toggle('warn', d.closed && !live);
      n.classList.toggle('dead', !d.closed);
    }
  });

  ['A','B'].forEach(k => {
    const e = $('[data-gridled="' + k + '"]');
    if (e) e.setAttribute('fill', ST.grid[k].live ? '#e54040' : '#46525e');
    /* 进线电源标签必须跟着实际电压走：市电失压了还写着 10.5kV，就会被误读成"供电正常" */
    const ls = document.getElementById('gsrc' + k);
    if (ls){
      const nm = k === 'A' ? '1# 市电' : '2# 市电';
      const t = ST.grid[k].live ? nm + '　10.5kV / 50Hz' : nm + '　0.00kV · 失压';
      if (ls.textContent !== t){
        ls.textContent = t;
        ls.style.fill = ST.grid[k].live ? '' : '#ff6b6b';   /* 行内样式才压得住 .lbl.strong 的 CSS */
      }
    }
  });

  const mc = modeCardText();
  const mm = $('#modeMain'), ms = $('#modeSub'), md = $('#modeDot');
  if (mm){
    if (mm.textContent !== mc[0]) mm.textContent = mc[0];
    if (ms.textContent !== mc[1]) ms.textContent = mc[1];
    mm.setAttribute('fill', mc[2]);
    md.setAttribute('fill', mc[3]);
  }
  mvPhaseSync();
  const q = id => DEV[id].closed ? '●' : '○';
  setTxt('#modeLine1', 'Q1 ' + q('Q1') + '　Q2 ' + q('Q2') + '　Q3 ' + q('Q3')
    + '　Q4 ' + q('Q4') + '　Q5 ' + q('Q5') + '　Q5G ' + q('Q5G'));
  const gA = ST.genbus.A, gB = ST.genbus.B;
  setTxt('#modeLine2', '柴发 A ' + (gA.count || 0) + '/3 并机　B ' + (gB.count || 0) + '/3 并机'
    + (gA.tied ? '　▸ Q5G 合 · 两段并联 · 可用 ' + gA.avail + ' 台'
               : '　（每段 9 台，图示 3 台）'));
  const actEl = $('#modeAct');
  if (actEl && actEl.textContent !== PH.act){ actEl.textContent = PH.act; actEl.setAttribute('fill', PH.cls); }

  GENS.forEach(g => {
    const cell = $('#gstat [data-gs="' + g.id + '"]');
    if (!cell) return;
    const s = GEN[g.id];
    cell.className = 'gled' + (s.state === 'on' ? ' on' : (s.state !== 'stop' ? ' run' : ''));
    const bb = cell.querySelector('b');
    if (bb) bb.textContent = s.state === 'on' ? '并' : (s.state !== 'stop' ? '转' : '停');
  });

  const pm = $('#pMode');
  pm.textContent = ST.mode === 'M1' ? '优先柴发带载' : '优先母联带载';
  pm.className = 'pill ' + (ST.mode === 'M1' ? 'warn' : 'on');
  const ps = $('#pStat');
  ps.textContent = ST.stat === 'auto' ? '自投自复' : ST.stat === 'man' ? '自投手复' : '退出';
  ps.className = 'pill ' + (ST.stat === 'auto' ? '' : ST.stat === 'man' ? 'warn' : 'bad');
}

/* ==================== 9. 五防与联锁 ==================== */
const OPNAME = { close:'合闸', open:'分闸', truckIn:'摇入工作位', truckOut:'摇出至试验位', earthOn:'合接地刀', earthOff:'分接地刀' };
const DG = { Q1:'1# 市电进线', Q2:'2# 市电进线', Q3:'Ⅰ段油机进线', Q4:'Ⅱ段油机进线', Q5:'中压母联', Q5G:'柴发母联' };

/* ===== 拓扑互斥锁 =====
   只判「开关位置 + 母线实际电源来源」，不含 PLC 接管、五防、系统忙这类运行状态闭锁。
   手动合闸与自动序列共用同一把锁：自动路径不许绕过它，
   否则就会出现「柴发经母联并到市电上」这种一合闸就炸的状态。 */
function hardLock(id){
  const q1 = DEV.Q1.closed, q2 = DEV.Q2.closed, q3 = DEV.Q3.closed,
        q4 = DEV.Q4.closed, q5 = DEV.Q5.closed;
  const no = (rule, title, why, extra) => ({ ok:false, rule, title, why, extra });

  /* ---- 联锁 ①：市电组三合二 ---- */
  if (id === 'Q1' && q2 && q5)
    return no('联锁 ①：Q1 / Q2 / Q5 三合二', '五选二不满足，无法合闸',
      'Q2 与 Q5 已同时合闸，Ⅱ段正由 2# 市电经母联带 Ⅰ 段。再合 Q1 就是<b>两路市电并列</b>——一旦两路电源存在相角差或电压差，合闸瞬间会流过巨大的<b>环流</b>，直接顶跳上级 10kV 馈线。<br>在 2 段母线架构下，这条规则等价于「5 台主开关任意时刻最多 2 台合闸」，也就是常说的<b>电气五选二</b>。');
  if (id === 'Q2' && q1 && q5)
    return no('联锁 ①：Q1 / Q2 / Q5 三合二', '五选二不满足，无法合闸',
      'Q1 与 Q5 已同时合闸，Ⅰ段正由 1# 市电经母联带 Ⅱ 段。再合 Q2 构成<b>两路市电并列运行</b>，属于典型的合环操作，必须具备同期条件并履行倒闸票，仿真中一律闭锁。<br>要恢复 2N 方式，必须先分 Q5，再合 Q2（先断后通）。');

  /* ---- 联锁 ②：油机组三合二 ---- */
  if (id === 'Q3' && q4 && q5)
    return no('联锁 ②：Q3 / Q4 / Q5 三合二', '五选二不满足，无法合闸',
      'Q4 与 Q5 已合，Ⅱ段柴发正带两段母线。再合 Q3 会让 A 段柴发与 B 段柴发<b>非同期并列</b>，两台机组之间会产生环流，严重时造成机组跳机。');
  if (id === 'Q4' && q3 && q5)
    return no('联锁 ②：Q3 / Q4 / Q5 三合二', '五选二不满足，无法合闸',
      'Q3 与 Q5 已合，Ⅰ段柴发正带两段母线。再合 Q4 会让两段柴发<b>非同期并列</b>。');

  /* ---- 母联 Q5 ---- */
  if (id === 'Q5'){
    if (q1 && q2)
      return no('联锁 ①：Q1 / Q2 / Q5 三合二', '两路市电都在合位，母联禁止合闸',
        'Q1、Q2 同时合闸时两段母线各自带电，此时合母联就是<b>两路市电合环</b>。必须先把一侧进线分闸，才能用母联转供。');
    if (q3 && q4)
      return no('联锁 ②：Q3 / Q4 / Q5 三合二', '两段柴发都在合位，母联禁止合闸',
        'Q3、Q4 同时合闸时两段柴发各自带载，合母联会造成<b>柴发并列</b>。');
    if ((q1 || q2) && (q3 || q4))
      return no('联锁 ⑤：市电与柴发不得并列', '两侧电源性质不同，母联禁止合闸',
        '一侧是市电进线在合位，另一侧是油机进线在合位。合上母联，等于让<b>柴油发电机与市电直接并列</b>：两者没有同一套调速器、没有同期检定，频率与相角各自漂移，合闸瞬间的环流足以烧毁发电机绕组。<br>母联只允许在<b>两侧电源性质相同</b>时投入（市电转供市电、柴发带两段）。');
    if (!q1 && !q2 && !q3 && !q4)
      return no('合闸条件 · 无可用电源', '两侧均无电源，母联合闸无意义',
        'Ⅰ、Ⅱ 段都没有可用进线（市电与柴发均未投入）。母联合闸后两段仍是<b>无压</b>状态，无法转供负荷。请先恢复一路电源。');
    return { ok:true };
  }

  /* ---- 联锁 ④：同段双电源互斥（传递判据，含母联转供） ---- */
  if (segOf[id]){
    const seg  = segOf[id];
    const isGrid = (id === 'Q1' || id === 'Q2');
    const segN = seg === 'A' ? 'Ⅰ' : 'Ⅱ';
    const othN = seg === 'A' ? 'Ⅱ' : 'Ⅰ';
    const mate = seg === 'A' ? (isGrid ? 'Q3' : 'Q1') : (isGrid ? 'Q4' : 'Q2');
    const otherQin = seg === 'A' ? (isGrid ? 'Q4' : 'Q2') : (isGrid ? 'Q3' : 'Q1');
    const src = busSrc(seg);
    if (isGrid ? src.gen : src.grid){
      if (DEV[mate].closed)
        return no('联锁 ④：同段双电源互斥', '本段已有另一个电源投入，禁止再合',
          '同一段母线上，<b>' + mate + '</b>（' + DG[mate] + '） 处于合位，本段已经由它供电。再合 <b>' + id + '</b> 就是把市电与柴发（或两路电源）直接并列——两者没有同期关系，合闸瞬间会流过环流。<br>注意这条只锁<b>同一段</b>：Ⅰ段柴发 + Ⅱ段市电这种跨段混合供电是允许的，两段互不并联。');
      return no('联锁 ④：同段双电源互斥（经母联转供）', '本段母线已带电，禁止再合本段另一个进线',
        '母联 <b>Q5 在合位</b>，' + othN + '段的 <b>' + otherQin + '</b>（' + DG[otherQin] + '） 已经把 ' + segN + '段母线顶在 <b>10.50kV</b> 上。此时合 <b>' + id + '</b>（' + DG[id] + '），等于把第二路电源直接撞到一条<b>带电</b>的母线上——' +
        (isGrid ? '市电与柴发没有同期关系，相角差最大可达 180°，合闸瞬间就是非同期并列，环流冲击能直接炸开开关柜。'
                : '柴油发电机与市电没有同期关系，相角差最大可达 180°，合闸瞬间就是非同期并列，环流冲击能直接炸开开关柜。') +
        '<br>正确顺序：<b>先分 Q5 解列</b> → 确认本段母线无压 → 再合 ' + id + '。');
    }
  }

  /* ---- 油机进线：并机母线有压才允许送电 ---- */
  if (id === 'Q3' || id === 'Q4'){
    const seg = id === 'Q3' ? 'A' : 'B';
    const gb = ST.genbus[seg];
    if (!gb.live)
      return no('合闸条件 · 油机并机母线无压', '柴发未并机成功，不能送电至中压',
        'G3 并机室的 ' + seg + ' 段柴发尚未完成<b>启机 → 建压 → 同期 → 并机</b>，并机母线电压为 <b>0.00kV</b>。<br>油机进线柜 ' + (seg === 'A' ? '1AH4' : '2AH4') + ' 的合闸条件就是并机母线有压，这是防止<b>空合</b>把中压母线接到无源侧。',
        [{ k:'并机母线 ' + seg, v:'0.00 kV · 0/9 台并机' },
         { k:'正确顺序', v:'先启机 → 建压至 10.5kV → 同期并机 → 再合 Q' + (seg === 'A' ? '3' : '4') }]);
    if (gb.kv < 9.5)
      return no('合闸条件 · 并机母线电压不足', '并机母线电压偏低，禁止送电',
        '当前 ' + seg + ' 段并机母线电压 <b>' + f2(gb.kv) + ' kV</b>，低于额定值的 90%。此时合闸会把中压母线电压拉低，影响后端变压器与 UPS。');
    return { ok:true };
  }

  /* ---- 市电进线：进线侧有压 ---- */
  if (id === 'Q1' && !ST.grid.A.live)
    return no('合闸条件 · 进线侧无压', '1# 市电无压，合闸无效',
      '进线侧电压为 0，合闸后 Ⅰ 段母线仍然无压，属于<b>空合</b>。应先确认上级 10kV 馈线（板达峪 2# 主变 526 间隔）是否恢复。');
  if (id === 'Q2' && !ST.grid.B.live)
    return no('合闸条件 · 进线侧无压', '2# 市电无压，合闸无效',
      '进线侧电压为 0，合闸后 Ⅱ 段母线仍然无压，属于<b>空合</b>。应先确认上级 10kV 馈线（板达峪 3# 主变 556 间隔）是否恢复。');

  /* ---- 柴发母联 Q5G（ML-A/B）----
     这条母联连的是「同一套柴发并机系统」的两段并机母线，不是两路独立电网。
     两侧都有压时合闸 = 把两段并机母线并成一段，目的是借用另一段的机组容量，
     现场经并机柜准同期装置检压差/频差/相角后正常操作，不属于「不同源并列」，
     因此不受中压五选二约束。真正受五选二约束的是柴发进线柜 1AH4 / 2AH4（Q3/Q4）。 */
  if (id === 'Q5G'){
    const a = ST.genbus.A.live, b = ST.genbus.B.live;
    if (!a && !b)
      return no('合闸条件 · 两侧并机母线均无压', '柴发母联无电源可并列',
        'A、B 两段柴发并机母线都没有电压，合闸没有意义。请先启动至少一段柴发并机建压。');
    return { ok:true };
  }

  return { ok:true };
}

function checkLock(id, act){
  const d = DEV[id];
  const q1 = DEV.Q1.closed, q2 = DEV.Q2.closed, q3 = DEV.Q3.closed, q4 = DEV.Q4.closed, q5 = DEV.Q5.closed;

  const base = [
    { k:'操作设备', v: (d.cab || '') + ' · ' + (DG[id] || d.name) },
    { k:'当前状态', v: (d.closed ? '合位' : '分位') + ' · 手车' + (d.truck === 'work' ? '工作位' : '试验位') + (d.earth ? ' · 接地刀合位' : ' · 接地刀分位') },
    { k:'操作命令', v: OPNAME[act] }
  ];
  const fail = (rule, title, why, extra) => ({
    ok:false, kind:'bad', title,
    rows: base.concat([{ k:'闭锁规则', v: rule }]).concat(extra || []),
    why
  });

  /* ---------- 系统级 ---------- */
  if (ST.busy && d.kind !== 'genout')
    return fail('PLC 自动逻辑执行中 · 手动闭锁', '自动逻辑执行中，操作被闭锁',
      '备自投正在按定值逐级动作，此时手动操作会打断时序，可能造成<b>非同期合闸</b>或<b>负荷二次失电</b>。请等待流程结束，或点「系统复位」。');

  if (ST.stat === 'auto' && d.kind !== 'genout' && act !== 'open') return fail('系统状态 · 自投自复', 'PLC 接管中，手动合闸被闭锁',
    '系统状态为「自投自复」时，中压开关由 PLC 远方控制，就地合闸回路被闭锁。这是防止<b>两头操作撞车</b>的基本要求。<br>需要手动练习时，先把系统状态切到「退出」。<br><b>分闸不闭锁</b>——任何情况下都应能紧急断开。');

  /* ---------- 柴发出口断路器 ---------- */
  if (d.kind === 'genout'){
    const g = GEN[d.gen];
    if (act === 'open') return d.closed ? { ok:true } : { ok:false, quiet:true };
    if (g.state === 'stop')
      return fail('同期条件 · 机组未运行', '油机未运行，禁止合出口断路器',
        '机组处于停机状态，机端无压。无压合闸等于把一段<b>无源网络</b>接到带电母线上，合闸瞬间会产生冲击电流。');
    if (g.kv < 9.5)
      return fail('同期条件 · 电压未建立', '机端电压未达额定，禁止并机',
        '当前机端电压 <b>' + f2(g.kv) + ' kV</b>，低于额定 10.5kV 的 90%。电压未建立时合闸，并机母线电压会被拉低，可能造成在运机组<b>逆功率跳机</b>。');
    return { ok:true };
  }

  /* ---------- 合闸：拓扑互斥统一走 hardLock ---------- */
  if (act === 'close'){
    if (d.closed) return { ok:false, quiet:true };
    /* 优先柴发带载：母联不参与自动转供。但这条是 PLC 逻辑边界，不是电气联锁——
       系统状态打到「退出」即就地手动，PLC 不接管，本条必须让路，只保留 hardLock 的电气五选二。 */
    if (id === 'Q5' && ST.mode === 'M1' && ST.stat !== 'off')
      return fail('联锁 ③：优先柴发带载时中压母联始终不合闸', '当前模式下母联禁止投入',
        '「优先柴发带载」的定义是：任一段失电只允许转本段柴发带，不允许由另一段市电转供。母联合闸会破坏这个逻辑边界。<br>注意这是 <b>PLC 逻辑</b>，不是电气联锁。要手动合母联：把系统状态切到<b>「退出」</b>（就地手动，PLC 不再接管），此时只受电气五选二约束——只要合上母联不会让<b>两个不同源</b>的点相见，就能合。<br>如果仍要 PLC 参与，则切<b>「优先母联带载」</b>，或等柴发投切失败后用「一键投母联」兜底。');
    const h = hardLock(id);
    if (!h.ok) return fail(h.rule, h.title, h.why, h.extra);
    return { ok:true };
  }

  /* ---------- 分闸：不受其它开关状态影响 ---------- */
  if (act === 'open'){
    if (!d.closed) return { ok:false, quiet:true };
    return { ok:true };
  }

  /* ---------- 手车 ---------- */
  if (act === 'truckIn' || act === 'truckOut'){
    if (d.closed)
      return fail('五防 ②：防止带负荷分合隔离开关', '断路器在合位，手车无法摇动',
        '手车（隔离）没有灭弧能力。带负荷摇出会在动静触头分离瞬间产生<b>电弧</b>，直接烧损触头甚至引发<b>弧光短路</b>。<br>必须先把断路器分闸，确认分位指示后再摇手车。');
    if (d.earth)
      return fail('五防 ④：防止带接地线（接地开关）合断路器', '接地刀在合位，手车无法摇入',
        '接地刀合位时摇入手车，等于把接地短路点直接推到母线上，合闸即<b>三相短路</b>。必须先分接地刀。');
    return { ok:true };
  }

  /* ---------- 接地刀 ---------- */
  if (act === 'earthOn'){
    if (d.closed)
      return fail('五防 ②：防止带负荷分合隔离开关', '断路器在合位，禁止合接地刀',
        '断路器合闸状态下合接地刀，等于在带电回路上制造<b>三相接地短路</b>。这是五防里后果最严重的一条，会直接引爆上级保护跳闸。');
    const live = d.kind === 'feed'
      ? (d.bus === 'A' ? ST.bus.A.live : ST.bus.B.live) && d.closed
      : (d.bus === 'A' ? ST.bus.A.live : d.bus === 'B' ? ST.bus.B.live : false);
    if (live)
      return fail('五防 ③：防止带电挂（合）接地线（接地开关）', '回路带电，禁止合接地刀',
        '该间隔所接母线仍带电（<b>10.50kV</b>）。带电合接地刀就是<b>人工接地短路</b>，弧光温度可达数千度，会烧穿柜体、伤人。');
    return { ok:true };
  }
  if (act === 'earthOff') return { ok:true };
  return { ok:true };
}

/* ==================== 10. 日志 / 弹窗 ==================== */
function log(msg, cls){
  const box = $('#log');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'lg ' + (cls || '');
  const t = SEQ.active ? '+' + lc().toFixed(1) + 's' : '·';
  div.innerHTML = '<span class="t">' + t + '</span><span class="m">' + msg + '</span>';
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  while (box.children.length > 400) box.removeChild(box.firstChild);
}
const PH = { act:'等待故障注入', cls:'#ffc65c' };
function phase(t, s, cls){
  setTxt('#phaseT', t);
  setTxt('#phaseS', s);
  const e = $('#phaseT');
  if (e) e.className = 'phase-t ' + (cls || '');
  PH.act = t;
  PH.cls = cls === 'ok' ? '#6ee6a8' : cls === 'warn' ? '#ffc65c' : cls === 'bad' ? '#ff7b7b' : '#7fe0ff';
  const a = $('#modeAct');
  if (a){ a.textContent = t; a.setAttribute('fill', PH.cls); }
}
function phaseBar(p){ const e = $('#phaseBar'); if (e) e.style.width = clamp(p, 0, 1) * 100 + '%'; }

function popup(o){
  const ico = $('#dlgIco');
  ico.className = 'ico ' + (o.kind === 'info' ? 'info' : 'bad');
  ico.textContent = o.kind === 'info' ? 'i' : '!';
  setTxt('#dlgTitle', o.title);
  $('#dlgBd').innerHTML =
    (o.rows || []).map(r => '<div class="drow"><span class="k">' + r.k + '</span><span class="v">' + r.v + '</span></div>').join('')
    + (o.why ? '<div class="dwhy ' + (o.kind === 'info' ? 'info' : '') + '">' + o.why + '</div>' : '');
  $('#dlgFt').innerHTML = (o.btns || [{ t:'知道了', cls:'pri' }])
    .map((b, i) => '<button class="btn ' + (b.cls || '') + '" data-db="' + i + '">' + b.t + '</button>').join('');
  $('#mask').classList.add('on');
  $('#dlgFt').onclick = ev => {
    const b = ev.target.closest('[data-db]');
    if (!b) return;
    const def = (o.btns || [{}])[+b.dataset.db] || {};
    closeDlg();
    if (def.fn) def.fn();
  };
}
function closeDlg(){ $('#mask').classList.remove('on'); }

function pulse(id){
  const g = $('#slg .dev[data-id="' + id + '"]');
  if (!g) return;
  g.classList.remove('pulse');
  void g.offsetWidth;
  g.classList.add('pulse');
  setTimeout(() => g.classList.remove('pulse'), 2000);
}
function denyFx(id){
  const g = $('#slg .dev[data-id="' + id + '"]');
  if (!g) return;
  g.classList.add('deny');
  setTimeout(() => g.classList.remove('deny'), 420);
}

/* ==================== 11. 操作执行 ==================== */
function operate(id, act, silent){
  const d = DEV[id];
  if (!d) return false;
  const r = (CUR === 'mv') ? checkLock(id, act) : { ok:true };
  if (!r.ok){
    if (r.quiet) return false;
    denyFx(id);
    popup(r);
    const rule = (r.rows || []).filter(x => x.k === '闭锁规则')[0];
    log('✕ ' + OPNAME[act] + ' ' + (d.cab || id) + ' 被闭锁 → ' + (rule ? rule.v : r.title), 'err');
    return false;
  }
  if (act === 'close')   d.closed = true;
  if (act === 'open')    d.closed = false;
  if (act === 'truckIn') d.truck  = 'work';
  if (act === 'truckOut')d.truck  = 'test';
  if (act === 'earthOn') d.earth  = true;
  if (act === 'earthOff')d.earth  = false;

  paint();
  if (!silent){
    if (id === 'Q5G' && act === 'close'){
      const nA = ST.genbus.A.count || 0, nB = ST.genbus.B.count || 0;
      log('▶ <b>Q5G 柴发母联合闸</b>：两段并机母线并联，可用机组 <b>' + (nA + nB)
        + ' 台</b>，A/B 段可按需互借容量 ✓', 'ok');
      log('柴发母联不参与中压五选二——它连的是同一套并机系统，不是两路独立电源', 'dim');
    } else if (id === 'Q5G' && act === 'open'){
      log('▶ <b>Q5G 柴发母联分闸</b>：两段并机母线解列，各自只能用自己的机组', 'warn');
    }
    if (act === 'close' || act === 'open'){
      const named = (DG[id] || d.name || '') + ' ' + (d.cab || '');
      log('▶ 手动' + OPNAME[act] + '　<b>' + id + '</b> ' + named + ' → ' + (d.closed ? '合位' : '分位') + '返回 ✓',
        act === 'close' ? 'ok' : 'dim');
    } else {
      log('▶ ' + OPNAME[act] + '　' + id + ' → 完成 ✓', 'dim');
    }
  }
  return true;
}

/* ==================== 12. 柴发机组控制 ==================== */
function startGen(id){
  const g = GEN[id];
  if (!g || g.state !== 'stop') return;
  g.state = 'crank'; g.t = 0;
  ensureGenTimer();
  log('▶ <b>' + id + '</b> 启动命令 → 盘车（0 → 300rpm）', 'step');
  paint();
}
function stopGen(id){
  const g = GEN[id];
  if (!g || g.state === 'stop') return;
  const d = DEV[id + 'C'];
  if (d && d.closed){
    d.closed = false;
    log('▶ <b>' + id + '</b> 解列：出口断路器 ' + id + 'C 分闸，机组退出并机', 'warn');
  }
  g.state = 'stop'; g.t = 0;
  ensureGenTimer();
  log('▶ <b>' + id + '</b> 停机命令 → 转速 1500 → 0rpm', 'warn');
  paint();
}
function startAllGens(seg){
  const list = GENS.filter(g => !seg || g.seg === seg);
  list.forEach((g, i) => setTimeout(() => startGen(g.id), i * 260 / ST.speed));
}
function stopAllGens(){
  GENS.forEach(g => { if (GEN[g.id].state !== 'stop') stopGen(g.id); });
}

let genTimer = null;
function genTick(){
  const dt = 0.09 * ST.speed;
  let active = false;
  GENS.forEach(gt => {
    const s = GEN[gt.id];
    if (s.state === 'stop'){
      if (s.rpm > 1 || s.kv > 0.02){
        s.rpm = Math.max(0, s.rpm - dt * 1400);
        s.kv = Math.max(0, s.kv - dt * 14);
        active = true;
      }
      return;
    }
    active = true;
    s.t += dt;
    if (s.state === 'crank'){
      s.rpm = Math.min(320, s.rpm + dt * 520);
      if (s.rpm >= 318 && s.t > 1.0){
        s.state = 'run'; s.t = 0;
        log('  ' + gt.id + ' 点火成功 → 升速（300 → 1500rpm）', 'dim');
      }
    } else if (s.state === 'run'){
      s.rpm = Math.min(1500, s.rpm + dt * 1250);
      s.kv  = Math.min(10.5, s.kv + dt * 8.2);
      if (s.rpm >= 1497 && s.kv >= 10.4){
        s.state = 'sync'; s.t = 0;
        log('  ' + gt.id + ' 建压完成 ' + f2(s.kv) + 'kV / 1500rpm → 同期检测', 'dim');
      }
    } else if (s.state === 'sync'){
      s.sync = Math.min(1, s.sync + dt * 0.75);
      if (s.sync >= 1){
        const d = DEV[gt.id + 'C'];
        if (d) d.closed = true;
        s.state = 'on'; s.t = 0;
        log('  ' + gt.id + ' 同期满足（ΔU<5% Δf<0.2Hz Δφ<10°）→ 出口断路器合闸，并入 ' + gt.seg + ' 段并机母线 ✓', 'ok');
      }
    } else if (s.state === 'on'){
      s.rpm += (1500 - s.rpm) * 0.2;
      s.kv  += (10.5 - s.kv) * 0.2;
    }
  });
  updateGenBus();
  const allOn = GENS.every(g => GEN[g.id].state === 'on');
  if (allOn && !ST.allGenOn){
    ST.allGenOn = true;
    phase('柴发全部并机 · 热备', '6 台并机完成，两段并机母线各 10.50kV，等待 Q3 / Q4 送电', 'ok');
    log('全部 6 台机组并机完成 → A / B 段并机母线均建立 <b>10.50kV</b>，可随时合 Q3 / Q4 送电', 'ok');
  }
  if (!allOn) ST.allGenOn = false;
  paint();
  if (!active && genTimer){ clearInterval(genTimer); genTimer = null; }
}
function ensureGenTimer(){
  if (!genTimer) genTimer = setInterval(genTick, 90);
}

/* ==================== 13. 视图与分派 ==================== */
let VB = { x:0, y:0, w:1440, h:700 };
let VB0 = { x:0, y:0, w:1440, h:700 };
let moved = false, clickTimer = null, drag = null;
function applyVB(){ svgEl.setAttribute('viewBox', VB.x + ' ' + VB.y + ' ' + VB.w + ' ' + VB.h); }
function setVB(w, h){ VB0 = { x:0, y:0, w:w, h:h }; VB = Object.assign({}, VB0); applyVB(); }

function paint(){
  const s = SYS[CUR];
  if (s && s.paint) s.paint();
}

/* ==================== 14. 中压 · 自动时序 ==================== */
function segMeta(seg){
  return {
    seg,
    name: seg === 'A' ? 'Ⅰ' : 'Ⅱ',
    grid: seg === 'A' ? '1#' : '2#',
    Qin:  seg === 'A' ? 'Q1' : 'Q2',
    Qgen: seg === 'A' ? 'Q3' : 'Q4',
    cab:  seg === 'A' ? '1AH4' : '2AH4',
    feed: seg === 'A' ? FEED_A : FEED_B,
    P: '[' + seg + '段] '
  };
}
async function waitUntil(fn, maxSec){
  const t0 = performance.now();
  while (!fn()){
    if ((performance.now() - t0) / 1000 > maxSec) return false;
    await sleep(110);
  }
  return true;
}
function otherHasSource(seg){
  const o = seg === 'A' ? 'B' : 'A';
  if (ST.grid[o].live) return true;
  return GENS.some(g => g.seg === o && GEN[g.id].state === 'on');
}

async function genToBus(seg){
  const m = segMeta(seg);
  const list = GENS.filter(g => g.seg === seg);
  log(m.P + '柴发启动信号已发出（' + seg + ' 段 9 台，本图 3 台代表）', 'step');
  phase('柴发启机 · ' + seg + ' 段', '盘车 → 点火 → 建压 10.5kV → 同期并机', 'warn');
  list.forEach((g, i) => setTimeout(() => startGen(g.id), i * 200 / ST.speed));
  const ok = await waitUntil(() => list.every(g => GEN[g.id].state === 'on'), 26);
  if (!ok){
    log(m.P + '⚠ 柴发并机超时（>26s），转入「一键投母联」可用状态', 'err');
    ST.genFail[seg] = true;
    return false;
  }
  log(m.P + seg + ' 段并机母线建压 <b>' + f2(ST.genbus[seg].kv) + ' kV</b>，' + list.length + ' 台并机成功 ✓', 'ok');
  phase('并机完成 · ' + seg + ' 段', '并机母线 10.50kV，允许合油机进线', 'ok');
  await wait(3);
  /* 自动送电同样过联锁：母线若已被别的电源（含经母联转供）顶住，这里必须闭锁 */
  const h = hardLock(m.Qgen);
  if (!h.ok){
    log(m.P + '⚠ 合闸被闭锁：' + h.title, 'err');
    log(m.P + '原因：' + String(h.why || '').replace(/<[^>]+>/g, ''), 'warn');
    log(m.P + '柴发并机建压正常，但 ' + m.Qgen + ' 不予合闸——<b>不与既有电源并列</b>。本段保持失电，等电源侧恢复后再按倒闸顺序操作。', 'dim');
    ST.genFail[seg] = true;
    return false;
  }
  DEV[m.Qgen].closed = true;
  paint();
  log(m.P + '延时 2S → 合油机进线 <b>' + m.Qgen + ' / ' + m.cab + '</b> ✓ 母线恢复 10.50kV', 'ok');
  ST.genFail[seg] = false;
  return true;
}

/* 馈线阶梯合闸：第一台与进线/母联同时，其余间隔 3S；只合分位的，不动有电侧 */
async function closeFeedStep(seg, leadId){
  const m = segMeta(seg);
  const todo = m.feed.filter(id => !DEV[id].closed);
  if (!todo.length){
    log(m.P + '本段馈线已全部在合位，无需动作', 'dim');
    return;
  }
  DEV[todo[0]].closed = true;
  paint();
  log(m.P + '馈线 <b>' + todo[0] + '</b> 与 ' + leadId + ' 同时合闸 ✓（阶梯规则：首台不延时）', 'ok');
  for (let i = 1; i < todo.length; i++){
    await wait(3);
    DEV[todo[i]].closed = true;
    paint();
    log(m.P + '间隔 3S → 馈线 ' + todo[i] + ' 合闸 ✓（' + i + '/' + (todo.length - 1) + '）', 'ok');
    phaseBar((i + 1) / todo.length);
  }
  log(m.P + m.name + ' 段负荷全部恢复 ✓', 'ok');
  phase(m.name + ' 段转供完成', leadId + ' 带 ' + m.name + ' 段全部负荷', 'ok');
}

/* 单段市电失电核心时序 */
async function lossCore(seg){
  const m = segMeta(seg);
  const P = m.P;

  ST.grid[seg].live = false;
  paint();
  log(P + m.grid + ' 市电失压：进线 PT 采集 <b>0.00kV</b>（< 7.0kV 阈值）', 'warn');
  phase('失电判定 · ' + m.name + ' 段', '三项判据采样中：无压 / 无流 / 断路器位置', 'warn');
  await wait(0.5);
  log(P + '采样② 进线电流 0.0A < 20A → 无流成立', 'dim');
  await wait(0.4);
  log(P + '采样③ ' + m.Qin + ' 在合位 → <b>三项判据齐备</b>，启动确认延时 3S', 'step');

  for (let i = 1; i <= 3; i++){
    await wait(1);
    log(P + '确认计时 ' + i + 'S / 3S', 'dim');
    phaseBar(i / 3);
  }

  log(P + '<b>3S 到，失电确认成立</b> → 同一动作跳开进线 + 全部馈线，不设阶梯', 'step');
  DEV[m.Qin].closed = false;
  m.feed.forEach(id => { DEV[id].closed = false; });
  paint();
  log(P + m.Qin + ' 分位返回 ✓　' + m.feed.length + ' 台馈线柜<b>同时</b>分闸 ✓　' + m.name + ' 段母线失压', 'ok');
  phase('失电已隔离 · ' + m.name + ' 段', '进线与馈线全部跳开，等待转供', 'warn');

  const liveOther = otherHasSource(seg);

  if (ST.mode === 'M2' && liveOther && !DEV.Q5.closed){
    log(P + '优先母联带载：' + (seg === 'A' ? 'Ⅱ' : 'Ⅰ') + ' 段仍有电源 → 延时 2S 合母联 Q5', 'step');
    phase('母联自投 · ' + m.name + ' 段', '延时 2S 后合 Q5，由另一段转供', 'warn');
    await wait(2);
    const hq = hardLock('Q5');
    if (!hq.ok){
      log(P + '⚠ 母联自投被闭锁：' + hq.title, 'err');
      log(P + '原因：' + String(hq.why || '').replace(/<[^>]+>/g, ''), 'warn');
      log(P + '→ 放弃母联转供，改投本段柴发', 'step');
    } else {
      DEV.Q5.closed = true; paint();
      log(P + 'Q5 母联合闸 ✓ → ' + m.name + ' 段母线恢复 10.50kV（由另一段经母联转供）', 'ok');
      await closeFeedStep(seg, 'Q5');
      return;
    }
  }

  if (ST.mode === 'M1'){
    log(P + '优先柴发带载：PLC 逻辑不投母联 → 转本段柴发（如需母联转供，把系统状态切「退出」后手动合）', 'step');
  } else if (!liveOther){
    log(P + '另一段同时失压，母联无可转供电源 → 转本段柴发', 'step');
  }

  log(P + '发 ' + m.name + ' 段柴发启动信号（依据：进线无压 + 无流 + 断路器分闸）', 'step');
  const ok = await genToBus(seg);
  if (!ok) return;
  await closeFeedStep(seg, m.Qgen);
}

async function runScene(name, fn){
  if (ST.busy){ log('⚠ 上一流程尚未结束，请等待或点「系统复位」', 'warn'); return; }
  ST.busy = true;
  SEQ.active = true; SEQ.start = performance.now();
  ST.seqName = name;
  $('#log').innerHTML = '';
  log('════ ' + name + ' ════', 'seg');
  paint();
  try { await fn(); }
  catch (e){ log('场景异常：' + e.message, 'err'); }
  ST.busy = false;
  phaseBar(1);
  setTimeout(() => { if (!ST.busy) phaseBar(0); }, 900);
}

async function seqLoss(seg){
  const m = segMeta(seg);
  await runScene(m.grid + ' 市电失电 · ' + (ST.mode === 'M1' ? '优先柴发带载' : '优先母联带载'), () => lossCore(seg));
}

async function seqLossBoth(){
  await runScene('双路市电同时失电 · A / B 段并行动作', async () => {
    ST.grid.A.live = false; ST.grid.B.live = false; paint();
    log('[A段] 1# 市电 0.00kV　[B段] 2# 市电 0.00kV → <b>双路同时失压</b>', 'warn');
    log('注意：<b>母联自投此时不动作</b>——备自投的前提是「另一段还有电源可转供」，两路都没电，转了也没用', 'dim');
    log('所以两段是各自独立走柴发流程，不是先转母联再启机', 'dim');
    log('两段 PLC 独立并行执行，互不等待：各自 3S 判定 → 各自跳闸 → 各自启机', 'step');
    await Promise.all([lossCore('A'), lossCore('B')]);
    log('════ 双路失电结束：两段柴发各自带载 ════', 'seg');
  });
}

/* 单段自复：三种情况独立判断，供并行调用 */
async function restoreSeg(seg){
  const m = segMeta(seg);
  const P = m.P;

  /* 情况 A：本段由柴发带载 */
  if (DEV[m.Qgen].closed){
    const feedsOn = m.feed.filter(id => DEV[id].closed);
    log(P + '本段由柴发带载（' + m.Qgen + ' 合位）→ 先分油机进线，再分本段馈线', 'warn');
    await wait(1);
    DEV[m.Qgen].closed = false;
    feedsOn.forEach(id => { DEV[id].closed = false; });
    paint();
    log(P + '<b>' + m.Qgen + '</b> 分闸 ✓　本段 ' + feedsOn.length + ' 路馈线分闸 ✓（市电与柴发不同源，必须先断开）', 'ok');
    if (DEV.Q5.closed){
      await wait(0.6);
      DEV.Q5.closed = false; paint();
      log(P + 'Q5 母联分闸 ✓　解除跨段转供', 'warn');
    }
    await wait(1.2);
    DEV[m.Qin].closed = true; paint();
    log(P + '合市电进线 <b>' + m.Qin + '</b> ✓　' + m.name + ' 段母线恢复 10.50kV', 'ok');
    await closeFeedStep(seg, m.Qin);
    GENS.filter(g => g.seg === seg).forEach(g => { if (GEN[g.id].state !== 'stop') stopGen(g.id); });
    log(P + '柴发解列停机（市电已接管）', 'dim');
    return;
  }

  /* 情况 B：本段由另一段经母联转供 */
  if (DEV.Q5.closed && !DEV[m.Qin].closed){
    log(P + '本段由另一段经母联转供 → 分 Q5，<b>有电侧馈线保持合位不动</b>', 'warn');
    await wait(1);
    DEV.Q5.closed = false; paint();
    log(P + '<b>Q5 分闸</b> ✓　本段母线短时失压；<b>对侧馈线一列都没动</b>', 'ok');
    log(P + '自复定值：分母联后延时 <b>2S</b> 再合本段进线（演示压缩）', 'dim');
    await wait(1.2);
    DEV[m.Qin].closed = true; paint();
    log(P + '合 <b>' + m.Qin + '</b> ✓　母线恢复 10.50kV（由本段市电供电）', 'ok');
    await closeFeedStep(seg, m.Qin);
    return;
  }

  /* 情况 C：已在正常方式 */
  log(P + '本段已是 2N 方式（' + m.Qin + ' 合位），无需动作', 'dim');
}

async function seqRestore(){
  await runScene('市电恢复 · 两段并行自复', async () => {
    ST.grid.A.live = true; ST.grid.B.live = true; paint();
    log('1# / 2# 市电电压恢复 <b>10.50kV</b>，进入稳定确认', 'step');
    log('现场定值：市电稳定 900s 才允许自复（演示压缩为 3s）', 'dim');
    phase('市电稳定确认', '900s 定值，演示压缩为 3s', 'warn');
    for (let i = 1; i <= 3; i++){ await wait(1); log('稳定确认 ' + i + 'S / 3S（等效 900S）', 'dim'); phaseBar(i / 3); }
    log('确认通过 → <b>Ⅰ 段与 Ⅱ 段并行自复</b>：各段合本段进线、带本段负荷，互不等待', 'step');
    phase('并行自复中', 'Ⅰ段 / Ⅱ段 各自动作，谁先完成先带载', 'warn');
    await Promise.all([restoreSeg('A'), restoreSeg('B')]);
    phase('2N 正常方式', '双路市电分段运行，母联分位', 'ok');
    log('════ 自复完成：两段并行恢复 2N 正常方式 ════', 'seg');
  });
}

async function seqGenToGrid(){
  await runScene('切油机投市电 · 两段并行返回 2N', async () => {
    ST.grid.A.live = true; ST.grid.B.live = true; paint();
    log('市电进线侧电压 10.50kV 就绪（Q1 / Q2 上端有压）', 'step');
    log('两段并行执行：先分本段油机进线与馈线，再合本段市电进线', 'step');
    await Promise.all([restoreSeg('A'), restoreSeg('B')]);
    phase('2N 正常方式', '双路市电分段运行，母联分位', 'ok');
    log('════ 切油机投市电完成：恢复 2N 正常方式 ════', 'seg');
  });
}

/* 切市电投油机 = 双路市电同时失压：两段各自独立走柴发流程，不经过「单段失电」中间态 */
async function seqGridToGen(){
  await runScene('市电全失 → 柴发接管 · 双路同时失压', async () => {
    ST.grid.A.live = false; ST.grid.B.live = false; paint();
    log('[A段] 1# 市电 0.00kV　[B段] 2# 市电 0.00kV → <b>双路同时失压</b>（不是单段失电，母联不动作）', 'warn');
    log('两段 PLC 独立并行：各自 3S 判定 → 各自跳本段进线 → 各自启柴发 → 各自合油机进线带馈线', 'dim');
    await Promise.all([lossCore('A'), lossCore('B')]);
    log('════ 全站转柴发完成：Q3 / Q4 分段带载，Ⅰ / Ⅱ 段母线均 10.50kV ════', 'seg');
  });
}

async function seqManualTie(){
  await runScene('一键投母联 · 油机投入失败后的兜底', async () => {
    if (ST.mode !== 'M1'){
      log('该按钮为「优先柴发带载」专用：当前是优先母联带载，母联已具备自投能力', 'warn');
      log('提示：优先母联带载时失电后 PLC 会自动投母联，不需要手动点', 'dim');
    }
    if (DEV.Q5.closed){ log('母联 Q5 已在合位，无需再投', 'dim'); return; }
    const lost = !DEV.Q1.closed ? 'A' : (!DEV.Q2.closed ? 'B' : null);
    if (!lost){ log('没有失压段，母联无需投入', 'warn'); return; }
    const m = segMeta(lost);
    if (!otherHasSource(lost)){ log('另一段也无电源，母联投入无意义', 'err'); return; }
    log('判据：' + m.Qgen + ' 合闸失败 / 60S 内上端未得电 → 「一键投母联」允许操作', 'step');
    log('延时 2S → 合母联 Q5', 'step');
    await wait(3);
    const hq = hardLock('Q5');
    if (!hq.ok){
      log('⚠ 母联合闸被闭锁：' + hq.title, 'err');
      log('原因：' + String(hq.why || '').replace(/<[^>]+>/g, ''), 'warn');
      log('该状态下不能用母联兜底，必须先解列既有电源', 'dim');
      return;
    }
    DEV.Q5.closed = true; paint();
    log('Q5 合闸 ✓　' + m.name + ' 段由另一段市电转供', 'ok');
    await closeFeedStep(lost, 'Q5');
  });
}

function seqReset(){
  ST.busy = false;
  GENS.forEach(g => {
    const s = GEN[g.id];
    s.state = 'stop'; s.rpm = 0; s.kv = 0; s.sync = 0; s.t = 0;
    const d = DEV[g.id + 'C']; if (d) d.closed = false;
  });
  if (genTimer){ clearInterval(genTimer); genTimer = null; }
  ST.grid.A.live = true; ST.grid.B.live = true;
  DEV.Q1.closed = true; DEV.Q2.closed = true;
  DEV.Q3.closed = false; DEV.Q4.closed = false;
  DEV.Q5.closed = false; DEV.Q5G.closed = false;
  FEEDERS.forEach(f => { DEV[f.id].closed = true; DEV[f.id].earth = false; DEV[f.id].truck = 'work'; });
  ST.genFail = {};
  SEQ.active = false;
  paint();
  $('#log').innerHTML = '';
  log('════ 系统复位 ════', 'seg');
  log('全部开关回到初始位置：Q1 / Q2 合，Q3 / Q4 / Q5 / Q5G 分，12 路馈线合闸', 'dim');
  log('双路市电恢复 10.50kV，柴发全部停机解列', 'ok');
  phase('待机 · 双路市电正常', '2N 分段运行，Q1 / Q2 合位，母联 Q5 分位');
  phaseBar(0);
}

/* ==================== 15. 中压 console ==================== */
const SCENES = [
  { t:'A 段市电失电',   s:'LOSS OF GRID Ⅰ', cls:'danger', fn:() => seqLoss('A') },
  { t:'B 段市电失电',   s:'LOSS OF GRID Ⅱ', cls:'danger', fn:() => seqLoss('B') },
  { t:'双路市电失电',   s:'TOTAL LOSS · 并行', cls:'danger', fn: seqLossBoth },
  { t:'市电恢复 · 自复', s:'AUTO RESTORE · 并行', cls:'go', fn: seqRestore },
  { t:'切市电投油机',   s:'GRID → GEN', cls:'', fn: seqGridToGen },
  { t:'切油机投市电',   s:'GEN → GRID', cls:'go', fn: seqGenToGrid },
  { t:'一键投母联',     s:'TIE MANUAL · M1', cls:'', fn: seqManualTie },
  { t:'系统复位',       s:'RESET / NORMAL', cls:'', fn: seqReset }
];

function mvConsole(){
  /* 旋钮与文字单独一行，状态选择条独占一行整宽。
     原来旋钮和选择条并排：「优先柴发带载」的小字标签更宽，把「退出」按钮挤出容器、被裁掉了。 */
  return '<div class="cblock" style="flex:0 0 274px">'
    + '<div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>运行模式</h3><span class="tag">MODE</span></div>'
    + '<div class="cbody" style="gap:5px;padding:5px 7px;justify-content:center">'
    + '<div class="knob-wrap" style="justify-content:flex-start;gap:9px">'
    +   '<div class="knob m2" id="knob"></div>'
    +   '<div class="knob-lb" id="knobLb" style="text-align:left;max-width:150px;min-width:0">优先母联带载<small>母联可自投</small></div>'
    + '</div>'
    + '<div class="seg" id="statSeg">'
    + '<button data-st="auto" class="on">自投自复</button>'
    + '<button data-st="man">自投手复</button>'
    + '<button data-st="off">退出</button></div>'
    + '<div style="font:400 9px/1.4 var(--mono);color:#52667a" id="statHint">PLC 接管中，手动合闸被闭锁</div>'
    + '</div></div></div>'
    + '<div class="cblock" style="flex:1 1 auto"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>一键模拟 · 典型故障与切换</h3><span class="tag">SCENARIO</span></div>'
    + '<div class="cbody"><div class="scenes" id="scenes"></div></div></div></div>'
    + '<div class="cblock" style="flex:0 0 250px"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>柴发机组 · G3 并机室</h3><span class="tag">GEN</span></div>'
    + '<div class="cbody"><div class="gen-tools">'
    + '<button class="gbtn" id="genAllStart">一键启机 · 全部 6 台并机</button>'
    + '<button class="gbtn stop" id="genAllStop">一键停机 · 解列全部分闸</button>'
    + '</div><div class="gstat" id="gstat"></div></div></div></div>';
}

function mvBind(){
  $('#scenes').innerHTML = SCENES.map((s, i) =>
    '<button class="sc ' + s.cls + '" data-i="' + i + '"><b>' + s.t + '</b><i>' + s.s + '</i></button>').join('');
  $('#gstat').innerHTML = GENS.map(g =>
    '<div class="gled" data-gs="' + g.id + '"><b>停</b>' + g.id + '</div>').join('');

  $('#scenes').addEventListener('click', e => {
    const b = e.target.closest('.sc');
    if (!b) return;
    const s = SCENES[+b.dataset.i];
    if (!s) return;
    if (ST.busy && s.fn !== seqReset){ log('⚠ 流程执行中，请等待或点「系统复位」', 'warn'); return; }
    s.fn();
  });

  const knob = $('#knob');
  if (knob) knob.addEventListener('click', () => {
    if (ST.busy){ log('⚠ 流程执行中不能切换模式', 'warn'); return; }
    ST.mode = ST.mode === 'M1' ? 'M2' : 'M1';
    knob.className = 'knob ' + (ST.mode === 'M1' ? 'm1' : 'm2');
    $('#knobLb').innerHTML = ST.mode === 'M1'
      ? '优先柴发带载<small>禁合母联</small>'
      : '优先母联带载<small>母联可自投</small>';
    paint();
    log('▶ 模式旋钮切换 → <b>' + (ST.mode === 'M1' ? '优先柴发带载（PLC 投入时母联自动逻辑不投）' : '优先母联带载（失电后自投母联，Q1/Q2/Q5 三合二）') + '</b>', 'step');
  });

  const seg = $('#statSeg');
  if (seg) seg.addEventListener('click', e => {
    const b = e.target.closest('button[data-st]');
    if (!b) return;
    ST.stat = b.dataset.st;
    $$('#statSeg button').forEach(x => x.classList.toggle('on', x === b));
    const hint = ST.stat === 'auto' ? 'PLC 接管中，手动合闸被闭锁'
      : ST.stat === 'man' ? '自动投入后需手动复归'
      : '就地控制，可手动操作';
    setTxt('#statHint', hint);
    paint();
    log('▶ 系统状态 → <b>' + b.textContent + '</b>（' + hint + '）', 'step');
  });

  $('#genAllStart').addEventListener('click', () => {
    log('▶ 一键启机命令：G3 并机室全部 6 台代表机组启动', 'step');
    log('启机顺序：盘车 → 点火升速 → 建压 10.5kV → 同期检测 → 合出口断路器并入并机母线', 'dim');
    phase('柴发启机 · 全部机组', '6 台并行启动，等待并机母线建压', 'warn');
    startAllGens();
    ensureGenTimer();
  });
  $('#genAllStop').addEventListener('click', () => { stopAllGens(); ensureGenTimer(); });
}

/* ==================== 16. 设备详情 / 系统切换 ==================== */
function openDevPanel(id){
  const d = DEV[id];
  if (!d) return;
  const isGenOut = d.kind === 'genout';
  const g = isGenOut ? GEN[d.gen] : null;
  const rows = [
    { k:'设备编号', v: d.cab + '　（' + (DG[id] || d.name) + '）' },
    { k:'断路器', v: d.closed ? '<b>合位</b>' : '分位' },
    { k:'手车位置', v: d.truck === 'work' ? '工作位' : '试验位' },
    { k:'接地刀', v: d.earth ? '<b>合位</b>' : '分位' },
    { k:'控制方式', v: ST.stat === 'auto' ? '远方（PLC 自动）' : '就地（手动）' }
  ];
  if (isGenOut){
    rows.push({ k:'机组状态', v: g.state === 'on' ? '并机运行' : g.state === 'stop' ? '停机' : '启动中' });
    rows.push({ k:'转速 / 电压', v: Math.round(g.rpm) + ' rpm　/　' + f2(g.kv) + ' kV' });
  } else {
    const busLive = d.bus === 'A' ? ST.bus.A.live : d.bus === 'B' ? ST.bus.B.live : false;
    rows.push({ k:'所接母线', v: busLive ? '10.50kV 带电' : '0.00kV 无压' });
  }
  popup({
    kind:'info', title:'间隔详情 · ' + d.cab, rows,
    why:'手车（隔离）无灭弧能力，必须在断路器分位才能摇动；接地刀与手车之间有机械联锁。操作前先确认断路器分位指示。',
    btns: [
      { t:'合闸', fn:() => operate(id, 'close') },
      { t:'分闸', fn:() => operate(id, 'open') },
      { t:'摇入工作位', fn:() => operate(id, 'truckIn') },
      { t:'摇出试验位', fn:() => operate(id, 'truckOut') },
      { t:'合接地刀', fn:() => operate(id, 'earthOn') },
      { t:'分接地刀', fn:() => operate(id, 'earthOff') }
    ]
  });
}

function toggleGen(id){
  const g = GEN[id];
  if (!g) return;
  if (g.state === 'stop'){ startGen(id); ensureGenTimer(); }
  else stopGen(id);
}

function buildMenu(){
  const order = ['ov', 'mv', 'ups', 'lv', 'ch', 'vrf', 'ah'];
  $('#sysMenu').innerHTML = '<div class="sm-hd">子系统切换 · SUBSYSTEM<em>点图标展开</em></div>'
    + order.filter(k => SYS[k]).map(k => {
      const s = SYS[k];
      return '<div class="smi' + (k === CUR ? ' cur' : '') + '" data-k="' + k + '">'
        + '<div class="ic">' + s.ic + '<span>' + (s.icSub || '') + '</span></div>'
        + '<div class="tx"><b>' + s.name + '</b><span>' + s.desc + '</span></div>'
        + '<div class="sp">可运行</div></div>';
    }).join('');
}
function openSysMenu(){ $('#brand').classList.add('open'); $('#sysMenu').classList.add('on'); }
function closeSysMenu(){ $('#brand').classList.remove('open'); $('#sysMenu').classList.remove('on'); }

function switchSys(k){
  closeSysMenu();
  if (typeof FPST !== 'undefined' && FPST._rt){ clearInterval(FPST._rt); FPST._rt = null; }
  document.body.classList.remove('boom');
  document.body.classList.toggle('compact-hud', k === 'ups');
  if (!SYS[k]) return;
  CUR = k;
  const s = SYS[k];
  if (s.onEnter) s.onEnter();
  $('#sysIc').innerHTML = s.ic + '<span>' + (s.icSub || '') + '</span>';
  $('#sysName').textContent = s.name;
  $('#sysDesc').textContent = s.desc;
  $('#hudT').textContent = s.hudT || s.name;
  $('#hudS').textContent = s.hudS || '';
  $('#stageTip').innerHTML = s.tip || '';
  $('#cells').innerHTML = (s.cells || []).map(c =>
    '<div class="tc"><i>' + c.lb + '</i><b id="' + c.id + '">' + (c.v || '—') + '</b><em>' + (c.un || '') + '</em></div>').join('');
  const cs = s.consts || [];
  const cw = $('#consts');
  cw.style.gridTemplateColumns = 'repeat(' + Math.max(3, cs.length) + ',1fr)';
  cw.innerHTML = cs.map(c => '<div><b>' + c.v + '</b><span>' + c.t + '</span></div>').join('');
  $('#console').innerHTML = s.console();
  if (s.bindConsole) s.bindConsole();
  $$('#sysMenu .smi').forEach(e => e.classList.toggle('cur', e.dataset.k === k));
  setVB(s.vb.w, s.vb.h);
  s.build();
  /* 先写系统默认文案，再交给 paint 按实际状态覆盖。
     顺序反了的话，切页时刚算出来的「电池放电」「全站失压」会被初始文案顶掉。 */
  phase(s.phase0[0], s.phase0[1]);
  s.paint();
  $('#log').innerHTML = '';
  /* 水冷条件清单是公共右栏里的一小块，切走必须收掉，否则会跟着显示到中压 / 低压页面 */
  const _cb = document.getElementById('chConds');
  if (_cb && k !== 'ch') _cb.innerHTML = '';
  phaseBar(0);
  log('▶ 已切换到「' + s.name + '」', 'seg');
  if (s.onLog) s.onLog.forEach(x => log(x, 'dim'));
}

/* ==================== 17. 中压注册 ==================== */
/* ==================== 全链路总览 · 完整电力单线图 ==================== */

/* UPS 旁路输入：取自另一段 0.4kV 的 UPS 输入柜。
   UPS-1/2（A 段）旁路取 2AA2 / 2AA3，UPS-3/4（B 段）旁路取 1AA2 / 1AA3。
   双路输入互相独立，一段失压时旁路仍有压，整流侧才可能来自电池。 */
const LV_UPS_BYP = [4, 5, 0, 1];
function lvUpsBypIn(i){
  const u = UPST.units[i];
  if (u && (u.id < 2 ? UPST.srcMode.A : UPST.srcMode.B) === 'manual') return u.id < 2 ? UPST.gridB : UPST.gridA;
  return lvFdOn(LVFDR[LV_UPS_BYP[i]]);
}

/* 0.4kV 侧开关操作：与 0.4kV 页同一套三选二联锁。
   总览页直接调用这个入口，保证两个页面的联锁判据、弹窗文案完全一致。 */
function lvOper(k){
  if (k === 'hv1'){ LVST.hvA = !LVST.hvA; log('10kV 1AH12 ' + (LVST.hvA ? '合闸' : '分闸'), 'step'); return true; }
  if (k === 'hv2'){ LVST.hvB = !LVST.hvB; log('10kV 2AH12 ' + (LVST.hvB ? '合闸' : '分闸'), 'step'); return true; }

  if (k === 'qf1'){
    if (!LVST.qf1 && LVST.tie && lvSecOk('B')){
      popup({ kind:'deny', title:'三选二联锁：进线合不上', rows:[{ k:'规则', v:'QF1 / QF2 / QF3 最多合两个' }, { k:'当前', v:'母联 QF3 合位' }], why:'先分母联 QF3，再合本侧进线。否则两路市电会通过母联并列，母联回路里产生环流。' });
      return true;
    }
    LVST.qf1 = !LVST.qf1; log('1# 进线 QF1 ' + (LVST.qf1 ? '合闸' : '分闸'), 'step');
    return true;
  }
  if (k === 'qf2'){
    if (!LVST.qf2 && LVST.tie && lvSecOk('A')){
      popup({ kind:'deny', title:'三选二联锁：进线合不上', rows:[{ k:'规则', v:'QF1 / QF2 / QF3 最多合两个' }, { k:'当前', v:'母联 QF3 合位' }], why:'先分母联 QF3，再合本侧进线。否则两路市电会通过母联并列，母联回路里产生环流。' });
      return true;
    }
    LVST.qf2 = !LVST.qf2; log('2# 进线 QF2 ' + (LVST.qf2 ? '合闸' : '分闸'), 'step');
    return true;
  }
  if (k === 'tie'){
    if (!LVST.tie){
      const r = lvCanCloseTie();
      if (!r.ok){
        popup({ kind:'deny', title:'三选二联锁：母联合不上', rows:[{ k:'规则', v:'QF1 / QF2 / QF3 最多合两个' }, { k:'拒绝原因', v:r.why }], why:'两路都有压时合母联，两路电源并列运行，母联回路里会产生环流。正常运行方式就是分段运行、母联分位，只有一段失压才允许 BZT 合母联。' });
        return true;
      }
    }
    LVST.tie = !LVST.tie; log('母联 QF3 ' + (LVST.tie ? '合闸' : '分闸'), 'step');
    return true;
  }
  if (k && k.indexOf('fd') === 0){
    const id = k.slice(2);
    LVST.fd[id] = !LVST.fd[id];
    log('馈线 ' + id + ' ' + (LVST.fd[id] ? '合闸' : '分闸'), 'step');
    return true;
  }
  return false;
}

function ovBuild(){
  beginBuild();
  const z = B.z, w = B.w, b = B.b, d = B.d, t = B.t;

  const XA = 420, XB = 780;                 /* 两路市电进线 */
  const BA1 = 240, BA2 = 586, BB1 = 614, BB2 = 980;   /* 10kV 母线 */
  const YMV = 206, YLV = 396, YOT = 692;
  const YGB = 74;                            /* 柴发并机母线 */
  const YUP_M = 496;                         /* UPS 主路输入汇流排 */
  const YUP_B = 510;                         /* UPS 旁路输入汇流排（跨段） */
  const YUPS = 528;                          /* UPS 卡片顶 */

  /* ---------- 分区 ---------- */
  z.push('<rect class="zone" x="40" y="20" width="1120" height="232" rx="4"/>');
  t.push('<text class="zone-t" x="54" y="14">① 高压侧 · 柴发并机（上）→ 市电进线 → 10kV 双母线</text>');
  z.push('<rect class="zone" x="40" y="250" width="1120" height="176" rx="4"/>');
  t.push('<text class="zone-t" x="54" y="244">② 中压馈线 12 面 → 干变 12 台 → 0.4kV 进线 → 低压母线</text>');
  z.push('<rect class="zone" x="40" y="432" width="1120" height="284" rx="4"/>');
  t.push('<text class="zone-t" x="54" y="426">③ 低压馈线柜 8 面 → UPS 主路 / 旁路双路输入 → 电池 → 输出母线</text>');
  z.push('<rect class="zone" x="40" y="722" width="1120" height="164" rx="4"/>');
  t.push('<text class="zone-t" x="54" y="716">④ IT 负载 · 列头柜 → A / B 双路 → 机柜</text>');

  /* ================= 柴发（市电进线上侧）· 可点击启停 ================= */
  [['A', 56, '柴发 A 段', ['G1', 'G2', 'G3']], ['B', 894, '柴发 B 段', ['G4', 'G5', 'G6']]].forEach(p => {
    const k = p[0], x0 = p[1], ids = p[3];
    z.push('<rect x="' + x0 + '" y="28" width="250" height="74" rx="3" fill="rgba(13,30,42,.85)" stroke="#2c4a5e"/>');
    t.push('<circle id="ovGenLed' + k + '" cx="' + (x0 + 14) + '" cy="41" r="2.8" fill="#2a3a34"/>');
    t.push(txt(x0 + 22, 44, p[2] + ' · 9×1800kW', 'strong', 'start', 8.2));

    /* 3 个机组单元（每个代表 3×1800kW），点一下启动 / 停机 */
    ids.forEach((gid, i) => {
      const gx = x0 + 12 + i * 72;
      z.push('<rect class="ovgen" data-ovgen="' + gid + '" x="' + (gx - 3) + '" y="47" width="68" height="22" rx="2" fill="rgba(20,40,52,.35)" stroke="#3a5b70" stroke-dasharray="3 2"/>');
      for (let j = 0; j < 3; j++){
        z.push('<rect id="ovG_' + gid + '_' + j + '" x="' + (gx + j * 22) + '" y="50" width="18" height="16" rx="1.5" fill="#233645" stroke="#345266"/>');
      }
      t.push(txt(gx + 31, 81, gid, 'val', 'middle', 6.4));
    });

    /* 本段全启 / 全停 */
    t.push(txt(x0 + 232, 44, '▶ 全启', 'strong', 'end', 7.4,
      ' id="ovGenAll' + k + '" style="cursor:pointer;fill:#6fc3ff" data-ovgenall="' + k + '"'));
    /* 并机母线从框内引出到框外，供 Q3 / Q4 垂直下引，竖线不再穿框 */
    b.push(busLine(k === 'A' ? x0 + 12 : 870, k === 'A' ? 330 : x0 + 238, YGB, 'ovgb' + k));
    t.push(txt(x0 + 125, 96, '并机母线 · 停机 0.00kV', 'val', 'middle', 7.2, ' id="ovGenS' + k + '"'));
  });

  /* 柴发母联 Q5G：两段并机母线之间，与中压母联 Q5 分开画 */
  w.push(wire(330, YGB, 592, YGB, 'ovgtL'));
  w.push(wire(608, YGB, 870, YGB, 'ovgtR'));
  d.push(cbH('ovQ5G', 600, YGB, ' data-ovk="Q5G"'));
  t.push(txt(600, 64, 'Q5G 柴发母联', 'val', 'middle', 7.4));

  /* ================= 市电进线（柴发下方） ================= */
  [['A', XA, '1# 市电', 'Q1'], ['B', XB, '2# 市电', 'Q2']].forEach(p => {
    const k = p[0], x = p[1], q = p[3];
    t.push(txt(x, 106, p[2] + '　10.50kV / 50Hz', 'strong', 'middle', 9.6, ' id="ovGridT' + k + '"'));
    t.push('<circle id="ovGridLed' + k + '" cx="' + (x - 70) + '" cy="103" r="3" fill="#e54040"/>');
    w.push(wire(x, 112, x, 118, 'ovgd' + k, 'flow'));
    d.push(isoV(x, 126));
    w.push(wire(x, 135, x, 144, 'ovgd' + k));
    d.push(cbV('ovIn' + k, x, 156, ' data-ovk="' + q + '"'));
    t.push(txt(x - 16, 158, q + ' 进线', 'val', 'end', 7.8));
    w.push(wire(x, 168, x, YMV, 'ovq' + k));
  });

  /* ================= 10kV 双母线 + 母联 Q5 ================= */
  b.push(busLine(BA1, BA2, YMV, 'ovbusA'));
  b.push(busLine(BB1, BB2, YMV, 'ovbusB'));
  t.push(txt(413, 222, '10kV Ⅰ 段母线 · 1250A', 'strong', 'middle', 9.8));
  t.push(txt(797, 222, '10kV Ⅱ 段母线 · 1250A', 'strong', 'middle', 9.8));
  t.push(txt(413, 235, '10.50kV · 276A', 'val', 'middle', 8, ' id="ovMvA"'));
  t.push(txt(797, 235, '10.50kV · 288A', 'val', 'middle', 8, ' id="ovMvB"'));

  w.push(wire(BA2, YMV, 592, YMV, 'ovtl'));
  w.push(wire(608, YMV, BB1, YMV, 'ovtr'));
  d.push(cbH('ovQ5', 600, YMV, ' data-ovk="Q5"'));
  t.push(txt(600, 192, 'Q5 中压母联', 'val', 'middle', 7.4));

  /* 油机进线 Q3 / Q4：从上方并机母线垂直下引，与市电 Q1 / Q2 同一进线方向 */
  w.push(wire(330, YGB, 330, 174, 'ovgA'));
  d.push(cbV('ovQ3', 330, 186, ' data-ovk="Q3"'));
  w.push(wire(330, 198, 330, YMV, 'ovgA2'));
  t.push(txt(346, 190, 'Q3 油机进线', 'val', 'start', 7.2));

  w.push(wire(870, YGB, 870, 174, 'ovgB'));
  d.push(cbV('ovQ4', 870, 186, ' data-ovk="Q4"'));
  w.push(wire(870, 198, 870, YMV, 'ovgB2'));
  t.push(txt(854, 190, 'Q4 油机进线', 'val', 'end', 7.2));

  /* ================= 中压馈线柜 12 面 ================= */
  const MVA = ['1AH6', '1AH7', '1AH8', '1AH9', '1AH10', '1AH11'];
  const MVB = ['2AH6', '2AH7', '2AH8', '2AH9', '2AH10', '2AH11'];
  MVA.forEach((id, i) => {
    const x = 285 + i * 45;
    w.push(wire(x + 22, YMV, x + 22, 260, 'ovfdA'));
    z.push('<rect x="' + x + '" y="260" width="44" height="44" rx="2" fill="rgba(12,26,36,.8)" stroke="#2a3d4c" id="ovCabA' + i + '"/>');
    t.push(txt(x + 22, 274, id, 'strong', 'middle', 7.4));
    t.push(txt(x + 22, 287, '馈线', 'val', 'middle', 6.6));
    t.push(txt(x + 22, 298, '→ TM' + (i + 1), 'val', 'middle', 6.2));
  });
  MVB.forEach((id, i) => {
    const x = 645 + i * 45;
    w.push(wire(x + 22, YMV, x + 22, 260, 'ovfdB'));
    z.push('<rect x="' + x + '" y="260" width="44" height="44" rx="2" fill="rgba(12,26,36,.8)" stroke="#2a3d4c" id="ovCabB' + i + '"/>');
    t.push(txt(x + 22, 274, id, 'strong', 'middle', 7.4));
    t.push(txt(x + 22, 287, '馈线', 'val', 'middle', 6.6));
    t.push(txt(x + 22, 298, '→ TM' + (i + 1), 'val', 'middle', 6.2));
  });

  /* ================= 干式变压器 12 台 ================= */
  [['A', 307], ['B', 667]].forEach(seg => {
    const k = seg[0], c0 = seg[1];
    for (let i = 0; i < 6; i++){
      const cx = c0 + i * 45;
      w.push(wire(cx, 304, cx, 316, 'ovtm' + k));
      d.push('<g id="ovTm' + k + i + '">' + tfSym(cx, 330, 8) + '</g>');
      t.push(txt(cx - 12, 333, 'TM' + (i + 1), 'strong', 'end', 6.2));
    }
  });

  /* ================= 进线变压器（每段 TM1）→ QF1 / QF2 ================= */
  w.push(wire(307, 348, 307, 354, 'ovtA'));
  d.push(cbV('ovQFA', 307, 366, ' data-ovk="qf1"'));
  t.push(txt(323, 370, 'QF1 2000A', 'val', 'start', 7.4));
  w.push(wire(307, 378, 307, YLV, 'ovt2A'));

  w.push(wire(667, 348, 667, 354, 'ovtB'));
  d.push(cbV('ovQFB', 667, 366, ' data-ovk="qf2"'));
  t.push(txt(683, 370, 'QF2 2000A', 'val', 'start', 7.4));
  w.push(wire(667, 378, 667, YLV, 'ovt2B'));

  /* 主变实时状态小面板 */
  z.push('<rect x="930" y="318" width="204" height="76" rx="3" fill="rgba(13,30,42,.85)" stroke="#2c4a5e"/>');
  t.push(txt(942, 333, '主变运行状态', 'strong', 'start', 7.8));
  t.push(txt(942, 352, '1A-TM1  62℃ · 风机运行', 'val', 'start', 7.2, ' id="ovTfTA"'));
  t.push(txt(942, 369, '2B-TM1  61℃ · 风机运行', 'val', 'start', 7.2, ' id="ovTfTB"'));
  t.push(txt(942, 386, '其余 10 台 → 就地低压柜', 'val', 'start', 6.4));

  /* ================= 0.4kV 双母线 + 母联 QF3 ================= */
  b.push(busLine(BA1, BA2, YLV, 'ovlvBA'));
  b.push(busLine(BB1, BB2, YLV, 'ovlvBB'));
  t.push(txt(372, 388, '0.40kV', 'val', 'end', 8, ' id="ovLvA"'));
  t.push(txt(378, 388, '0.4kV Ⅰ 段母线', 'strong', 'start', 9.6));
  t.push(txt(776, 388, '0.40kV', 'val', 'end', 8, ' id="ovLvB"'));
  t.push(txt(782, 388, '0.4kV Ⅱ 段母线', 'strong', 'start', 9.6));
  w.push(wire(BA2, YLV, 592, YLV, 'ovltl'));
  w.push(wire(608, YLV, BB1, YLV, 'ovltr'));
  d.push(cbH('ovQF3', 600, YLV, ' data-ovk="tie"'));
  t.push(txt(600, 414, 'QF3 低压母联', 'val', 'middle', 7.4));

  /* ================= 低压馈线柜 8 面 ================= */
  const LVA = [['1AA2', 'UPS-1 入'], ['1AA3', 'UPS-2 入'], ['1AA4', '冷冻站'], ['1AA5', '空调动力']];
  const LVB = [['2AA2', 'UPS-3 入'], ['2AA3', 'UPS-4 入'], ['2AA4', '冷冻站'], ['2AA5', '空调动力']];
  LVA.forEach((v, i) => {
    const x = 300 + i * 60;
    w.push(wire(x + 25, YLV, x + 25, 442, 'ovfdLA'));
    z.push('<rect x="' + x + '" y="442" width="52" height="40" rx="2" fill="rgba(12,26,36,.8)" stroke="#2a3d4c" id="ovLcabA' + i + '"/>');
    t.push(txt(x + 26, 456, v[0], 'strong', 'middle', 7.6));
    t.push(txt(x + 26, 469, v[1], 'val', 'middle', 6.6));
  });
  LVB.forEach((v, i) => {
    const x = 660 + i * 60;
    w.push(wire(x + 25, YLV, x + 25, 442, 'ovfdLB'));
    z.push('<rect x="' + x + '" y="442" width="52" height="40" rx="2" fill="rgba(12,26,36,.8)" stroke="#2a3d4c" id="ovLcabB' + i + '"/>');
    t.push(txt(x + 26, 456, v[0], 'strong', 'middle', 7.6));
    t.push(txt(x + 26, 469, v[1], 'val', 'middle', 6.6));
  });

  /* ================= UPS 4 台 · 双路输入单机结构（与单机原理页一致） =================
     旁路输入（对段柜）→ 旁路单元 → 静态开关 → 负载
     主路输入（本段柜）→ 整流 → 直流母线 → 逆变 → 负载
     电池挂直流母线，主路失电由电池经逆变带载
     UPS-1/2 主路取 1AA2/1AA3，旁路取 2AA2/2AA3；UPS-3/4 反之 */
  const UPS_X = [180, 380, 612, 812];
  const UPS_MAIN = ['1AA2', '1AA3', '2AA2', '2AA3'];
  const UPS_BYP  = ['2AA2', '2AA3', '1AA2', '1AA3'];

  /* ---------- 双路输入汇流排 ----------
     A 段：主路 ← 1AA2 / 1AA3（本段柜）；旁路 ← 2AA2 / 2AA3（B 段柜，跨段）
     B 段：主路 ← 2AA2 / 2AA3（本段柜）；旁路 ← 1AA2 / 1AA3（A 段柜，跨段） */
  w.push(wire(326, 482, 326, YUP_M, 'ovUmcA0'));
  w.push(wire(386, 482, 386, YUP_M, 'ovUmcA1'));
  b.push(busLine(200, 545, YUP_M, 'ovUmbA'));
  b.push('<line class="wire" data-lv="ovUbbA" x1="200" y1="' + YUP_B + '" x2="545" y2="' + YUP_B + '" stroke-dasharray="6 3"/>');
  w.push(wire(686, 482, 686, YUP_M, 'ovUmcB0'));
  w.push(wire(746, 482, 746, YUP_M, 'ovUmcB1'));
  b.push(busLine(628, 990, YUP_M, 'ovUmbB'));
  b.push('<line class="wire" data-lv="ovUbbB" x1="628" y1="' + YUP_B + '" x2="990" y2="' + YUP_B + '" stroke-dasharray="6 3"/>');

  /* 母线分支节点：空心小圆，表明是从汇流排取电，而不是从柜体直接下引 */
  [['ovUmcA0', 326, YUP_M], ['ovUmcA1', 386, YUP_M], ['ovUmcB0', 686, YUP_M], ['ovUmcB1', 746, YUP_M]]
    .forEach(n => w.push('<circle class="wire" data-lv="' + n[0] + '" cx="' + n[1] + '" cy="' + n[2] + '" r="2.2" fill="none" stroke-width="1.4"/>'));

  /* 每台 UPS 从两条汇流排各取一路：主路进卡片偏左 x+22，旁路进偏右 x+60 */
  [[202, 240], [402, 440], [634, 672], [834, 872]].forEach((p, i) => {
    w.push(wire(p[0], YUP_M, p[0], YUPS + 4, 'ovUim' + i));
    w.push(wire(p[1], YUP_B, p[1], YUPS + 4, 'ovUib' + i));
    w.push('<circle class="wire" data-lv="ovUim' + i + '" cx="' + p[0] + '" cy="' + YUP_M + '" r="2.2" fill="none" stroke-width="1.4"/>');
  });

  UPS_X.forEach((X, i) => {
    const Y = YUPS;

    z.push('<rect x="' + X + '" y="' + Y + '" width="176" height="136" rx="5" fill="rgba(12,26,36,.92)" stroke="#31485a" stroke-width="1.2"/>');
    d.push('<g class="dev" data-ovups="' + i + '">'
      + '<rect class="hit" x="' + X + '" y="' + Y + '" width="176" height="136" rx="5"/>');

    /* 标题 + 实时状态 */
    t.push(txt(X + 10, Y + 15, 'UPS-' + (i + 1), 'strong', 'start', 8.6));
    t.push(txt(X + 166, Y + 15, '逆变 · 96%', 'val', 'end', 6.2, ' id="ovUst' + i + '"'));

    /* 双路输入来源：主路 x+22，旁路 x+60 */
    t.push(txt(X + 22, Y + 31, '主 ' + UPS_MAIN[i], 'val', 'middle', 5.8));
    t.push(txt(X + 60, Y + 31, '旁 ' + UPS_BYP[i], 'val', 'middle', 5.8));

    /* 旁路支路（上）：对段柜 → 旁路单元 → 静态开关 → 合流点 */
    w.push(wire(X + 60, Y + 4, X + 60, Y + 38, 'ovUbp' + i));
    d.push('<rect class="ubx" id="ovUbpx' + i + '" x="' + (X + 46) + '" y="' + (Y + 38) + '" width="28" height="16" rx="2"/>');
    t.push('<path class="ui" id="ovUbpi' + i + '" d="M' + (X + 51) + ' ' + (Y + 46) + ' q3 -4 6 0 t6 0"/>');
    w.push(wire(X + 74, Y + 46, X + 100, Y + 46, 'ovUbp2' + i));
    d.push('<rect class="ubx" id="ovUsts' + i + '" x="' + (X + 100) + '" y="' + (Y + 38) + '" width="34" height="16" rx="2"/>');
    t.push('<path class="ui" id="ovUstsi' + i + '" d="M' + (X + 106) + ' ' + (Y + 43) + ' l8 6 M' + (X + 118) + ' ' + (Y + 49) + ' l8 -6"/>');
    w.push(wire(X + 134, Y + 46, X + 150, Y + 46, 'ovUstso' + i));
    w.push(wire(X + 150, Y + 46, X + 150, Y + 84, 'ovUstso' + i));

    /* 主路支路（下）：本段柜 → 整流 → 直流母线 → 逆变 → 合流点 */
    w.push(wire(X + 22, Y + 4, X + 22, Y + 84, 'ovUin' + i));
    d.push('<rect class="ubx" id="ovUrect' + i + '" x="' + (X + 22) + '" y="' + (Y + 76) + '" width="28" height="16" rx="2"/>');
    t.push('<path class="ui" id="ovUrecti' + i + '" d="M' + (X + 27) + ' ' + (Y + 80) + ' H' + (X + 45)
      + ' M' + (X + 27) + ' ' + (Y + 84) + ' H' + (X + 45) + ' M' + (X + 27) + ' ' + (Y + 88) + ' H' + (X + 45) + '"/>');
    w.push(wire(X + 50, Y + 84, X + 64, Y + 84, 'ovUdc' + i));
    d.push('<rect class="ubx" id="ovUinv' + i + '" x="' + (X + 64) + '" y="' + (Y + 76) + '" width="28" height="16" rx="2"/>');
    t.push('<path class="ui" id="ovUinvi' + i + '" d="M' + (X + 69) + ' ' + (Y + 84) + ' q4 -4 8 0 t8 0"/>');
    w.push(wire(X + 92, Y + 84, X + 150, Y + 84, 'ovUac' + i));
    w.push('<circle class="wire" data-lv="ovUout' + i + '" cx="' + (X + 150) + '" cy="' + (Y + 84) + '" r="2.2" fill="none" stroke-width="1.4"/>');

    /* 电池挂直流母线（x=57） */
    w.push(wire(X + 57, Y + 84, X + 57, Y + 104, 'ovUbat' + i));
    d.push('<rect class="ubx" id="ovUbatt' + i + '" x="' + (X + 47) + '" y="' + (Y + 104) + '" width="20" height="14" rx="2"/>');
    t.push('<path class="ui" id="ovUbati' + i + '" d="M' + (X + 53) + ' ' + (Y + 107) + ' v8 M' + (X + 61) + ' ' + (Y + 107) + ' v8"/>');
    t.push(txt(X + 57, Y + 128, '电池', 'val', 'middle', 5.4));

    /* 合流后输出：出卡片 → 接输出母线 */
    w.push(wire(X + 150, Y + 84, X + 166, Y + 84, 'ovUout' + i));
    w.push(wire(X + 166, Y + 84, X + 166, Y + 136, 'ovUo' + i));
    d.push('</g>');
    w.push(wire(X + 166, Y + 136, X + 166, YOT, 'ovUox' + i));
  });

  /* 左侧说明 */
  t.push(txt(56, 468, 'UPS 双路输入', 'strong', 'start', 8.4));
  t.push(txt(56, 484, '主路 A：1AA2 / 1AA3', 'val', 'start', 6.6));
  t.push(txt(56, 497, '主路 B：2AA2 / 2AA3', 'val', 'start', 6.6));
  t.push(txt(56, 510, '旁路：对段同位置柜（跨段取电）', 'val', 'start', 6.6));
  t.push(txt(56, 523, '主路失电 → 电池顶，输出不掉电', 'val', 'start', 6.6));
  t.push(txt(56, 536, '点卡片 → 单机原理逐台操作', 'val', 'start', 6.6));
  t.push(txt(56, 552, '1AA4/1AA5 → 冷冻站 / 空调', 'val', 'start', 6.4));

  /* ================= 输出母线 ================= */
  b.push(busLine(240, 556, YOT, 'ovotA'));
  b.push(busLine(620, 990, YOT, 'ovotB'));
  t.push(txt(398, 684, 'UPS 输出母线 A', 'val', 'middle', 7.4));
  t.push(txt(800, 684, 'UPS 输出母线 B', 'val', 'middle', 7.4));

  /* ================= 列头柜（对齐各自 4 台机柜的中心） ================= */
  w.push(wire(371, YOT, 371, 734, 'ovrpA'));
  w.push(wire(781, YOT, 781, 734, 'ovrpB'));
  [['A', 371, '列头柜 A'], ['B', 781, '列头柜 B']].forEach(p => {
    const k = p[0], x = p[1], nm = p[2];
    z.push('<rect x="' + (x - 62) + '" y="734" width="124" height="48" rx="3" fill="rgba(12,28,38,.92)" stroke="#2c4a5e"/>');
    t.push(txt(x, 752, nm + ' · 双路', 'strong', 'middle', 8.6));
    t.push(txt(x, 770, '运行', 'val', 'middle', 7.6, ' id="ovRpp' + k + '"'));
  });

  /* ================= IT 机柜（4 台一组，中心与列头柜对齐） ================= */
  [['A', 290], ['B', 700]].forEach(p => {
    const k = p[0], x0 = p[1];
    w.push(wire(x0 + 84, 782, x0 + 84, 800, 'ovit' + k));
    for (let j = 0; j < 4; j++){
      const x = x0 + j * 42;
      z.push('<rect x="' + x + '" y="800" width="36" height="52" rx="2" fill="rgba(10,24,32,.9)" stroke="#243c4c"/>');
      t.push(txt(x + 18, 818, 'IT', 'val', 'middle', 6.6));
      t.push(txt(x + 18, 832, (j + 1) + '#', 'val', 'middle', 6.6));
    }
  });

  endBuild();
}

function ovPaint(){
  if (!document.getElementById('ovGridLedA')) return;
  updateGenBus(); solve();

  const lit = (k, on) => { const ns = $$('#slg [data-lv="' + k + '"]'); (ns || []).forEach(n => n.classList.toggle('live', on)); };
  const setQ = (id, cl) => { const g = $('#slg .dev[data-id="' + id + '"]'); if (g){ g.classList.toggle('cl', !!cl); g.classList.toggle('op', !cl); } };
  const cab = (id, on) => { const e = document.getElementById(id); if (e) e.setAttribute('stroke', on ? '#c25a5a' : '#2a3d4c'); };
  const tmx = (id, on) => { const g = document.getElementById(id); if (!g) return; g.querySelectorAll('circle').forEach(c => c.setAttribute('stroke', on ? '#c9d8e2' : '#3f505d')); };

  const gA = ST.grid.A.live, gB = ST.grid.B.live;
  const mA = ST.bus.A.live, mB = ST.bus.B.live;
  const q1 = DEV.Q1.closed, q2 = DEV.Q2.closed, q5 = DEV.Q5.closed;

  lit('ovgdA', gA); lit('ovgdB', gB);
  lit('ovqA', gA && q1); lit('ovqB', gB && q2);
  lit('ovbusA', mA); lit('ovbusB', mB);
  lit('ovtl', mA); lit('ovtr', mB);
  setQ('ovInA', q1); setQ('ovInB', q2); setQ('ovQ5', q5);

  /* 柴发 + 柴发母联 Q5G */
  ['A', 'B'].forEach(k => {
    const seg = ST.genbus[k];
    const cnt = (typeof GENS !== 'undefined' ? GENS : []).filter(g => g.seg === k && GEN[g.id] && GEN[g.id].state !== 'stop').length;
    lit('ovgb' + k, seg.live);
    lit('ovg' + k, cnt > 0 && seg.live);
    lit('ovg' + k + '2', seg.live && DEV['Q' + (k === 'A' ? 3 : 4)].closed);
    setQ('ovQ' + (k === 'A' ? 3 : 4), DEV['Q' + (k === 'A' ? 3 : 4)].closed);
    const led = document.getElementById('ovGenLed' + k);
    if (led) led.setAttribute('fill', cnt > 0 ? (seg.live ? '#5fd39a' : '#ffb020') : '#2a3a34');
    setTxt('#ovGenS' + k, cnt > 0 ? '并机 ' + cnt + ' 台 · ' + f2(seg.kv) + 'kV' : '并机母线 · 停机 0.00kV');

    /* 机组单元着色：运行红、启动/升速橙、停机灰 */
    const gl = (typeof GENS !== 'undefined' ? GENS : []).filter(g => g.seg === k);
    gl.forEach(g => {
      const st = GEN[g.id] ? GEN[g.id].state : 'stop';
      const fc = st === 'on' ? '#c33a3a' : st === 'stop' ? '#233645' : '#c98a2e';
      const sc = st === 'on' ? '#e05c5c' : st === 'stop' ? '#345266' : '#ffb020';
      for (let j = 0; j < 3; j++){
        const r = document.getElementById('ovG_' + g.id + '_' + j);
        if (r){ r.setAttribute('fill', fc); r.setAttribute('stroke', sc); }
      }
    });
    const anyRun = gl.some(g => GEN[g.id] && GEN[g.id].state !== 'stop');
    setTxt('#ovGenAll' + k, anyRun ? '■ 全停' : '▶ 全启');
  });
  const gt = DEV.Q5G && DEV.Q5G.closed;
  setQ('ovQ5G', gt);
  lit('ovgtL', ST.genbus.A.live || (gt && ST.genbus.B.live));
  lit('ovgtR', ST.genbus.B.live || (gt && ST.genbus.A.live));

  /* 中压数值 */
  setTxt('#ovMvA', mA ? f2(ST.bus.A.kv) + 'kV · ' + f1(ST.bus.A.amp) + 'A' : '0.00kV · 失压');
  setTxt('#ovMvB', mB ? f2(ST.bus.B.kv) + 'kV · ' + f1(ST.bus.B.amp) + 'A' : '0.00kV · 失压');
  ['A', 'B'].forEach(k => { const e = document.getElementById('ovGridLed' + k); if (e) e.setAttribute('fill', (k === 'A' ? gA : gB) ? '#e54040' : '#3a4a56'); });

  /* 中压馈线柜 + 变压器 */
  for (let i = 0; i < 6; i++){ cab('ovCabA' + i, mA); cab('ovCabB' + i, mB); }
  lit('ovfdA', mA); lit('ovfdB', mB);
  lit('ovtmA', mA); lit('ovtmB', mB);
  for (let i = 0; i < 6; i++){ tmx('ovTmA' + i, mA); tmx('ovTmB' + i, mB); }

  /* 变压器出线 + 低压进线 */
  const lvA = lvBusLive('A'), lvB = lvBusLive('B');
  lit('ovtA', lvHV('A')); lit('ovtB', lvHV('B'));
  lit('ovt2A', lvSecOk('A')); lit('ovt2B', lvSecOk('B'));
  setQ('ovQFA', LVST.qf1); setQ('ovQFB', LVST.qf2); setQ('ovQF3', LVST.tie);
  lit('ovlvA', lvSecOk('A')); lit('ovlvB', lvSecOk('B'));
  lit('ovlvBA', lvA); lit('ovlvBB', lvB);
  lit('ovltl', lvA); lit('ovltr', lvB);
  setTxt('#ovTfTA', '1A-TM1  ' + (LVST.t1.trip ? '故障跳闸' : Math.round(LVST.t1.temp) + '\u2103 · ' + (LVST.t1.fan ? '风机运行' : '风机停止')));
  setTxt('#ovTfTB', '2B-TM1  ' + (LVST.t2.trip ? '故障跳闸' : Math.round(LVST.t2.temp) + '\u2103 · ' + (LVST.t2.fan ? '风机运行' : '风机停止')));
  setTxt('#ovLvA', lvA ? '0.40kV' : '0.00kV');
  setTxt('#ovLvB', lvB ? '0.40kV' : '0.00kV');

  /* 低压馈线柜 */
  for (let i = 0; i < 4; i++){ cab('ovLcabA' + i, lvA); cab('ovLcabB' + i, lvB); }
  lit('ovfdLA', lvA); lit('ovfdLB', lvB);

  /* ---------- UPS 单机结构：直接读 UPS 设备状态，两端同源 ---------- */
  const RED = '#e54040', AMB = '#f0a63c', GRN = '#4fd39a', DIM = '#33495b';
  const paintEl = (id, col) => { const e = document.getElementById(id); if (e) e.style.stroke = col; };
  const paintWire = (key, col) => {
    ($$('#slg [data-lv="' + key + '"]') || []).forEach(e => {
      e.style.stroke = col;
      e.style.filter = col === RED ? 'drop-shadow(0 0 2px rgba(255,70,70,.35))' : 'none';
    });
  };
  let outA = false, outB = false;

  /* 双路输入汇流排：主路跟本段 0.4kV 母线，旁路跟对段母线（橙色＝有压待机） */
  [['A', 'B'], ['B', 'A']].forEach(p => {
    const k = p[0], o = p[1];
    const mc = lvBusLive(k) ? RED : DIM;
    paintWire('ovUmb' + k, mc);
    paintWire('ovUmc' + k + '0', mc);
    paintWire('ovUmc' + k + '1', mc);
    paintWire('ovUbb' + k, lvBusLive(o) ? AMB : DIM);
  });

  for (let i = 0; i < 4; i++){
    const u = UPST.units[i], L = upLive(u), m = upMode(u);
    const batMode = m === 'bat';

    /* 主路输入：本段 UPS 输入柜 → 主路汇流排 → 卡片 */
    const inOk = lvUpsIn(i);
    paintWire('ovUin' + i, L.acIn ? RED : DIM);
    paintWire('ovUim' + i, L.acIn ? RED : DIM);

    /* 旁路输入：另一段柜，本段失电时仍有压 → 橙色待机 */
    const bypOk = lvUpsBypIn(i);
    const bypCol = bypOk ? (L.stsOut ? RED : AMB) : DIM;
    paintWire('ovUib' + i, bypCol);
    paintWire('ovUbp' + i, bypCol);
    paintWire('ovUbp2' + i, bypCol);
    paintEl('ovUbpx' + i, bypCol);
    paintEl('ovUbpi' + i, bypCol);
    /* 静态开关：旁路导通时红，旁路有压待机橙；输出到合流点 */
    const stsCol = (L.invOut || L.stsOut) ? RED : (bypOk ? AMB : DIM);
    paintEl('ovUsts' + i, stsCol);
    paintEl('ovUstsi' + i, stsCol);
    paintWire('ovUstso' + i, L.stsOut ? RED : (bypOk ? AMB : DIM));

    /* 主路：整流 / 逆变 / 直流 / 电池 */
    paintWire('ovUdc' + i, L.dc ? (batMode ? AMB : RED) : DIM);
    paintWire('ovUac' + i, L.invOut ? RED : DIM);
    paintWire('ovUout' + i, L.out ? RED : DIM);
    paintEl('ovUrect' + i, L.rect ? RED : DIM);
    paintEl('ovUrecti' + i, L.rect ? RED : DIM);
    paintEl('ovUinv' + i, L.invOut ? RED : DIM);
    paintEl('ovUinvi' + i, L.invOut ? RED : DIM);

    const bc = L.bat ? (batMode ? AMB : GRN) : DIM;
    paintWire('ovUbat' + i, bc);
    paintEl('ovUbatt' + i, bc);
    paintEl('ovUbati' + i, bc);

    const s = u.soc.toFixed(0) + '%';
    const lb = m === 'inv' ? '逆变' : m === 'bat' ? '电池放电' : m === 'byp' ? '旁路'
      : m === 'maint' ? '检修旁路' : m === 'fault' ? '故障' : m === 'par' ? '并列' : '停机';
    setTxt('#ovUst' + i, lb + ' · ' + s);

    paintWire('ovUo' + i, L.out ? RED : DIM);
    paintWire('ovUox' + i, L.out ? RED : DIM);
    if (i < 2) outA = outA || L.out; else outB = outB || L.out;
  }
  const uSoc = Math.min.apply(null, UPST.units.map(u => u.soc));

  /* 输出母线 / 列头柜 / IT 机柜，全部跟 UPS 实际输出走 */
  lit('ovotA', outA); lit('ovotB', outB);
  lit('ovrpA', outA); lit('ovrpB', outB);
  setTxt('#ovRppA', outA ? '双路 · 运行' : '失电');
  setTxt('#ovRppB', outB ? '双路 · 运行' : '失电');
  lit('ovitA', outA);
  lit('ovitB', outB);

  /* 顶栏数值 */
  num('#ovC1', mA ? f2(ST.bus.A.kv) : '0.00', mA);
  num('#ovC2', mB ? f2(ST.bus.B.kv) : '0.00', mB);
  num('#ovC3', lvA ? '0.40' : '0.00', lvA);
  num('#ovC4', lvB ? '0.40' : '0.00', lvB);
  num('#ovC5', String(upLoadCount()), upLoadCount() > 0);
  num('#ovC6', String(uSoc), uSoc > 0);

  /* 状态摘要 */
  const nBat = UPST.units.filter(u => upMode(u) === 'bat').length;
  if (nBat > 0 && nBat === upLoadCount()){
    phase('UPS 电池放电 · 市电中断', nBat + ' 台转电池经逆变带载，输出未中断 · 最低 SOC ' + uSoc.toFixed(0) + '%', 'warn');
  } else if (nBat > 0){
    phase('部分 UPS 转电池', nBat + ' 台电池放电 · 其余主路逆变', 'warn');
  } else if (LVST.tie && (lvA || lvB) && !(lvSecOk('A') && lvSecOk('B'))){
    phase('备自投已动作 · 母联转供', 'QF3 合位，失压段由另一段经母联带载', 'warn');
  } else {
    const m2 = modeCardText();
    phase(m2[0], m2[1]);
  }
}

function ovConsole(){
  return '<div class="cc"><span class="ck">总览</span> 一屏看完整链路：柴发并机 → 市电 / 油机进线 → 10kV 双母线 → 12 面馈线柜 → 12 台干变 → 0.4kV → 8 面馈线柜 → UPS 双路输入 → 列头柜 → IT 机柜</div>'
    + '<div class="cc"><span class="ck">操作</span> 点柴油机组单元启停、点「▶ 全启 / ■ 全停」整段操作；点 Q1/Q2/Q3/Q4/Q5/Q5G/QF1/QF2/QF3 直接分合；点 UPS 卡片进单机原理</div>'
    + '<div class="cc"><span class="ck">联锁</span> Q1/Q2/Q5 三选二、QF1/QF2/QF3 三选二、Q5G 柴发母联并联条件，与各子系统同一套判据</div>'
    + '<div class="cc"><span class="ck">自投</span> 一段失压 2.5s 确认后 BZT 自动合 QF3 转供，电源恢复 5s 自动分母联；UPS 主路失电先由电池顶，输出不掉电</div>';
}

/* 总览页轻量心跳：每 1.5s 同步一次状态并重绘。
   同时跑一遍低压 BZT / 电池 / 变压器温度的步进，
   这样总览页上断开上游，也能看到备自投和 UPS 转电池的真实动作。 */
let OV_TK = null;
function ovTick(){
  if (!document.getElementById('ovGridLedA')){ clearInterval(OV_TK); OV_TK = null; return; }
  try { if (typeof lvStep === 'function') lvStep(); } catch (e){ console.error('[ov] step', e); }
  ovPaint();
}

regSys('ov', {
  ic:'Σ', icSub:'ALL',
  onEnter: () => { if (!OV_TK) OV_TK = setInterval(ovTick, 1500); },
  name:'全链路总览 · 高压 / 低压 / UPS',
  desc:'柴发并机 + 双路市电 → 12 台干变 → 0.4kV 分段 → UPS 双路输入 → IT 负载',
  hudT:'全链路单线总览 · 从柴发 / 市电进线到 IT 机柜',
  hudS:'① 柴发并机 + 市电进线 10kV ② 12 面馈线 + 12 台干变 + 0.4kV ③ 低压馈线 + UPS 双路输入 ④ 列头柜 / 机柜',
  tip:'可操作总览页 · 红色＝带电 · 橙色＝旁路待机 / 电池放电 · 灰色＝失压',
  vb:{ w:1200, h:900 },
  cells:[
    { id:'ovC1', lb:'10kV Ⅰ 段', un:'kV', v:'10.50' },
    { id:'ovC2', lb:'10kV Ⅱ 段', un:'kV', v:'10.50' },
    { id:'ovC3', lb:'0.4kV Ⅰ 段', un:'kV', v:'0.40' },
    { id:'ovC4', lb:'0.4kV Ⅱ 段', un:'kV', v:'0.40' },
    { id:'ovC5', lb:'UPS 带载', un:'台', v:'4' },
    { id:'ovC6', lb:'最低 SOC', un:'%', v:'96' }
  ],
  consts:[
    { v:'2N', t:'市电冗余' },
    { v:'9×2', t:'柴发机组' },
    { v:'12×2500kVA', t:'干式变压器' },
    { v:'4×450kVA', t:'UPS 容量' }
  ],
  build: ovBuild,
  paint: ovPaint,
  console: ovConsole,
  phase0:['待机 · 双路市电正常', '2N 分段运行，Q1 / Q2 合位，Q5 / Q5G 分位'],
  onClick: e => {
    /* 柴发：点机组单元启停，点「全启 / 全停」整段操作 */
    const genAll = e.target.closest('[data-ovgenall]');
    if (genAll){
      const seg = genAll.dataset.ovgenall;
      const list = (typeof GENS !== 'undefined' ? GENS : []).filter(g => g.seg === seg);
      const running = list.some(g => GEN[g.id] && GEN[g.id].state !== 'stop');
      if (running){
        list.forEach(g => { if (GEN[g.id].state !== 'stop') stopGen(g.id); });
        log('▶ <b>柴发 ' + seg + ' 段</b> 全停命令', 'warn');
      } else {
        startAllGens(seg);
        log('▶ <b>柴发 ' + seg + ' 段</b> 全启命令：' + list.map(g => g.id).join(' / ') + ' 依次盘车点火', 'step');
      }
      ensureGenTimer(); ovPaint();
      return true;
    }
    const genG = e.target.closest('[data-ovgen]');
    if (genG){
      toggleGen(genG.dataset.ovgen);
      ensureGenTimer(); ovPaint();
      return true;
    }
    /* UPS 卡片：进单机原理，选中对应机组 */
    const card = e.target.closest('[data-ovups]');
    if (card){
      const i = +card.dataset.ovups;
      UPST.sel = i;
      UPST.tab = 'single';
      log('进入 UPS-' + (i + 1) + ' 单机原理图', 'step');
      switchSys('ups');
      return true;
    }
    const g = e.target.closest('[data-ovk]');
    if (!g) return false;
    const k = g.dataset.ovk;

    /* 0.4kV 开关：走与低压页同一套三选二联锁 */
    if (k === 'qf1' || k === 'qf2' || k === 'tie'){
      lvOper(k);
      ovPaint();
      return true;
    }
    /* 中压开关（含柴发母联 Q5G）：走统一操作入口，带五防联锁 */
    const dv = DEV[k];
    if (!dv) return true;
    const ok = operate(dv.id, dv.closed ? 'open' : 'close');
    if (ok) pulse(dv.id);
    ovPaint();
    return true;
  }
});

regSys('mv', {
  ic:'10', icSub:'kV',
  name:'4#楼 10kV 中压配电系统',
  desc:'2N 双路市电 · 27×1800kW 柴发并机 · 备自投仿真',
  hudT:'10kV 单线图 · 开关柜编号 / 主接线',
  hudS:'Q1 Ⅰ段市电进线 · Q2 Ⅱ段市电进线 · Q3 Ⅰ段油机进线 · Q4 Ⅱ段油机进线 · Q5 中压母联 · Q5G 柴发母联',
  tip:'单击断路器 <b>合 / 分</b> · 双击看间隔详情 · 单击柴发机组 <b>启机 / 停机</b> · 滚轮缩放 · 拖拽平移',
  vb:{ w:1440, h:700 },
  cells:[
    { id:'vA', lb:'Ⅰ 段母线', un:'kV', v:'10.50' },
    { id:'iA', lb:'Ⅰ 段电流', un:'A',  v:'276.5' },
    { id:'vB', lb:'Ⅱ 段母线', un:'kV', v:'10.50' },
    { id:'iB', lb:'Ⅱ 段电流', un:'A',  v:'287.9' },
    { id:'vGA', lb:'柴发并机 A', un:'kV', v:'0.00' },
    { id:'vGB', lb:'柴发并机 B', un:'kV', v:'0.00' }
  ],
  consts:[
    { v:'3.0s', t:'失电确认' },
    { v:'2.0s', t:'合母联延时' },
    { v:'3.0s', t:'馈线阶梯' },
    { v:'18s',  t:'油机超时' },
    { v:'60s',  t:'投母联允许' }
  ],
  build: mvBuild,
  paint: mvPaint,
  console: mvConsole,
  bindConsole: mvBind,
  phase0:['待机 · 双路市电正常', '2N 分段运行，Q1 / Q2 合位，母联 Q5 分位'],
  onClick: e => {
    const genG = e.target.closest('.gen[data-gen]');
    if (genG){
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => { toggleGen(genG.dataset.gen); ensureGenTimer(); }, 190);
      return true;
    }
    const devG = e.target.closest('.dev[data-id]');
    if (devG){
      const d = DEV[devG.dataset.id];
      if (!d) return true;
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => {
        const ok = operate(d.id, d.closed ? 'open' : 'close');
        if (ok) pulse(d.id);
      }, 190);
      return true;
    }
    return false;
  },
  onDbl: e => {
    const devG = e.target.closest('.dev[data-id]');
    if (devG){ openDevPanel(devG.dataset.id); return true; }
    return false;
  }
});

/* ==================== 18. UPS 500kVA · 单机原理 + 并联系统 ==================== */
const UPST = {
  tab: 'single', sel: 0, load: 62, gridA: true, gridB: true,
  srcMode: { A: 'auto', B: 'auto' },  /* auto = 跟随低压馈线实际有没有送电；manual = 本页按钮模拟 */
  dir: 'in', step: 0, auto: false, _tk: null,
  units: [0,1,2,3].map(i => ({
    id: i, name: (i+1) + '#',
    q1: true, q2: true, qop: true, qbp: false, qf: true,
    rect: true, inv: true, byp: false,
    soc: 98 - i*2, online: true, fault: false
  }))
};
const UPMODE_LB = {
  inv:'主路逆变供电', byp:'旁路供电', bat:'电池放电', maint:'维修旁路供电',
  par:'并列转移中', off:'关机', fault:'故障停机'
};

function upU(){ return UPST.units[UPST.sel]; }
/* UPS 的主路市电，就是低压柜里那面 UPS 输入馈线柜（1AA2/1AA3、2AA2/2AA3）。
   以前这里读的是恒 true 的 UPST.gridA —— 中压都黑了，UPS 页还写「主路逆变供电」。
   现在默认跟着馈线走，本页的「模拟市电失压」按钮切 manual 才用它自己的标志。 */
function upGrid(u){
  const A = u.id < 2;
  if ((A ? UPST.srcMode.A : UPST.srcMode.B) === 'manual') return A ? UPST.gridA : UPST.gridB;
  return lvUpsIn(u.id);
}
function upRunCount(){ return UPST.units.filter(u => u.online && !u.fault).length; }
function upKW(){ return 4 * 450 * UPST.load / 100; }
function upRectOn(u){ return !!(u.rect && upGrid(u) && u.q1); }
function upMode(u){
  const g = upGrid(u);
  if (u.fault) return 'fault';
  if (u.qbp && !u.qop) return 'maint';
  if (!u.qop) return 'off';
  /* QBP 与 QOP 同时合位：维修旁路和 UPS 内部旁路挂在同一负载母线上。
     两路同源，倒闸时允许；一旦算成不同源就是非同期并列。 */
  if (u.qbp && u.qop) return 'par';
  if (u.inv && upRectOn(u)) return 'inv';
  if (u.inv && !upRectOn(u) && u.qf && u.soc > 0) return 'bat';
  if (u.byp && (typeof lvUpsBypIn === 'function' ? lvUpsBypIn(u.id) : g) && u.q2) return 'byp';
  return 'off';
}
/* 实际在带载的台数：关机 / 维修 / 故障的机器不参与均分 */
function upLoadCount(){
  return UPST.units.filter(u => {
    if (!u.online || u.fault) return false;
    const m = upMode(u);
    return m !== 'maint' && m !== 'off' && m !== 'fault';
  }).length;
}
/* 负载按「在带载台数」均分：一台关机，它的份额立刻摊给其余机器 */
function upUnitKW(u){
  if (u.fault || !u.online) return 0;
  const m = upMode(u);
  if (m === 'maint' || m === 'off' || m === 'fault') return 0;
  return upKW() / Math.max(1, upLoadCount());
}
function upLive(u){
  const g = upGrid(u);
  const acIn = g && u.q1;
  const bypIn = (typeof lvUpsBypIn === 'function' ? lvUpsBypIn(u.id) : g) && u.q2;
  const dc = upRectOn(u) || (u.qf && u.soc > 0);
  const invOut = !!(u.inv && dc);
  const stsOut = !!(u.byp && bypIn);
  return {
    grid: g, acIn, bypIn, dc, invOut, stsOut,
    conv: invOut || stsOut,
    out: u.qop && (invOut || stsOut),
    load: (u.qop && (invOut || stsOut)) || (u.qbp && g),
    mnt: !!(u.qbp && g),
    bat: u.qf && u.soc > 0,
    rect: upRectOn(u)
  };
}

/* ---------- 图元（UPS5000-E 面板风格） ---------- */
function upIcoSine(cx, cy, s){
  s = s || 1;
  const w = 18 * s, h = 13 * s;
  return '<path class="ui" d="M' + (cx - w) + ' ' + cy + ' q' + (w/2) + ' ' + (-h) + ' ' + w + ' 0 t' + w + ' 0"/>';
}
function upIcoSts(cx, cy, s){
  s = s || 1;
  return upIcoSine(cx, cy - 4 * s, s * 0.82)
    + '<path class="ui" d="M' + (cx - 12*s) + ' ' + (cy + 7*s) + ' l' + (8*s) + ' ' + (-5*s)
    + ' M' + (cx + 1*s) + ' ' + (cy + 4.6*s) + ' l' + (11*s) + ' ' + (-6.6*s) + '"/>';
}
function upIcoRect(cx, cy, s){
  s = s || 1;
  const w = 14 * s;
  return '<path class="ui" d="M' + (cx - w) + ' ' + (cy - 8*s) + ' H' + (cx + w)
    + ' M' + (cx - w) + ' ' + cy + ' H' + (cx + w)
    + ' M' + (cx - w) + ' ' + (cy + 8*s) + ' H' + (cx + w) + '"/>';
}
function upIcoBat(cx, cy, s){
  s = s || 1;
  const w = 15 * s, h = 9 * s;
  let d = '<rect class="ui" x="' + (cx - w) + '" y="' + (cy - h) + '" width="' + (2*w) + '" height="' + (2*h) + '" rx="2"/>'
    + '<path class="ui" d="M' + (cx + w + 1) + ' ' + (cy - 4*s) + ' h' + (4*s) + ' M' + (cx + w + 1) + ' ' + (cy + 4*s) + ' h' + (4*s) + '"/>';
  for (let i = -1; i <= 1; i++){
    d += '<line class="ui" x1="' + (cx + i*7*s) + '" y1="' + (cy - 4.5*s) + '" x2="' + (cx + i*7*s) + '" y2="' + (cy + 4.5*s) + '"/>';
  }
  return d;
}
function upIcoLoad(cx, cy, s){
  s = s || 1;
  const w = 14 * s;
  return '<rect class="ui" x="' + (cx - w) + '" y="' + (cy - w) + '" width="' + (2*w) + '" height="' + (2*w) + '" rx="2"/>'
    + '<path class="ui" d="M' + (cx + 3*s) + ' ' + (cy - 9*s) + ' l' + (-7*s) + ' ' + (11*s) + ' h' + (4.4*s)
    + ' l' + (-3.4*s) + ' ' + (8*s) + ' l' + (9*s) + ' ' + (-11.5*s) + ' h' + (-4.6*s) + ' z"/>';
}
function upPanelBox(id, cx, cy, w, h, icon){
  const x = cx - w/2, y = cy - h/2;
  return '<g class="dev updev ubx-g" id="ubg-' + id + '" data-up="' + id + '">'
    + '<rect class="hit" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6"/>'
    + '<rect class="ubx" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6"/>'
    + icon
    + '</g>';
}
/* ---------- 图元 ---------- */
function upBrk(id, x, y, closed, label){
  return '<g class="dev updev ' + (closed ? 'cl' : 'op') + '" data-up="' + id + '">'
    + '<rect class="hit" x="' + (x - 15) + '" y="' + (y - 18) + '" width="30" height="36" rx="3"/>'
    + '<rect class="cb-box" x="' + (x - 10) + '" y="' + (y - 13) + '" width="20" height="26" rx="1.5"/>'
    + '<line class="blade" x1="' + x + '" y1="' + (y + 9) + '" x2="' + x + '" y2="' + (y - 9) + '"/>'
    + (label ? '<text class="lbl val" x="' + (x + 13) + '" y="' + (y - 9) + '" font-size="9.4">' + label + '</text>' : '')
    + '</g>';
}
function upEq(id, x, y, w, h, t1, t2){
  return '<g class="dev updev" data-up="' + id + '">'
    + '<rect class="hit" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="4"/>'
    + '<rect class="upbox" id="upb-' + id + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="4"/>'
    + '<text class="lbl strong" x="' + (x + w/2) + '" y="' + (y + h/2 - 2) + '" text-anchor="middle" font-size="10.7">' + t1 + '</text>'
    + '<text class="lbl val" id="upt-' + id + '" x="' + (x + w/2) + '" y="' + (y + h/2 + 11) + '" text-anchor="middle" font-size="9.4">' + (t2 || '') + '</text>'
    + '</g>';
}
function upLn(x1, y1, x2, y2, lvl, id){
  return '<line class="wire" id="' + id + '" data-lv="' + lvl + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>';
}
function upPl(pts, lvl, id){
  return '<polyline class="wire" id="' + id + '" data-lv="' + lvl + '" points="'
    + pts.map(p => p[0] + ',' + p[1]).join(' ') + '"/>';
}
const LVC = {
  'lv':'#ff5a5a', 'lvB':'#a78bfa',
  'u-ac':'#4ade80', 'u-byp':'#e0a03a',
  'u-dc':'#f5a43c', 'u-bat':'#37c9a0', 'u-mnt':'#59e07a',
  'ch-chw':'#35bdf0', 'ch-chwR':'#6f8fe8', 'ch-cw':'#e2763f', 'ch-cwR':'#d9a24a',
  'vrf-disch':'#ff6b3d', 'vrf-liq':'#f0b73f', 'vrf-suct':'#43c9ea',
  'ah-ret':'#e0763f', 'ah-dry':'#d9a24a', 'ah-sup':'#4fc3e8', 'ah-sec':'#4fd39a',
  'ah-exh':'#8fd3a0', 'ah-spray':'#4fc3e8', 'ah-hot':'#ff6b3d', 'ah-liq':'#f0b73f', 'ah-suc':'#43c9ea'
};
function upLit(id, on){
  const e = document.getElementById(id);
  if (!e) return;
  e.classList.toggle('live', !!on);
  const c = LVC[e.getAttribute('data-lv')];
  if (c) e.style.stroke = on ? c : '';
  if (e.getAttribute('data-lv') === 'u-mnt') e.style.strokeDasharray = on ? '10 7' : '';
}

/* ---------- 单机原理图 ---------- */
function upWrap(str, n){
  const out = [];
  let s = str;
  while (s.length && out.length < 3){
    if (s.length <= n){ out.push(s); s = ''; break; }
    let cut = n;
    for (let i = n; i > Math.floor(n * 0.6); i--){
      if ('，。；、'.indexOf(s[i - 1]) >= 0){ cut = i; break; }
    }
    out.push(s.slice(0, cut));
    s = s.slice(cut);
  }
  while (out.length < 3) out.push('');
  return out;
}
function upFeed(){
  const st = UPST.step, inRun = UPST.dir === 'in';
  if (inRun){
    if (st === 0) return {
      n: 0, dir: 'in', done: 0, cur: -1,
      t: '待机 · 主路逆变供电',
      d: ['负载由逆变器带载，电池浮充。', '需要检修时，按「下一步」或「自动转维修旁路」。', ''],
      next: '下一步：① 转旁路（关逆变器）'
    };
    const s = UPSEQ_IN[st - 1];
    return {
      n: st, dir: 'in', done: st, cur: st - 1,
      t: '进入 ' + st + '/6 · ' + s.t.replace(/^[①②③④⑤⑥]\s*/, ''), d: upWrap(s.d, 22),
      next: st < 6 ? '下一步：' + UPSEQ_IN[st].t : '六步完成 · 已转入维修状态'
    };
  }
  if (st === 6) return {
    n: 0, dir: 'out', done: 0, cur: -1,
    t: '维修中 · 负载由 QBP 供电',
    d: ['UPS 内部已完全无电，可以开门检修。', '恢复按课件顺序：先合输入、合输出，再断 QBP，', '最后才允许逆变开机。'],
    next: '下一步：① 合主路输入 Q1'
  };
  /* 恢复阶段：n 按「已经恢复了几步」正着数，别跟进入阶段反着来 */
  const n = 6 - st;
  const done = UPSEQ_OUT[n - 1];
  const nxt = n < 6 ? UPSEQ_OUT[n] : null;
  return {
    n: n, dir: 'out', done: n, cur: n - 1,
    t: '恢复 ' + n + '/6 · ' + done.t.replace(/^[①②③④⑤⑥]\s*/, ''), d: upWrap(done.d, 22),
    next: nxt ? '下一步：' + nxt.t : '六步完成 · 已恢复主路逆变供电',
    last: n === 5
  };
}
function upBuildSingle(){
  beginBuild();
  const Z = B.z, W = B.w, D = B.d, T = B.t, BUS = B.b;
  const u = upU(), F = upFeed();

  T.push(txt(44, 56, 'UPS5000-E · 500kVA 单机原理', 'strong', null, 13.5));
  T.push(txt(44, 76, '按真机面板排布：旁路 / 主路 / 整流器 / 逆变器 / 电池 / 负载，点图元直接操作', 'val', null, 10));

  /* ===== 面板状态条 ===== */
  Z.push('<rect class="pbar" x="38" y="88" width="984" height="30" rx="4"/>');
  T.push(txt(54, 108, '系统状态', 'strong', null, 11.2));
  T.push('<text class="lbl" id="u-alarm" x="1006" y="108" text-anchor="end" font-size="9.6" fill="#59e07a">● 无当前告警</text>');

  /* ===== 外置维修旁路：机柜外绕行（选配，不影响主图） ===== */
  W.push(upPl([[202,218],[202,138],[896,138],[896,400],[854,400]], 'u-mnt', 'u-mnt'));
  T.push(txt(560, 131, 'QBP 外置维修旁路（选配）', 'val', 'middle', 8.8,
    ' style="paint-order:stroke;stroke:#0b131a;stroke-width:3.6"'));

  /* ===== 机柜内部 ===== */
  Z.push('<rect class="zone" x="38" y="148" width="984" height="544" rx="6"/>');
  T.push(txt(52, 170, 'UPS 机柜内部', 'zone-t', null, 10.2));

  /* 旁路：旁路源 → 静态开关 → 输出汇接 */
  W.push(upLn(234, 250, 490, 250, 'u-ac', 'u-bp1'));
  W.push(upPl([[566,250],[710,250],[710,400]], 'u-byp', 'u-bp2'));
  D.push(upPanelBox('q2', 202, 250, 64, 64, upIcoSine(202, 250, 1), '旁路'));
  D.push(upPanelBox('sts', 528, 250, 76, 56, upIcoSts(528, 250, 1), '静态开关'));

  /* 主路：主路源 → 整流器 →（直流环节）→ 逆变器 → 输出 */
  W.push(upLn(234, 400, 370, 400, 'u-ac', 'u-ac1'));
  W.push(upLn(446, 400, 570, 400, 'u-dc', 'u-dc'));
  W.push(upLn(646, 400, 770, 400, 'u-ac', 'u-inv'));
  D.push(upPanelBox('q1', 202, 400, 64, 64, upIcoSine(202, 400, 1), '主路'));
  D.push(upPanelBox('rect', 408, 400, 76, 56, upIcoRect(408, 400, 1), '整流器'));
  D.push(upPanelBox('inv', 608, 400, 76, 56, upIcoSine(608, 400, 0.9), '逆变器'));

  /* 电池：直接挂在整流与逆变之间的直流环节上（面板上就是这样，没有单独的直流环节） */
  W.push('<path class="wire" id="u-bat" data-lv="u-bat" d="M505 400 V486 M511 400 V486"/>');
  D.push(upPanelBox('qf', 508, 518, 68, 64, upIcoBat(508, 518, 1), '电池'));

  /* 负载 */
  D.push(upPanelBox('load', 810, 400, 80, 64, upIcoLoad(810, 400, 0.94), '负载'));

  /* 名称（统一放在方块下方，与真机面板一致） */
  T.push(txt(202, 300, '旁路', 'strong', 'middle', 10.2));
  T.push(txt(202, 450, '主路', 'strong', 'middle', 10.2));
  T.push(txt(528, 296, '静态开关', 'val', 'middle', 8.6));
  T.push(txt(408, 446, '整流器', 'val', 'middle', 8.6));
  T.push(txt(608, 446, '逆变器', 'val', 'middle', 8.6));
  T.push(txt(810, 452, '负载', 'strong', 'middle', 10.2));
  T.push('<text class="lbl val" id="u-pct" x="810" y="470" text-anchor="middle" font-size="10.6">—</text>');
  T.push('<text class="lbl val" id="u-soc2" x="508" y="572" text-anchor="middle" font-size="10.2">—</text>');

  /* 当前运行方式（对应面板底部那一行） */
  T.push('<text class="lbl strong" id="u-mode2" x="202" y="616" text-anchor="middle" font-size="11.6">主路逆变供电</text>');

  /* 图例 */
  T.push('<circle cx="60" cy="666" r="4" fill="#5ee08a"/><text class="lbl val" x="72" y="670" font-size="8.8">带电运行</text>');
  T.push('<circle cx="176" cy="666" r="4" fill="#e0a03a"/><text class="lbl val" x="188" y="670" font-size="8.8">旁路待机 / 电池放电</text>');
  T.push('<circle cx="376" cy="666" r="4" fill="#33495b"/><text class="lbl val" x="388" y="670" font-size="8.8">无电 / 停机</text>');

  /* ===== 右侧反馈框架 ===== */
  Z.push('<rect class="zone" x="1032" y="148" width="470" height="544" rx="6"/>');
  T.push(txt(1048, 170, '运行状态 / 维修旁路进度', 'zone-t', null, 10.2));

  /* 状态卡 */
  D.push('<g id="upstate">'
    + '<rect class="upstate" id="u-statecard" x="1048" y="182" width="438" height="104" rx="5"/>'
    + '<text class="lbl val" x="1064" y="204" font-size="9.2">当前运行方式</text>'
    + '<text class="lbl strong" id="u-mode" x="1064" y="230" font-size="15">主路逆变供电</text>'
    + '<text class="lbl val" id="u-modesub" x="1064" y="252" font-size="9.6">负载由逆变器供电 · 电池浮充</text>'
    + '<text class="lbl val" id="u-eff" x="1064" y="272" font-size="9.2">效率 —</text>'
    + '</g>');

  /* 开关位置（真机面板上的 Q1/Q2/QOP/QF/QBP，点一下直接分合） */
  T.push(txt(1048, 312, '开关位置 · 点一下直接分合', 'strong', null, 9.6));
  [['q1','Q1 主路'],['q2','Q2 旁路'],['qop','QOP 输出'],['qf','QF 电池'],['qbp','QBP 检修']].forEach(function(c, i){
    const x = 1048 + i * 88;
    D.push('<g class="dev updev" data-up="' + c[0] + '">'
      + '<rect class="hit" x="' + x + '" y="320" width="78" height="30" rx="4"/>'
      + '<rect class="uchip" id="uc-' + c[0] + '" x="' + x + '" y="320" width="78" height="30" rx="4"/>'
      + '<text class="uchip-t" id="uc-' + c[0] + 't" x="' + (x + 39) + '" y="340">' + c[1] + '</text>'
      + '</g>');
  });

  /* 六步反馈 */
  T.push(txt(1048, 382, '维修旁路 · 六步切换', 'strong', null, 10.2));
  T.push('<text class="lbl val" id="u-stepn" x="1486" y="382" text-anchor="end" font-size="9.2">0 / 6</text>');
  T.push(txt(1048, 400, '进：自上而下　恢复：自下而上', 'val', null, 8.6));
  for (let i = 0; i < 6; i++){
    D.push('<rect class="upseg" id="u-seg' + i + '" x="' + (1048 + i * 74) + '" y="412" width="68" height="8" rx="3"/>');
  }
  T.push('<text class="lbl strong" id="u-curstep" x="1048" y="446" font-size="12.6">待机</text>');
  T.push('<text class="lbl val" id="u-cur1" x="1048" y="468" font-size="9.2">—</text>');
  T.push('<text class="lbl val" id="u-cur2" x="1048" y="485" font-size="9.2">—</text>');
  T.push('<text class="lbl val" id="u-cur3" x="1048" y="502" font-size="9.2">—</text>');
  D.push('<line x1="1048" y1="516" x2="1486" y2="516" stroke="#22323f" stroke-width=".9"/>');
  T.push('<text class="lbl" id="u-next" x="1048" y="536" font-size="9" fill="#ffb020">下一步：① 转旁路（关逆变器）</text>');

  T.push(txt(1048, 570, '为什么顺序不能反', 'strong', null, 9.6));
  T.push(txt(1048, 592, '① 先转旁路：负载交给静态旁路，输出不断电', 'val', null, 9));
  T.push(txt(1048, 612, '② 再合 QBP：与旁路同源并列，唯一允许两源相见', 'val', null, 9));
  T.push(txt(1048, 632, '③ 断 QOP 后才断 Q2：先隔离负载，再断旁路电源', 'val', null, 9));
  T.push(txt(1048, 652, '④ 断 Q1 后才断 QF：直流环节转电池，最后整机无电', 'val', null, 9));
  T.push(txt(1048, 674, '顺序反了，中间任何一步都可能让负载失电。', 'dim', null, 9));
  T.push(txt(1048, 698, '六步走完：负载由 QBP 供电，UPS 内部 0V，可开门。', 'val', null, 9));

  endBuild();
}

/* ---------- 并机系统图 ---------- */
function upBuildPar(){
  beginBuild();
  const Z = B.z, W = B.w, D = B.d, T = B.t, BUS = B.b;
  T.push(txt(44, 74, '4 台并机 · 2000kVA（4×500kVA）', 'strong', null, 13));
  T.push(txt(44, 90, '同一并机母线 · 负载均分 · 单机可退出 / 故障 / 再并入', 'val', null, 10.7));

  Z.push('<rect class="zone" x="38" y="104" width="1448" height="596" rx="6"/>');
  T.push(txt(52, 122, '并机系统 · 输出汇流', 'zone-t', null, 10.4));

  UPST.units.forEach((u, i) => {
    const y = 148 + i * 122;
    T.push(txt(48, y + 46, u.name, 'strong', null, 12));
    T.push(txt(48, y + 62, 'UPS' + (i + 1), 'val', null, 7.2));
    W.push(upLn(78, y + 42, 148, y + 42, 'u-ac', 'p-in' + i));
    D.push(upBrk('ub' + i, 162, y + 42, u.qop, '输出'));
    W.push(upLn(178, y + 42, 208, y + 42, 'u-ac', 'p-o' + i));
    D.push('<g class="dev updev" data-up="card' + i + '">'
      + '<rect class="hit" x="208" y="' + y + '" width="884" height="86" rx="5"/>'
      + '<rect class="ucard" id="u-card' + i + '" x="208" y="' + y + '" width="884" height="86" rx="5"/>'
      + '<text class="lbl strong" x="226" y="' + (y + 26) + '" font-size="11.6">UPS-' + (i + 1) + ' · 500kVA</text>'
      + '<text class="lbl" id="u-cs' + i + '" x="226" y="' + (y + 48) + '" font-size="10.4">—</text>'
      + '<text class="lbl val" id="u-ck' + i + '" x="226" y="' + (y + 68) + '" font-size="9.6">—</text>'
      + '<rect x="560" y="' + (y + 28) + '" width="360" height="12" rx="6" fill="#0e1a24" stroke="#2b3f4f" stroke-width=".8"/>'
      + '<rect id="u-cl' + i + '" x="560" y="' + (y + 28) + '" width="0" height="12" rx="6" fill="#3fbfe0"/>'
      + '<text class="lbl val" id="u-cp' + i + '" x="932" y="' + (y + 38) + '" font-size="10.1">0%</text>'
      + '<text class="lbl val" id="u-cb' + i + '" x="560" y="' + (y + 64) + '" font-size="9.4">电池 —</text>'
      + '</g>');
    W.push(upLn(1092, y + 42, 1218, y + 42, 'u-ac', 'p-bus' + i));
  });

  BUS.push('<line class="bus" id="u-mb" x1="1218" y1="138" x2="1218" y2="596" data-lv="u-ac"/>');
  T.push(txt(1226, 130, '并机输出母线 380V', 'val', null, 10.1));
  W.push(upLn(1218, 360, 1292, 360, 'u-ac', 'p-px'));
  D.push(upBrk('pout', 1308, 360, true, '总输出'));
  W.push(upLn(1324, 360, 1368, 360, 'u-ac', 'p-px2'));
  D.push('<g class="dev updev" data-up="pl">'
    + '<rect class="hit" x="1356" y="286" width="128" height="150" rx="5"/>'
    + '<rect class="upbox" id="upb-pl" x="1362" y="300" width="116" height="122" rx="5"/>'
    + '<text class="lbl strong" x="1420" y="326" text-anchor="middle" font-size="10.5">负载</text>'
    + '<text class="lbl" id="u-Pk" x="1420" y="350" text-anchor="middle" font-size="12.4">—</text>'
    + '<text class="lbl val" id="u-Pl" x="1420" y="368" text-anchor="middle" font-size="9.4">—</text>'
    + '<text class="lbl val" id="u-Pn" x="1420" y="386" text-anchor="middle" font-size="9.4">—</text>'
    + '<text class="lbl val" id="u-Pb" x="1420" y="404" text-anchor="middle" font-size="9.1">—</text>'
    + '</g>');

  Z.push('<rect class="zone" x="38" y="714" width="1448" height="96" rx="6"/>');
  T.push(txt(52, 734, '并机运行要点', 'zone-t', null, 9.9));
  T.push(txt(52, 756, '① 并机前必须同源同频同相（同期检测）——不同源的 UPS 直接并母线就是环流', 'val', null, 10.1));
  T.push(txt(52, 774, '② 单机退出：负载均分转移 → 逆变关机 → 断输出 → 脱机；其余机组自动增载，输出不中断', 'val', null, 10.1));
  T.push(txt(52, 792, '③ 单机故障：故障机瞬间脱机，剩余机组 20ms 内承接；冗余不足会过载转旁路', 'val', null, 10.1));
  endBuild();
}
function upBuild(){
  if (UPST.tab === 'single') upBuildSingle(); else upBuildPar();
}

/* ---------- 绘制 ---------- */
function upTxt(sel, v){ const e = document.querySelector(sel); if (e) e.textContent = v; }
/* 顶部状态牌不能只写一句「主路逆变供电」就不管了。
   UPS 输入失压后整台机器是转电池在撑，状态牌必须当场改口，否则跟柜面 LCD 说的不是一回事。 */
function upsPhaseSync(){
  if (CUR !== 'ups') return;
  const ms = UPST.units.map(upMode);
  const nBat = ms.filter(m => m === 'bat').length;
  const nInv = ms.filter(m => m === 'inv').length;
  const nOff = ms.filter(m => m === 'off' || m === 'fault').length;
  const soc = Math.min.apply(null, UPST.units.map(u => u.soc));
  if (nBat === 4)      phase('电池放电 · 主路市电中断', '4 台全由电池经逆变带载，输出不掉电 · 最低 SOC ' + soc.toFixed(0) + '%', 'warn');
  else if (nBat > 0)   phase('部分 UPS 转电池', nBat + ' 台电池放电 · 其余主路逆变', 'warn');
  else if (nOff === 4) phase('全部停机 · 负载失电', '逆变器与旁路均无输出', 'bad');
  else if (nInv === 4) phase('主路逆变供电', '4 台双变换运行，整流器由低压馈线供电', 'ok');
  else phase('UPS 混合运行', '逆变 ' + nInv + ' 台 · 电池 ' + nBat + ' 台 · 停 ' + nOff + ' 台', 'warn');
}

function upPaintSingle(){
  const u = upU(), L = upLive(u), m = upMode(u);
  if (!document.getElementById('u-mode2')) return;

  /* 回路 */
  upLit('u-bp1', L.bypIn);
  upLit('u-ac1', L.acIn);
  upLit('u-dc', L.dc);
  upLit('u-inv', L.invOut);
  upLit('u-bat', L.bat);
  const bl = document.getElementById('u-bat');
  if (bl) bl.style.stroke = m === 'bat' ? '#f0a63c' : '';
  upLit('u-mnt', L.mnt);
  /* 静态开关之后那段旁路：导通才算带电，仅备用时是待机色 */
  const bp2 = document.getElementById('u-bp2');
  if (bp2){
    bp2.classList.toggle('live', L.stsOut);
    bp2.classList.remove('hot');
    bp2.style.stroke = L.stsOut ? '#4ade80' : '';
  }

  /* 方块状态 */
  const box = (id, cls) => {
    const e = document.getElementById('ubg-' + id);
    if (e) e.setAttribute('class', 'dev updev ubx-g ' + (cls || ''));
  };
  box('q2', L.bypIn ? 'on' : 'off');
  box('q1', L.acIn ? 'on' : 'off');
  box('sts', L.stsOut ? 'on' : L.bypIn ? 'sb' : 'off');
  box('rect', L.rect ? 'on' : 'off');
  box('inv', L.invOut ? 'on' : 'off');
  box('qf', m === 'bat' ? 'dis' : L.bat ? 'on' : 'off');
  box('load', L.load ? 'on' : 'alm');

  upTxt('#u-mode2', UPMODE_LB[m]);
  upTxt('#u-pct', (upUnitKW(u) / 450 * 100).toFixed(1) + '%');
  upTxt('#u-soc2', u.soc.toFixed(0) + '% · ' + Math.round(u.soc * 0.75) + 'min');
  upTxt('#u-alarm', u.fault ? '● 1 条告警' : '● 无当前告警');
  const al = document.getElementById('u-alarm');
  if (al) al.setAttribute('fill', u.fault ? '#ff5b5b' : '#59e07a');

  /* 开关位置 chips */
  const chip = (k, on, t) => {
    const r = document.getElementById('uc-' + k);
    if (r) r.setAttribute('class', 'uchip ' + (on ? 'cl' : 'op'));
    upTxt('#uc-' + k + 't', t);
  };
  chip('q1', u.q1, u.q1 ? 'Q1 合' : 'Q1 分');
  chip('q2', u.q2, u.q2 ? 'Q2 合' : 'Q2 分');
  chip('qop', u.qop, u.qop ? 'QOP 合' : 'QOP 分');
  chip('qf', u.qf, u.qf ? 'QF 合' : 'QF 分');
  chip('qbp', u.qbp, u.qbp ? 'QBP 合' : 'QBP 分');

  upTxt('#u-mode', UPMODE_LB[m]);
  upTxt('#u-modesub', m === 'inv' ? '负载由逆变器供电 · 电池浮充'
    : m === 'par' ? '旁路与维修旁路同源并列 · 断 QBP 后才许开逆变'
    : m === 'bat' ? '市电失压 · 电池经逆变器带载'
    : m === 'byp' ? '逆变停运 · 负载走静态旁路'
    : m === 'maint' ? '整机隔离 · 负载由外置维修旁路供电'
    : m === 'fault' ? '故障脱机 · 输出已断开' : '输出开关分位 · 负载失电');
  const effv = (m === 'inv' || m === 'par') ? '96.2' : m === 'bat' ? '94.8' : m === 'byp' ? '98.6' : '';
  upTxt('#u-eff', (effv ? '效率 ' + effv + '%' : '效率 —') + '　·　' + (L.dc ? '直流环节 540V' : '直流环节 0V'));
  const card = document.getElementById('u-statecard');
  if (card) card.setAttribute('class', 'upstate ' + (m === 'inv' ? 'ok' : m === 'bat' ? 'bat' : (m === 'maint' || m === 'par') ? 'maint' : m === 'fault' ? 'fault' : 'idle'));
  updateUpSteps();

  if (UPST._tk){ clearInterval(UPST._tk); UPST._tk = null; }
  if (m === 'bat'){
    UPST._tk = setInterval(() => {
      const uu = upU();
      if (upMode(uu) !== 'bat'){ clearInterval(UPST._tk); UPST._tk = null; return; }
      uu.soc = Math.max(0, uu.soc - 0.35);
      upTxt('#u-soc2', uu.soc.toFixed(0) + '% · ' + Math.round(uu.soc * 0.75) + 'min');
      if (uu.soc <= 0){ clearInterval(UPST._tk); UPST._tk = null; upTxt('#u-mode', '电池耗尽 · 输出中断'); }
    }, 1400);
  }
}
function upPaintPar(){
  const kw = upKW(), n = upRunCount(), ld = upLoadCount();
  const share = ld ? 100 / ld : 0;
  UPST.units.forEach((u, i) => {
    const m = upMode(u), on = u.online && !u.fault && m !== 'off' && m !== 'maint';
    upLit('p-in' + i, upGrid(u));
    upLit('p-o' + i, on);
    upLit('p-bus' + i, on);
    const uk = upUnitKW(u);
    const over = uk > 450.5;
    const card = document.getElementById('u-card' + i);
    if (card) card.setAttribute('class', 'ucard ' + (u.fault ? 'fault' : over ? 'over' : on ? 'run' : 'idle'));
    const g = document.querySelector('[data-up="ub' + i + '"]');
    if (g){ g.classList.toggle('cl', u.qop); g.classList.toggle('op', !u.qop); }
    const tail = u.fault ? ' · 故障脱机' : on ? ' · 在并机' : u.online ? ' · 已脱机' : ' · 未在并机';
    upTxt('#u-cs' + i, UPMODE_LB[m] + tail);
    upTxt('#u-ck' + i,
      uk.toFixed(0) + ' kW　' + (uk / 450 * 100).toFixed(0) + '%' + (over ? '　⚠ 过载' : '')
      + '　·　' + (on ? '50.00Hz' : '——'));
    const bar = document.getElementById('u-cl' + i);
    if (bar){
      bar.setAttribute('width', Math.max(0, 360 * Math.min(1, uk / 450)));
      bar.setAttribute('fill', over ? '#ff7a3d' : '#3fbfe0');
    }
    /* 份额标注：按实际在带载的台数算，关机的机器不显示份额 */
    upTxt('#u-cp' + i, uk > 0 && ld ? share.toFixed(ld === 3 ? 1 : 0) + '%' : '—');
    upTxt('#u-cb' + i, '电池 SOC ' + u.soc.toFixed(0) + '%　·　' + (u.fault ? '故障' : '正常'));
  });
  const bus = document.getElementById('u-mb');
  if (bus) bus.classList.toggle('live', n > 0);
  upLit('p-px', n > 0); upLit('p-px2', n > 0);
  const lb = document.getElementById('upb-pl'); if (lb) lb.setAttribute('class', 'upbox ' + (n ? 'on' : ''));
  upTxt('#u-Pk', n ? kw.toFixed(0) + ' kW' : '0 kW');
  upTxt('#u-Pl', '负载率 ' + (n ? UPST.load : 0) + '%');
  upTxt('#u-Pn', ld ? ld + ' 台均分 · ' + (kw / ld).toFixed(0) + 'kW' : '无机组带载');
  upTxt('#u-Pb', !n ? '⚠ 输出中断'
    : Math.round(kw / ld) > 450 ? '⚠ 过载'
    : n >= 3 ? 'N+1 满足'
    : '⚠ 冗余不足');
}
function upPaint(){
  if (UPST.tab === 'single') upPaintSingle(); else upPaintPar();
  upTxt('#uN1', String(upRunCount()));
  upTxt('#uN2', UPST.load + '%');
  upTxt('#uN3', String(Math.round(upU().soc * 0.75)));
  upTxt('#uEff', upMode(upU()) === 'byp' ? '98.6' : '96.2');
  upsPhaseSync();
}

/* ---------- 操作 ---------- */
function upOk(msg, why){ popup({ kind:'deny', title:'操作被闭锁', rows:[{ k:'原因', v: msg }], why: why }); log('✖ ' + msg, 'err'); }
function upToggle(k){
  const u = upU(), L = upLive(u);
  if (k === 'rect'){
    if (!u.q1){ upOk('主路输入开关 Q1 在分位', '整流器没有交流输入，启动不了。先合 Q1，再启整流器。'); return; }
    u.rect = !u.rect;
    log(u.rect ? '▶ 启动整流器：软启建压，直流环节升至 540V，电池转浮充' : '■ 停整流器：直流环节转由电池支撑（若 QF 合位）', u.rect ? 'ok' : 'warn');
  } else if (k === 'inv'){
    if (!u.inv && u.qbp){
      upOk('外置维修旁路 QBP 还在合位，禁止启动逆变器',
        'QBP 直接把市电接到负载母线上。此时逆变开机，等于让逆变输出与市电在同一母线上并列 —— 两个源相位和幅值不可能完全一致，环流会直接把功率模块炸掉。'
        + '正确顺序（UPS5000-E 外置维修旁路 → 逆变）：①合主路 ②合旁路 ③合输出 ④断 QBP ⑤逆变开机 ⑥合电池。');
      return;
    }
    if (!u.inv && !L.dc){ upOk('直流环节无电压', '逆变器要有直流环节才能建压：整流器运行，或电池开关 QF 合位。'); return; }
    u.inv = !u.inv;
    if (u.inv) u.byp = false;
    else if (L.bypIn) u.byp = true;
    log(u.inv ? '▶ 启动逆变器：DC→AC 建压，输出跟踪旁路同期'
      : (L.bypIn ? '■ 关逆变器：静态旁路自动接管，负载不断电（此时已是旁路供电）'
                 : '■ 关逆变器：旁路无电，负载将失电'), u.inv ? 'ok' : (L.bypIn ? 'warn' : 'err'));
  } else if (k === 'sts'){
    if (!L.bypIn){ upOk('旁路输入无电', '静态旁路要有旁路电源才能导通，否则转过去就是断电。'); return; }
    u.byp = !u.byp; if (u.byp) u.inv = false;
    log(u.byp ? '▶ 强制转旁路：可控硅导通，负载改由旁路供电' : '▶ 退出旁路：需逆变器建压并同期', u.byp ? 'warn' : 'ok');
  } else if (k === 'q1'){
    if (!upGrid(u) && !u.q1){ upOk('主路市电无压', '进线侧没有电压，合闸只是空合；先恢复市电。'); return; }
    u.q1 = !u.q1; if (!u.q1) u.rect = false;
    log(u.q1 ? '合 Q1 主路输入开关' : '分 Q1 主路输入开关（整流器随之停机）', 'step');
  } else if (k === 'q2'){
    if (!upGrid(u) && !u.q2){ upOk('旁路市电无压', '旁路进线无压，合闸无意义。'); return; }
    u.q2 = !u.q2; if (!u.q2) u.byp = false;
    log(u.q2 ? '合 Q2 旁路输入开关' : '分 Q2 旁路输入开关（静态旁路退出）', 'step');
  } else if (k === 'qop'){
    if (!u.qop && !L.conv && !u.qbp){ upOk('UPS 无输出且维修旁路未合', '此时合 QOP 等于把负载接到没电的源上——负载会瞬间失电。'); return; }
    u.qop = !u.qop;
    log(u.qop ? '合 QOP 输出开关' : '分 QOP 输出开关', 'step');
  } else if (k === 'qbp'){
    if (!u.qbp && !upGrid(u)){ upOk('维修旁路无源', '外置维修旁路取自旁路电源，市电无压时合闸没有意义。'); return; }
    if (!u.qbp && L.conv && u.qop && !u.byp){
      upOk('逆变仍在带载，不允许直接合维修旁路',
        '正确顺序：先「转旁路」把负载交出去（关逆变 / 静态旁路导通），再合 QBP。否则维修旁路与逆变输出不同步，合闸瞬间等于非同期并列。');
      return;
    }
    u.qbp = !u.qbp;
    log(u.qbp ? '合 QBP 外置维修旁路：负载与静态旁路短时并列' : '分 QBP 外置维修旁路', u.qbp ? 'warn' : 'step');
  } else if (k === 'qf'){
    u.qf = !u.qf;
    log(u.qf ? '合 QF 电池开关：直流环节由电池建立，监控上电' : '分 QF 电池开关：电池退出，直流环节失去后备', 'step');
  }
  upPaint();
}

const UPSEQ_IN = [
  { t:'① 转旁路（关逆变器）', d:'负载由逆变器切到静态旁路，输出不中断；UPS 仍带电，只是不带载', f:u => { u.inv = false; u.byp = !!(u.q2 && upGrid(u)); } },
  { t:'② 合外置维修旁路 QBP', d:'维修旁路与静态旁路短时并列，负载双路供电——这是唯一允许两个源相见的瞬间', f:u => { u.qbp = true; } },
  { t:'③ 断输出开关 QOP', d:'负载全部转由维修旁路，UPS 输出与负载隔离', f:u => { u.qop = false; } },
  { t:'④ 断旁路输入 Q2', d:'静态旁路失电，UPS 与旁路电源隔离', f:u => { u.q2 = false; u.byp = false; } },
  { t:'⑤ 断主路输入 Q1', d:'整流器停机，直流环节转由电池支撑（面板仍有显示）', f:u => { u.q1 = false; u.rect = false; } },
  { t:'⑥ 断电池开关 QF', d:'直流环节失电，UPS 内部完全无电，可以开门检修', f:u => { u.qf = false; } }
];
/* 恢复顺序严格按华为 UPS5000-E 课件 §四「单机 UPS 外置维修旁路 → 逆变」：
   ①合主路 ②合旁路（UPS 旁路运行）③合输出（负载双路同源并列）④**断外置维修旁路**
   ⑤逆变开机 ⑥合电池。
   第 ④ 步绝不能放到第 ⑤ 步之后：QBP 合着就开逆变，等于让逆变输出与市电
   在同一负载母线上非同期并列，相位/幅值不可能一致，环流会直接炸机。 */
const UPSEQ_OUT = [
  { t:'① 合主路输入 Q1', d:'整流器软启，直流环节建立，监控面板自检完成；此时 UPS 仍未带载', f:u => { u.q1 = true; u.rect = upGrid(u); } },
  { t:'② 合旁路输入 Q2', d:'静态旁路有压，UPS 转旁路运行；旁路与维修旁路同源同相，允许并列', f:u => { u.q2 = true; } },
  { t:'③ 合输出开关 QOP', d:'负载恢复双路供电：静态旁路 + 外置维修旁路。两路必须同源，否则不许并列', f:u => { u.qop = true; u.byp = true; } },
  { t:'④ 断外置维修旁路 QBP', d:'先合后断：负载已由 UPS 静态旁路接住，维修旁路这才允许退出并失电', f:u => { u.qbp = false; } },
  { t:'⑤ 逆变开机', d:'维修旁路已无电，逆变与静态旁路同步跟踪，同相同频同幅后接管负载', f:u => { u.inv = true; u.byp = false; } },
  { t:'⑥ 合电池开关 QF', d:'恢复浮充与后备能力，UPS 回到完整双变换运行状态', f:u => { u.qf = true; } }
];
function upStep(){
  const u = upU();
  if (UPST.dir === 'in'){
    const s = UPSEQ_IN[UPST.step];
    if (!s){ UPST.dir = 'out'; UPST.step = 6; return; }
    s.f(u); UPST.step++;
    log('【' + UPST.step + '/6】' + s.t + ' — ' + s.d, 'step');
    if (UPST.step >= 6){ UPST.dir = 'out'; UPST.step = 6; log('✔ 已转入维修旁路：负载由 QBP 带电，UPS 可整机停运检修', 'ok'); }
  } else {
    if (UPST.step <= 0){ UPST.dir = 'in'; UPST.step = 0; return; }
    const s = UPSEQ_OUT[6 - UPST.step];
    s.f(u); UPST.step--;
    log('【恢复 ' + (6 - UPST.step) + '/6】' + s.t + ' — ' + s.d, 'step');
    if (UPST.step <= 0){ UPST.dir = 'in'; UPST.step = 0; log('✔ 恢复完成：负载重新由逆变器供电', 'ok'); }
  }
  upPaint(); updateUpSteps(); SYS.ups.build(); SYS.ups.paint();
}
/* 一键自动转维修旁路：连续走完六步，负载全程不断电 */
let upAmTimer = null;
function upAutoMaint(){
  if (upAmTimer){ clearInterval(upAmTimer); upAmTimer = null; log('■ 自动切换已停止（停在当前步）', 'dim'); return; }
  if (upSeqTimer){ clearInterval(upSeqTimer); upSeqTimer = null; UPST.auto = false; }
  const u = upU();
  if (!upGrid(u) && !u.qbp){
    upOk('市电无压，转不过去', '外置维修旁路取自旁路电源；市电无压时合 QBP 等于把负载接到没电的源上，负载会直接失电。');
    return;
  }
  if (UPST.dir === 'out' && UPST.step === 6){
    log('已在维修旁路状态：负载由 QBP 供电。要恢复请点「自动演示」或逐步合回', 'dim');
    return;
  }
  if (UPST.dir === 'out'){
    log('正在恢复途中，先用「复位」回到正常状态再试', 'dim');
    return;
  }
  log('▶ 自动转维修旁路：六步连续执行，负载全程不断电', 'seg');
  upAmTimer = setInterval(() => {
    if (CUR !== 'ups' || UPST.tab !== 'single'){ clearInterval(upAmTimer); upAmTimer = null; return; }
    upStep();
    if (UPST.dir === 'out'){ clearInterval(upAmTimer); upAmTimer = null; }
  }, 900);
}
let upSeqTimer = null;
function upAuto(){
  if (upSeqTimer){ clearInterval(upSeqTimer); upSeqTimer = null; UPST.auto = false; log('■ 自动演示已停止', 'dim'); return; }
  UPST.auto = true; log('▶ 自动演示：进入维修旁路 → 再恢复', 'seg');
  upSeqTimer = setInterval(() => {
    if (CUR !== 'ups' || UPST.tab !== 'single'){ clearInterval(upSeqTimer); upSeqTimer = null; UPST.auto = false; return; }
    upStep();
    if (UPST.dir === 'in' && UPST.step === 0){
      clearInterval(upSeqTimer); upSeqTimer = null; UPST.auto = false;
      log('✔ 自动演示结束：一个完整的检修—恢复循环', 'ok');
    }
  }, 1500);
}
function upSeqReset(){
  if (upSeqTimer){ clearInterval(upSeqTimer); upSeqTimer = null; UPST.auto = false; }
  if (upAmTimer){ clearInterval(upAmTimer); upAmTimer = null; }
  Object.assign(upU(), { q1:true, q2:true, qop:true, qbp:false, qf:true, rect:true, inv:true, byp:false, fault:false, online:true, soc:96 });
  UPST.dir = 'in'; UPST.step = 0; UPST.gridA = true; UPST.gridB = true;
  UPST.srcMode.A = 'auto'; UPST.srcMode.B = 'auto';
  log('════ 复位：UPS 恢复主路逆变供电 ════', 'seg');
  SYS.ups.build(); upPaint(); updateUpSteps();
}
/* 右侧反馈框架：六段进度 + 当前步 + 下一步（不再在底部重复一份列表） */
function updateUpSteps(){
  const F = upFeed();
  const n = document.getElementById('u-stepn');
  if (n) n.textContent = F.n + ' / 6';
  const t = document.getElementById('u-curstep');
  if (t) t.textContent = F.t;
  ['u-cur1', 'u-cur2', 'u-cur3'].forEach((id, i) => {
    const e = document.getElementById(id);
    if (e) e.textContent = F.d[i] || '';
  });
  const nx = document.getElementById('u-next');
  if (nx){
    if (F.last){
      nx.textContent = '⚠ 还差一步：合电池 QF 才算完整恢复';
      nx.setAttribute('fill', '#ff5b5b');
    } else {
      nx.textContent = F.next;
      nx.setAttribute('fill', '#ffb020');
    }
  }
  for (let i = 0; i < 6; i++){
    const s = document.getElementById('u-seg' + i);
    if (!s) continue;
    /* 进度条始终表示「已经走了几步」：进入正着涨，恢复也正着涨（不再倒着退） */
    let st = '';
    if (i < F.n) st = 'done';
    else if (i === F.n && F.n > 0 && F.n < 6) st = 'on';
    s.setAttribute('class', 'upseg' + (st ? ' ' + st : ''));
  }
}
/* ---------- 并联操作 ---------- */
function upParaAll(on){
  let d = 0;
  UPST.units.forEach((u, i) => {
    setTimeout(() => {
      if (on){
        u.online = true; u.fault = false; u.q1 = true; u.q2 = true; u.qf = true; u.rect = true;
        log((i+1) + '# 并机开机：整流建压 → 逆变建压 → 同期检测 → 合输出并入母线', 'step');
        setTimeout(() => { u.inv = true; u.qop = true; upPaint(); }, 300);
      } else {
        u.inv = false; u.qop = false; u.online = false;
        log((i+1) + '# 解列关机：负载转移 → 逆变关机 → 断输出', 'step');
      }
      upPaint();
      if (i === UPST.units.length - 1)
        setTimeout(() => log(on ? '✔ 4 台全部并入，负载均分' : '✔ 全部解列，输出中断', on ? 'ok' : 'warn'), 500);
    }, d);
    d += 560;
  });
}
function upParaUnit(i, act){
  const u = UPST.units[i];
  if (act === 'out'){
    if (!u.online || u.fault){ log((i+1) + '# 已不在并机系统内', 'dim'); return; }
    u.online = false; u.inv = false; u.qop = false;
    log((i+1) + '# 退出并机：本机负载向其余机组转移 → 逆变关机 → 断输出', 'step');
    if (upRunCount() === 0) log('⚠ 最后一台退出 → 并机母线失压，负载断电', 'err');
  } else if (act === 'in'){
    if (u.online && !u.fault){ log((i+1) + '# 已在并机中', 'dim'); return; }
    u.online = true; u.fault = false; u.q1 = true; u.q2 = true; u.qf = true; u.rect = true;
    log((i+1) + '# 重新并入：整流/逆变建压 → 同期跟踪母线 → 合输出，负载重新均分', 'step');
    setTimeout(() => { u.inv = true; u.qop = true; upPaint(); }, 500);
  } else if (act === 'fault'){
    u.fault = true; u.inv = false; u.qop = false;
    log((i+1) + '# 逆变故障跳机 → 该机脱机，剩余机组 20ms 内承接负载', 'err');
    if (upRunCount() < 3) log('⚠ 可用台数不足 3 台，N+1 冗余已破，剩余机组接近满载', 'warn');
  } else if (act === 'reset'){
    u.fault = false; u.online = true;
    log((i+1) + '# 故障复位，可重新并入', 'ok');
  }
  upPaint();
}

/* ---------- console ---------- */
function upConsole(){
  if (UPST.tab === 'single'){
    return '<div class="cblock" style="flex:0 0 296px"><div class="pnl" style="flex:1 1 auto">'
      + '<div class="pnl-hd"><span class="dot"></span><h3>看哪一台 / 负载</h3><span class="tag">UNIT</span></div>'
      + '<div class="cbody" style="gap:8px">'
      + '<div class="seg" id="upPane"><button data-pane="single" class="on">单机原理</button><button data-pane="par">并机系统</button></div>'
      + '<div class="seg" id="upSeg">' + UPST.units.map((u, i) =>
          '<button data-u="' + i + '" class="' + (i === UPST.sel ? 'on' : '') + '">' + (i+1) + '#</button>').join('') + '</div>'
      + '<div class="ctl"><span>单机负载</span><input type="range" id="upLdR" min="10" max="100" value="' + UPST.load + '"><b id="upLdV">' + UPST.load + '%</b></div>'
      + '<div style="font:400 9px/1.55 var(--mono);color:#52667a">点图中 <b>整流器 / 逆变器 / 静态旁路</b> 直接启停<br>点 <b>Q1 Q2 QOP QBP QF</b> 直接分合</div>'
      + '</div></div></div>'
      + '<div class="cblock" style="flex:1 1 auto"><div class="pnl" style="flex:1 1 auto">'
      + '<div class="pnl-hd"><span class="dot"></span><h3>维修旁路 · 操作</h3><span class="tag">SEQUENCE</span></div>'
      + '<div class="cbody" style="gap:8px;align-items:center;justify-content:center">'
      + '<div class="seg" style="width:100%;max-width:520px"><button id="upNext" style="height:26px">下一步 →</button><button id="upAuto" style="height:26px">自动演示</button><button id="upRst" style="height:26px">复位</button></div>'
      + '<button class="gbtn" id="upAM" style="width:100%;max-width:520px;height:30px;font-size:11.5px">⟳ 自动转维修旁路（一键六步）</button>'
      + '<div id="upTip" style="max-width:520px;text-align:center;font:400 9px/1.6 var(--mono);color:#6e8798">进：转旁路 → 合 QBP → 断 QOP → 断 Q2 → 断 Q1 → 断 QF　·　恢复严格反向</div>'
      + '</div></div></div>'
      + '<div class="cblock" style="flex:0 0 208px"><div class="pnl" style="flex:1 1 auto">'
      + '<div class="pnl-hd"><span class="dot"></span><h3>故障模拟</h3><span class="tag">TEST</span></div>'
      + '<div class="cbody" style="gap:6px">'
      + '<button class="gbtn" id="upGA">A 路失电 / 恢复</button>'
      + '<button class="gbtn" id="upGB">B 路失电 / 恢复</button>'
      + '<button class="gbtn stop" id="upFault">逆变故障跳旁路</button>'
      + '</div></div></div>';
  }
  return '<div class="cblock" style="flex:0 0 280px"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>查看方式</h3><span class="tag">VIEW</span></div>'
    + '<div class="cbody" style="gap:8px">'
    + '<div class="seg" id="upPane"><button data-pane="single">单机原理</button><button data-pane="par" class="on">并机系统</button></div>'
    + '<div class="ctl"><span>总负载</span><input type="range" id="upLdR" min="10" max="100" value="' + UPST.load + '"><b id="upLdV">' + UPST.load + '%</b></div>'
    + '<div style="font:400 9px/1.55 var(--mono);color:#52667a">点任意机组卡片 = 选中，再看单机细节<br>总容量 2000kVA · 负载按<b>在带载台数</b>均分</div>'
    + '</div></div></div>'
    + '<div class="cblock" style="flex:1 1 auto"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>并机操作 · 逐台</h3><span class="tag">PARALLEL</span></div>'
    + '<div class="cbody" style="gap:7px">'
    + '<div class="seg"><button id="upAllOn">并机开机</button><button id="upAllOff">并机关机</button></div>'
    + '<div class="urow">' + UPST.units.map((u, i) =>
        '<div class="ur"><b>' + (i+1) + '#</b>'
        + '<button data-pu="' + i + '" data-a="in">投入</button>'
        + '<button data-pu="' + i + '" data-a="out">退出</button>'
        + '<button data-pu="' + i + '" data-a="fault">故障</button>'
        + '<button data-pu="' + i + '" data-a="reset">复位</button></div>').join('')
    + '</div></div></div></div>';
}
function upBind(){
  const pane = document.getElementById('upPane') || document.getElementById('upPane2');
  if (pane) pane.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (UPST._tk){ clearInterval(UPST._tk); UPST._tk = null; }
    UPST.tab = b.dataset.pane;
    const s = SYS.ups;
    document.getElementById('console').innerHTML = s.console();
    s.bindConsole(); s.build(); s.paint();
  });
  const seg = document.getElementById('upSeg');
  if (seg) seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    UPST.sel = +b.dataset.u;
    Array.from(seg.children).forEach(x => x.classList.toggle('on', x === b));
    SYS.ups.build(); SYS.ups.paint();
  });
  const lr = document.getElementById('upLdR') || document.getElementById('upLdR2');
  if (lr) lr.addEventListener('input', () => {
    UPST.load = +lr.value;
    const v = document.getElementById('upLdV') || document.getElementById('upLdV2'); if (v) v.textContent = UPST.load + '%';
    SYS.ups.paint();
  });
  updateUpSteps();
  const am = document.getElementById('upAM'); if (am) am.onclick = upAutoMaint;
  const n = document.getElementById('upNext'); if (n) n.onclick = upStep;
  const a = document.getElementById('upAuto'); if (a) a.onclick = upAuto;
  const r = document.getElementById('upRst'); if (r) r.onclick = upSeqReset;
  const ga = document.getElementById('upGA');
  if (ga) ga.onclick = () => {
    UPST.srcMode.A = 'manual';
    UPST.gridA = !UPST.gridA;
    log(UPST.gridA ? 'A 路市电恢复：整流器自动重启，电池转浮充' : 'A 路市电失压：1#/2# 转电池放电，输出不中断', UPST.gridA ? 'ok' : 'warn');
    SYS.ups.paint();
  };
  const gb = document.getElementById('upGB');
  if (gb) gb.onclick = () => {
    UPST.srcMode.B = 'manual';
    UPST.gridB = !UPST.gridB;
    log(UPST.gridB ? 'B 路市电恢复' : 'B 路市电失压：3#/4# 转电池放电', UPST.gridB ? 'ok' : 'warn');
    SYS.ups.paint();
  };
  const f = document.getElementById('upFault');
  if (f) f.onclick = () => {
    const u = upU(); u.inv = false; u.byp = true;
    log((u.id+1) + '# 逆变故障 → 自动转静态旁路，负载不间断；旁路无电则转电池', 'err');
    SYS.ups.paint();
  };
  const allOn = document.getElementById('upAllOn'); if (allOn) allOn.onclick = () => upParaAll(true);
  const allOff = document.getElementById('upAllOff'); if (allOff) allOff.onclick = () => upParaAll(false);
  document.querySelectorAll('[data-pu]').forEach(b => b.onclick = () => upParaUnit(+b.dataset.pu, b.dataset.a));
}

/* ---------- 注册 ---------- */
regSys('ups', {
  ic: 'UPS', icSub: '500kVA',
  name: 'UPS 不间断电源 · 4 台并机',
  desc: '2N 双路 · 4000kVA 并机 · 维修旁路六步仿真',
  hudT: 'UPS5000-E · 整流 / 逆变 / 静态旁路',
  hudS: 'Q1 主路 · Q2 旁路 · QOP 输出 · QBP 外置维修旁路 · QF 电池',
  tip:'点 <b>整流器 / 逆变器 / 静态旁路</b> 启停 · 点开关分合 · 下面「下一步」走六步维修旁路 · 切「并机系统」做单机退出 / 故障 / 并入',
  vb: { w:1540, h:830 },
  cells: [
    { id:'uN1', lb:'并机台数', un:'台', v:'4' },
    { id:'uN2', lb:'总负载率', un:'', v:'62%' },
    { id:'uN3', lb:'电池后备', un:'min', v:'72' },
    { id:'uEff', lb:'系统效率', un:'%', v:'96.2' }
  ],
  consts: [
    { v:'380V', t:'输入输出' },
    { v:'540V', t:'直流环节' },
    { v:'96.2%', t:'双变换效率' },
    { v:'73min', t:'满载后备' },
    { v:'20ms', t:'故障切换' }
  ],
  build: upBuild,
  paint: upPaint,
  console: upConsole,
  bindConsole: upBind,
  phase0: ['主路逆变供电', '4 台并机运行，负载均分，电池浮充'],
  onEnter: () => { if (UPST._tk){ clearInterval(UPST._tk); UPST._tk = null; } },
  onClick: e => {
    const g = e.target.closest('[data-up]');
    if (!g) return false;
    const k = g.dataset.up;
    if (k.indexOf('card') === 0){
      UPST.sel = +k.slice(4);
      log('已选中 UPS-' + (UPST.sel+1) + '（左栏「单机原理」看内部拓扑）', 'dim');
      return true;
    }
    if (k.indexOf('ub') === 0){
      const i = +k.slice(2);
      UPST.units[i].qop = !UPST.units[i].qop;
      log((i+1) + '# 输出开关 ' + (UPST.units[i].qop ? '合' : '分'), 'step');
      upPaint(); return true;
    }
    if (k === 'load'){ upToggle('qop'); return true; }
    if (k === 'pl' || k === 'bat' || k === 'pout') return true;
    upToggle(k);
    return true;
  }
});

/* ==================== 19. 0.4kV 低压配电 · 双路 / 变压器 / 母联 / UPS / 列头柜 / 机柜 ==================== */
const LVST = {
  srcA: true, srcB: true,          /* 10kV 进线有压（仅 srcMode=manual 时生效） */
  srcMode: { A: 'auto', B: 'auto' }, /* auto = 跟随中压母线实际带电；manual = 本页按钮强制模拟 */
  hvA: true, hvB: true,            /* 10kV 馈线断路器 1AH12 / 2AH12 合位 */
  t1: { trip:false, temp:62, fan:true, door:false, alarm:false },
  t2: { trip:false, temp:61, fan:true, door:false, alarm:false },
  qf1: true, qf2: true, tie: false,
  auto: 'auto',
  lost: 0, back: 0,
  fd: {},                          /* 馈线开关 */
  ups: [true, true, true, true],   /* 4 台 UPS 逆变运行 */
  soc: [96, 96, 96, 96],
  _tk: null
};

/* 馈线柜：每段 4 面，2 面 UPS 输入 + 冷冻站 + 空调动力 */
const LVFDR = [
  { id:'1AA2', nm:'UPS-1 输入', amp:'400A', x:200, side:'A', to:'ups0' },
  { id:'1AA3', nm:'UPS-2 输入', amp:'400A', x:320, side:'A', to:'ups1' },
  { id:'1AA4', nm:'冷冻站',     amp:'630A', x:440, side:'A', to:'ch' },
  { id:'1AA5', nm:'空调动力',   amp:'400A', x:560, side:'A', to:'ahu' },
  { id:'2AA2', nm:'UPS-3 输入', amp:'400A', x:1040, side:'B', to:'ups2' },
  { id:'2AA3', nm:'UPS-4 输入', amp:'400A', x:1160, side:'B', to:'ups3' },
  { id:'2AA4', nm:'冷冻站',     amp:'630A', x:1280, side:'B', to:'ch' },
  { id:'2AA5', nm:'空调动力',   amp:'400A', x:1400, side:'B', to:'ahu' }
];
LVFDR.forEach(f => { LVST.fd[f.id] = true; });

/* 10kV 侧有没有电，默认以中压母线的实际求解结果为准。
   上一版这里写的是恒 true 的 LVST.srcA —— 结果中压柴发进线柜一分、两段母线全黑，
   切到低压页却还是一片红：母线带电、馈线带电、UPS 有输入，跟现场完全不符。
   中压没电，10kV 馈线 1AH12/2AH12 的电源侧就是 0kV，这一层不需要再"模拟"。 */
function lvSrcLive(side){
  if (LVST.srcMode[side] === 'manual') return side === 'A' ? LVST.srcA : LVST.srcB;
  return !!(ST.bus[side] && ST.bus[side].live);
}
function lvHV(side){ return lvSrcLive(side) && (side === 'A' ? LVST.hvA : LVST.hvB); }
function lvT(side){ return side === 'A' ? LVST.t1 : LVST.t2; }
function lvInQ(side){ return side === 'A' ? LVST.qf1 : LVST.qf2; }
/* 本段「电源侧」是否有压：10kV 有压 + 馈线合位 + 干变未故障 + 进线开关合位。
   只看电源侧，绝不看母线是否带电——母线可以通过母联从另一段借电，
   一旦用母线电压反过来判断「恢复」，BZT 就会自己合上又自己分开，来回振荡。 */
function lvSecDead(side){ return lvT(side).trip || !lvHV(side) || !lvInQ(side); }
function lvSecOk(side){ return !lvSecDead(side); }
function lvBusLive(side){
  if (!lvSecDead(side)) return true;
  const o = side === 'A' ? 'B' : 'A';
  return LVST.tie && !lvSecDead(o);
}
/* 三选二联锁：QF1 / QF2 / QF3 任何时刻最多合两个。
   两路市电都健康时，母联必须分位（合上就是两路并列，环流会烧设备）。 */
function lvCanCloseTie(){
  const a = lvSecOk('A'), b = lvSecOk('B');
  if (a && b) return { ok:false, why:'两路市电都有压，母联合闸等于两路并列 —— 三选二联锁不许' };
  if (!a && !b) return { ok:false, why:'两段都没有电源，合母联也造不出电，只是把停电范围扩大' };
  if ((!a && LVST.t1.trip) || (!b && LVST.t2.trip)) return { ok:false, why:'失压那一侧的变压器是故障跳闸，合母联会把故障段挂到健康段上' };
  return { ok:true };
}
/* 馈线只要「开关合位 + 本段母线有电」就带电。
   注意不能再看本段进线 QF：BZT 动作时失压侧的 QF 恰恰是分闸的（防反送），
   A 段母线由母联从 B 段转供，此时拿 QF 位置判断会把整段馈线误判成失电。 */
function lvFdOn(f){ return LVST.fd[f.id] && lvBusLive(f.side); }
/* UPS 输出：输入有电 → 逆变供电；输入无电 → 电池顶上（SOC>0） */
const LV_UPS_FD = [0, 1, 4, 5];   /* UPS-1..4 分别挂在 1AA2 / 1AA3 / 2AA2 / 2AA3 */
function lvUpsIn(i){ return lvFdOn(LVFDR[LV_UPS_FD[i]]); }
function lvUpsOut(i){ return (LVST.ups[i] && lvUpsIn(i)) || (LVST.ups[i] && LVST.soc[i] > 0); }
function lvUpsMode(i){
  if (!LVST.ups[i]) return '停机';
  return lvUpsIn(i) ? '逆变 · 浮充' : (LVST.soc[i] > 0 ? '电池放电' : '电池耗尽');
}
function lvCabLive(i){ return lvUpsOut(i); }
function lvTempTarget(t){
  return 52 + (t.door ? 14 : 0) + (t.fan ? 0 : 26) + 8;
}

/* ---------- 变压器符号（双绕组，两个圆表示一二次绕组） ---------- */
function tfSym2(x, y, cls){
  return '<g class="tfsym ' + (cls || '') + '">'
    + '<circle cx="' + x + '" cy="' + (y - 15) + '" r="15"/>'
    + '<circle cx="' + x + '" cy="' + (y + 17) + '" r="15"/>'
    + '<text class="lbl val" x="' + (x + 21) + '" y="' + (y - 16) + '" font-size="8.4">10kV Δ</text>'
    + '<text class="lbl val" x="' + (x + 21) + '" y="' + (y + 28) + '" font-size="8.4">0.4kV Yn</text>'
    + '</g>';
}
/* 低压柜：一面柜子 + 名称 + 用途 */
function lvCab(id, x, y, w, h, nm, sub, amp, cls){
  return '<g class="dev updev ' + (cls || '') + '" data-lv="' + id + '">'
    + '<rect class="hit" x="' + (x - 3) + '" y="' + (y - 3) + '" width="' + (w + 6) + '" height="' + (h + 6) + '" rx="3"/>'
    + '<rect class="lvcab" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="2"/>'
    + '<text class="lbl strong" x="' + (x + w / 2) + '" y="' + (y + 15) + '" text-anchor="middle" font-size="9.2">' + nm + '</text>'
    + '<text class="lbl val" x="' + (x + w / 2) + '" y="' + (y + 27) + '" text-anchor="middle" font-size="7.8">' + sub + '</text>'
    + (amp ? '<text class="lbl dead" x="' + (x + w / 2) + '" y="' + (y + h - 4) + '" text-anchor="middle" font-size="7.4">' + amp + '</text>' : '')
    + '</g>';
}

function lvBuild(){
  beginBuild();
  const Z = B.z, W = B.w, D = B.d, T = B.t, BUS = B.b;

  T.push(txt(44, 56, '0.4kV 低压配电系统 · 双路单线图', 'strong', null, 13.5));
  T.push(txt(44, 74, '2×2500kVA 干变 · 单母线分段 + 母联 · UPS 双路 · 列头柜 → IT 机柜', 'val', null, 10.2));

  /* ================= 分区 ================= */
  Z.push('<rect class="zone" x="96" y="92" width="640" height="478" rx="6"/>');
  T.push(txt(110, 110, 'A 路 · 1# 市电 → 1A-TM1 → Ⅰ 段母线', 'zone-t', null, 9.6));
  Z.push('<rect class="zone" x="824" y="92" width="640" height="478" rx="6"/>');
  T.push(txt(838, 110, 'B 路 · 2# 市电 → 2B-TM1 → Ⅱ 段母线', 'zone-t', null, 9.6));

  /* IT 机房区：列头柜 → A/B 分配母线 → 机柜 */
  Z.push('<rect class="zone" x="200" y="600" width="1104" height="248" rx="6"/>');
  T.push(txt(1290, 618, 'IT 机房 · 列头柜 → A / B 双路 → 机柜 STS 切换', 'zone-t', 'end', 9.4));

  /* ================= 左：A 路 ================= */
  W.push(upLn(200, 120, 200, 140, 'lv', 'l-hv1'));
  D.push('<g class="dev updev cl" data-lv="hv1">'
    + '<rect class="hit" x="184" y="138" width="32" height="30" rx="3"/>'
    + '<rect class="cb-box" x="190" y="142" width="20" height="22" rx="1.5"/>'
    + '<line class="blade" x1="200" y1="160" x2="200" y2="146"/>'
    + '</g>');
  T.push(txt(168, 132, '10kV 1AH12', 'val', 'end', 8.6));
  W.push(upLn(200, 164, 200, 182, 'lv', 'l-hv1b'));

  D.push('<g class="dev updev" data-lv="t1">'
    + '<rect class="hit" x="168" y="186" width="64" height="70" rx="4"/>'
    + tfSym2(200, 216) + '</g>');
  /* 名称挪到竖线右侧，避免被进线竖线穿过 */
  T.push(txt(224, 272, '1A-TM1', 'strong', null, 9.6));
  T.push(txt(224, 284, 'SCB13 2500kVA', 'val', null, 7.8));

  W.push(upLn(200, 244, 200, 298, 'lv', 'l-lv1'));
  /* 进线柜按用户要求改成「一个开关」的器件符号：刀闸角度直接反映合 / 分，
     编号与名称写在旁边，不再用大柜体把开合状态藏起来 */
  D.push('<g class="dev updev cl" data-lv="qf1">'
    + '<rect class="hit" x="176" y="294" width="48" height="40" rx="3"/>'
    + '<rect class="cb-box" x="182" y="298" width="36" height="30" rx="1.5"/>'
    + '<line class="blade" x1="200" y1="324" x2="200" y2="303"/>'
    + '</g>');
  T.push('<text class="lbl strong" x="228" y="308" font-size="8.6">1A-1AA1</text>');
  T.push('<text class="lbl val" x="228" y="319" font-size="7.4">进线 QF1 · 2000A</text>');
  W.push(upLn(200, 328, 200, 366, 'lv', 'l-qf1'));

  /* ================= 右：B 路 ================= */
  W.push(upLn(1360, 120, 1360, 140, 'lvB', 'l-hv2'));
  D.push('<g class="dev updev cl" data-lv="hv2">'
    + '<rect class="hit" x="1344" y="138" width="32" height="30" rx="3"/>'
    + '<rect class="cb-box" x="1350" y="142" width="20" height="22" rx="1.5"/>'
    + '<line class="blade" x1="1360" y1="160" x2="1360" y2="146"/>'
    + '</g>');
  T.push(txt(1392, 132, '10kV 2AH12', 'val', null, 8.6));
  W.push(upLn(1360, 164, 1360, 182, 'lvB', 'l-hv2b'));

  D.push('<g class="dev updev" data-lv="t2">'
    + '<rect class="hit" x="1328" y="186" width="64" height="70" rx="4"/>'
    + tfSym2(1360, 216) + '</g>');
  T.push(txt(1384, 272, '2B-TM1', 'strong', null, 9.6));
  T.push(txt(1384, 284, 'SCB13 2500kVA', 'val', null, 7.8));

  W.push(upLn(1360, 244, 1360, 298, 'lvB', 'l-lv2'));
  D.push('<g class="dev updev cl" data-lv="qf2">'
    + '<rect class="hit" x="1336" y="294" width="48" height="40" rx="3"/>'
    + '<rect class="cb-box" x="1342" y="298" width="36" height="30" rx="1.5"/>'
    + '<line class="blade" x1="1360" y1="324" x2="1360" y2="303"/>'
    + '</g>');
  T.push('<text class="lbl strong" x="1388" y="308" font-size="8.6">2B-1AA1</text>');
  T.push('<text class="lbl val" x="1388" y="319" font-size="7.4">进线 QF2 · 2000A</text>');
  W.push(upLn(1360, 328, 1360, 366, 'lvB', 'l-qf2'));

  /* ================= 0.4kV 主母线 ================= */
  /* 两段母线各自一直画到母联接线端子，中间只留开关本体，不留第二种线型的接头 */
  BUS.push('<line class="bus" id="l-bus1" x1="120" y1="366" x2="752" y2="366" data-lv="lv"/>');
  BUS.push('<line class="bus" id="l-bus2" x1="808" y1="366" x2="1440" y2="366" data-lv="lvB"/>');
  T.push(txt(300, 352, '0.4kV Ⅰ 段母线 · 1A-1AA1', 'val', 'middle', 9.4));
  T.push(txt(1200, 352, '0.4kV Ⅱ 段母线 · 2B-1AA1', 'val', 'middle', 9.4));

  /* 母联 */
  /* 母联：横版 —— 方框横躺在母线上，刀闸水平开合，合 / 分一眼能看出来。
     两侧不再画独立短线：母线直接画到开关端子，颜色天然跟母线一致。 */
  D.push('<g class="dev updev" data-lv="tie">'
    + '<rect class="hit" x="748" y="350" width="64" height="34" rx="3"/>'
    + '<rect class="cb-box" x="752" y="356" width="56" height="20" rx="1.5"/>'
    + '<line class="blade-h" x1="762" y1="366" x2="798" y2="366"/>'
    + '</g>');
  T.push(txt(780, 344, '母联 QF3', 'val', 'middle', 8.4));
  T.push(txt(780, 392, '1A-1AA1-2 · 2000A', 'val', 'middle', 7.6));

  /* ================= 馈线柜 ================= */
  LVFDR.forEach(f => {
    W.push(upLn(f.x, 366, f.x, 398, f.side === 'A' ? 'lv' : 'lvB', 'l-f' + f.id));
    D.push(lvCab('fd' + f.id, f.x - 34, 398, 68, 40, f.id, f.nm, f.amp, f.side === 'A' ? 'cl' : 'cl'));
    T.push('<text class="lbl val" id="l-fd' + f.id + '" x="' + f.x + '" y="' + 452 + '" text-anchor="middle" font-size="7.6">运行</text>');
  });

  /* ================= UPS ================= */
  [[0, 200], [1, 320], [2, 1040], [3, 1160]].forEach(([i, x]) => {
    W.push(upLn(x, 438, x, 468, i < 2 ? 'lv' : 'lvB', 'l-ups' + i));
    D.push('<g class="dev updev cl" data-lv="ups' + i + '">'
      + '<rect class="hit" x="' + (x - 41) + '" y="468" width="82" height="62" rx="3"/>'
      + '<rect class="lvcab ups" x="' + (x - 38) + '" y="468" width="76" height="62" rx="2"/>'
      + '<text class="lbl strong" x="' + x + '" y="486" text-anchor="middle" font-size="9">UPS-' + (i + 1) + '</text>'
      + '<text class="lbl val" x="' + x + '" y="498" text-anchor="middle" font-size="7.4">500kVA</text>'
      + '<text class="lbl" id="l-upst' + i + '" x="' + x + '" y="512" text-anchor="middle" font-size="7.4" fill="#43c9ea">逆变</text>'
      + '<text class="lbl" id="l-upss' + i + '" x="' + x + '" y="524" text-anchor="middle" font-size="7" fill="#6f8fe8">96%</text>'
      + '</g>');
    W.push(upLn(x, 530, x, 560, i < 2 ? 'lv' : 'lvB', 'l-upsout' + i));
  });

  /* UPS 输出母线 */
  BUS.push('<line class="bus" id="l-ob1" x1="156" y1="560" x2="364" y2="560" data-lv="lv"/>');
  BUS.push('<line class="bus" id="l-ob2" x1="996" y1="560" x2="1204" y2="560" data-lv="lvB"/>');
  T.push(txt(260, 552, 'UPS 输出 0.4kV Ⅰ', 'val', 'middle', 8.4));
  T.push(txt(1100, 552, 'UPS 输出 0.4kV Ⅱ', 'val', 'middle', 8.4));

  /* 列头柜 */
  [[260, 'A'], [1100, 'B']].forEach(([x, side]) => {
    W.push(upLn(x, 560, x, 612, side === 'A' ? 'lv' : 'lvB', 'l-rpp' + side));
    D.push('<g class="dev updev cl" data-lv="rpp' + side + '">'
      + '<rect class="hit" x="' + (x - 55) + '" y="612" width="110" height="54" rx="3"/>'
      + '<rect class="lvcab" x="' + (x - 52) + '" y="612" width="104" height="54" rx="2"/>'
      + '<text class="lbl strong" x="' + x + '" y="630" text-anchor="middle" font-size="8.8">RPP-01' + side + '~04' + side + '</text>'
      + '<text class="lbl val" x="' + x + '" y="642" text-anchor="middle" font-size="7.4">列头柜 4 面</text>'
      + '<text class="lbl" id="l-rppt' + side + '" x="' + x + '" y="656" text-anchor="middle" font-size="7.2" fill="#35bdf0">2×63A · 负载 42%</text>'
      + '</g>');
    /* 柜底 → 分配母线：电气图不许留断口，这段必须画出来 */
    W.push(upLn(x, 666, x, side === 'A' ? 700 : 724, side === 'A' ? 'lv' : 'lvB', 'l-rppo' + side));
  });

  /* ================= 分配母线 + 机柜 ================= */
  BUS.push('<line class="bus" id="l-dbA" x1="260" y1="700" x2="900" y2="700" data-lv="lv"/>');
  BUS.push('<line class="bus" id="l-dbB" x1="640" y1="724" x2="1100" y2="724" data-lv="lvB"/>');
  T.push(txt(266, 692, 'A 路', 'val', null, 8));
  T.push(txt(1094, 716, 'B 路', 'val', 'end', 8));

  [620, 720, 820, 920].forEach((x, i) => {
    /* A 路进机柜左、B 路进机柜右 */
    W.push(upLn(x - 20, 700, x - 20, 746, 'lv', 'l-ca' + i));
    W.push(upLn(x + 20, 724, x + 20, 746, 'lvB', 'l-cb' + i));
    D.push('<g class="dev updev" data-lv="cab' + i + '">'
      + '<rect class="hit" x="' + (x - 36) + '" y="740" width="72" height="94" rx="3"/>'
      + '<rect class="cab" x="' + (x - 30) + '" y="746" width="60" height="78" rx="2"/>'
      + '<line class="cab-l" x1="' + (x - 20) + '" y1="746" x2="' + (x - 20) + '" y2="760"/>'
      + '<line class="cab-l" x1="' + (x + 20) + '" y1="746" x2="' + (x + 20) + '" y2="760"/>'
      + '<rect class="sts" x="' + (x - 15) + '" y="762" width="30" height="9" rx="1.5"/>'
      + '<path class="sts-a" d="M' + (x - 11) + ' 771 l6 -9 M' + (x + 3) + ' 762 l6 9"/>'
      + [0, 1, 2, 3, 4].map(k => '<line class="cab-u" x1="' + (x - 18) + '" y1="' + (782 + k * 8) + '" x2="' + (x + 18) + '" y2="' + (782 + k * 8) + '"/>').join('')
      + '<text class="lbl strong" x="' + x + '" y="818" text-anchor="middle" font-size="8">' + String(i + 1).padStart(2, '0') + '</text>'
      + '</g>');
    T.push('<text class="lbl" id="l-cabt' + i + '" x="' + x + '" y="834" text-anchor="middle" font-size="7.4" fill="#6ee6a8">双路正常</text>');
  });

  /* ================= 右侧状态牌 ================= */
  D.push('<g><rect class="pg" x="96" y="560" width="0" height="0"/></g>');

  /* 底部结论条 */
  Z.push('<rect class="zone" x="96" y="856" width="1368" height="56" rx="6"/>');
  T.push(txt(112, 878, '低压这一路：10kV → 干变降压到 0.4kV → 进线柜 → 母线 → 馈线柜（UPS 输入 / 冷冻站 / 空调）→ UPS → 列头柜 → IT 机柜（A/B 双路 + STS）。', 'val', null, 9));
  T.push(txt(112, 898, '母联 QF3 是 Ⅰ/Ⅱ 段之间的"救命开关"，但受三选二联锁：QF1 / QF2 / QF3 最多合两个 —— 两路都有压时母联必须分位；一段失压才由 BZT 延时合母联转供；变压器故障跳闸时 BZT 闭锁。', 'val', null, 9));

  endBuild();
}

function lvPaint(){
  if (!document.getElementById('l-bus1')) return;
  /* 低压的电源侧就是中压母线。直接进低压页时中压可能一次都没算过，先在这里同步一次，
     保证「中压开关是什么位置、母线有没有压」随时都是最新的。 */
  updateGenBus(); solve();
  const L1 = lvBusLive('A'), L2 = lvBusLive('B');

  upLit('l-hv1', lvHV('A')); upLit('l-hv2', lvHV('B'));
  upLit('l-hv1b', lvHV('A')); upLit('l-hv2b', lvHV('B'));
  upLit('l-lv1', lvHV('A')); upLit('l-lv2', lvHV('B'));
  upLit('l-qf1', lvHV('A') && LVST.qf1); upLit('l-qf2', lvHV('B') && LVST.qf2);
  const setBus = (el, on, col) => { if (!el) return; el.classList.toggle('live', on); el.style.stroke = on ? col : ''; };
  setBus(document.getElementById('l-bus1'), L1, '#ff5a5a');
  setBus(document.getElementById('l-bus2'), L2, '#a78bfa');

  LVFDR.forEach(f => {
    const on = lvFdOn(f);
    upLit('l-f' + f.id, on);
    const g = document.querySelector('[data-lv="fd' + f.id + '"]');
    if (g){ g.classList.toggle('live-cab', on); g.classList.toggle('dead-cab', !on); }
    const t = document.getElementById('l-fd' + f.id);
    if (t){ t.textContent = on ? (f.to.indexOf('ups') === 0 ? '送电' : '运行') : '失电'; t.setAttribute('fill', on ? '#6ee6a8' : '#e57070'); }
  });

  /* UPS */
  for (let i = 0; i < 4; i++){
    const out = lvUpsOut(i);
    /* 柜外「馈线柜 → UPS 输入」这一段，带电与否只取决于低压母线和馈线开关；
       以前这里跟 out 走，结果市电全停、UPS 靠电池撑着时，输入线也画成红的，
       看着像市电还在给 UPS 供电。柜内有电池，柜外没有。 */
    upLit('l-ups' + i, lvUpsIn(i));
    upLit('l-upsout' + i, out);
    const g = document.querySelector('[data-lv="ups' + i + '"]');
    if (g){ g.classList.toggle('live-cab', out); g.classList.toggle('dead-cab', !out); }
    const mt = document.getElementById('l-upst' + i);
    if (mt){
      mt.textContent = lvUpsIn(i) ? '逆变' : (LVST.soc[i] > 0 ? '电池' : '停机');
      mt.setAttribute('fill', lvUpsIn(i) ? '#43c9ea' : (LVST.soc[i] > 0 ? '#ffb020' : '#e57070'));
    }
    const st = document.getElementById('l-upss' + i);
    if (st) st.textContent = LVST.soc[i].toFixed(0) + '%';
  }
  upLit('l-ob1', lvUpsOut(0) || lvUpsOut(1));
  upLit('l-ob2', lvUpsOut(2) || lvUpsOut(3));

  /* 列头柜 / 机柜 */
  ['A', 'B'].forEach(side => {
    const on = side === 'A' ? (lvUpsOut(0) || lvUpsOut(1)) : (lvUpsOut(2) || lvUpsOut(3));
    upLit('l-rpp' + side, on);
    upLit('l-rppo' + side, on);   /* 柜底 → 分配母线这段也要跟柜子一起点亮，不能留灰线 */
    const g = document.querySelector('[data-lv="rpp' + side + '"]');
    if (g){ g.classList.toggle('live-cab', on); g.classList.toggle('dead-cab', !on); }
  });
  setBus(document.getElementById('l-dbA'), lvUpsOut(0) || lvUpsOut(1), '#ff5a5a');
  setBus(document.getElementById('l-dbB'), lvUpsOut(2) || lvUpsOut(3), '#a78bfa');
  setBus(document.getElementById('l-ob1'), lvUpsOut(0) || lvUpsOut(1), '#ff5a5a');
  setBus(document.getElementById('l-ob2'), lvUpsOut(2) || lvUpsOut(3), '#a78bfa');

  [0, 1, 2, 3].forEach(i => {
    const a = lvUpsOut(0) || lvUpsOut(1);
    const b = lvUpsOut(2) || lvUpsOut(3);
    upLit('l-ca' + i, a); upLit('l-cb' + i, b);
    const t = document.getElementById('l-cabt' + i);
    if (t){
      t.textContent = (a && b) ? '双路正常' : (a || b) ? '单路供电' : '全失';
      t.setAttribute('fill', (a && b) ? '#6ee6a8' : (a || b) ? '#ffb020' : '#e57070');
    }
  });

  /* 开关位置 */
  const sw = (sel, on) => { const g = document.querySelector(sel); if (g){ g.classList.toggle('cl', on); g.classList.toggle('op', !on); } };
  sw('[data-lv="hv1"]', LVST.hvA); sw('[data-lv="hv2"]', LVST.hvB);
  sw('[data-lv="qf1"]', LVST.qf1); sw('[data-lv="qf2"]', LVST.qf2);
  sw('[data-lv="tie"]', LVST.tie);
  LVFDR.forEach(f => sw('[data-lv="fd' + f.id + '"]', LVST.fd[f.id]));

  /* 合位但没电 ≠ 带电合位。开关框必须转灰，否则中压一黑、低压还满屏红框，
     跟现场验电结果相反。判据只看本设备的电源侧，不看它自己合没合。 */
  const deadMap = {
    hv1: !lvSrcLive('A'), hv2: !lvSrcLive('B'),
    qf1: !lvHV('A'),      qf2: !lvHV('B'),
    tie: !lvBusLive('A') && !lvBusLive('B')
  };
  LVFDR.forEach(f => { deadMap['fd' + f.id] = !lvFdOn(f); });
  Object.keys(deadMap).forEach(k => {
    const g = document.querySelector('#slg [data-lv="' + k + '"]');
    if (g) g.classList.toggle('dead', !!deadMap[k]);
  });

  /* 变压器：跳闸优先显示故障红；本段 10kV 无压 / 进线分闸时整体转灰 */
  ['t1', 't2'].forEach((k, i) => {
    const t = i === 0 ? LVST.t1 : LVST.t2;
    const live = i === 0 ? lvHV('A') : lvHV('B');
    const g = document.querySelector('[data-lv="' + k + '"]');
    if (g) g.classList.toggle('fault', t.trip);
    const ys = document.querySelectorAll('.tfsym');
    if (ys[i]) ys[i].setAttribute('class', 'tfsym ' + (t.trip ? 'fault' : !live ? 'dead' : t.alarm ? 'alarm' : 'run'));
  });

  upTxt('#lvV1', L1 ? '0.40' : '0.00');
  upTxt('#lvV2', L2 ? '0.40' : '0.00');
  upTxt('#lvT1', LVST.t1.temp.toFixed(0));
  upTxt('#lvT2', LVST.t2.temp.toFixed(0));
  /* 开关在合位、但上游没电，不能报「分位」——那是两件不同的事，现场看牌会误判 */
  upTxt('#lvF1', LVST.qf1 ? (lvHV('A') ? '合位' : '合·无压') : '分位');
  upTxt('#lvTie', LVST.tie ? '合位' : '分位');
  upTxt('#lvCab', (lvUpsOut(0) || lvUpsOut(2)) ? (lvUpsIn(0) && lvUpsIn(2) ? '双路' : '电池') : '失电');
  lvPhaseSync();
}

/* 低压页的状态牌跟着母线走。中压一黑，这里必须当场说「低压母线失压、负载转电池」，
   不能还挂在切页时的「双变分段运行」。 */
function lvPhaseSync(){
  if (CUR !== 'lv') return;
  const a = lvBusLive('A'), b = lvBusLive('B');
  if (!a && !b){
    const upsOn = lvUpsOut(0) || lvUpsOut(1) || lvUpsOut(2) || lvUpsOut(3);
    phase('低压母线失压 · 负载转电池', '0.4kV 两段 0.00kV' + (upsOn ? ' · IT 负载由 UPS 电池支撑' : ' · 全部负载失电'), 'bad');
  } else if (a && b){
    phase(LVST.tie ? '两段并列运行' : '双变分段运行',
      LVST.tie ? '母联 QF3 合位，两段同源' : '1# / 2# 干变各带一段，母联 QF3 分位，三选二满足',
      LVST.tie ? 'warn' : 'ok');
  } else {
    const s = a ? 'Ⅰ' : 'Ⅱ', o = a ? 'Ⅱ' : 'Ⅰ';
    phase(s + ' 段单电源供电', s + ' 段由' + (LVST.tie ? o + ' 段经母联转供' : '本段进线') + '带载 · ' + o + ' 段失压', 'warn');
  }
}

/* ---------- 时钟：温度 / BZT / 电池 ---------- */
function lvTick(){
  if (CUR !== 'lv'){ if (LVST._tk){ clearInterval(LVST._tk); LVST._tk = null; } return; }
  lvStep();
}
function lvStep(){
  let changed = false;

  [['A', 't1'], ['B', 't2']].forEach(([side, k]) => {
    const t = LVST[k];
    /* 冷却失效（风机停 / 柜门开）→ 温度持续爬升，直到 130℃ 跳闸；正常时慢慢回落 */
    const broken = !t.fan || t.door;
    if (!t.trip){
      if (broken){ t.temp = Math.min(146, t.temp + 2.6); changed = true; }
      else if (t.temp > 55){ t.temp = Math.max(55, t.temp - 1.4); changed = true; }
    }
    if (t.temp >= 85 && !t.alarm){ t.alarm = true; changed = true; log('⚠ ' + (side === 'A' ? '1#' : '2#') + ' 变绕组 ' + t.temp.toFixed(0) + '℃ ≥ 85℃ → 高温报警（不跳闸）', 'warn'); }
    if (t.temp < 80 && t.alarm && !t.trip){ t.alarm = false; changed = true; log('✔ ' + (side === 'A' ? '1#' : '2#') + ' 变温度回落至 ' + t.temp.toFixed(0) + '℃，报警复归', 'ok'); }
    if (t.temp >= 130 && !t.trip){
      t.trip = true; changed = true;
      if (side === 'A') LVST.hvA = false; else LVST.hvB = false;
      log('✖ ' + (side === 'A' ? '1#' : '2#') + ' 变超温 130℃ → <b>上端 10kV ' + (side === 'A' ? '1AH12' : '2AH12') + ' 跳闸</b>，' + (side === 'A' ? 'Ⅰ' : 'Ⅱ') + ' 段母线 0.00kV', 'err');
      log('故障跳闸闭锁 BZT：这是设备故障，不是失压。把母联合过去等于把故障段挂到健康段上，必须停电隔离', 'warn');
    }
  });

  /* UPS 电池：输入失电时放电 */
  for (let i = 0; i < 4; i++){
    if (!lvUpsIn(i) && LVST.ups[i] && LVST.soc[i] > 0){
      LVST.soc[i] = Math.max(0, LVST.soc[i] - 0.22);
      changed = true;
      if (LVST.soc[i] <= 0) log('⚠ UPS-' + (i + 1) + ' 电池耗尽 → 输出中断，该路机柜失电', 'err');
    } else if (lvUpsIn(i) && LVST.soc[i] < 96){
      LVST.soc[i] = Math.min(96, LVST.soc[i] + 0.5);
      changed = true;
    }
  }

  /* BZT：触发条件只看「10kV 侧失压 / 馈线分闸」，不看母线（母线能从母联借电，用它判断会自激）。
     进线开关 QF1 手动分闸属于人为操作，不启动 BZT。 */
  const okA = lvSecOk('A'), okB = lvSecOk('B');
  const lostA = !lvHV('A') && !LVST.t1.trip;
  const lostB = !lvHV('B') && !LVST.t2.trip;
  const needTie = (lostA && !lostB) || (lostB && !lostA);
  if (needTie && !LVST.tie && LVST.auto !== 'off' && lvCanCloseTie().ok){
    LVST.lost += 1;
    if (LVST.lost * 1.2 >= 2.4){
      LVST.tie = true; LVST.lost = 0; changed = true;
      log('▶ BZT 动作：失压确认 2.5s → 合母联 QF3，' + (lostA ? 'Ⅰ' : 'Ⅱ') + ' 段由另一段转供', 'ok');
    }
  } else {
    LVST.lost = 0;
  }

  /* 自复：必须失压那一侧的电源自己回来了（10kV 有压 + 馈线合位 + 进线开关合位）才分母联。
     只判「两侧都健康」这一条，因此不存在合上又分开的来回振荡。 */
  if (LVST.tie && okA && okB && LVST.auto === 'auto'){
    LVST.back += 1;
    if (LVST.back * 1.2 >= 4.8){
      LVST.tie = false; LVST.back = 0; changed = true;
      log('▶ 自复：两侧电源恢复有压 5s → 分母联 QF3，恢复正常分段运行', 'ok');
    }
  } else LVST.back = 0;

  if (changed) lvPaint();
}
function lvEnsureTick(){ if (!LVST._tk) LVST._tk = setInterval(lvTick, 1200); }

/* ---------- 变压器详情 / 故障注入 ---------- */
function lvTfPanel(side){
  const t = lvT(side);
  const nm = side === 'A' ? '1A-TM1' : '2B-TM1';
  popup({
    kind: 'info',
    title: nm + ' · 干式变压器 2500kVA',
    rows: [
      { k:'型号 / 接线', v:'SCB13 · Dyn11 · Uk 6%' },
      { k:'电压比', v:'10.5 ± 2×2.5% / 0.4 kV' },
      { k:'绕组温度', v:'<b>' + t.temp.toFixed(0) + '℃</b>（报警 85 / 跳闸 130）' },
      { k:'冷却风机', v: t.fan ? '运行' : '<b>故障停运</b>' },
      { k:'柜门', v: t.door ? '<b>打开（IP31 失效）</b>' : '关闭' },
      { k:'10kV 侧', v: lvHV(side) ? '带电' : '<b>已跳闸</b>' },
      { k:'0.4kV 侧', v: lvBusLive(side) ? '0.40kV 带电' : '<b>无压</b>' }
    ],
    why: '干变靠强迫风冷压住绕组温度。风机停运、柜门打开都会让温度快速爬升：85℃ 只报警，130℃ 直接跳上端 10kV 断路器——继续运行绝缘就废了。跳闸后本段母线无电，且 BZT 闭锁，必须停电隔离检修。',
    btns: [
      { t:'高温 95℃', fn: () => { t.temp = 95; t.alarm = true; log('注入：' + nm + ' 绕组 95℃ 高温报警', 'warn'); lvPaint(); lvEnsureTick(); } },
      { t:'超温跳闸', fn: () => { t.temp = 138; log('注入：' + nm + ' 超温 138℃ → 即将跳上端 10kV', 'err'); lvEnsureTick(); setTimeout(lvTick, 200); } },
      { t:'冷却风机停', fn: () => { t.fan = false; log('注入：' + nm + ' 冷却风机停运，温升加快', 'warn'); lvPaint(); lvEnsureTick(); } },
      { t:'柜门打开', fn: () => { t.door = true; log('注入：' + nm + ' 柜门打开，防护失效、散热变差', 'warn'); lvPaint(); lvEnsureTick(); } },
      { t:'故障复位', fn: () => {
          t.trip = false; t.alarm = false; t.fan = true; t.door = false; t.temp = 60;
          if (side === 'A') LVST.hvA = true; else LVST.hvB = true;
          log('✔ ' + nm + ' 故障复位：10kV 断路器合闸、温度回到 60℃', 'ok');
          lvPaint();
        } }
    ]
  });
}

function lvConsole(){
  return '<div class="cblock" style="flex:0 0 254px"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>备自投方式</h3><span class="tag">BZT</span></div>'
    + '<div class="cbody" style="gap:8px">'
    + '<div class="seg" id="lvSeg"><button data-a="auto" class="on">自投自复</button><button data-a="man">自投手复</button><button data-a="off">退出</button></div>'
    + '<div style="font:400 9px/1.55 var(--mono);color:#52667a">失压 2.5s 合母联 · 恢复 5s 分母联<br><b style="color:#c8874a">三选二：QF1 / QF2 / QF3 最多合两个</b><br>变压器故障跳闸时 BZT 闭锁</div>'
    + '</div></div></div>'
    + '<div class="cblock" style="flex:1 1 auto"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>故障注入 · 点变压器也能打开</h3><span class="tag">FAULT</span></div>'
    + '<div class="cbody" style="gap:6px">'
    + '<div class="seg"><button id="lvSrcA">1# 10kV 失电 / 恢复</button><button id="lvSrcB">2# 10kV 失电 / 恢复</button></div>'
    + '<div class="seg"><button data-tf="A" data-f="hot">1# 变 高温</button><button data-tf="A" data-f="fan">1# 变 风机</button><button data-tf="A" data-f="door">1# 变 柜门</button></div>'
    + '<div class="seg"><button data-tf="B" data-f="hot">2# 变 高温</button><button data-tf="B" data-f="fan">2# 变 风机</button><button data-tf="B" data-f="door">2# 变 柜门</button></div>'
    + '<div class="seg"><button id="lvRst">全部复位</button></div>'
    + '</div></div></div>'
    + '<div class="cblock" style="flex:0 0 196px"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>开关</h3><span class="tag">SWITCH</span></div>'
    + '<div class="cbody" style="gap:6px">'
    + '<button class="gbtn" id="lvTieBtn">合 / 分母联 QF3</button>'
    + '<button class="gbtn" id="lvQf1">合 / 分 1# 进线</button>'
    + '<button class="gbtn" id="lvQf2">合 / 分 2# 进线</button>'
    + '</div></div></div>';
}
function lvBind(){
  lvEnsureTick();
  const seg = document.getElementById('lvSeg');
  if (seg) seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    LVST.auto = b.dataset.a;
    Array.from(seg.children).forEach(x => x.classList.toggle('on', x === b));
    log('备自投方式 → ' + (LVST.auto === 'auto' ? '自投自复' : LVST.auto === 'man' ? '自投手复' : '退出（只报警）'), 'step');
  });
  const sa = document.getElementById('lvSrcA');
  if (sa) sa.onclick = () => {
    LVST.srcMode.A = 'manual';
    LVST.srcA = !LVST.srcA;
    if (!LVST.srcA && LVST.tie) log('⚠ Ⅰ 段由母联转供中：先确认转供成功，再安排恢复', 'warn');
    log(LVST.srcA ? '1# 10kV 进线恢复送电' : '1# 10kV 进线失压 → Ⅰ 段失电，BZT 计时', LVST.srcA ? 'ok' : 'warn');
    lvPaint(); lvEnsureTick();
  };
  const sb = document.getElementById('lvSrcB');
  if (sb) sb.onclick = () => {
    LVST.srcMode.B = 'manual';
    LVST.srcB = !LVST.srcB;
    log(LVST.srcB ? '2# 10kV 进线恢复送电' : '2# 10kV 进线失压 → Ⅱ 段失电，BZT 计时', LVST.srcB ? 'ok' : 'warn');
    lvPaint(); lvEnsureTick();
  };
  document.querySelectorAll('[data-tf]').forEach(b => b.onclick = () => {
    const side = b.dataset.tf, f = b.dataset.f, t = lvT(side);
    if (f === 'hot'){ t.temp = 96; t.alarm = true; log('注入：' + side + ' 变绕组 96℃ 高温报警', 'warn'); }
    else if (f === 'fan'){ t.fan = !t.fan; log('注入：' + side + ' 变冷却风机' + (t.fan ? '恢复' : '停运，温升加快'), t.fan ? 'ok' : 'warn'); }
    else if (f === 'door'){ t.door = !t.door; log('注入：' + side + ' 变柜门' + (t.door ? '打开，防护失效' : '关闭'), t.door ? 'warn' : 'ok'); }
    lvPaint(); lvEnsureTick();
  });
  const rst = document.getElementById('lvRst');
  if (rst) rst.onclick = () => {
    LVST.srcA = true; LVST.srcB = true; LVST.hvA = true; LVST.hvB = true;
    LVST.srcMode.A = 'auto'; LVST.srcMode.B = 'auto';
    LVST.qf1 = true; LVST.qf2 = true; LVST.tie = false;
    LVFDR.forEach(f => LVST.fd[f.id] = true);
    LVST.ups = [true, true, true, true]; LVST.soc = [96, 96, 96, 96];
    [LVST.t1, LVST.t2].forEach(t => { t.trip = false; t.alarm = false; t.fan = true; t.door = false; t.temp = 60; });
    log('════ 低压系统复位：双变分段运行，母联分位，4 台 UPS 正常 ════', 'seg');
    lvPaint();
  };
  const tie = document.getElementById('lvTieBtn');
  if (tie) tie.onclick = () => {
    if (!LVST.tie){
      const r = lvCanCloseTie();
      if (!r.ok){
        popup({ kind:'deny', title:'三选二联锁：母联合不上', rows:[
          { k:'联锁规则', v:'QF1 / QF2 / QF3 最多合两个' },
          { k:'当前', v:'QF1 ' + (LVST.qf1 ? '合' : '分') + ' · QF2 ' + (LVST.qf2 ? '合' : '分') + ' · QF3 分' },
          { k:'拒绝原因', v:r.why }
        ], why:'两路市电同时有压时合母联，就是让两个独立电源并列运行：相位差、电压差会在母联回路里产生环流，严重时直接顶跳两台进线。所以正常运行方式永远是「分段运行、母联分位」，只有一段真的失压才允许母联合闸转供。' });
        return;
      }
    }
    LVST.tie = !LVST.tie;
    log(LVST.tie ? '手动合母联 QF3：' + (lvSecOk('A') ? 'Ⅱ' : 'Ⅰ') + ' 段由另一段转供' : '手动分母联 QF3', 'step');
    lvPaint();
  };
  /* 进线开关：母联在合位时不许合另一侧进线（三选二） */
  const closeIn = side => {
    const q = side === 'A' ? LVST.qf1 : LVST.qf2;
    if (!q && LVST.tie && lvSecOk(side === 'A' ? 'B' : 'A')){
      popup({ kind:'deny', title:'三选二联锁：进线合不上', rows:[
        { k:'联锁规则', v:'QF1 / QF2 / QF3 最多合两个' },
        { k:'当前', v:'母联 QF3 合位 · 另一侧进线合位' },
        { k:'正确顺序', v:'先分 QF3，再合本侧进线' }
      ], why:'母联还合着就合另一侧进线，等于让两路电源通过母联并列。正确做法是先分母联、确认分段，再合进线开关。' });
      return false;
    }
    return true;
  };
  const q1 = document.getElementById('lvQf1');
  if (q1) q1.onclick = () => {
    if (!LVST.qf1 && !closeIn('A')) return;
    LVST.qf1 = !LVST.qf1; log('1# 进线 QF1 ' + (LVST.qf1 ? '合闸' : '分闸'), 'step'); lvPaint();
  };
  const q2 = document.getElementById('lvQf2');
  if (q2) q2.onclick = () => {
    if (!LVST.qf2 && !closeIn('B')) return;
    LVST.qf2 = !LVST.qf2; log('2# 进线 QF2 ' + (LVST.qf2 ? '合闸' : '分闸'), 'step'); lvPaint();
  };
}

regSys('lv', {
  ic: '0.4', icSub: 'kV',
  name: '0.4kV 低压配电系统',
  desc: '双路市电 · 2×2500kVA 干变 · 单母线分段 + 母联 · UPS 双路 · 列头柜',
  hudT: '0.4kV 低压单线图 · 进线 / 母联 / 馈线 / UPS / 列头柜',
  hudS: 'QF1 / QF2 进线 · QF3 母联 · 8 面馈线柜 · 4 台 UPS · 2 组列头柜 · 4 台 IT 机柜',
  tip:'点<b>变压器</b>注入高温 / 风机 / 柜门故障 · 点开关分合 · 故障跳闸后本段保持无电（BZT 闭锁）',
  vb: { w:1560, h:940 },
  cells: [
    { id:'lvV1', lb:'Ⅰ 段电压', un:'kV', v:'0.40' },
    { id:'lvT1', lb:'1# 变温度', un:'℃', v:'62' },
    { id:'lvF1', lb:'1# 进线', un:'', v:'合位' },
    { id:'lvV2', lb:'Ⅱ 段电压', un:'kV', v:'0.40' },
    { id:'lvT2', lb:'2# 变温度', un:'℃', v:'61' },
    { id:'lvTie', lb:'母联 QF3', un:'', v:'分位' },
    { id:'lvCab', lb:'机柜供电', un:'', v:'双路' }
  ],
  consts: [
    { v:'2500kVA', t:'单台容量' },
    { v:'Dyn11', t:'接线组别' },
    { v:'6%', t:'短路阻抗' },
    { v:'2.5s', t:'失压确认' },
    { v:'5s', t:'自复延时' }
  ],
  build: lvBuild,
  paint: lvPaint,
  console: lvConsole,
  bindConsole: lvBind,
  phase0: ['双变分段运行', 'QF1 / QF2 合位，母联 QF3 分位，A / B 双路各带一段负荷'],
  onEnter: () => lvEnsureTick(),
  onClick: e => {
    const tf = e.target.closest('[data-lv="t1"],[data-lv="t2"]');
    if (tf){ lvTfPanel(tf.dataset.lv === 't1' ? 'A' : 'B'); return true; }
    const b = e.target.closest('[data-lv="hv1"],[data-lv="hv2"],[data-lv="qf1"],[data-lv="qf2"],[data-lv="tie"],[data-lv^="fd"]');
    if (b){
      const k = b.dataset.lv;
      if (k === 'hv1'){ LVST.hvA = !LVST.hvA; log('10kV 1AH12 ' + (LVST.hvA ? '合闸' : '分闸'), 'step'); }
      else if (k === 'hv2'){ LVST.hvB = !LVST.hvB; log('10kV 2AH12 ' + (LVST.hvB ? '合闸' : '分闸'), 'step'); }
      else if (k === 'qf1'){
        if (!LVST.qf1 && LVST.tie && lvSecOk('B')){
          popup({ kind:'deny', title:'三选二联锁：进线合不上', rows:[{ k:'规则', v:'QF1 / QF2 / QF3 最多合两个' }, { k:'当前', v:'母联 QF3 合位' }], why:'先分母联 QF3，再合本侧进线。否则两路市电会通过母联并列。' });
          return true;
        }
        LVST.qf1 = !LVST.qf1; log('1# 进线 QF1 ' + (LVST.qf1 ? '合闸' : '分闸'), 'step');
      }
      else if (k === 'qf2'){
        if (!LVST.qf2 && LVST.tie && lvSecOk('A')){
          popup({ kind:'deny', title:'三选二联锁：进线合不上', rows:[{ k:'规则', v:'QF1 / QF2 / QF3 最多合两个' }, { k:'当前', v:'母联 QF3 合位' }], why:'先分母联 QF3，再合本侧进线。否则两路市电会通过母联并列。' });
          return true;
        }
        LVST.qf2 = !LVST.qf2; log('2# 进线 QF2 ' + (LVST.qf2 ? '合闸' : '分闸'), 'step');
      }
      else if (k === 'tie'){
        if (!LVST.tie){
          const r = lvCanCloseTie();
          if (!r.ok){
            popup({ kind:'deny', title:'三选二联锁：母联合不上', rows:[{ k:'规则', v:'QF1 / QF2 / QF3 最多合两个' }, { k:'拒绝原因', v:r.why }], why:'两路都有压时合母联，两路电源并列运行，母联回路里会产生环流。正常运行方式就是分段运行、母联合位分位，只有一段失压才允许 BZT 合母联。' });
            return true;
          }
        }
        LVST.tie = !LVST.tie; log('母联 QF3 ' + (LVST.tie ? '合闸' : '分闸'), 'step');
      }
      else {
        const id = k.slice(2);
        LVST.fd[id] = !LVST.fd[id];
        log('馈线 ' + id + ' ' + (LVST.fd[id] ? '合闸' : '分闸'), 'step');
      }
      lvPaint();
      return true;
    }
    const u = e.target.closest('[data-lv^="ups"]');
    if (u){
      const i = +u.dataset.lv.slice(3);
      LVST.ups[i] = !LVST.ups[i];
      log('UPS-' + (i + 1) + (LVST.ups[i] ? ' 开机（逆变运行）' : ' 停机 → 该路机柜转另一路'), 'step');
      lvPaint();
      return true;
    }
    return false;
  }
});

/* ==================== 20. 水冷系统 · 按【BAS控制逻辑说明 V1.5】与地块九系统图重构 ====================
   三种制冷模式：冷机(mech) → 预冷(pre) → 自然冷却(free)，按室外湿球 + 冷却水回水温度判定
   蓄冷罐四态：在线 online / 离线充冷 offline / 放冷 discharge / 隔离 isolated
   阀门语义（与 BAS 一致）：V1 板换冷却侧旁通 · V2 板换冷却侧调节 · V3 板换冷却侧出口
                            V4 冷机蒸发器 · V5 板换冷冻侧出口 · V6 蓄冷离线旁通 · V7 末端压差旁通
                            V8 蓄冷在线 · V9/V10 冷却塔出水/进水 · V11 供水总管调节
                            V12 蓄冷罐出水 · V13 蓄冷罐回水 · V14 手动按需 · V15 单元总阀
                            V16~V18 CRAH 支路
   ========================================================================================= */
const CHST = {
  mode: 'mech', tank: 'online',
  wb: 16, cwr: 24, ret: 18,          /* 室外湿球 / 冷却水回水 / 冷冻水回水 */
  soc: 62, load: 78,
  chiller: true, tower: true, cwp: true, chwp: true, secp: true,
  supply: 12.0, cws: 32.0, cwrS: 37.0,
  vfd: { cwp: 45, chwp: 42, fan: 60 },   /* 泵与风机频率 Hz */
  hold: 0, holdNeed: 15, auto: true,     /* 切换条件持续时间（分钟，演示 1 分钟 = 1 秒） */
  _tk: null, _p: 0
};
const CHMODE_LB = { mech: '冷机制冷', pre: '预冷模式', free: '自然冷却' };
const CHTANK_LB = { online: '在线', offline: '离线充冷', discharge: '在线放冷', isolated: '蓄冷罐隔离' };

/* 阀门表（BAS 1.5 §1.1.5 / §1.1.2）：1 开 / 0 关；V2 V7 V11 是调节阀，给 0~1 开度 */
const CHVAL = {
  mech: { V1: 1, V2: 0,    V3: 0, V4: 1, V5: 0, V9: 1, V10: 1, V15: 1, V11: 0.85, V14: 0, V7: 0.35 },
  pre:  { V1: 0, V2: 0.55, V3: 1, V4: 1, V5: 1, V9: 1, V10: 1, V15: 1, V11: 0.80, V14: 0, V7: 0.42 },
  free: { V1: 0, V2: 1,    V3: 1, V4: 0, V5: 1, V9: 1, V10: 1, V15: 1, V11: 0.90, V14: 0, V7: 0.30 }
};
const CHTANKV = {
  online:    { V8: 1, V6: 0, V12: 1, V13: 0 },
  offline:   { V8: 0, V6: 1, V12: 1, V13: 1 },
  discharge: { V8: 1, V6: 0, V12: 1, V13: 1 },
  isolated:  { V8: 0, V6: 1, V12: 0, V13: 0 }
};
const CHVT = {};
function chResetValves(){
  Object.assign(CHVT, { V16: 1, V17: 1, V18: 1 }, CHVAL[CHST.mode], CHTANKV[CHST.tank]);
}
chResetValves();   /* 初始阀位必须按「冷机模式 + 在线」预置，否则第一次进画面全是关的 */
function chVal(id){ const v = CHVT[id]; return typeof v === 'number' ? v : (v ? 1 : 0); }
function chOn(id){ return chVal(id) > 0.34; }        /* 调节阀按 35% 以上算有流量 */

/* ---------- 模式判定：严格照 BAS 的三个基本条件 ---------- */
function chJudge(){
  const w = CHST.wb, cwr = CHST.cwr;
  if (w <= 11.5 && cwr < 16.5)
    return { m: 'free', why: '湿球 ' + w + '℃ ≤ 11.5℃、冷却水回水 ' + cwr.toFixed(1) + '℃ < 16.5℃ —— 板换能独立把冷冻水做到 18℃，冷机可以停' };
  if (w > 11.5 && w <= 17.5 && cwr > 18 && cwr <= 22.5)
    return { m: 'pre', why: '湿球 ' + w + '℃ 在 11.5~17.5℃、冷却水回水 ' + cwr.toFixed(1) + '℃ ≤ 22.5℃ —— 板换先把回水预冷，冷机只补到出水温度' };
  return { m: 'mech', why: '湿球 ' + w + '℃ / 冷却水回水 ' + cwr.toFixed(1) + '℃ 不满足板换预冷或自然冷却条件 —— 只能冷机制冷' };
}
/* 当前模式前进方向的判定条件（照抄文档的"与"关系） */
function chConds(){
  const w = CHST.wb, cwr = CHST.cwr, ret = CHST.ret, c = [];
  if (CHST.mode === 'mech'){
    c.push(['冷却水回水 ≤ 22.5℃', cwr <= 22.5]);
    c.push(['冷却水回水 ≤ 冷冻回水 −1.5℃', cwr <= ret - 1.5]);
    c.push(['冷机出水 < 19℃（不进再循环）', CHST.chiller && CHST.supply < 19]);
    c.push(['11.5℃ < 湿球 ≤ 17.5℃', w > 11.5 && w <= 17.5]);
  } else if (CHST.mode === 'pre'){
    c.push(['冷却水回水 < 16.5℃', cwr < 16.5]);
    c.push(['湿球 ≤ 11.5℃', w <= 11.5]);
    c.push(['冷却泵降到 30Hz、板换出口 < 19℃', CHST.vfd.cwp <= 32]);
  } else {
    c.push(['板换出口 > 18.5℃（或冷却泵满频）', CHST.vfd.cwp >= 48]);
    c.push(['11.5℃ < 湿球 ≤ 17.5℃', w > 11.5 && w <= 17.5]);
    c.push(['自然冷却运行正常', CHST.chwp && CHST.cwp && CHST.tower]);
  }
  return c;
}

/* ---------- 模式 / 蓄冷罐状态切换 ---------- */
function chSetMode(m, manual){
  if (!CHVAL[m]) m = 'mech';
  CHST.mode = m;
  chResetValves();
  CHST.chiller = m !== 'free';   /* 预冷模式冷机不停：板换预冷 + 冷机补冷 */
  CHST.load = { mech: 78, pre: 45, free: 0 }[m];
  CHST.tower = true; CHST.cwp = true; CHST.chwp = true; CHST.secp = true;
  /* 频率设定（BAS：冷机看 6℃ 温差、预冷看板换出口 19.5℃、自然冷却看板换出口 18℃） */
  CHST.vfd = { mech: { cwp: 45, chwp: 42, fan: 60 }, pre: { cwp: 36, chwp: 44, fan: 48 }, free: { cwp: 30, chwp: 46, fan: 42 } }[m];
  /* 温度不再瞬间跳变：由 chTick 的热动态逐步逼近目标（见 chThermal） */
  CHST.hold = 0;
  if (!manual) log('▶ 制冷模式切到「' + CHMODE_LB[m] + '」：' + (
    m === 'mech' ? 'V1 开（板换冷却侧被旁通）、V3/V2 关，V4 开 V5 关，冷机满负荷' :
    m === 'pre' ? 'V1 关、V3 开、V2 按冷凝压力调节，V4/V5 同开：板换预冷与冷机蒸发器并联供冷，冷机负荷降到约 45%' :
    '冷机停，V1 关、V2 全开、V5 开、V4 关，冷却水经板换直接把冷冻水做到 18℃'), 'step');
}
function chSetTank(t, manual){
  if (!CHTANKV[t]) t = 'online';
  CHST.tank = t;
  chResetValves();
  if (!manual) log('▶ 蓄冷罐进入「' + CHTANK_LB[t] + '」：' + ({
    online: 'V8 开、V6 关，罐串在供水总管里——冷机的水从罐顶进、罐底出，随时能顶 15 分钟',
    offline: 'V6 开、V8 关，罐从环网退出来，经 V12/V13 + 末端压差旁通 V7 单独充冷',
    discharge: 'V8 保持开、冷机全停，罐里的冷水直接顶末端，回水经 V13 进罐',
    isolated: 'V6 开、V12/V13 全关，罐彻底隔离——检修、换水、查漏时才这么干'
  })[t], t === 'isolated' ? 'warn' : 'step');
}

/* ---------- 图元 ---------- */
function chVlv(id, x, y, big){
  const o = chOn(id), pct = Math.round(chVal(id) * 100);
  const mod = (id === 'V2' || id === 'V7' || id === 'V11');
  const r = big ? 10 : 9;
  return '<g class="vlv ' + (o ? 'open' : 'shut') + (mod ? ' mod' : '') + '" data-v="' + id + '">'
    + '<title>' + id + ' · ' + (CH_VALNAME[id] || '') + '（点击开/关）</title>'
    + '<rect class="hit" x="' + (x - 15) + '" y="' + (y - 20) + '" width="30" height="40" rx="4"/>'
    + '<line class="vlv-stem" x1="' + x + '" y1="' + (y - r) + '" x2="' + x + '" y2="' + (y - r - 7) + '"/>'
    + (mod ? '<rect class="vlv-act" x="' + (x - 6) + '" y="' + (y - r - 15) + '" width="12" height="8" rx="1.5"/>'
           : '<circle class="vlv-wheel" cx="' + x + '" cy="' + (y - r - 10) + '" r="4.5"/>')
    + '<path d="M' + (x - r) + ' ' + (y - r) + ' L' + (x + r) + ' ' + (y + r) + ' L' + (x + r) + ' ' + (y - r) + ' Z"/>'
    + '<path d="M' + (x - r) + ' ' + (y + r) + ' L' + (x - r) + ' ' + (y - r) + ' L' + (x + r) + ' ' + (y + r) + ' Z" opacity=".55"/>'
    + '<circle class="vlv-dot" cx="' + (x + r + 3) + '" cy="' + (y - r - 2) + '" r="2.6"/>'
    + (pct > 0 && pct < 100 ? '<text class="vlvp" x="' + (x + 13) + '" y="' + (y + 15) + '">' + pct + '%</text>' : '')
    + '<text class="vlvt" x="' + (x + 12) + '" y="' + (y - 8) + '">' + id + '</text>'
    + '</g>';
}
function chPump(id, x, y, r){
  r = r || 24;
  const k = (r / 24).toFixed(4);
  const nm = { cwp: '冷却水泵', chwp: '一次冷冻水泵', secp: '二次泵' }[id] || id;
  return '<g class="dev chp" data-p="' + id + '">'
    + '<title>' + nm + '（点击启停）</title>'
    + '<rect class="hit" x="' + (x - 42*k) + '" y="' + (y - 42*k) + '" width="' + (84*k) + '" height="' + (84*k) + '" rx="' + r + '"/>'
    + '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">'
    + '<circle class="pmp-ring" cx="0" cy="0" r="31"/>'
    + '<path class="pmp" d="M-27 23 h54 v6 h-54 Z"/>'
    + '<rect class="pmp" x="-36" y="-7" width="13" height="14" rx="1"/>'
    + '<rect class="pmp" x="-39" y="-10" width="4" height="20"/>'
    + '<rect class="pmp" x="5" y="-36" width="14" height="13"/>'
    + '<rect class="pmp" x="3" y="-39" width="18" height="4"/>'
    + '<circle class="pmp" cx="0" cy="0" r="24"/>'
    + '<g class="spin-slow pmp-imp" id="imp-' + id + '">'
    + [0,60,120,180,240,300].map(a => '<path transform="rotate(' + a + ')" d="M0 -2 Q9 -13 17 -7 Q13 3 3 2 Z"/>').join('')
    + '</g>'
    + '<circle class="pmp" cx="0" cy="0" r="3.4"/>'
    + '<circle class="pmp-dot" cx="24" cy="-24" r="4"/>'
    + '</g></g>';
}
function chFan(x, y, r, id){
  return '<g class="fan" id="' + id + '">'
    + '<circle class="fan-c" cx="' + x + '" cy="' + y + '" r="' + r + '"/>'
    + '<g class="spin-slow fan-bl">'
    + [0,72,144,216,288].map(a => {
      const rad = a * Math.PI / 180;
      return '<path d="M' + x + ' ' + y + ' Q' + (x + Math.cos(rad - .5) * r * .95) + ' ' + (y + Math.sin(rad - .5) * r * .95)
        + ' ' + (x + Math.cos(rad) * r * .92) + ' ' + (y + Math.sin(rad) * r * .92)
        + ' Q' + (x + Math.cos(rad + .45) * r * .55) + ' ' + (y + Math.sin(rad + .45) * r * .55) + ' ' + x + ' ' + y + ' Z"/>';
    }).join('')
    + '</g></g>';
}
function chP(pts, lvl, id, rev){
  return '<polyline class="wire flowp' + (rev ? ' rev' : '') + '" id="' + id + '" data-lv="' + lvl + '" points="'
    + pts.map(p => p[0] + ',' + p[1]).join(' ') + '"/>';
}
/* 沿管线等距撒方向箭头 */
function chArw(pts, n, id, lvl){
  const segs = []; let tot = 0;
  for (let i = 1; i < pts.length; i++){
    const d = Math.hypot(pts[i][0] - pts[i-1][0], pts[i][1] - pts[i-1][1]);
    segs.push({ a: pts[i-1], b: pts[i], d: d, acc: tot }); tot += d;
  }
  if (tot < 34) return '';
  const g = [];
  for (let k = 1; k <= n; k++){
    const t = tot * k / (n + 1);
    let s = segs[segs.length - 1];
    for (let j = 0; j < segs.length; j++){ if (t <= segs[j].acc + segs[j].d){ s = segs[j]; break; } }
    const r = (t - s.acc) / (s.d || 1);
    const x = s.a[0] + (s.b[0] - s.a[0]) * r, y = s.a[1] + (s.b[1] - s.a[1]) * r;
    const ang = Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]) * 180 / Math.PI;
    g.push('<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + ang.toFixed(1) + ')">'
      + '<path d="M-5.4 -3.4 L5.4 0 L-5.4 3.4"/></g>');
  }
  return '<g class="arw" data-for="' + id + '" data-lv="' + lvl + '">' + g.join('') + '</g>';
}
function chSeg(pts, lvl, id, n){
  return chP(pts, lvl, id) + (n === 0 ? '' : chArw(pts, n || 1, id, lvl));
}

/* ================================ 绘制（SCADA 风格重设计） ================================
   布局按工艺顺序左→右：冷却塔 → 冷却泵 → 冷机/板换 → 一次泵 → 蓄冷罐 → 二次泵 → 分集水器 → 列间空调
   色系：冷却水=橙（供）/金（回）· 冷冻水=青（供）/蓝紫（回）· 运行=绿 · 停机=灰 · 故障=红
   ========================================================================================= */
function chBadge(x, y, w, label, id, val, cls){
  return '<g class="ch-badge ' + (cls || '') + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="34" rx="5"/>'
    + '<text class="ch-badge-lb" x="' + (x + 10) + '" y="' + (y + 14) + '">' + label + '</text>'
    + '<text class="ch-badge-v" id="' + id + '" x="' + (x + w - 10) + '" y="' + (y + 27) + '" text-anchor="end">' + val + '</text></g>';
}
function chBuild(){
  beginBuild();
  const Z = B.z, W = B.w, D = B.d, T = B.t;

  /* ---------- 顶部模式横幅：当前模式 + 水流路径 + 关键 KPI ---------- */
  Z.push('<rect class="ch-banner" x="40" y="12" width="1680" height="62" rx="8"/>');
  T.push(txt(62, 40, '水冷系统', 'ch-title', null, 19));
  T.push(txt(62, 62, '冷机 / 板换 / 冷却塔 / 蓄冷罐 · BAS V1.5', 'val', null, 10));
  T.push('<g class="ch-mode-pill"><rect x="300" y="24" width="150" height="38" rx="19"/>'
    + '<circle class="ch-mode-dot" cx="326" cy="43" r="6"/>'
    + '<text class="ch-mode-t" id="ch-b-mode" x="382" y="49" text-anchor="middle">冷机制冷</text></g>');
  T.push('<text class="ch-path" id="ch-b-path" x="472" y="49">冷却塔 → 冷却泵 → 冷凝器 → 塔 ｜ 蒸发器 → 一次泵 → 蓄冷罐 → 二次泵 → 列间空调</text>');
  T.push(chBadge(1180, 26, 150, '冷冻供/回水', 'ch-b-sup', '--/--℃', 'cold'));
  T.push(chBadge(1342, 26, 150, '冷机 COP·负荷', 'ch-b-cop', '--', 'warm'));
  T.push(chBadge(1504, 26, 196, '蓄冷量 · 湿球', 'ch-b-soc', '--', 'cold'));

  /* ---------- 分区 ---------- */
  Z.push('<rect class="zone ch-zone-a" x="40" y="88" width="770" height="790" rx="8"/>');
  T.push(txt(56, 110, '① 冷源侧 · 冷却水环（橙）+ 冷机 / 板换', 'zone-t ch-zone-t', null, 11));
  Z.push('<rect class="zone ch-zone-b" x="824" y="88" width="900" height="790" rx="8"/>');
  T.push(txt(840, 110, '② 输配侧 · 冷冻水环（青）蓄冷罐 / 二次泵 / 列间空调', 'zone-t ch-zone-t', null, 11));

  /* ================= 冷却塔：风机 + 喷淋 + 填料 + 集水盘 ================= */
  D.push('<g class="ch-eq" id="eq-tower">'
    + '<path class="ct" d="M72 150 L84 118 H206 L218 150 V244 H72 Z"/>'
    + '<rect class="ct-deck" x="84" y="118" width="122" height="10"/>'
    + chFan(145, 138, 17, 'ctfan')
    + '<line class="ct-spraybar" x1="82" y1="162" x2="208" y2="162"/>'
    + [0,1,2,3,4,5].map(i => '<path class="ct-noz" d="M' + (92 + i*22) + ' 162 l4 7 h-8 Z"/>').join('')
    + [0,1,2,3].map(i => '<path class="ct-fill" d="M78 ' + (182 + i*11) + ' l18 -8 l18 8 l18 -8 l18 8 l18 -8 l18 8 l18 -8"/>').join('')
    + '<rect class="ct-basin" x="72" y="226" width="146" height="18"/>'
    + '<line class="ct-lv" x1="76" y1="233" x2="214" y2="233"/>'
    + '<circle class="ch-st" id="st-tower" cx="206" cy="128" r="5"/>'
    + '<text class="lbl strong" x="145" y="208" text-anchor="middle" font-size="11">冷却塔 CT-01</text>'
    + '<text class="lbl val" id="ch-ctt" x="108" y="221" text-anchor="middle" font-size="9.5">出水 --℃</text>'
    + '<text class="lbl val" id="ch-wb-t" x="186" y="221" text-anchor="middle" font-size="9.5">湿球 --℃</text>'
    + '</g>');
  T.push('<g id="ctrain">' + [0,1,2,3,4,5,6,7].map(i =>
    '<line class="ct-rain" x1="' + (84 + i*17) + '" y1="170" x2="' + (84 + i*17) + '" y2="' + (190 + (i%3)*12) + '"/>').join('') + '</g>');

  /* ================= 冷却水环 ================= */
  W.push(chSeg([[145,244],[145,300],[214,300]], 'ch-cw', 'p-cw0', 0));
  D.push(chVlv('V9', 145, 272));
  D.push(chPump('cwp', 250, 300, 24));
  T.push(txt(250, 350, '冷却水泵', 'strong', 'middle', 10));
  T.push('<text class="lbl val ch-freq" id="ch-cwpf" x="250" y="365" text-anchor="middle" font-size="9.5">45Hz</text>');

  W.push(chSeg([[286,300],[300,300],[300,420],[348,420]], 'ch-cw', 'p-cw1', 1));
  W.push(chSeg([[300,300],[300,506],[470,506]], 'ch-cw', 'p-cw2', 1));
  W.push(chSeg([[470,506],[600,506]], 'ch-cw', 'p-cwby', 1));
  D.push(chVlv('V1', 535, 506));
  T.push(txt(535, 486, '板换旁通', 'val', 'middle', 8.5));
  W.push(chSeg([[470,506],[470,560]], 'ch-cw', 'p-cw3', 0));
  D.push(chVlv('V2', 470, 533, true));
  W.push(chSeg([[600,560],[600,506]], 'ch-cw', 'p-cw4', 0));
  D.push(chVlv('V3', 600, 533));
  W.push(chSeg([[600,506],[700,506],[700,130],[320,130]], 'ch-cwR', 'p-cw5', 2));
  W.push(chSeg([[348,330],[320,330],[320,130],[214,130]], 'ch-cwR', 'p-cw6', 2));
  D.push(chVlv('V10', 320, 176));
  T.push(txt(510, 122, '冷却水回塔（热）', 'val ch-loop-lb warm', 'middle', 9));

  /* ================= 变频离心冷机：离心叶轮 + 冷凝器/蒸发器/EXV ================= */
  T.push(txt(330, 172, '变频离心式冷水机组 CH-01', 'strong', null, 12));
  T.push('<circle class="ch-st" id="st-chiller" cx="656" cy="166" r="5"/>');
  D.push('<g id="ch-chl"><rect class="chl" x="330" y="184" width="340" height="300" rx="10"/>'
    /* 离心压缩机：蜗壳 + 后弯叶轮（非涡旋螺旋） */
    + '<circle class="ch-comp" cx="500" cy="238" r="30"/>'
    + '<path class="ch-volute" d="M500 208 a30 30 0 1 1 -21 51 l14 -6 a22 22 0 1 0 7 -45 Z"/>'
    + '<g class="spin-slow" id="comp-rot">'
    + [0,40,80,120,160,200,240,280,320].map(a =>
        '<path class="ch-vane" transform="rotate(' + a + ' 500 238)" d="M500 238 Q514 230 520 216 Q510 224 502 232 Z"/>').join('')
    + '</g>'
    + '<circle class="ch-hub" cx="500" cy="238" r="6"/>'
    + '<rect class="ch-motor" x="536" y="226" width="34" height="24" rx="3"/>'
    + '<text class="lbl val" x="553" y="241" text-anchor="middle" font-size="8">VFD</text>'
    + '<text class="lbl strong" x="500" y="282" text-anchor="middle" font-size="9.5">离心压缩机</text>'
    /* 冷凝器（左，冷却侧）/ 蒸发器（右，冷冻侧）：卧式筒体 + 管束 + 端盖 */
    + '<rect class="ch-shell" x="344" y="296" width="128" height="168" rx="14"/>'
    + '<path class="ch-cap" d="M344 310 a14 14 0 0 1 14 -14 h100 a14 14 0 0 1 14 14 Z"/>'
    + [0,1,2,3,4].map(i => '<line class="ch-tube" x1="354" y1="' + (322 + i*30) + '" x2="462" y2="' + (322 + i*30) + '"/>').join('')
    + '<text class="lbl strong" x="408" y="402" text-anchor="middle" font-size="11">冷凝器</text>'
    + '<text class="lbl val" id="ch-cwt" x="408" y="420" text-anchor="middle" font-size="9.5">冷却水 --/--℃</text>'
    + '<rect class="ch-shell cold" x="528" y="296" width="128" height="168" rx="14"/>'
    + '<path class="ch-cap cold" d="M528 310 a14 14 0 0 1 14 -14 h100 a14 14 0 0 1 14 14 Z"/>'
    + [0,1,2,3,4].map(i => '<line class="ch-tube cold" x1="538" y1="' + (322 + i*30) + '" x2="646" y2="' + (322 + i*30) + '"/>').join('')
    + '<text class="lbl strong" x="592" y="402" text-anchor="middle" font-size="11">蒸发器</text>'
    + '<text class="lbl val" id="ch-chwt" x="592" y="420" text-anchor="middle" font-size="9.5">冷冻水 --/--℃</text>'
    /* 制冷剂回路 */
    + '<path d="M592 296 V238 H534" fill="none" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path d="M560 234 L549 238 L560 242 Z" fill="#38bdf8"/>'
    + '<text class="lbl val" x="562" y="228" text-anchor="middle" font-size="8.5" fill="#7dd3fc">吸气</text>'
    + '<path d="M470 238 H408 V296" fill="none" stroke="#f97316" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path d="M442 234 L431 238 L442 242 Z" fill="#f97316"/>'
    + '<text class="lbl val" x="440" y="228" text-anchor="middle" font-size="8.5" fill="#fdba74">排气</text>'
    + '<path d="M472 436 H528" fill="none" stroke="#eab308" stroke-width="2.4" stroke-dasharray="5 3"/>'
    + '<path d="M493 429 L509 436 L493 443 Z" fill="#facc15"/>'
    + '<path d="M507 429 L491 436 L507 443 Z" fill="#facc15" opacity=".7"/>'
    + '<text class="lbl val" x="500" y="458" text-anchor="middle" font-size="8.5" fill="#fde047">电子膨胀阀 EXV</text>'
    + '</g>');
  T.push(chBadge(330, 494, 170, 'COP · 负荷', 'ch-cop', '--', 'warm'));
  T.push(txt(670, 518, '预冷时板换与冷机并联，负荷≈45%', 'val', 'end', 9));

  /* ================= 板式换热器：人字纹板片 + 四接口温度 ================= */
  D.push('<g class="ch-eq" id="eq-hx"><rect class="hx" x="430" y="560" width="190" height="110" rx="6"/>'
    + [0,1,2,3,4,5,6].map(i => '<path class="hx-pl" d="M' + (444 + i*24) + ' 568 l12 20 l-12 20 l12 20 l-12 20 l12 14"/>').join('')
    + '<circle class="hx-port warm" cx="470" cy="560" r="5"/><circle class="hx-port warm" cx="600" cy="560" r="5"/>'
    + '<circle class="hx-port cold" cx="470" cy="670" r="5"/><circle class="hx-port cold" cx="600" cy="670" r="5"/>'
    + '<rect class="ch-tag" x="462" y="592" width="126" height="46" rx="5"/>'
    + '<text class="lbl strong" x="525" y="610" text-anchor="middle" font-size="11">板式换热器 HX-01</text>'
    + '<text class="lbl val" id="ch-hx-t" x="525" y="628" text-anchor="middle" font-size="9">冷却 --℃ · 冷冻 --℃</text>'
    + '<text class="lbl val" x="452" y="552" text-anchor="middle" font-size="8.5">冷却进</text>'
    + '<text class="lbl val" x="618" y="552" text-anchor="middle" font-size="8.5">冷却出</text>'
    + '<text class="lbl val" x="452" y="688" text-anchor="middle" font-size="8.5">冷冻回</text>'
    + '<text class="lbl val" x="618" y="688" text-anchor="middle" font-size="8.5">冷冻供</text>'
    + '</g>');

  /* ================= 冷冻水：蒸发器 / 板换 → 一次泵 ================= */
  D.push(chPump('chwp', 760, 250, 26));
  T.push(txt(760, 300, '一次冷冻泵', 'strong', 'middle', 10));
  T.push('<text class="lbl val ch-freq" id="ch-chwpf" x="760" y="315" text-anchor="middle" font-size="9.5">42Hz</text>');

  W.push(chSeg([[656,350],[720,350]], 'ch-chw', 'p-chw1', 1));
  W.push(chSeg([[720,350],[720,250],[724,250]], 'ch-chw', 'p-chw1b', 2));
  D.push(chVlv('V4', 690, 350));
  W.push(chSeg([[600,670],[600,720],[720,720],[720,350]], 'ch-chw', 'p-chw4', 2));
  D.push(chVlv('V5', 660, 720));
  W.push(chSeg([[592,464],[592,490],[140,490],[140,790]], 'ch-chwR', 'p-chw2', 2));
  D.push(chVlv('V14', 244, 490));
  W.push(chSeg([[470,670],[470,790]], 'ch-chwR', 'p-chw3', 1));
  T.push(txt(140, 478, '冷冻回水总管', 'val ch-loop-lb cold', 'middle', 9));

  /* ================= 蓄冷罐：斜温层 + 大字蓄冷量 + 刻度 ================= */
  D.push('<g class="ch-eq" id="eq-tank">'
    + '<rect class="tank" x="880" y="300" width="130" height="340" rx="12"/>'
    + '<rect class="tank-w" id="tank-warm" x="886" y="306" width="118" height="149" rx="9"/>'
    + '<rect class="tank-c" id="tank-cold" x="886" y="455" width="118" height="179" rx="9"/>'
    + '<line class="tank-line" id="tank-line" x1="886" y1="455" x2="1004" y2="455"/>'
    + [0,25,50,75,100].map(v => { const y = 634 - v * 3.28;
        return '<line class="tank-tick" x1="1004" y1="' + y + '" x2="1012" y2="' + y + '"/>'
             + '<text class="lbl val" x="1016" y="' + (y + 3) + '" font-size="8">' + v + '</text>'; }).join('')
    + '<text class="lbl strong" x="945" y="330" text-anchor="middle" font-size="11">蓄冷罐 TES-01</text>'
    + '<text class="lbl" x="945" y="346" text-anchor="middle" font-size="8.5" fill="#ffb3a0">上布水器 · 暖水区</text>'
    + '<text class="lbl" id="tank-tc" x="945" y="448" text-anchor="middle" font-size="9" fill="#ffd27a">斜温层</text>'
    + '<text class="ch-soc-big" id="tank-soc" x="945" y="592" text-anchor="middle">62%</text>'
    + '<text class="lbl" x="945" y="612" text-anchor="middle" font-size="8.5" fill="#8fd8ff">蓄冷量 · 下布水器</text>'
    + '</g>');

  W.push(chSeg([[796,250],[945,250],[945,300]], 'ch-chw', 'p-chw5', 2));
  D.push(chVlv('V15', 862, 250));
  D.push(chVlv('V8', 945, 276));
  W.push(chSeg([[945,250],[1045,250],[1045,700],[945,700]], 'ch-chw', 'p-tkbp', 2));
  D.push(chVlv('V6', 1045, 470));
  T.push(txt(1058, 466, '离线旁通', 'val', null, 8.5));
  W.push(chSeg([[945,640],[945,700]], 'ch-chw', 'p-tk1', 0));
  W.push(chSeg([[945,700],[1039,700]], 'ch-chw', 'p-tk2', 1));
  D.push(chVlv('V12', 1000, 700));
  W.push(chSeg([[820,790],[820,600],[880,600]], 'ch-chwR', 'p-tk3', 2));
  D.push(chVlv('V13', 848, 600));

  D.push(chPump('secp', 1075, 700, 22));
  T.push(txt(1075, 744, '二次泵', 'strong', 'middle', 10));
  W.push(chSeg([[1097,700],[1097,200],[1115,200]], 'ch-chw', 'p-s0', 2));
  D.push(chVlv('V11', 1097, 430, true));
  T.push(txt(1084, 424, '总管调节', 'val', 'end', 8.5));

  /* ================= 分水器 / 集水器 ================= */
  D.push('<g><rect class="hdr" id="ch-hdrS" data-lv="ch-chw" x="1115" y="192" width="565" height="18" rx="9"/>'
    + '<text class="lbl strong" x="1122" y="184" font-size="11">分水器（供水）</text>'
    + '<rect class="hdr" id="ch-hdrR" data-lv="ch-chwR" x="1115" y="640" width="565" height="18" rx="9"/>'
    + '<text class="lbl strong" x="1122" y="680" font-size="11">集水器（回水）</text></g>');
  T.push(chBadge(1420, 146, 260, '冷冻水供 / 回', 'ch-supret', '-- / --℃', 'cold'));
  T.push('<text class="lbl val" id="ch-sup" x="1676" y="184" text-anchor="end" font-size="10">供水 --℃</text>');
  T.push('<text class="lbl val" id="ch-ret" x="1676" y="680" text-anchor="end" font-size="10">回水 --℃</text>');
  W.push(chSeg([[1115,649],[1115,790],[140,790]], 'ch-chwR', 'p-rm1', 3));
  W.push(chSeg([[1665,210],[1665,640]], 'ch-chwR', 'p-bp7', 2));
  D.push(chVlv('V7', 1665, 424, true));
  T.push(txt(1652, 418, '压差旁通', 'val', 'end', 8.5));

  /* ================= 末端：列间空调 ×3（冷/热通道 + 机柜列） ================= */
  [[1205, '列间空调-1', 'V16'], [1375, '列间空调-2', 'V17'], [1545, '列间空调-3', 'V18']].forEach(([cx, nm, v]) => {
    W.push(chSeg([[cx,210],[cx,270]], 'ch-chw', 'p-s' + cx, 0));
    W.push(chSeg([[cx,600],[cx,640]], 'ch-chwR', 'p-r' + cx, 0));
    D.push(chVlv(v, cx, 240));
    D.push('<g class="ch-eq inrow">'
      + '<rect class="aisle cold" x="' + (cx-78) + '" y="270" width="26" height="330"/>'
      + '<rect class="aisle hot" x="' + (cx+52) + '" y="270" width="26" height="330"/>'
      + '<text class="aisle-lb" x="' + (cx-65) + '" y="440" text-anchor="middle" transform="rotate(-90 ' + (cx-65) + ' 440)">冷通道</text>'
      + '<text class="aisle-lb hot" x="' + (cx+65) + '" y="440" text-anchor="middle" transform="rotate(-90 ' + (cx+65) + ' 440)">热通道</text>'
      + '<rect class="crac" x="' + (cx-52) + '" y="270" width="104" height="330" rx="6"/>'
      + '<text class="lbl strong" x="' + cx + '" y="294" text-anchor="middle" font-size="10.5">' + nm + '</text>'
      + '<rect class="crac-coil" x="' + (cx-40) + '" y="306" width="80" height="64" rx="3"/>'
      + [0,1,2,3].map(i => '<path class="ch-tube cold" d="M' + (cx-36) + ' ' + (316 + i*14) + ' h72" fill="none"/>').join('')
      + '<text class="lbl val" x="' + cx + '" y="386" text-anchor="middle" font-size="8.5">冷冻水盘管</text>'
      + chFan(cx, 452, 30, 'fan' + cx)
      + '<text class="lbl val" x="' + cx + '" y="502" text-anchor="middle" font-size="8.5">EC 风机</text>'
      + [0,1,2].map(i => '<rect class="rack" x="' + (cx-40 + i*28) + '" y="520" width="22" height="44" rx="2"/>').join('')
      + '<text class="lbl val" id="ch-sup' + cx + '" x="' + cx + '" y="584" text-anchor="middle" font-size="9.5">送风 --℃</text>'
      + '</g>');
  });

  /* ================= 补水定压 ================= */
  D.push('<g class="ch-eq"><rect class="hx" x="250" y="656" width="130" height="70" rx="6"/>'
    + '<circle class="ch-gauge" cx="282" cy="686" r="14"/>'
    + '<line class="ch-needle" x1="282" y1="686" x2="290" y2="678"/>'
    + '<text class="lbl strong" x="344" y="682" text-anchor="middle" font-size="10">补水定压</text>'
    + '<text class="lbl val" x="344" y="698" text-anchor="middle" font-size="9">0.35 MPa</text>'
    + '<text class="lbl val" id="ch-mu" x="315" y="716" text-anchor="middle" font-size="9">0.6 m³/h</text></g>');
  W.push(chSeg([[315,726],[315,790]], 'ch-chw', 'p-mu', 1));

  /* ---------- 底部图例 + 读图说明 ---------- */
  Z.push('<rect class="ch-legend" x="40" y="892" width="1680" height="46" rx="8"/>');
  const lg = [
    ['#e2763f', '冷却水供（塔→冷凝器/板换）'], ['#d9a24a', '冷却水回（→塔）'],
    ['#35bdf0', '冷冻水供（→末端）'], ['#6f8fe8', '冷冻水回（→冷源）'],
    ['#2ed47f', '运行 / 阀开'], ['#5f7484', '停机 / 阀关'], ['#ff5a5a', '故障']
  ];
  lg.forEach((it, i) => {
    const x = 64 + i * 238;
    T.push('<line x1="' + x + '" y1="915" x2="' + (x + 34) + '" y2="915" stroke="' + it[0] + '" stroke-width="5" stroke-linecap="round"/>'
      + txt(x + 42, 919, it[1], 'val', null, 9.5));
  });
  T.push(txt(44, 962, '读图：粗线=供水 · 箭头=流向 · 点阀门开/关、点水泵启停 · V2/V7/V11 为调节阀（带执行器方框与开度%）· V6 蓄冷离线旁通 · V7 末端压差旁通 · V13 放冷回水进罐', 'val', null, 9.5));

  endBuild();
}

/* ================================ 上色 ================================ */
function chPaint(){
  if (!document.getElementById('ch-sup')) return;
  const V = chOn;
  const cwP = CHST.cwp && CHST.tower, chwP = CHST.chwp, secP = CHST.secp, run = CHST.chiller;
  const coldSrc = chwP && (V('V4') || V('V5'));            /* 一次泵有没有来水 */
  const dist = secP && (V('V8') || V('V6')) && V('V12');    /* 出罐/旁通到末端 */
  const plate = V('V2') && V('V3') && cwP;                  /* 板换冷却侧通水 */

  const seg = {
    /* 冷却水 */
    'p-cw0':  cwP,
    'p-cw1':  cwP && run,
    'p-cw2':  cwP && (run || plate),
    'p-cwby': cwP && V('V1'),
    'p-cw3':  cwP && V('V2'),
    'p-cw4':  plate,
    'p-cw5':  cwP && (run || plate),
    'p-cw6':  cwP && (run || plate),

    /* 冷冻水 · 冷源侧 */
    'p-chw1': run && V('V4'),
    'p-chw1b': coldSrc,
    'p-chw4': chwP && V('V5'),
    'p-chw2': run && V('V4'),
    'p-chw3': chwP && V('V5'),

    /* 蓄冷罐 + 输送 */
    'p-chw5': coldSrc || dist,
    'p-tkbp': V('V6') && (coldSrc || dist),
    'p-tk1':  dist,
    'p-tk2':  dist,
    'p-tk3':  V('V13') && (CHST.tank === 'discharge' || CHST.tank === 'offline'),
    'p-s0':   dist && V('V11'),
    'p-rm1':  dist && V('V11'),
    'p-bp7':  secP && V('V7'),
    'p-mu':   true
  };
  Object.keys(seg).forEach(id => upLit(id, !!seg[id]));

  upLit('ch-hdrS', dist && V('V11') && (V('V16') || V('V17') || V('V18')));
  upLit('ch-hdrR', dist && V('V11') && (V('V16') || V('V17') || V('V18')));

  const spin = (id, on) => { const e = document.getElementById(id); if (e) e.classList.toggle('spin-off', !on); };
  spin('imp-cwp', cwP); spin('imp-chwp', chwP); spin('imp-secp', secP);
  spin('ctfan', cwP);
  [1205, 1375, 1545].forEach(x => spin('fan' + x, dist));
  spin('comp-rot', run);
  const ct = document.getElementById('ctrain'); if (ct) ct.style.opacity = cwP ? 1 : .15;
  const comp = document.getElementById('comp-rot'); if (comp) comp.style.opacity = run ? 1 : .25;
  const chlg = document.getElementById('ch-chl'); if (chlg) chlg.style.opacity = run ? 1 : .45;

  document.querySelectorAll('.vlv').forEach(g => g.classList.toggle('open', chOn(g.dataset.v)));
  document.querySelectorAll('.arw').forEach(g => {
    const p = document.getElementById(g.dataset.for);
    const on = !!(p && p.classList.contains('live'));
    g.classList.toggle('on', on);
    g.style.stroke = on ? (LVC[g.dataset.lv] || '') : '';
  });

  /* 温度 / 液位 / 频率 */
  const sup = CHST.supply, ret = CHST.ret;
  upTxt('#ch-sup', '供水 ' + sup.toFixed(1) + '℃');
  upTxt('#ch-ret', '回水 ' + ret.toFixed(1) + '℃');
  [1205, 1375, 1545].forEach(x => upTxt('#ch-sup' + x, '送风 ' + (sup + 12).toFixed(0) + '℃ · 回风 ' + (sup + 24).toFixed(0) + '℃'));
  const lvl = CHST.soc;
  upTxt('#tank-soc', lvl.toFixed(0) + '%');
  const line = document.getElementById('tank-line'), cold = document.getElementById('tank-cold');
  if (line && cold){
    const y = 305 + 330 * (1 - lvl / 100);
    line.setAttribute('y1', y); line.setAttribute('y2', y);
    cold.setAttribute('y', y); cold.setAttribute('height', Math.max(0, 640 - y));
    const tc = document.getElementById('tank-tc');
    if (tc){
      tc.setAttribute('y', Math.max(324, y - 8));
      tc.textContent = CHST.tank === 'discharge' ? '斜温层 · 放冷中'
        : CHST.tank === 'offline' ? '斜温层 · 离线充冷'
        : CHST.tank === 'isolated' ? '斜温层 · 已隔离'
        : (lvl > 92 ? '斜温层 · 已蓄满' : '斜温层 · 在线运行');
    }
  }
  const ctt = document.getElementById('ch-ctt');
  if (ctt) ctt.textContent = cwP ? '出水 ' + CHST.cws.toFixed(1) + '℃' : '停运';
  upTxt('#ch-cwt', '冷却水 ' + CHST.cws.toFixed(1) + '/' + CHST.cwrS.toFixed(1) + '℃');
  upTxt('#ch-chwt', '冷冻水 ' + sup.toFixed(1) + '/' + ret.toFixed(1) + '℃');
  /* COP 随冷却水温度与负荷变化：冷却水越热、负荷越偏离高效区，COP 越差 */
  const _cop = Math.max(2.8, 6.4 - Math.max(0, CHST.cws - 24) * 0.09 - Math.abs(CHST.load - 70) * 0.008);
  const _engCop = _cop.toFixed(2);
  upTxt('#ch-cop', run ? 'COP ' + _engCop + ' · ' + Math.round(CHST.load) + '%'
    : (CHST.mode === 'free' ? '板换 免费冷' : (CHST.mode === 'pre' ? '板换预冷 + 冷机' : '待机')));
  upTxt('#ch-cwpf', CHST.vfd.cwp + 'Hz');
  upTxt('#ch-chwpf', CHST.vfd.chwp + 'Hz');
  upTxt('#chN1', Math.round(CHST.load));
  upTxt('#chN2', sup.toFixed(1));
  upTxt('#chN3', ret.toFixed(1));
  upTxt('#chN4', lvl.toFixed(0) + '%');
  upTxt('#chN5', CHST.wb.toFixed(0));
  upTxt('#chN6', CHMODE_LB[CHST.mode]);
  upTxt('#chN7', CHTANK_LB[CHST.tank]);
  const pm = document.getElementById('pMode'); if (pm) pm.textContent = CHMODE_LB[CHST.mode];
  const ps = document.getElementById('pStat'); if (ps) ps.textContent = CHTANK_LB[CHST.tank];
  /* 横幅 + 徽章 + 状态点（SCADA 重设计） */
  upTxt('#ch-b-mode', CHMODE_LB[CHST.mode]);
  upTxt('#ch-b-path', {
    mech: '冷却塔 → 冷却泵 → 冷凝器 → 塔 ｜ 蒸发器 → 一次泵 → 蓄冷罐 → 二次泵 → 列间空调',
    pre:  '冷却塔 → 板换预冷 + 冷机补冷（V4/V5 同开）→ 一次泵 → 蓄冷罐 → 二次泵 → 列间空调',
    free: '冷却塔 → 板换独立供冷（冷机停）→ 一次泵 → 蓄冷罐 → 二次泵 → 列间空调'
  }[CHST.mode] + ' ｜ 蓄冷罐' + CHTANK_LB[CHST.tank]);
  upTxt('#ch-b-sup', sup.toFixed(1) + ' / ' + ret.toFixed(1) + '℃');
  upTxt('#ch-b-cop', run ? _engCop + ' · ' + Math.round(CHST.load) + '%' : '停机');
  upTxt('#ch-b-soc', lvl.toFixed(0) + '% · ' + CHST.wb.toFixed(0) + '℃');
  upTxt('#ch-supret', sup.toFixed(1) + ' / ' + ret.toFixed(1) + '℃');
  upTxt('#ch-wb-t', '湿球 ' + CHST.wb.toFixed(0) + '℃');
  upTxt('#ch-hx-t', '冷却 ' + CHST.cws.toFixed(1) + '℃ · 冷冻 ' + sup.toFixed(1) + '℃');
  const stDot = (id, on, bad) => { const e = document.getElementById(id);
    if (e) e.setAttribute('class', 'ch-st ' + (bad ? 'bad' : on ? 'run' : 'off')); };
  stDot('st-tower', cwP); stDot('st-chiller', run);
  document.querySelectorAll('.chp').forEach(g => {
    const k = g.dataset.p;
    g.classList.toggle('run', !!(k === 'cwp' ? CHST.cwp : k === 'secp' ? CHST.secp : CHST.chwp));
  });
  [['chChiller', CHST.chiller], ['chTower', CHST.tower], ['chCwp', CHST.cwp],
   ['chChwp', CHST.chwp], ['chSecp', CHST.secp]].forEach(([id, on]) => {
    const b = document.getElementById(id);
    if (b) b.classList.toggle('on', !!on);
  });
}

/* ---------- 热动态：温度随湿球 / 负荷 / 设备状态逐步变化，不再写死 ---------- */
function chThermal(){
  const cwP = CHST.cwp && CHST.tower;
  /* 冷却塔出水 = 湿球 + 逼近度（风机频率越高逼近度越小）；塔/泵停则水温向回水漂移 */
  const approach = Math.max(2.5, 7 - CHST.vfd.fan * 0.05);
  const cwsT = cwP ? CHST.wb + approach : CHST.cwrS;
  CHST.cws += (cwsT - CHST.cws) * 0.08;
  /* 冷凝器出水（回塔）= 塔出水 + 冷机排热温升；板换单独运行时温升小 */
  const heat = CHST.chiller ? 3 + CHST.load * 0.035 : (CHST.mode === 'free' ? 2.5 : 0.5);
  CHST.cwrS += ((CHST.cws + heat) - CHST.cwrS) * 0.08;
  /* 冷冻水供水目标：冷机在供→12℃；板换独立→冷却水+板换逼近；蓄冷放冷→13.5℃；无冷源→向回水升 */
  const plateOn = chOn('V2') && chOn('V3') && cwP && chOn('V5');
  let supT;
  if (CHST.chiller && CHST.chwp && chOn('V4')) supT = 12.0;
  else if (plateOn && CHST.chwp) supT = Math.min(CHST.ret, CHST.cws + 2.0);
  else if (CHST.tank === 'discharge' && CHST.soc > 0) supT = 13.5;
  else supT = CHST.ret + 2;
  CHST.supply += (supT - CHST.supply) * 0.06;
  /* 回水 = 供水 + 末端温差（二次泵停则温差塌陷） */
  const dt = CHST.secp ? 6 : 1.5;
  CHST.ret += ((CHST.supply + dt) - CHST.ret) * 0.05;
  /* 冷机负荷随模式与供水偏差微调 */
  if (CHST.chiller){
    const base = CHST.mode === 'pre' ? 45 : 78;
    CHST.load += ((base + Math.max(0, CHST.supply - 12) * 6) - CHST.load) * 0.05;
  } else CHST.load += (0 - CHST.load) * 0.1;
}
/* ---------- 蓄冷罐水位 + 模式条件计时 ---------- */
function chTick(){
  chThermal();
  if (CUR !== 'ch'){ if (CHST._tk){ clearInterval(CHST._tk); CHST._tk = null; } return; }
  const before = CHST.soc;
  if (CHST.tank === 'discharge') CHST.soc = Math.max(0, CHST.soc - 0.8);
  else if (CHST.tank === 'offline') CHST.soc = Math.min(100, CHST.soc + 1.2);
  else if (CHST.chwp && CHST.chiller) CHST.soc = Math.min(100, CHST.soc + 0.3);
  if (before < 100 && CHST.soc >= 100) log('✔ 蓄冷罐充满：V13 侧温度到 18.5℃ 以下，蓄冷完成', 'ok');
  if (before > 0 && CHST.soc <= 0) log('⚠ 蓄冷罐放空：15 分钟设计储量用完，必须马上恢复冷源', 'err');

  /* 条件计时：连续满足 N 分钟才切换（BAS：冷机→预冷 15min，预冷→自然 30min） */
  const j = chJudge();
  if (CHST.auto && j.m !== CHST.mode && CHST.tank !== 'isolated'){
    const need = (CHST.mode === 'mech' && j.m === 'pre') ? 15 : (CHST.mode === 'pre' && j.m === 'free') ? 30 : 15;
    CHST.holdNeed = need;
    CHST.hold++;
    if (CHST.hold === 1) log('● 判定目标模式「' + CHMODE_LB[j.m] + '」：' + j.why + '；开始计时 ' + need + ' 分钟（演示 1 分钟=1 秒），到点自动切换', 'step');
    if (CHST.hold >= need){
      CHST.hold = 0;
      chSetMode(j.m);
      SYS.ch.build(); SYS.ch.paint(); chStatus(); chRefresh();
      return;
    }
  } else CHST.hold = 0;
  chPaint();
  chStatus();
  chPhase();
  if (typeof MOB !== 'undefined' && MOB.open) mobPaint();
}
function chEnsureTick(){ if (!CHST._tk) CHST._tk = setInterval(chTick, 1000); }

/* 判定条件写进右侧逻辑面板（单独一块，不动 log） */
function chStatus(){
  const box = document.getElementById('chConds');
  if (!box) return;
  /* 这块面板挂在公共右栏（.trace）上，不是水冷专用容器。
     离开水冷必须清空，否则「冷机制冷 条件 2/4」会一直挂在中压 / 低压 / UPS 页面里。 */
  if (typeof CUR !== 'undefined' && CUR !== 'ch'){ if (box.innerHTML) box.innerHTML = ''; return; }
  const c = chConds(), j = chJudge(), pass = c.filter(x => x[1]).length;
  box.innerHTML = '<div class="chc-h">' + (CHST.auto ? '自动' : '手动') + ' · 前进方向：' + CHMODE_LB[j.m]
    + '　条件 ' + pass + '/' + c.length + '</div>'
    + c.map(x => '<div class="chc ' + (x[1] ? 'ok' : '') + '"><i>' + (x[1] ? '✓' : '✕') + '</i>' + x[0] + '</div>').join('')
    + (CHST.hold > 0 ? '<div class="chc bar">已持续 ' + CHST.hold + ' / ' + CHST.holdNeed + ' 分钟</div>' : '');
}


/* 右侧阶段卡 + 控制台按钮高亮跟随模式（build 不重渲染 console，得自己刷） */
let _chPhaseCache = '';
function chPhase(){
  const t = { mech: '冷机制冷模式 · 冷机供冷', pre: '预冷模式 · 板换预冷 + 冷机补冷', free: '自然冷却模式 · 板换独立供冷' }[CHST.mode];
  const sub = {
    mech: 'V1 旁通板换，V4 开 V5 关，冷机全负荷供冷',
    pre: 'V1 关 V3 开，V4/V5 同开，板换预冷 + 冷机补冷（负荷约 45%）',
    free: 'V2 全开 V5 开 V4 关，板换独立供冷，冷机停'
  }[CHST.mode] + ' · 蓄冷罐' + CHTANK_LB[CHST.tank];
  const key = t + sub;
  if (key === _chPhaseCache) return;
  _chPhaseCache = key;
  upTxt('#phaseT', t);
  upTxt('#phaseS', sub);
}
function chRefresh(){
  const c = document.getElementById('console');
  if (c && CUR === 'ch'){ c.innerHTML = chConsole(); chBind(); }
  chPhase();
}

/* ================================ 控制台 ================================ */
function chConsole(){
  const dev = (id, nm, on) => '<button id="' + id + '" class="ch-dev' + (on ? ' on' : '') + '">'
    + '<i class="ch-led"></i>' + nm + '<small>' + (on ? '运行' : '停机') + '</small></button>';
  return '<div class="cblock" style="flex:0 0 320px"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>① 制冷模式 · 蓄冷罐</h3><span class="tag">MODE</span></div>'
    + '<div class="cbody" style="gap:5px">'
    + '<div class="seg ch-seg-lg" id="chMode" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:3px">'
    + ['mech','pre','free'].map(k => '<button data-m="' + k + '" class="' + (CHST.mode === k ? 'on' : '') + '">' + CHMODE_LB[k] + '</button>').join('')
    + '</div>'
    + '<div class="seg" id="chTank" style="display:grid;grid-template-columns:1fr 1fr;gap:3px">'
    + ['online','offline','discharge','isolated'].map(k => '<button data-t="' + k + '" class="' + (CHST.tank === k ? 'on' : '') + '">' + CHTANK_LB[k] + '</button>').join('')
    + '</div>'
    + '<div class="ctl"><span>室外湿球</span><input type="range" id="chWb" min="-10" max="32" value="' + CHST.wb + '"><b id="chWbV">' + CHST.wb + '℃</b></div>'
    + '<div class="ctl"><span>冷却水回水</span><input type="range" id="chCwr" min="8" max="30" value="' + Math.round(CHST.cwr) + '"><b id="chCwrV">' + Math.round(CHST.cwr) + '℃</b></div>'
    + '<label class="chk"><input type="checkbox" id="chAuto"' + (CHST.auto ? ' checked' : '') + '> 满足条件自动切模式（满 15 / 30 分钟）</label>'
    + '</div></div></div>'
    + '<div class="cblock" style="flex:1 1 auto"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>② 设备启停 · 图上阀门/水泵也能点</h3><span class="tag">PLANT</span></div>'
    + '<div class="cbody" style="gap:5px">'
    + '<div class="seg ch-devs">'
    + dev('chChiller', '冷机', CHST.chiller) + dev('chTower', '冷却塔', CHST.tower)
    + dev('chCwp', '冷却泵', CHST.cwp) + dev('chChwp', '一次泵', CHST.chwp) + dev('chSecp', '二次泵', CHST.secp)
    + '</div>'
    + '<div class="seg"><button id="chValRst">阀门按模式复位</button><button id="chV2Up">V2 开度 +</button><button id="chV2Dn">V2 −</button><button id="chV7Up">V7 开度 +</button></div>'
    + '<div class="ch-valve-legend">V1 板换旁通 · V2 板换调节 · V3 板换出口 · V4 蒸发器 · V5 板换冷冻侧 · V6 离线旁通 · V7 压差 · V8 在线 · V9/V10 冷却塔 · V11 总管 · V12/V13 罐 · V14 手动 · V15 单元总阀 · V16~V18 列间支路</div>'
    + '</div></div></div>'
    + '<div class="cblock" style="flex:0 0 196px"><div class="pnl ch-fault-pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>③ 故障 / 灾备</h3><span class="tag">FAULT</span></div>'
    + '<div class="cbody" style="gap:5px">'
    + '<button class="gbtn stop ch-danger" id="chFail">⚠ 冷机全停 → 在线放冷</button>'
    + '<button class="gbtn" id="chPlate">板换故障 → 锁定冷机</button>'
    + '<button class="gbtn" id="chRst">系统复位</button>'
    + '</div></div></div>';
}
function chBind(){
  chEnsureTick();
  const seg = document.getElementById('chMode');
  if (seg) seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    chSetMode(b.dataset.m, true);
    SYS.ch.build(); SYS.ch.paint(); chStatus(); chRefresh();
  });
  const tk = document.getElementById('chTank');
  if (tk) tk.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    chSetTank(b.dataset.t, true);
    SYS.ch.build(); SYS.ch.paint(); chStatus(); chRefresh();
  });
  const wb = document.getElementById('chWb');
  if (wb) wb.addEventListener('input', () => {
    CHST.wb = +wb.value;
    const v = document.getElementById('chWbV'); if (v) v.textContent = CHST.wb + '℃';
    chStatus(); SYS.ch.paint();
  });
  const cw = document.getElementById('chCwr');
  if (cw) cw.addEventListener('input', () => {
    CHST.cwr = +cw.value;
    const v = document.getElementById('chCwrV'); if (v) v.textContent = CHST.cwr.toFixed(0) + '℃';
    chStatus(); SYS.ch.paint();
  });
  const au = document.getElementById('chAuto');
  if (au) au.onchange = () => { CHST.auto = au.checked; CHST.hold = 0; log('模式自动切换：' + (CHST.auto ? '开（够时长自动切）' : '关（只手动）'), 'step'); chStatus(); };

  const tog = (id, key, nm) => { const b = document.getElementById(id); if (b) b.onclick = () => {
    CHST[key] = !CHST[key];
    log((CHST[key] ? '启动' : '停止') + nm, CHST[key] ? 'ok' : 'warn');
    SYS.ch.paint(); chRefresh();
  }; };
  tog('chChiller', 'chiller', '冷水机组'); tog('chTower', 'tower', '冷却塔');
  tog('chCwp', 'cwp', '冷却水泵'); tog('chChwp', 'chwp', '一次冷冻水泵'); tog('chSecp', 'secp', '二次泵');

  const vr = document.getElementById('chValRst');
  if (vr) vr.onclick = () => { chResetValves(); log('阀门组按「' + CHMODE_LB[CHST.mode] + ' + ' + CHTANK_LB[CHST.tank] + '」复位', 'step'); SYS.ch.build(); SYS.ch.paint(); };
  const v2u = document.getElementById('chV2Up'), v2d = document.getElementById('chV2Dn');
  if (v2u) v2u.onclick = () => { CHVT.V2 = Math.min(1, +(chVal('V2') + .1).toFixed(2)); log('V2 开度 ' + Math.round(chVal('V2')*100) + '%（板换冷却侧调节阀，按冷凝压力走）', 'step'); SYS.ch.paint(); };
  if (v2d) v2d.onclick = () => { CHVT.V2 = Math.max(0, +(chVal('V2') - .1).toFixed(2)); SYS.ch.paint(); };
  const v7u = document.getElementById('chV7Up');
  if (v7u) v7u.onclick = () => { CHVT.V7 = Math.min(1, +(chVal('V7') + .1).toFixed(2)); log('V7 末端压差旁通开度 ' + Math.round(chVal('V7')*100) + '%', 'step'); SYS.ch.paint(); };

  const f = document.getElementById('chFail');
  if (f) f.onclick = () => {
    CHST.chiller = false; CHST.cwp = false;
    chSetTank('discharge', true);
    log('✖ 冷机全部故障 → 触发灾备：冷机停、冷却泵停，V8 保持开、V6 关，罐里的冷水顶末端 15 分钟', 'err');
    SYS.ch.build(); SYS.ch.paint();
  };
  const pl = document.getElementById('chPlate');
  if (pl) pl.onclick = () => {
    chSetMode('mech', true);
    CHVT.V2 = 0; CHVT.V3 = 0; CHVT.V5 = 0;
    log('✖ 板换故障 → 锁定冷机制冷模式：V2 / V3 / V5 全关，板换从系统里彻底摘出去', 'err');
    SYS.ch.build(); SYS.ch.paint();
  };
  const r = document.getElementById('chRst');
  if (r) r.onclick = () => {
    CHST.chiller = true; CHST.tower = true; CHST.cwp = true; CHST.chwp = true; CHST.secp = true;
    CHST.soc = 62; CHST.wb = 16; CHST.cwr = 24;
    chSetMode('mech', true); chSetTank('online', true);
    log('════ 水冷系统复位：冷机制冷 · 蓄冷罐在线 · 蓄冷 62% ════', 'seg');
    SYS.ch.build(); SYS.ch.paint();
  };
}

const CH_VALNAME = {
  V1:'板换冷却侧旁通', V2:'板换冷却侧调节', V3:'板换冷却侧出口', V4:'冷机蒸发器阀',
  V5:'板换冷冻侧出口', V6:'蓄冷离线旁通', V7:'末端压差旁通', V8:'蓄冷在线阀',
  V9:'冷却塔出水阀', V10:'冷却塔进水阀', V11:'供水总管调节', V12:'蓄冷罐出水阀',
  V13:'蓄冷罐回水阀', V14:'手动按需阀', V15:'单元总阀', V16:'列间空调-1 支路',
  V17:'列间空调-2 支路', V18:'列间空调-3 支路'
};

regSys('ch', {
  ic: 'CH', icSub: '水冷',
  name: '水冷系统 · 冷机 / 板换 / 冷却塔 / 蓄冷罐',
  desc: '按 BAS V1.5：冷机 / 预冷 / 自然冷却三模式 + 蓄冷罐在线·充冷·放冷·隔离',
  hudT: '水冷系统流程图 · 冷冻单元 / 蓄冷罐 / 输配环网',
  hudS: '冷却塔 CT-01 · 冷却泵 · 冷机 CH-01 · 板换 HX-01 · 一次泵 · 蓄冷罐 TES-01 · 二次泵 · 列间空调',
  tip:'点<b>阀门</b>看哪一段断流 · 点泵/冷机启停 · 湿球和冷却水回水决定走哪种制冷模式',
  vb: { w: 1760, h: 1020 },
  cells: [
    { id:'chN1', lb:'冷机负载', un:'%', v:'78' },
    { id:'chN2', lb:'冷冻供水', un:'℃', v:'12.0' },
    { id:'chN3', lb:'冷冻回水', un:'℃', v:'18.0' },
    { id:'chN4', lb:'蓄冷量', un:'', v:'62%' },
    { id:'chN5', lb:'室外湿球', un:'℃', v:'16' },
    { id:'chN6', lb:'制冷模式', un:'', v:'冷机制冷' },
    { id:'chN7', lb:'蓄冷罐', un:'', v:'在线' }
  ],
  consts: [
    { v:'12/18℃', t:'冷冻水供回' },
    { v:'32/37℃', t:'冷却水供回' },
    { v:'21/18/11℃', t:'冷却水回水设定' },
    { v:'15min', t:'蓄冷保障' },
    { v:'11.5/17.5', t:'湿球切换点' }
  ],
  build: chBuild,
  paint: chPaint,
  console: chConsole,
  bindConsole: chBind,
  phase0: ['冷机制冷模式 · 冷机 78% 负荷', '冷却水 32/37℃，V1 旁通板换，V4 开 V5 关，蓄冷罐 V8 在线'],
  onEnter: () => { chEnsureTick(); chStatus(); chPhase(); },
  onClick: e => {
    const v = e.target.closest('[data-v]');
    if (v){
      const id = v.dataset.v;
      const cur = chVal(id);
      CHVT[id] = cur > 0 ? 0 : (id === 'V2' || id === 'V7' || id === 'V11' ? 0.6 : 1);
      log('手动' + (chVal(id) > 0 ? '开' : '关') + ' ' + id + '（' + (CH_VALNAME[id] || '') + '）', CHVT[id] ? 'step' : 'warn');
      SYS.ch.paint();
      return true;
    }
    const p = e.target.closest('[data-p]');
    if (p){
      const k = p.dataset.p;
      /* 白名单：以后图上再加别的 data-p 元素，不能悄悄落到"一次冷冻水泵"上 */
      if (k !== 'cwp' && k !== 'chwp' && k !== 'secp') return false;
      const key = k === 'cwp' ? 'cwp' : k === 'secp' ? 'secp' : 'chwp';
      const nm = k === 'cwp' ? '冷却水泵' : k === 'secp' ? '二次泵' : '一次冷冻水泵';
      CHST[key] = !CHST[key];
      log((CHST[key] ? '启动' : '停止') + nm, CHST[key] ? 'ok' : 'warn');
      SYS.ch.paint();
      return true;
    }
    return false;
  }
});

/* ==================== 21. 氟泵多联机 · 压缩机 / 氟泵 / 三模式 ==================== */
const VFST = {
  outdoor: 18, mode: 'auto', unit: [true, true, true],
  pump: true, comp: true, spray: false, eev: [48, 57, 66],
  hi: 1.94, lo: 0.86, _tk: null
};
const VMODE_LB = { pump:'氟泵模式', mix:'混合模式', comp:'压缩机模式' };
function vfMode(){
  if (VFST.mode !== 'auto') return VFST.mode;
  const t = VFST.outdoor;
  if (t < 5) return 'pump';
  if (t <= 25) return 'mix';
  return 'comp';
}
function vfEer(m){ return m === 'pump' ? 17.2 : m === 'mix' ? 9.4 : 3.1; }
function vfRun(){ const m = vfMode(); return { pump: m !== 'comp', comp: m !== 'pump' }; }

function vfBuild(){
  beginBuild();
  const Z = B.z, W = B.w, D = B.d, T = B.t;

  T.push(txt(44, 56, '氟泵多联机 · 一台室外机带三台室内机', 'strong', null, 13));
  T.push(txt(44, 72, '压缩机 + 双氟泵 + 喷淋 · 按室外温度自动切换三种模式 · 冷媒四态用颜色区分', 'val', null, 10.7));

  Z.push('<rect class="zone" x="40" y="88" width="760" height="640" rx="6"/>');
  T.push(txt(54, 106, '室外机 · 冷凝侧', 'zone-t', null, 10.4));
  Z.push('<rect class="zone" x="820" y="88" width="560" height="640" rx="6"/>');
  T.push(txt(834, 106, '室内机 · 蒸发侧（冷通道）', 'zone-t', null, 10.4));

  /* 冷凝风机 + 出风 */
  D.push(chFan(355, 150, 26, 'vf-fan'));
  T.push(txt(355, 116, '冷凝风机', 'val', 'middle', 9.6));
  T.push('<g id="vf-out">' + [0,1].map(i =>
    '<path class="af" d="M' + (272 + i*166) + ' 132 l0 -26 m-7 8 l7 -8 l7 8"/>').join('') + '</g>');

  /* 喷淋：布水管 + 喷嘴 + 水滴（在风机下方、冷凝器上方） */
  D.push('<g><path class="spray-h" d="M110 194 h490"/>'
    + [0,1,2,3,4,5,6].map(i => '<path class="noz" d="M' + (140 + i*70) + ' 194 l0 12"/>').join('') + '</g>');
  T.push('<g id="vf-drops">' + [0,1,2,3,4,5,6].map(i =>
    '<circle class="drop" cx="' + (140 + i*70) + '" cy="208" r="1.7" style="animation-delay:' + (-(i * 0.13)).toFixed(2) + 's"/>').join('') + '</g>');

  /* 冷凝器（横向翅片盘管） */
  Z.push('<g><rect class="coil" x="110" y="216" width="490" height="114" rx="5"/>'
    + [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15].map(i =>
        '<line class="coil-f" x1="' + (124 + i*30) + '" y1="224" x2="' + (124 + i*30) + '" y2="322"/>').join('')
    + '<path class="coil-t" d="M120 238 h470 M120 258 h470 M120 290 h470 M120 310 h470"/></g>');
  T.push(txt(122, 374, '冷凝器 · 风冷翅片', 'strong', null, 10.4));

  /* 水盘 + 冷凝参数 */
  Z.push('<g><rect class="tray" x="110" y="336" width="490" height="18" rx="4"/>'
    + '<text class="lbl val" x="602" y="350" text-anchor="end" font-size="8.8">集水盘</text>'
    + '<text class="lbl val" id="vf-cond" x="602" y="374" text-anchor="end" font-size="9.1">冷凝 16.3℃ / 1.94MPa</text></g>');

  D.push(chPump('vf-spray', 78, 300, 18));
  T.push(txt(78, 330, '喷淋泵', 'val', 'middle', 8.8));

  /* 压缩机 */
  D.push('<g class="dev" data-vf="comp">'
    + '<rect class="hit" x="610" y="382" width="84" height="84" rx="42"/>'
    + '<circle class="comp" cx="650" cy="422" r="38"/>'
    + '<rect class="comp" x="606" y="416" width="10" height="12"/>'
    + '<rect class="comp" x="684" y="416" width="10" height="12"/>'
    + '<g class="spin-slow" id="vf-comp"><path class="comp-s" stroke="#e0b45c" fill="none" stroke-width="3.4" d="M652.5 422.0 L653.0 422.8 L653.2 423.7 L653.0 424.8 L652.5 425.9 L651.6 427.0 L650.4 427.8 L648.9 428.2 L647.1 428.2 L645.3 427.8 L643.6 426.8 L642.1 425.2 L641.0 423.3 L640.5 420.9 L640.5 418.4 L641.2 415.9 L642.7 413.5 L644.8 411.4 L647.4 409.9 L650.5 409.1 L653.9 409.1 L657.2 410.0 L660.3 411.8 L663.0 414.4 L665.0 417.7 L666.2 421.5 L666.3 425.7 L665.4 429.8 L663.4 433.8 L660.3 437.1 L656.5 439.7 L651.9 441.3 L647.0 441.8 L642.0 440.9 L637.2 438.8 L633.0 435.4 L629.7 431.0 L627.6 425.8 L626.8 420.1 L627.5 414.2 L629.7 408.6 L633.2 403.6 L638.1 399.5 L643.9 396.7 L650.3 395.5 L657.0 395.8 L663.5 397.9 L669.5 401.6 L674.4 406.8 L677.9 413.1 L679.8 420.3 L679.8 427.8 L677.9 435.2 L674.2 442.1 L668.8 447.9"/><path class="comp-s" stroke="#e0b45c" fill="none" stroke-width="3.4" d="M647.5 422.0 L647.0 421.2 L646.8 420.3 L647.0 419.2 L647.5 418.1 L648.4 417.0 L649.6 416.2 L651.1 415.8 L652.9 415.8 L654.7 416.2 L656.4 417.2 L657.9 418.8 L659.0 420.7 L659.5 423.1 L659.5 425.6 L658.8 428.1 L657.3 430.5 L655.2 432.6 L652.6 434.1 L649.5 434.9 L646.1 434.9 L642.8 434.0 L639.7 432.2 L637.0 429.6 L635.0 426.3 L633.8 422.5 L633.7 418.3 L634.6 414.2 L636.6 410.2 L639.7 406.9 L643.5 404.3 L648.1 402.7 L653.0 402.2 L658.0 403.1 L662.8 405.2 L667.0 408.6 L670.3 413.0 L672.4 418.2 L673.2 423.9 L672.5 429.8 L670.3 435.4 L666.8 440.4 L661.9 444.5 L656.1 447.3 L649.7 448.5 L643.0 448.2 L636.5 446.1 L630.5 442.4 L625.6 437.2 L622.1 430.9 L620.2 423.7 L620.2 416.2 L622.1 408.8 L625.8 401.9 L631.2 396.1"/></g>'
    + '<circle class="comp-s" cx="650" cy="422" r="4"/>'
    + '<text class="lbl strong" x="650" y="476" text-anchor="middle" font-size="10.4">变频压缩机</text>'
    + '<text class="lbl val" id="vf-cfreq" x="650" y="490" text-anchor="middle" font-size="9.1">0 Hz</text></g>');

  /* 储液罐 */
  Z.push('<g><rect class="recv" x="130" y="400" width="160" height="80" rx="10"/>'
    + '<text class="lbl strong" x="210" y="434" text-anchor="middle" font-size="10.4">储液罐</text>'
    + '<text class="lbl val" x="210" y="450" text-anchor="middle" font-size="8.8">R410A</text>'
    + '<text class="lbl val" id="vf-recvl" x="210" y="466" text-anchor="middle" font-size="8.6">液位 62%</text></g>');

  /* 双氟泵 */
  D.push(chPump('vf-p1', 420, 420, 22));
  D.push(chPump('vf-p2', 420, 490, 22));
  T.push(txt(420, 382, '1# 氟泵', 'val', 'middle', 8.8));
  T.push(txt(420, 522, '2# 氟泵', 'val', 'middle', 8.8));
  T.push('<text class="lbl val" id="vf-pfreq" x="448" y="458" font-size="9.1">0 Hz</text>');

  /* 气液分离器 */
  Z.push('<g><rect class="recv" x="130" y="560" width="130" height="80" rx="10"/>'
    + '<text class="lbl strong" x="195" y="596" text-anchor="middle" font-size="9.9">气液分离器</text>'
    + '<text class="lbl val" x="195" y="612" text-anchor="middle" font-size="8.6">回油</text></g>');

  /* ---- 冷媒管路 ---- */
  /* 高压排气：压缩机 → 冷凝器 */
  W.push(chP([[650,382],[650,300],[620,300]], 'vrf-disch', 'vf-d1'));
  /* 汇合点 → 冷凝器：压缩机和氟泵共用这一小段，谁在跑都得亮，否则泵模式看着像断了 */
  W.push(chP([[620,300],[600,300]], 'vrf-disch', 'vf-d1b'));
  /* 冷凝液：冷凝器 → 储液罐 */
  W.push(chP([[130,300],[130,400]], 'vrf-liq', 'vf-l1'));
  /* 储液罐 → 双泵 */
  W.push(chP([[290,440],[380,440],[380,420],[398,420]], 'vrf-liq', 'vf-l2'));
  W.push(chP([[380,440],[380,490],[398,490]], 'vrf-liq', 'vf-l3'));
  /* 泵出 → 液管主干。横段走 y=620，避开下面吸气总管（y=660），
     两条管差 40px 才看得出是两根不同的管子。 */
  W.push(chP([[442,420],[470,420],[470,470],[470,620],[820,620],[820,262]], 'vrf-liq', 'vf-l4'));
  /* 2# 泵出口也汇入立管（原来漏了） */
  W.push(chP([[442,490],[470,490]], 'vrf-liq', 'vf-l5'));
  /* 室内机液支管 */
  [150, 340, 530].forEach((y, i) => {
    W.push(chP([[820, y + 112],[876, y + 112]], 'vrf-liq', 'vf-li' + i));
    W.push(chP([[892, y + 112],[916, y + 112]], 'vrf-liq', 'vf-le' + i));
    W.push(chP([[916, y + 50],[860, y + 50]], 'vrf-suct', 'vf-g' + i));
    W.push(chArw([[820, y + 112],[876, y + 112]], 1, 'vf-li' + i, 'vrf-liq'));
    W.push(chArw([[916, y + 50],[860, y + 50]], 1, 'vf-g' + i, 'vrf-suct'));
  });
  W.push(chP([[860,200],[860,660],[250,660],[250,640]], 'vrf-suct', 'vf-gt'));
  W.push(chArw([[860,260],[860,660],[420,660]], 1, 'vf-gt', 'vrf-suct'));
  /* 气分 → 压缩机吸气 */
  W.push(chP([[250,560],[250,530],[650,530],[650,460]], 'vrf-suct', 'vf-gs'));
  /* 氟泵模式旁路：压缩机停，冷媒从气分直接进冷凝器，回路不断 */
  W.push(chP([[320,530],[320,372],[620,372],[620,300]], 'vrf-suct', 'vf-gb'));
  W.push(chArw([[320,470],[320,388],[560,372]], 2, 'vf-gb', 'vrf-suct'));
  D.push('<g class="dev" data-vf="gb">'
    + '<circle class="chk" cx="430" cy="372" r="9"/>'
    + '<path class="chk-a" d="M424 367 L436 372 L424 377 Z"/>'
    + '<text class="lbl val" x="430" y="361" text-anchor="middle" font-size="7.6">单向阀</text></g>');

  /* ---- 室内机 ×3 ---- */
  [150, 340, 530].forEach((y, i) => {
    D.push('<g class="dev" data-vf="u' + i + '">'
      + '<rect class="hit" x="896" y="' + (y - 4) + '" width="360" height="158" rx="5"/>'
      + '<rect class="idc" id="vf-u' + i + '" x="900" y="' + y + '" width="352" height="150" rx="5"/>'
      + '<text class="lbl strong" x="916" y="' + (y + 20) + '" font-size="11.2">室内机 ' + (i+1) + '</text>'
      + '<text class="lbl val" id="vf-ut' + i + '" x="1236" y="' + (y + 20) + '" text-anchor="end" font-size="10.3">23.3℃</text>'
      /* 蒸发器 */
      + '<rect class="coil cold" x="916" y="' + (y + 34) + '" width="150" height="92" rx="4"/>'
      + [0,1,2,3,4,5,6].map(k => '<line class="coil-f cold" x1="' + (926 + k*20) + '" y1="' + (y + 42) + '" x2="' + (926 + k*20) + '" y2="' + (y + 118) + '"/>').join('')
      + '<text class="lbl val" x="991" y="' + (y + 140) + '" text-anchor="middle" font-size="8.8">蒸发器</text>'
      /* 风机 */
      + '<g id="vf-if' + i + '">' + chFan(1140, y + 80, 26, 'ifan' + i) + '</g>'
      + '<text class="lbl val" x="1140" y="' + (y + 140) + '" text-anchor="middle" font-size="8.8">风机</text>'
      + '</g>');
    /* 电子膨胀阀 */
    D.push('<g class="dev eev" data-vf="eev' + i + '">'
      + '<rect class="hit" x="868" y="' + (y + 98) + '" width="32" height="28"/>'
      + '<path d="M876 ' + (y + 106) + ' L892 ' + (y + 112) + ' L876 ' + (y + 118) + ' Z" fill="#f0b73f" opacity=".9"/>'
      + '<path d="M892 ' + (y + 106) + ' L876 ' + (y + 112) + ' L892 ' + (y + 118) + ' Z" fill="#f0b73f" opacity=".55"/>'
      + '<text class="lbl val" id="vf-ev' + i + '" x="866" y="' + (y + 103) + '" text-anchor="end" font-size="8.2">EEV ' + VFST.eev[i] + '%</text></g>');
    /* 侧送风箭头 */
    T.push('<g id="vf-sup' + i + '">' + [0,1].map(k =>
      '<path class="af cold" d="M' + (1190 + k*30) + ' ' + (y + 56) + ' h24 m-6 -5 l6 5 l-6 5"/>').join('') + '</g>');
  });

  /* 压力表盒 */
  D.push('<g><rect class="pg" x="608" y="96" width="180" height="130" rx="5"/>'
    + '<text class="lbl val" x="622" y="120" font-size="9.1">高压侧</text>'
    + '<text class="lbl" id="vf-hp" x="774" y="120" text-anchor="end" font-size="10.4">1.94 MPa</text>'
    + '<text class="lbl val" x="622" y="144" font-size="9.1">低压侧</text>'
    + '<text class="lbl" id="vf-lp" x="774" y="144" text-anchor="end" font-size="10.4">0.86 MPa</text>'
    + '<text class="lbl val" x="622" y="168" font-size="9.1">EER</text>'
    + '<text class="lbl acc" id="vf-eer" x="774" y="168" text-anchor="end" font-size="10.4">17.2</text>'
    + '<text class="lbl val" x="622" y="198" font-size="8.8">模式</text>'
    + '<text class="lbl warn" id="vf-mode" x="774" y="198" text-anchor="end" font-size="10.4">氟泵模式</text>'
    + '</g>');

  /* 模式说明 */
  Z.push('<rect class="zone" x="40" y="744" width="1340" height="92" rx="6"/>');
  T.push(txt(56, 764, '三种模式怎么切', 'zone-t', null, 9.9));
  T.push(txt(56, 786, '室外 &lt; 5℃：只开氟泵——室外够冷，靠泵把液态冷媒送上室内，压缩机停机，EER 17.2，这是这套机器省电的根本', 'val', null, 10.1));
  T.push(txt(56, 804, '室外 5~25℃：氟泵 + 压缩机同时运行，泵承担基础流量、压缩机补足冷量，EER 9.4', 'val', null, 10.1));
  T.push(txt(56, 822, '室外 &gt; 25℃：纯压缩机制冷，室内机 EEV 按各自回风温度独立调节开度，EER 3.1', 'val', null, 10.1));

  endBuild();
}

function vfPaint(){
  if (!document.getElementById('vf-mode')) return;
  const m = vfMode(), R = vfRun(), e = vfEer(m);
  const spin = (id, on) => { const g = document.getElementById(id); if (g) g.classList.toggle('spin-off', !on); };
  spin('vf-fan', VFST.unit.some(x => x));
  spin('vf-comp', R.comp && VFST.comp);
  spin('imp-vf-p1', R.pump && VFST.pump);
  spin('imp-vf-p2', R.pump && VFST.pump);
  spin('imp-vf-spray', VFST.spray);
  [0,1,2].forEach(i => spin('ifan' + i, VFST.unit[i]));

  const compOn = R.comp && VFST.comp, pumpOn = R.pump && VFST.pump;
  upLit('vf-d1', compOn);
  upLit('vf-d1b', compOn || pumpOn);
  const d1b = document.getElementById('vf-d1b');
  if (d1b && !compOn && pumpOn) d1b.style.stroke = LVC['vrf-suct'];
  upLit('vf-gb', R.pump && !R.comp);
  /* 供液侧：储液罐 → 双泵 → 汇合 → 立管 → 蒸发器。
     压缩机模式下泵虽然停转，但这条液管仍是压缩机的供液通路（泵体相当于一段管），
     不能因为「泵没转」就把液管整段熄灭 —— 否则回路看着是断的。 */
  const loopOn = (R.comp && VFST.comp) || (R.pump && VFST.pump);
  upLit('vf-l1', loopOn);
  upLit('vf-l2', loopOn);
  upLit('vf-l3', loopOn);
  upLit('vf-l5', loopOn);
  upLit('vf-l4', loopOn);
  upLit('vf-gt', VFST.unit.some(x => x));
  upLit('vf-gs', VFST.unit.some(x => x));
  [0,1,2].forEach(i => { upLit('vf-li' + i, VFST.unit[i]); upLit('vf-le' + i, VFST.unit[i]); upLit('vf-g' + i, VFST.unit[i]); });
  document.querySelectorAll('.arw').forEach(g => {
    const p = document.getElementById(g.dataset.for);
    const on = !!(p && p.classList.contains('live'));
    g.classList.toggle('on', on);
    g.style.stroke = on ? (LVC[g.dataset.lv] || '') : '';
  });

  upTxt('#vf-mode', VMODE_LB[m]);
  upTxt('#vf-eer', e.toFixed(1));
  upTxt('#vf-cfreq', (R.comp && VFST.comp ? (m === 'mix' ? 168 : 256) : 0) + ' Hz');
  upTxt('#vf-pfreq', (R.pump && VFST.pump ? 48 : 0) + ' Hz');
  upTxt('#vf-hp', (m === 'pump' ? 1.94 : m === 'mix' ? 1.98 : 2.18).toFixed(2) + ' MPa');
  upTxt('#vf-lp', (m === 'pump' ? 0.86 : m === 'mix' ? 0.78 : 0.52).toFixed(2) + ' MPa');
  upTxt('#vf-cond', '冷凝 ' + (VFST.outdoor + (VFST.spray ? 3 : 9)).toFixed(1) + '℃ / ' + (m === 'pump' ? '1.94' : '2.18') + 'MPa');
  const p1 = document.getElementById('imp-vf-p1'), p2 = document.getElementById('imp-vf-p2');
  if (p1) p1.style.opacity = (R.pump && VFST.pump) ? 1 : .3;
  if (p2) p2.style.opacity = (R.pump && VFST.pump) ? 1 : .3;
  const cf = document.getElementById('vf-comp');
  if (cf) cf.style.opacity = (R.comp && VFST.comp) ? 1 : .28;
  const so = document.getElementById('vf-out');
  if (so) so.style.opacity = (R.comp && VFST.comp) || VFST.pump ? 1 : .25;
  const sp = document.querySelector('.spray-h');
  if (sp) sp.style.opacity = VFST.spray ? 1 : .18;
  document.querySelectorAll('.noz').forEach(n => n.style.opacity = VFST.spray ? 1 : .2);
  const dr = document.getElementById('vf-drops');
  if (dr) dr.style.opacity = VFST.spray ? 1 : 0;

  [0,1,2].forEach(i => {
    const u = document.getElementById('vf-u' + i);
    if (u) u.setAttribute('class', 'idc' + (VFST.unit[i] ? ' run' : ''));
    upTxt('#vf-ev' + i, 'EEV ' + VFST.eev[i] + '%');
    upTxt('#vf-ut' + i, (23.3 + (VFST.unit[i] ? 0 : 1.8) - (VFST.outdoor > 30 ? .6 : 0)).toFixed(1) + '℃');
  });
  upTxt('#vfN1', Math.round(VFST.outdoor) + '');
  upTxt('#vfN2', String(VFST.unit.filter(Boolean).length));
  upTxt('#vfN3', e.toFixed(1));
  upTxt('#vfN4', VMODE_LB[m]);
  const mv = document.getElementById('vfModeLb'); if (mv) mv.textContent = VMODE_LB[m];
  const sf = document.getElementById('vf-sprayLb'); if (sf) sf.textContent = VFST.spray ? '已投' : '停止';
  /* 按钮跟着真实状态走：图上的泵和面板上的按钮是同一个开关，从哪边点都要对上 */
  const bp = document.getElementById('vfPump'), bc = document.getElementById('vfComp'), bs = document.getElementById('vfSpray');
  if (bp) bp.classList.toggle('on', VFST.pump);
  if (bc) bc.classList.toggle('on', VFST.comp);
  if (bs) bs.classList.toggle('on', VFST.spray);
  if (CUR === 'vrf') vfPhaseSync();
}
/* 切页时写的 phase0 会一直挂在状态牌上：喷淋停了、泵退了，
   牌子还写"混合模式 · 氟泵 + 压缩机"，跟顶部指标自相矛盾。这里按实时状态改。 */
function vfPhaseSync(){
  const m = vfMode(), R = vfRun();
  if (!VFST.comp && R.comp)
    return phase('压缩机已退出 · 冷量不足', '只剩氟泵送液，冷凝热排不掉，高压会往上顶', 'bad');
  if (!VFST.pump && R.pump)
    return phase('氟泵已退出 · 回油困难', '液管没有泵增压，只能靠吸气负压回液', 'bad');
  if (m === 'pump')
    return phase('氟泵模式 · 压缩机停机', '室外 ' + Math.round(VFST.outdoor) + '℃，靠泵送液，EER ' + vfEer(m).toFixed(1), 'ok');
  if (m === 'mix')
    return phase('混合模式 · 氟泵 + 压缩机', '室外 ' + Math.round(VFST.outdoor) + '℃，泵承担基础流量，压缩机补冷，EER ' + vfEer(m).toFixed(1), 'warn');
  phase('压缩机模式 · 氟泵退出', '室外 ' + Math.round(VFST.outdoor) + '℃，全靠压缩机，EER ' + vfEer(m).toFixed(1), 'warn');
}

function vfConsole(){
  return '<div class="cblock" style="flex:0 0 250px"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>室外温度 / 模式</h3><span class="tag">MODE</span></div>'
    + '<div class="cbody" style="gap:7px">'
    + '<div class="ctl"><span>室外</span><input type="range" id="vfT" min="-10" max="40" value="' + VFST.outdoor + '"><b id="vfTv">' + VFST.outdoor + '℃</b></div>'
    + '<div class="seg" id="vfModeSeg"><button data-m="auto" class="on">自动</button><button data-m="pump">氟泵</button><button data-m="mix">混合</button><button data-m="comp">压缩机</button></div>'
    + '<div style="font:400 9px/1.45 var(--mono);color:#52667a">自动判定：&lt;5℃ 氟泵 · 5~25℃ 混合 · &gt;25℃ 压缩</div>'
    + '</div></div></div>'
    + '<div class="cblock" style="flex:1 1 auto"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>室内机 / 氟泵 / 喷淋</h3><span class="tag">LOAD</span></div>'
    + '<div class="cbody" style="gap:6px">'
    + '<div class="seg">' + [0,1,2].map(i =>
        '<button data-u="' + i + '" class="' + (VFST.unit[i] ? 'on' : '') + '">室内机 ' + (i+1) + '</button>').join('') + '</div>'
    + '<div class="seg"><button id="vfPump" class="on">氟泵投入</button><button id="vfComp" class="on">压缩机投入</button><button id="vfSpray">喷淋</button></div>'
    + '<div class="seg">' + [0,1,2].map(i =>
        '<button data-eev="' + i + '">EEV' + (i+1) + ' 开度</button>').join('') + '</div>'
    + '<div style="font:400 9px/1.45 var(--mono);color:#52667a">氟泵把液态冷媒"推"上室内机，压缩机负责把气态冷媒"抽"回来并压热</div>'
    + '</div></div></div>'
    + '<div class="cblock" style="flex:0 0 180px"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>状态</h3><span class="tag">INFO</span></div>'
    + '<div class="cbody" style="gap:4px;font:400 9px/1.6 var(--mono);color:#7f95a8">'
    + '<div>模式 <b id="vfModeLb" style="color:#ffc65c">氟泵模式</b></div>'
    + '<div>喷淋 <b id="vf-sprayLb" style="color:#4fc3e8">停止</b></div>'
    + '</div></div></div>';
}
function vfBind(){
  const t = document.getElementById('vfT');
  if (t) t.addEventListener('input', () => {
    VFST.outdoor = +t.value;
    const v = document.getElementById('vfTv'); if (v) v.textContent = VFST.outdoor + '℃';
    if (VFST.mode === 'auto'){
      const m = vfMode();
      log('室外 ' + VFST.outdoor + '℃ → 自动切到「' + VMODE_LB[m] + '」', 'step');
    }
    SYS.vrf.paint();
  });
  const seg = document.getElementById('vfModeSeg');
  if (seg) seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    VFST.mode = b.dataset.m;
    Array.from(seg.children).forEach(x => x.classList.toggle('on', x === b));
    log('模式手动锁定：' + (VFST.mode === 'auto' ? '自动' : VMODE_LB[VFST.mode]), 'step');
    SYS.vrf.paint();
  });
  document.querySelectorAll('[data-u]').forEach(b => b.onclick = () => {
    const i = +b.dataset.u;
    VFST.unit[i] = !VFST.unit[i];
    b.classList.toggle('on', VFST.unit[i]);
    log('室内机 ' + (i+1) + (VFST.unit[i] ? ' 开机' : ' 停机（电子膨胀阀关闭，该支路冷媒停流）'), 'step');
    SYS.vrf.paint();
  });
  const p = document.getElementById('vfPump');
  if (p) p.onclick = () => { VFST.pump = !VFST.pump; p.classList.toggle('on', VFST.pump); log('氟泵' + (VFST.pump ? '投入' : '退出') + '：' + (VFST.pump ? '液管由氟泵增压输送' : '只能靠压缩机吸气负压回液'), VFST.pump ? 'ok' : 'warn'); SYS.vrf.paint(); };
  const c = document.getElementById('vfComp');
  if (c) c.onclick = () => { VFST.comp = !VFST.comp; c.classList.toggle('on', VFST.comp); log('压缩机' + (VFST.comp ? '投入' : '退出'), VFST.comp ? 'ok' : 'warn'); SYS.vrf.paint(); };
  const s = document.getElementById('vfSpray');
  if (s) s.onclick = () => { VFST.spray = !VFST.spray; s.classList.toggle('on', VFST.spray); log('喷淋' + (VFST.spray ? '投入：冷凝器进风降温，冷凝压力下降' : '停止'), VFST.spray ? 'ok' : 'warn'); SYS.vrf.paint(); };
  document.querySelectorAll('[data-eev]').forEach(b => b.onclick = () => {
    const i = +b.dataset.eev;
    VFST.eev[i] = VFST.eev[i] >= 90 ? 20 : VFST.eev[i] + 10;
    log('室内机 ' + (i+1) + ' 电子膨胀阀开度 → ' + VFST.eev[i] + '%（过热度变化，蒸发压力跟着变）', 'step');
    SYS.vrf.paint();
  });
}

regSys('vrf', {
  ic: 'VRF', icSub: '氟泵',
  name: '氟泵多联机 · 一拖三',
  desc: '压缩机 + 双氟泵 + 喷淋 · 三模式自动切换',
  hudT: '氟泵多联机 · 冷媒循环与模式切换',
  hudS: '冷凝器 · 冷凝风机 · 变频压缩机 · 双氟泵 · 储液罐 · EEV · 三台室内机',
  tip:'拖<b>室外温度</b>看模式自动切换 · 点压缩机/氟泵/EEV/室内机都能操作 · 开喷淋看冷凝压力下降',
  vb: { w:1420, h:860 },
  cells: [
    { id:'vfN1', lb:'室外温度', un:'℃', v:'18' },
    { id:'vfN2', lb:'室内机', un:'台', v:'3' },
    { id:'vfN3', lb:'系统 EER', un:'', v:'9.4' },
    { id:'vfN4', lb:'当前模式', un:'', v:'混合模式' }
  ],
  consts: [
    { v:'R410A', t:'冷媒' },
    { v:'17.2', t:'氟泵 EER' },
    { v:'3.1', t:'压缩 EER' },
    { v:'49Hz', t:'风机频率' },
    { v:'3 台', t:'室内机' }
  ],
  build: vfBuild,
  paint: vfPaint,
  console: vfConsole,
  bindConsole: vfBind,
  phase0: ['混合模式 · 氟泵 + 压缩机', '室外 18℃，氟泵 48Hz 输送，压缩机 168Hz 补冷'],
  onEnter: () => { if (VFST._tk){ clearInterval(VFST._tk); VFST._tk = null; } },
  onClick: e => {
    /* 图上那两台泵是 chPump() 画的，带的是 data-p；原来这里只认 data-vf，
       于是点泵体完全没反应——只有控制台里的「氟泵投入」按钮能点。 */
    const pp = e.target.closest('[data-p]');
    if (pp){
      const k = pp.dataset.p;
      if (k === 'vf-p1' || k === 'vf-p2'){
        VFST.pump = !VFST.pump;
        log('氟泵' + (VFST.pump ? '投入' : '退出') + '（' + (k === 'vf-p1' ? '1#' : '2#') + ' 泵操作，双泵同启停，一用一备）', VFST.pump ? 'ok' : 'warn');
        SYS.vrf.paint();
        return true;
      }
      if (k === 'vf-spray'){
        VFST.spray = !VFST.spray;
        log('冷凝器喷淋' + (VFST.spray ? '投入：进风降温，冷凝压力下降' : '停止'), VFST.spray ? 'ok' : 'warn');
        SYS.vrf.paint();
        return true;
      }
      return false;
    }
    const g = e.target.closest('[data-vf]');
    if (!g) return false;
    const k = g.dataset.vf;
    if (k === 'comp'){ VFST.comp = !VFST.comp; log('压缩机' + (VFST.comp ? '启动' : '停机'), VFST.comp ? 'ok' : 'warn'); }
    else if (k === 'pump'){ VFST.pump = !VFST.pump; log('氟泵' + (VFST.pump ? '投入' : '退出'), VFST.pump ? 'ok' : 'warn'); }
    else if (k.indexOf('eev') === 0){
      const i = +k.slice(3);
      VFST.eev[i] = VFST.eev[i] >= 90 ? 20 : VFST.eev[i] + 10;
      log('室内机 ' + (i+1) + ' EEV → ' + VFST.eev[i] + '%', 'step');
    } else if (k.indexOf('u') === 0){
      const i = +k.slice(1);
      VFST.unit[i] = !VFST.unit[i];
      log('室内机 ' + (i+1) + (VFST.unit[i] ? ' 开机' : ' 停机'), 'step');
    }
    SYS.vrf.paint();
    return true;
  }
});

/* ==================== 22. 间接蒸发冷却 AHU · 干通道 / 湿通道 / DX 补冷 ==================== */
const AHST = {
  wet: 19, ret: 28, rh: 45, run: true, spray: true, dx: false,
  sup: 24.0, mode: 'wet',
  man: { spray: null, dx: null }   /* 手动覆盖：null=跟随湿球自动 */
};
function ahCalc(){
  const w = AHST.wet;
  const auto = w >= 24 ? 'dx' : w >= 18 ? 'wet' : 'dry';
  AHST.spray = AHST.man.spray === null ? auto !== 'dry' : AHST.man.spray;
  AHST.dx = AHST.man.dx === null ? auto === 'dx' : AHST.man.dx;
  const m = AHST.dx ? 'dx' : (AHST.spray ? 'wet' : 'dry');
  AHST.mode = m;
  const eff = AHST.spray ? 0.86 : 0.62;
  AHST.sup = AHST.ret - (AHST.ret - w) * eff;
  return m;
}
function ahFanSvg(cx, cy, r, id){
  return '<g class="fan ah-fan" id="' + id + '">'
    + '<circle class="ah-fc" cx="' + cx + '" cy="' + cy + '" r="' + r + '"/>'
    + '<g class="spin-slow">' + [0,72,144,216,288].map(a => {
      const rad = a * Math.PI / 180;
      return '<path class="ah-bl" d="M' + cx + ' ' + cy + ' Q' + (cx + Math.cos(rad-.45)*r*.95) + ' ' + (cy + Math.sin(rad-.45)*r*.95)
        + ' ' + (cx + Math.cos(rad)*r*.9) + ' ' + (cy + Math.sin(rad)*r*.9)
        + ' Q' + (cx + Math.cos(rad+.4)*r*.5) + ' ' + (cy + Math.sin(rad+.4)*r*.5) + ' ' + cx + ' ' + cy + ' Z"/>';
    }).join('') + '</g></g>';
}

function ahBuild(){
  beginBuild();
  const Z = B.z, W = B.w, D = B.d, T = B.t;

  T.push(txt(44, 56, '间接蒸发冷却 AHU · 机组剖面', 'strong', null, 13));
  T.push(txt(44, 72, '一次风走干通道（机房回风）· 二次风走湿通道（室外空气 + 喷淋）· DX 补冷', 'val', null, 9.4));

  /* 外壳 */
  Z.push('<rect class="ahu" x="300" y="140" width="900" height="580" rx="6"/>');
  T.push(txt(318, 160, '间接蒸发冷却 AHU 机组', 'zone-t', null, 8.4));

  /* 芯体色带：干通道右侧热 → 左侧冷；湿通道下冷 → 上热 */
  Z.push('<defs>'
    + '<linearGradient id="gDry" gradientUnits="userSpaceOnUse" x1="1000" y1="0" x2="700" y2="0">'
    + '<stop offset="0" stop-color="#e0763f" stop-opacity=".34"/><stop offset="1" stop-color="#35bdf0" stop-opacity=".38"/></linearGradient>'
    + '<linearGradient id="gWet" gradientUnits="userSpaceOnUse" x1="0" y1="600" x2="0" y2="310">'
    + '<stop offset="0" stop-color="#35bdf0" stop-opacity=".32"/><stop offset="1" stop-color="#e0763f" stop-opacity=".34"/></linearGradient>'
    + '</defs>');

  /* ---- 换热芯体 ---- */
  Z.push('<rect class="core" x="700" y="310" width="300" height="290" rx="4"/>');
  [0,1,2,3,4].forEach(i => {
    Z.push('<rect class="core-dry" x="706" y="' + (324 + i * 56) + '" width="288" height="26" rx="2" style="fill:url(#gDry)"/>');
  });
  [0,1,2,3,4,5,6,7].forEach(i => {
    Z.push('<rect class="core-wet" x="' + (712 + i * 36) + '" y="316" width="7" height="278" rx="2" style="fill:url(#gWet)"/>');
  });
  const halo = ' style="paint-order:stroke;stroke:#0b131a;stroke-width:3.4"';
  T.push(txt(850, 440, '板翅式换热芯体', 'strong', 'middle', 10, halo));
  T.push(txt(850, 458, '干通道 ↔ 湿通道 只换热、不混风', 'val', 'middle', 8.4, halo));
  T.push(txt(694, 302, '干通道（一次风，横向）', 'val', 'end', 8));
  T.push(txt(866, 592, '湿通道（二次风，竖向）', 'val', 'middle', 8, halo));

  /* ---- 喷淋：集管在芯体上方，喷嘴向下，水膜沿湿通道面往下走，落到底部集水槽 ---- */
  D.push('<path class="spray-h" d="M736 262 H1012"/>');
  [0,1,2,3,4,5,6,7,8].forEach(i => {
    D.push('<path class="noz" d="M' + (752 + i * 28) + ' 262 l0 10"/>');
  });
  T.push('<g id="ah-drops">' + [0,1,2,3,4,5,6,7,8].map(i => {
    const x = 752 + i * 28;
    return '<circle class="drop ds" cx="' + x + '" cy="275" r="1.9" style="animation-delay:' + (-(i * 0.13)).toFixed(2) + 's"/>'
      + '<circle class="drop ds" cx="' + x + '" cy="277" r="1.3" style="animation-delay:' + (-(i * 0.13 + 0.55)).toFixed(2) + 's"/>';
  }).join('') + '</g>');
  /* 集水槽（芯体正下方接水）+ 喷淋泵 + 供水立管回到顶部集管 */
  Z.push('<rect class="tray-wf" x="704" y="614" width="292" height="6"/>'
    + '<path class="tray2" d="M700 602 V620 H1000 V602"/>'
    + '<path class="tray-w" d="M704 613 H996"/>');
  T.push(txt(704, 636, '集水槽', 'val', null, 8));
  D.push(chPump('ah-sp', 1012, 585, 13));
  T.push(txt(1012, 640, '喷淋泵', 'val', 'middle', 8));
  W.push(chP([[1000,613],[1012,613],[1012,598]], 'ah-spray', 'a-p0'));
  W.push(chP([[1012,572],[1012,248]], 'ah-spray', 'a-p1'));
  W.push(chArw([[1012,572],[1012,248]], 2, 'a-p1', 'ah-spray'));

  /* ---- 一次风 ---- */
  T.push(txt(1204, 300, '机房回风 28℃ / 45%', 'val', null, 8.4));
  W.push(chP([[1200,333],[1150,333]], 'ah-ret', 'a-r0'));
  Z.push('<g><rect class="filt" x="1090" y="268" width="60" height="130" rx="3"/>'
    + [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15].map(i => '<line class="filt-l" x1="' + (1098 + i*3.6) + '" y1="272" x2="' + (1098 + i*3.6) + '" y2="394"/>').join('')
    + '<text class="lbl val" x="1120" y="412" text-anchor="middle" font-size="8">过滤器</text></g>');
  W.push(chP([[1090,333],[1000,333]], 'ah-ret', 'a-r1'));
  W.push(chP([[1000,333],[700,333]], 'ah-dry', 'a-dry'));
  W.push(chArw([[1000,333],[700,333]], 2, 'a-dry', 'ah-dry'));
  W.push(chP([[700,333],[560,333],[560,430]], 'ah-sup', 'a-s1'));
  W.push(chArw([[700,333],[560,333],[560,430]], 1, 'a-s1', 'ah-sup'));
  D.push(ahFanSvg(560, 470, 28, 'ah-sf'));
  T.push(txt(560, 512, '送风机 EC', 'val', 'middle', 8));
  W.push(chP([[560,500],[560,620]], 'ah-sup', 'a-s2'));
  W.push(chArw([[560,500],[560,620]], 1, 'a-s2', 'ah-sup'));

  /* ---- 二次风：室外 → 底部进风 → 湿通道上行 → 顶部经喷淋区 → 排风 ---- */
  T.push(txt(1204, 676, '室外 35℃ / 20℃WB', 'val', null, 8.4));
  W.push(chP([[1200,690],[960,690]], 'ah-sec', 'a-x0'));
  W.push(chP([[960,690],[736,690]], 'ah-sec', 'a-x1'));
  W.push(chArw([[1200,690],[736,690]], 3, 'a-x1', 'ah-sec'));
  [0,1,2,3].forEach(i => {
    const x = 736 + i * 64;
    W.push(chP([[x, 690],[x, 628]], 'ah-sec', 'a-wb' + i));
    W.push(chP([[x, 598],[x, 312]], 'ah-sec', 'a-w' + i));
    W.push(chArw([[x, 690],[x, 430]], 1, 'a-w' + i, 'ah-sec'));
  });
  /* 排风腔 + DX 冷凝器 + 排风机（顶上） */
  W.push(chP([[736,312],[716,312],[716,224]], 'ah-exh', 'a-e0'));
  W.push(chArw([[736,312],[716,312],[716,224]], 1, 'a-e0', 'ah-exh'));
  Z.push('<g><rect class="dxcond" id="a-cond" x="712" y="176" width="286" height="48" rx="3"/>'
    + [0,1,2,3,4,5,6,7,8,9].map(i => '<line class="dx-l" x1="' + (724 + i*28) + '" y1="182" x2="' + (724 + i*28) + '" y2="218"/>').join('')
    + '<text class="lbl val" x="712" y="168" font-size="8">DX 冷凝器</text></g>');
  W.push(chP([[850,176],[850,134]], 'ah-exh', 'a-e1'));
  D.push(ahFanSvg(850, 108, 26, 'ah-ef'));
  T.push(txt(890, 100, '排风机', 'val', null, 8));
  T.push('<g id="a-exhA">' + [0,1].map(i =>
    '<path class="af" d="M' + (812 + i*44) + ' 78 v-20 m-6 7 l6 -7 l6 7"/>').join('') + '</g>');

  /* ---- DX 蒸发器（送风侧）+ 压缩机 + 冷媒管 ---- */
  Z.push('<g><rect class="dxevap" id="a-evap" x="430" y="620" width="190" height="46" rx="3"/>'
    + [0,1,2,3,4,5,6].map(i => '<line class="dx-l" x1="' + (444 + i*24) + '" y1="626" x2="' + (444 + i*24) + '" y2="660"/>').join('')
    + '<text class="lbl val" x="525" y="682" text-anchor="middle" font-size="8">DX 蒸发器 · 在送风侧</text></g>');
  D.push('<g class="dev" data-ah="comp">'
    + '<rect class="hit" x="1048" y="440" width="66" height="66" rx="33"/>'
    + '<circle class="comp" cx="1080" cy="472" r="30"/>'
    + '<g class="spin-slow" id="ah-comp"><path class="comp-s" d="M1080 448 L1094 472 L1080 496 L1066 472 Z"/>'
    + '<path class="comp-s" d="M1056 472 L1080 458 L1104 472 L1080 486 Z"/></g>'
    + '<text class="lbl strong" x="1080" y="520" text-anchor="middle" font-size="8.4">DX 压缩机</text></g>');
  /* 高压排气：压缩机 → 冷凝器 */
  W.push(chP([[1080,442],[1080,196],[998,196]], 'ah-hot', 'a-h1'));
  /* 液管：冷凝器 → 右侧下行 → EEV → 蒸发器 */
  W.push(chP([[998,212],[1037,212],[1037,660],[648,660],[648,632],[620,632]], 'ah-liq', 'a-l1'));
  W.push(chArw([[1037,300],[1037,660],[800,660]], 1, 'a-l1', 'ah-liq'));
  /* 回气：蒸发器 → 左下 → 底部 → 压缩机 */
  W.push(chP([[430,645],[400,645],[400,712],[1080,712],[1080,502]], 'ah-suc', 'a-g1'));
  W.push(chArw([[400,645],[400,712],[900,712]], 1, 'a-g1', 'ah-suc'));
  D.push('<g><path class="eev-s" d="M622 626 l11 6 l-11 6 z M633 626 l-11 6 l11 6 z"/></g>');
  T.push(txt(628, 620, 'EEV', 'val', 'middle', 7.4));

  /* ---- 送风落地 → 冷通道封闭段 ---- */
  W.push(chP([[560,666],[560,700],[720,700],[720,736]], 'ah-sup', 'a-s3'));
  W.push(chArw([[560,666],[560,700],[720,700],[720,736]], 1, 'a-s3', 'ah-sup'));

  /* ==================== 冷 / 热通道隔离（剖面） ==================== */
  /* 顶部封闭 + 静压箱 */
  Z.push('<rect class="ahu" x="636" y="736" width="198" height="26" rx="3"/>');
  T.push(txt(642, 753, '封闭顶板 · 静压箱', 'val', null, 7.4));
  /* 穿孔板 */
  Z.push('<line class="perf-l" x1="650" y1="762" x2="820" y2="762"/>'
    + [0,1,2,3,4,5,6,7].map(i => '<circle class="perf-d" cx="' + (660 + i*20) + '" cy="762" r="1.4"/>').join(''));
  /* 冷通道 */
  Z.push('<rect class="coldaisle" x="650" y="762" width="170" height="86" rx="2"/>');
  /* 两侧机柜 */
  Z.push('<rect class="crac" x="500" y="762" width="150" height="86" rx="2"/>');
  Z.push('<rect class="crac" x="820" y="762" width="150" height="86" rx="2"/>');
  [0,1,2,3,4,5,6,7,8,9].forEach(i => {
    Z.push('<line class="filt-l" x1="504" y1="' + (786 + i*7) + '" x2="646" y2="' + (786 + i*7) + '"/>');
    Z.push('<line class="filt-l" x1="824" y1="' + (786 + i*7) + '" x2="966" y2="' + (786 + i*7) + '"/>');
  });
  /* 盲板封堵空 U 位 */
  Z.push('<rect class="blk" x="504" y="766" width="142" height="12" rx="1"/>');
  Z.push('<rect class="blk" x="824" y="766" width="142" height="12" rx="1"/>');
  T.push(txt(575, 775, '盲板', 'val', 'middle', 7.2));
  T.push(txt(895, 775, '盲板', 'val', 'middle', 7.2));
  /* 地板 */
  Z.push('<rect class="floor" x="424" y="848" width="622" height="10" rx="2"/>');
  /* 气流：静压箱 → 穿孔板 → 冷通道 → 机柜 → 热通道 → 上升回风 */
  T.push('<g id="ah-aisle">'
    + [0,1,2].map(i => '<path class="af cold" d="M' + (680 + i*60) + ' 766 v34 m-6 -8 l6 8 l6 -8"/>').join('')
    + '<path class="af cold" d="M650 808 h-32 m8 -6 l-8 6 l8 6"/>'
    + '<path class="af cold" d="M820 808 h32 m-8 -6 l8 6 l-8 6"/>'
    + '<path class="af" d="M500 808 h-24 m8 -6 l-8 6 l8 6"/>'
    + '<path class="af" d="M970 808 h24 m-8 -6 l8 6 l-8 6"/>'
    + '<path class="af" d="M462 800 v-36 m-6 8 l6 -8 l6 8"/>'
    + '<path class="af" d="M1008 800 v-36 m-6 8 l6 -8 l6 8"/>'
    + '</g>');
  T.push(txt(735, 840, '冷通道 · 送风 24.0℃', 'strong', 'middle', 8.6, ' id="ah-supLb"'));
  T.push(txt(462, 838, '热通道 · 回风', 'val', 'middle', 7.6, halo));
  T.push(txt(1008, 838, '热通道 · 回风', 'val', 'middle', 7.6, halo));

  /* 参数牌 */
  D.push('<g><rect class="pg" x="1220" y="330" width="200" height="176" rx="5"/>'
    + '<text class="lbl val" x="1234" y="352" font-size="8">送风温度</text>'
    + '<text class="lbl acc" id="ah-sup" x="1406" y="352" text-anchor="end" font-size="9">24.0℃</text>'
    + '<text class="lbl val" x="1234" y="378" font-size="8">换热效率</text>'
    + '<text class="lbl" id="ah-eff" x="1406" y="378" text-anchor="end" font-size="9">86%</text>'
    + '<text class="lbl val" x="1234" y="404" font-size="8">当前模式</text>'
    + '<text class="lbl warn" id="ah-mode" x="1406" y="404" text-anchor="end" font-size="9">湿模式</text>'
    + '<text class="lbl val" x="1234" y="430" font-size="8">DX 补冷</text>'
    + '<text class="lbl" id="ah-dxs" x="1406" y="430" text-anchor="end" font-size="9">停</text>'
    + '<text class="lbl val" x="1234" y="456" font-size="8">喷淋</text>'
    + '<text class="lbl" id="ah-sps" x="1406" y="456" text-anchor="end" font-size="9">投入</text>'
    + '<text class="lbl val" x="1234" y="482" font-size="8">二次风量</text>'
    + '<text class="lbl" x="1406" y="482" text-anchor="end" font-size="9">54000 m³/h</text></g>');

  endBuild();
}

function ahPaint(){
  if (!document.getElementById('ah-mode')) return;
  const m = ahCalc();
  const run = AHST.run;
  const spin = (id, on) => { const g = document.getElementById(id); if (g) g.classList.toggle('spin-off', !on); };
  spin('ah-sf', run); spin('ah-ef', run); spin('imp-ah-sp', AHST.spray);
  spin('ah-comp', AHST.dx);
  upLit('a-r0', run); upLit('a-r1', run);
  upLit('a-dry', run); upLit('a-s1', run); upLit('a-s2', run); upLit('a-s3', run);
  /* 二次风在干模式下照走（干通道换热），只有喷淋泵与喷嘴跟喷淋开关联动 */
  upLit('a-x0', run); upLit('a-x1', run);
  [0,1,2,3].forEach(i => { upLit('a-w' + i, run); upLit('a-wb' + i, run); });
  upLit('a-e0', run); upLit('a-e1', run);
  upLit('a-p0', AHST.spray); upLit('a-p1', AHST.spray);
  upLit('a-h1', AHST.dx); upLit('a-l1', AHST.dx); upLit('a-g1', AHST.dx);
  /* 方向箭头跟着各自的风管 / 冷媒管亮灭 */
  document.querySelectorAll('.arw').forEach(g => {
    const p = document.getElementById(g.dataset.for);
    const on = !!(p && p.classList.contains('live'));
    g.classList.toggle('on', on);
    g.style.stroke = on ? (LVC[g.dataset.lv] || '') : '';
  });
  const dr = document.getElementById('ah-drops');
  if (dr) dr.style.opacity = AHST.spray ? 1 : 0;
  const so = document.querySelector('.spray-h');
  if (so) so.style.opacity = AHST.spray ? 1 : .2;
  document.querySelectorAll('.noz').forEach(n => n.style.opacity = AHST.spray ? 1 : .2);
  const cond = document.getElementById('a-cond'), evap = document.getElementById('a-evap');
  if (cond) cond.classList.toggle('on', AHST.dx);
  if (evap) evap.classList.toggle('on', AHST.dx);
  const aisle = document.getElementById('ah-aisle');
  if (aisle) aisle.style.opacity = run ? 1 : .25;
  upTxt('#ah-mode', AHST.dx ? (AHST.spray ? '湿模式 + DX' : '干模式 + DX') : (AHST.spray ? '湿模式' : '干模式'));
  upTxt('#ah-sup', AHST.sup.toFixed(1) + '℃');
  upTxt('#ah-supLb', '冷通道 · 送风 ' + AHST.sup.toFixed(1) + '℃');
  upTxt('#ah-eff', (AHST.spray ? '86' : '62') + '%');
  upTxt('#ah-dxs', AHST.dx ? '运行' : '停');
  upTxt('#ah-sps', AHST.spray ? '投入' : '停');
  upTxt('#ahN1', AHST.sup.toFixed(1));
  upTxt('#ahN2', AHST.wet + '');
  upTxt('#ahN3', (AHST.spray ? '湿' : '干') + (AHST.dx ? '+DX' : ''));
  upTxt('#ahN4', AHST.dx ? '1' : '0');
  const mv = document.getElementById('ahModeLb');
  if (mv) mv.textContent = AHST.dx ? (AHST.spray ? '湿模式 + DX 补冷' : '干模式 + DX 补冷') : (AHST.spray ? '湿模式' : '干模式');
  /* 点图上的喷淋泵 / DX 也要让面板按钮跟着亮，否则同一个设备两处显示不一致 */
  const bsp = document.getElementById('ahSpray'), bdx = document.getElementById('ahDx'), brun = document.getElementById('ahRun');
  if (bsp) bsp.classList.toggle('on', AHST.spray);
  if (bdx) bdx.classList.toggle('on', AHST.dx);
  if (brun) brun.classList.toggle('on', AHST.run);
  if (CUR === 'ah') ahPhaseSync();
}
/* AHU 的状态牌原来只在进页面时写一次：喷淋关了，牌子还写"湿模式运行"，
   顶部的运行模式却已经是"干"。按实时状态改。 */
function ahPhaseSync(){
  const s = AHST.sup.toFixed(1) + '℃';
  if (!AHST.run)
    return phase('AHU 停机', '机组已停，送风通道无风，机房温度靠其他机组撑着', 'bad');
  if (AHST.dx && AHST.spray)
    return phase('湿模式 + DX 补冷', '湿球 ' + AHST.wet + '℃，喷淋投入，DX 蒸发器在送风侧补冷，送风 ' + s, 'warn');
  if (AHST.dx)
    return phase('干模式 + DX 补冷', '湿球 ' + AHST.wet + '℃，喷淋停，只做显热交换，送风 ' + s, 'warn');
  if (AHST.spray)
    return phase('湿模式运行', '湿球 ' + AHST.wet + '℃，喷淋投入，换热效率 86%，送风 ' + s, 'ok');
  phase('干模式运行', '湿球 ' + AHST.wet + '℃，喷淋停，效率降到 62%，送风 ' + s, 'warn');
}

function ahConsole(){
  return '<div class="cblock" style="flex:0 0 260px"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>室外湿球 / 模式</h3><span class="tag">MODE</span></div>'
    + '<div class="cbody" style="gap:8px">'
    + '<div class="ctl"><span>湿球</span><input type="range" id="ahWet" min="10" max="28" value="' + AHST.wet + '"><b id="ahWetV">' + AHST.wet + '℃</b></div>'
    + '<div class="ctl"><span>回风</span><input type="range" id="ahRet" min="22" max="36" value="' + AHST.ret + '"><b id="ahRetV">' + AHST.ret + '℃</b></div>'
    + '<div style="font:400 9px/1.45 var(--mono);color:#52667a">湿球 &lt;18℃ 干模式（只显热交换）<br>18~24℃ 湿模式（喷淋）<br>&gt;24℃ 湿模式 + DX 补冷</div>'
    + '</div></div></div>'
    + '<div class="cblock" style="flex:1 1 auto"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>机组操作</h3><span class="tag">UNIT</span></div>'
    + '<div class="cbody" style="gap:6px">'
    + '<div class="seg"><button id="ahRun" class="on">机组运行</button><button id="ahSpray">喷淋 开/停</button><button id="ahDx">DX 补冷</button></div>'
    + '<div style="font:400 9px/1.45 var(--mono);color:#52667a">喷淋一停，湿通道变成干通道，换热效率从 86% 掉到 62%，送风温度立刻往上走</div>'
    + '</div></div></div>'
    + '<div class="cblock" style="flex:0 0 180px"><div class="pnl" style="flex:1 1 auto">'
    + '<div class="pnl-hd"><span class="dot"></span><h3>状态</h3><span class="tag">INFO</span></div>'
    + '<div class="cbody" style="gap:4px;font:400 9px/1.6 var(--mono);color:#7f95a8">'
    + '<div>模式 <b id="ahModeLb" style="color:#ffc65c">湿模式</b></div>'
    + '</div></div></div>';
}
function ahBind(){
  const w = document.getElementById('ahWet');
  if (w) w.addEventListener('input', () => {
    AHST.wet = +w.value; AHST.man.spray = null; AHST.man.dx = null;
    const v = document.getElementById('ahWetV'); if (v) v.textContent = AHST.wet + '℃';
    ahCalc(); log('湿球 ' + AHST.wet + '℃ → ' + (AHST.mode === 'dry' ? '干模式' : AHST.mode === 'wet' ? '湿模式' : '湿模式 + DX 补冷'), 'step');
    SYS.ah.paint();
  });
  const r = document.getElementById('ahRet');
  if (r) r.addEventListener('input', () => {
    AHST.ret = +r.value;
    const v = document.getElementById('ahRetV'); if (v) v.textContent = AHST.ret + '℃';
    SYS.ah.paint();
  });
  const run = document.getElementById('ahRun');
  if (run) run.onclick = () => { AHST.run = !AHST.run; run.classList.toggle('on', AHST.run); log('机组' + (AHST.run ? '启动' : '停机'), AHST.run ? 'ok' : 'warn'); SYS.ah.paint(); };
  const sp = document.getElementById('ahSpray');
  if (sp) sp.onclick = () => { AHST.man.spray = !AHST.spray; sp.classList.toggle('on', AHST.man.spray); log('喷淋' + (AHST.man.spray ? '投入' : '停止') + (AHST.man.spray ? '' : '：湿通道转干通道，效率 62%'), AHST.man.spray ? 'ok' : 'warn'); SYS.ah.paint(); };
  const dx = document.getElementById('ahDx');
  if (dx) dx.onclick = () => { AHST.man.dx = !AHST.dx; dx.classList.toggle('on', AHST.man.dx); log('DX 压缩机' + (AHST.man.dx ? '启动：蒸发器在送风侧补冷' : '停机'), AHST.man.dx ? 'ok' : 'warn'); SYS.ah.paint(); };
}

regSys('ah', {
  ic: 'AHU', icSub: '间接蒸发',
  name: '间接蒸发冷却 AHU',
  desc: '干通道 / 湿通道 · 喷淋 · DX 补冷',
  hudT: '间接蒸发冷却机组 · 剖面与气流',
  hudS: '芯体 · 一次风（回风）· 二次风（室外）· 喷淋 · DX 冷凝器 / 蒸发器',
  tip:'拖<b>湿球 / 回风</b>看送风温度变化 · 关喷淋看效率掉档 · 开 DX 看蒸发器与冷凝器位置',
  vb: { w:1440, h:900 },
  cells: [
    { id:'ahN1', lb:'送风温度', un:'℃', v:'24.0' },
    { id:'ahN2', lb:'室外湿球', un:'℃', v:'19' },
    { id:'ahN3', lb:'运行模式', un:'', v:'湿' },
    { id:'ahN4', lb:'DX 补冷', un:'', v:'0' }
  ],
  consts: [
    { v:'86%', t:'湿模式效率' },
    { v:'62%', t:'干模式效率' },
    { v:'228kW', t:'制冷量' },
    { v:'51000', t:'一次风量' },
    { v:'54000', t:'二次风量' }
  ],
  build: ahBuild,
  paint: ahPaint,
  console: ahConsole,
  bindConsole: ahBind,
  phase0: ['湿模式运行', '室外湿球 19℃，喷淋投入，送风 24.0℃'],
  onEnter: () => {},
  onClick: e => {
    /* 喷淋泵同样是 chPump() 画的（data-p="ah-sp"）。原来只接 data-ah，
       点泵体毫无反应，看上去像"喷淋泵坏了"。 */
    const pp = e.target.closest('[data-p]');
    if (pp && pp.dataset.p === 'ah-sp'){
      AHST.man.spray = !AHST.spray;
      log('喷淋泵' + (AHST.man.spray ? '启动：集水槽 → 立管 → 布水器，湿通道投入' : '停止：湿通道转干通道，换热效率 86% → 62%'),
        AHST.man.spray ? 'ok' : 'warn');
      SYS.ah.paint();
      return true;
    }
    const g = e.target.closest('[data-ah]');
    if (g && g.dataset.ah === 'comp'){
      AHST.man.dx = !AHST.dx;
      log('DX 压缩机' + (AHST.man.dx ? '启动' : '停机'), AHST.man.dx ? 'ok' : 'warn');
      SYS.ah.paint();
      return true;
    }
    return false;
  }
});

/* ==================== 23b. 手机端独立动画视图（水冷 · 大字不看，只看流动） ====================
   - 竖屏全屏，纯图形 + 流动动画，几乎不放文字
   - 点图标直接操作：冷机 / 冷却塔 / 一次泵 / 二次泵 / 板换 / 蓄冷罐
   - 底部一行 toast 反馈当前动作，1.8 秒自动消失
   ===================================================================================== */
const MOB = { open: false, toastT: null };

function mobHtml(){
  return ''
  /* ---- 冷却塔 ---- */
  + '<g class="mn" data-mn="tower" id="mn-tower">'
  +   '<rect class="mn-b" x="41" y="34" width="108" height="62" rx="10"/>'
  +   '<g id="mn-fan"><circle class="mn-fc" cx="95" cy="62" r="17"/>'
  +     '<g class="spin-slow mn-fb"><path d="M95 62 L104 47 L99 62 Z"/><path d="M95 62 L112 70 L97 66 Z"/>'
  +     '<path d="M95 62 L86 77 L91 62 Z"/><path d="M95 62 L78 54 L93 58 Z"/></g></g>'
  +   '<rect class="mn-basin" x="41" y="88" width="108" height="8" rx="3"/>'
  + '</g>'
  /* 冷却水：塔 ↔ 冷机 / 板换 */
  + '<path class="mp mp-cw" id="mp-cw1" d="M85 100 L85 150"/>'
  + '<path class="mp mp-cw rev" id="mp-cw2" d="M112 104 L112 150"/>'
  + '<path class="mp mp-cw" id="mp-cw3" d="M150 96 L150 120 L275 120 L275 150"/>'

  /* ---- 冷机 ---- */
  + '<g class="mn" data-mn="chiller" id="mn-chiller">'
  +   '<rect class="mn-b" x="45" y="150" width="120" height="82" rx="12"/>'
  +   '<g id="mn-comp"><circle class="mn-fc" cx="105" cy="191" r="24"/>'
  +     '<rect class="mn-fc" x="79" y="187" width="9" height="8"/>'
  +     '<rect class="mn-fc" x="122" y="187" width="9" height="8"/>'
  +     '<g class="spin-slow mn-fb"><path class=""  fill="none" stroke-width="2.6" d="M107.5 191.0 L107.7 191.7 L107.7 192.5 L107.5 193.3 L107.0 194.1 L106.3 194.8 L105.3 195.3 L104.2 195.6 L102.9 195.5 L101.7 195.1 L100.5 194.3 L99.6 193.2 L98.9 191.9 L98.6 190.3 L98.7 188.6 L99.2 186.9 L100.2 185.4 L101.6 184.1 L103.3 183.2 L105.3 182.7 L107.5 182.8 L109.6 183.4 L111.6 184.5 L113.2 186.2 L114.5 188.3 L115.1 190.7 L115.2 193.3 L114.6 195.9 L113.3 198.3 L111.4 200.4 L109.0 202.0 L106.2 202.9 L103.1 203.1 L100.1 202.6 L97.2 201.2 L94.7 199.2 L92.7 196.5 L91.4 193.3 L90.9 189.9 L91.4 186.3 L92.7 182.9 L94.9 179.9 L97.8 177.5 L101.3 175.8 L105.2 175.1 L109.2 175.3 L113.1 176.6 L116.6 178.8 L119.6 181.9 L121.6 185.7 L122.7 190.0 L122.8 194.5 L121.6 198.9 L119.4 202.9 L116.2 206.4"/><path class=""  fill="none" stroke-width="2.6" d="M102.5 191.0 L102.3 190.3 L102.3 189.5 L102.5 188.7 L103.0 187.9 L103.7 187.2 L104.7 186.7 L105.8 186.4 L107.1 186.5 L108.3 186.9 L109.5 187.7 L110.4 188.8 L111.1 190.1 L111.4 191.7 L111.3 193.4 L110.8 195.1 L109.8 196.6 L108.4 197.9 L106.7 198.8 L104.7 199.3 L102.5 199.2 L100.4 198.6 L98.4 197.5 L96.8 195.8 L95.5 193.7 L94.9 191.3 L94.8 188.7 L95.4 186.1 L96.7 183.7 L98.6 181.6 L101.0 180.0 L103.8 179.1 L106.9 178.9 L109.9 179.4 L112.8 180.8 L115.3 182.8 L117.3 185.5 L118.6 188.7 L119.1 192.1 L118.6 195.7 L117.3 199.1 L115.1 202.1 L112.2 204.5 L108.7 206.2 L104.8 206.9 L100.8 206.7 L96.9 205.4 L93.4 203.2 L90.4 200.1 L88.4 196.3 L87.3 192.0 L87.2 187.5 L88.4 183.1 L90.6 179.1 L93.8 175.6"/></g><circle class="mn-fc" cx="105" cy="191" r="3"/></g>'
  + '</g>'
  /* ---- 板换 ---- */
  + '<g class="mn" data-mn="hx" id="mn-hx">'
  +   '<rect class="mn-b" x="235" y="150" width="80" height="82" rx="9"/>'
  +   '<g class="mn-pl">'
  +     [0,1,2,3].map(i => '<line x1="' + (250 + i*17) + '" y1="160" x2="' + (250 + i*17) + '" y2="222"/>').join('')
  +   + '</g>'
  + '</g>'

  /* ---- 冷冻水主路 ---- */
  + '<path class="mp mp-chw" id="mp-a" d="M105 232 L105 268"/>'          /* 冷机 → 泵1 */
  + '<path class="mp mp-chw" id="mp-b" d="M275 232 L275 290 L127 290"/>'  /* 板换 → 泵1 */
  + '<path class="mp mp-chw" id="mp-c" d="M105 312 L105 330"/>'          /* 泵1 → 罐 */
  + '<path class="mp mp-chw" id="mp-d" d="M105 450 L105 478"/>'          /* 罐 → 泵2 */
  + '<path class="mp mp-chw" id="mp-e" d="M105 522 L105 545"/>'          /* 泵2 → 分水器 */
  + '<path class="mp mp-chw" id="mp-f" d="M60 545 L300 545"/>'           /* 分水器 */
  + '<path class="mp mp-chw" id="mp-g" d="M85 545 L85 570"/>'
  + '<path class="mp mp-chw" id="mp-h" d="M180 545 L180 570"/>'
  + '<path class="mp mp-chw" id="mp-i" d="M275 545 L275 570"/>'
  + '<path class="mp mp-rw" id="mp-j" d="M60 655 L300 655"/>'            /* 集水器 */
  + '<path class="mp mp-rw" id="mp-k" d="M85 630 L85 655"/>'
  + '<path class="mp mp-rw" id="mp-l" d="M180 630 L180 655"/>'
  + '<path class="mp mp-rw" id="mp-m" d="M275 630 L275 655"/>'
  + '<path class="mp mp-rw" id="mp-n" d="M60 655 L26 655 L26 191 L45 191"/>'  /* 回水 → 冷机 */
  + '<path class="mp mp-rw" id="mp-o" d="M105 545 L105 570" style="display:none"/>'

  /* ---- 一次泵 / 二次泵 ---- */
  + '<g class="mn" data-mn="chwp" id="mn-chwp">'
  +   '<rect class="mn-b" x="99" y="256" width="12" height="12" rx="1"/>'
  +   '<rect class="mn-b" x="96" y="253" width="18" height="4"/>'
  +   '<circle class="mn-b mn-c" cx="105" cy="290" r="23"/>'
  +   '<g class="spin-slow mn-fb" id="mn-imp1"><path d="M107 288 Q114.3 277.2 118.3 285.2 Q112.7 292.6 107 292 Z" transform="rotate(0 105 290)"/><path d="M107 288 Q114.3 277.2 118.3 285.2 Q112.7 292.6 107 292 Z" transform="rotate(72 105 290)"/><path d="M107 288 Q114.3 277.2 118.3 285.2 Q112.7 292.6 107 292 Z" transform="rotate(144 105 290)"/><path d="M107 288 Q114.3 277.2 118.3 285.2 Q112.7 292.6 107 292 Z" transform="rotate(216 105 290)"/><path d="M107 288 Q114.3 277.2 118.3 285.2 Q112.7 292.6 107 292 Z" transform="rotate(288 105 290)"/></g>'
  +   '<circle class="mn-b" cx="105" cy="290" r="2.6"/>'
  +   '<rect class="mn-b" x="99" y="312" width="12" height="12" rx="1"/></g>'
  + '<g class="mn" data-mn="secp" id="mn-secp">'
  +   '<rect class="mn-b" x="99" y="466" width="12" height="12" rx="1"/>'
  +   '<rect class="mn-b" x="96" y="463" width="18" height="4"/>'
  +   '<circle class="mn-b mn-c" cx="105" cy="500" r="23"/>'
  +   '<g class="spin-slow mn-fb" id="mn-imp2"><path d="M107 498 Q114.3 487.2 118.3 495.2 Q112.7 502.6 107 502 Z" transform="rotate(0 105 500)"/><path d="M107 498 Q114.3 487.2 118.3 495.2 Q112.7 502.6 107 502 Z" transform="rotate(72 105 500)"/><path d="M107 498 Q114.3 487.2 118.3 495.2 Q112.7 502.6 107 502 Z" transform="rotate(144 105 500)"/><path d="M107 498 Q114.3 487.2 118.3 495.2 Q112.7 502.6 107 502 Z" transform="rotate(216 105 500)"/><path d="M107 498 Q114.3 487.2 118.3 495.2 Q112.7 502.6 107 502 Z" transform="rotate(288 105 500)"/></g>'
  +   '<circle class="mn-b" cx="105" cy="500" r="2.6"/>'
  +   '<rect class="mn-b" x="99" y="522" width="12" height="12" rx="1"/></g>'

  /* ---- 蓄冷罐 ---- */
  + '<g class="mn" data-mn="tank" id="mn-tank">'
  +   '<rect class="mn-b" x="62" y="330" width="86" height="120" rx="12"/>'
  +   '<rect class="mn-ct" id="mn-cold" x="68" y="380" width="74" height="64" rx="8"/>'
  +   '<line class="mn-cl" id="mn-cline" x1="68" y1="380" x2="142" y2="380"/>'
  + '</g>'

  /* ---- CRAH ×3 ---- */
  + [70, 165, 260].map((x, i) =>
      '<g class="mn" data-mn="crah">'
      + '<rect class="mn-b" x="' + x + '" y="570" width="52" height="60" rx="8"/>'
      + '<g class="spin-slow mn-fb" id="mn-cf' + i + '"><path d="M' + (x+26) + ' 600 L' + (x+26) + ' 586 Z"/>'
      + '<path d="M' + (x+26) + ' 600 L' + (x+38) + ' 606 Z"/><path d="M' + (x+26) + ' 600 L' + (x+14) + ' 606 Z"/></g>'
      + '</g>').join('')

  /* ---- 集水器 / 分水器端头 ---- */
  + '<circle class="mn-hd" cx="60" cy="545" r="5"/><circle class="mn-hd" cx="300" cy="545" r="5"/>'
  + '<circle class="mn-hd" cx="60" cy="655" r="5"/><circle class="mn-hd" cx="300" cy="655" r="5"/>';
}

function mobOpen(){
  if (!document.getElementById('mob')){
    const d = document.createElement('div');
    d.id = 'mob';
    d.innerHTML = '<div class="mob-top">'
      + '<div class="mob-chips">'
      +   ['mech','pre','free'].map(k => '<button data-mm="' + k + '">' + CHMODE_LB[k].replace('模式','') + '</button>').join('')
      + '</div>'
      + '<button class="mob-x" id="mobX">✕</button></div>'
      + '<svg id="mobSvg" viewBox="0 0 340 690" preserveAspectRatio="xMidYMid meet">' + mobHtml() + '</svg>'
      + '<div class="mob-toast" id="mobToast"></div>';
    document.body.appendChild(d);
    d.addEventListener('click', e => {
      const c = e.target.closest('[data-mm]');
      if (c){ chSetMode(c.dataset.mm, true); SYS.ch.paint(); mobPaint(); mobToast('模式：' + CHMODE_LB[c.dataset.mm]); return; }
      if (e.target.closest('#mobX')){ mobClose(); return; }
      const n = e.target.closest('[data-mn]');
      if (!n) return;
      mobTap(n.dataset.mn);
    });
  }
  document.getElementById('mob').classList.add('on');
  MOB.open = true;
  document.body.classList.add('mob-on');
  mobPaint();
}
function mobClose(){
  const d = document.getElementById('mob');
  if (d) d.classList.remove('on');
  MOB.open = false;
  document.body.classList.remove('mob-on');
}
function mobToast(t){
  const el = document.getElementById('mobToast');
  if (!el) return;
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(MOB.toastT);
  MOB.toastT = setTimeout(() => el.classList.remove('on'), 1800);
}
function mobTap(k){
  if (k === 'chiller'){ CHST.chiller = !CHST.chiller; mobToast(CHST.chiller ? '冷水机组启动' : '冷水机组停机'); }
  else if (k === 'tower'){ CHST.tower = !CHST.tower; mobToast(CHST.tower ? '冷却塔启动' : '冷却塔停机'); }
  else if (k === 'chwp'){ CHST.chwp = !CHST.chwp; mobToast(CHST.chwp ? '一次泵启动' : '一次泵停机'); }
  else if (k === 'secp'){ CHST.secp = !CHST.secp; mobToast(CHST.secp ? '二次泵启动' : '二次泵停机'); }
  else if (k === 'hx'){
    if (CHST.mode === 'mech'){ chSetMode('pre', true); mobToast('板换投入：切到预冷模式'); }
    else if (CHST.mode === 'pre'){ chSetMode('free', true); mobToast('板换全投：切到自然冷却'); }
    else { chSetMode('mech', true); mobToast('板换退出：切回冷机制冷'); }
  }
  else if (k === 'tank'){
    const ord = ['online','offline','discharge','isolated'];
    const i = (ord.indexOf(CHST.tank) + 1) % 4;
    chSetTank(ord[i], true);
    mobToast('蓄冷罐：' + CHTANK_LB[ord[i]]);
  }
  else if (k === 'crah'){ mobToast('末端 CRAH：跟着供水走'); return; }
  SYS.ch.paint();
  mobPaint();
}
function mobPaint(){
  if (!MOB.open) return;
  const V = chOn;
  const run = CHST.chiller, cw = CHST.cwp && CHST.tower, chwp = CHST.chwp, secp = CHST.secp;
  const dist = secp && (V('V8') || V('V6')) && V('V12');
  const coldSrc = chwp && (V('V4') || V('V5'));
  const set = (id, on, cls) => {
    const e = document.getElementById(id);
    if (!e) return;
    e.classList.toggle('on', !!on);
    if (cls) e.classList.toggle(cls, !!on);
  };
  /* 管路 */
  const p = {
    'mp-cw1': cw, 'mp-cw2': cw, 'mp-cw3': cw && V('V2') && V('V3'),
    'mp-a': run && V('V4'),
    'mp-b': chwp && V('V5'),
    'mp-c': coldSrc || dist,
    'mp-d': dist, 'mp-e': dist, 'mp-f': dist && V('V11'),
    'mp-g': dist && V('V11'), 'mp-h': dist && V('V11'), 'mp-i': dist && V('V11'),
    'mp-j': dist && V('V11'), 'mp-k': dist && V('V11'), 'mp-l': dist && V('V11'), 'mp-m': dist && V('V11'),
    'mp-n': dist && V('V11'),
    'mp-o': false
  };
  Object.keys(p).forEach(k => set(k, p[k]));
  /* 设备 */
  const node = (id, on) => { const e = document.getElementById(id); if (e) e.classList.toggle('on', !!on); };
  node('mn-chiller', run); node('mn-tower', cw); node('mn-chwp', chwp); node('mn-secp', secp);
  node('mn-hx', V('V2') && V('V3')); node('mn-tank', CHST.tank !== 'isolated');
  document.querySelectorAll('[data-mn="crah"]').forEach(e => e.classList.toggle('on', dist));
  const spin = (id, on) => { const e = document.getElementById(id); if (e) e.classList.toggle('spin-off', !on); };
  spin('mn-fan', cw); spin('mn-comp', run); spin('mn-imp1', chwp); spin('mn-imp2', secp);
  [0,1,2].forEach(i => spin('mn-cf' + i, dist));
  /* 罐液位 */
  const lvl = CHST.soc, y = 336 + 108 * (1 - lvl / 100);
  const cl = document.getElementById('mn-cline'), cc = document.getElementById('mn-cold');
  if (cl && cc){ cl.setAttribute('y1', y); cl.setAttribute('y2', y); cc.setAttribute('y', y); cc.setAttribute('height', Math.max(0, 444 - y)); }
  /* chips */
  document.querySelectorAll('[data-mm]').forEach(b => b.classList.toggle('on', b.dataset.mm === CHST.mode));
}

/* 水冷系统右上角放一个「动画」入口，手机端首屏自动弹出 */
function mobEnsureBtn(){
  const st = document.querySelector('.stage');
  if (!st || document.getElementById('mobBtn')) return;
  const b = document.createElement('button');
  b.id = 'mobBtn'; b.className = 'mob-fab'; b.textContent = '▶ 动画';
  b.addEventListener('click', () => mobOpen());
  st.appendChild(b);
}

/* ---------- 挂到水冷系统上：进入就出现「动画」按钮，手机首访自动打开一次 ---------- */
(function(){
  const s = SYS.ch;
  if (!s) return;
  const prevEnter = s.onEnter;
  s.onEnter = function(){
    if (prevEnter) prevEnter();
    mobEnsureBtn();
    let first = false;
    try { first = sessionStorage.getItem('hyMob') !== '1'; } catch(e){ first = false; }
    if (window.innerWidth <= 860 && first){
      try { sessionStorage.setItem('hyMob', '1'); } catch(e){}
      setTimeout(() => { if (!MOB.open) mobOpen(); }, 700);
    }
  };
  const prevPaint = s.paint;
  s.paint = function(){ prevPaint(); if (MOB.open) mobPaint(); };
})();

/* ==================== 24. 事件绑定 / 初始化 ==================== */
function bindEvents(){
  svgEl.addEventListener('wheel', e => {
    e.preventDefault();
    const r = svgEl.getBoundingClientRect();
    const mx = VB.x + (e.clientX - r.left) / r.width * VB.w;
    const my = VB.y + (e.clientY - r.top) / r.height * VB.h;
    const k = e.deltaY > 0 ? 1.13 : 0.885;
    const nw = clamp(VB.w * k, 300, 1900);
    if (Math.abs(nw - VB.w) < 1) return;
    VB.x = mx - (mx - VB.x) * (nw / VB.w);
    VB.y = my - (my - VB.y) * (nw / VB.w);
    VB.w = nw; VB.h = nw * (VB0.h / VB0.w);
    applyVB();
  }, { passive:false });

  svgEl.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    drag = { x:e.clientX, y:e.clientY, vx:VB.x, vy:VB.y, moved:false };
  });
  window.addEventListener('mousemove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    drag.moved = true; moved = true;
    svgEl.classList.add('drag');
    const r = svgEl.getBoundingClientRect();
    VB.x = drag.vx - dx / r.width * VB.w;
    VB.y = drag.vy - dy / r.height * VB.h;
    applyVB();
  });
  window.addEventListener('mouseup', () => {
    if (drag && drag.moved) setTimeout(() => { moved = false; }, 60);
    drag = null;
    svgEl.classList.remove('drag');
  });

  svgEl.addEventListener('click', e => {
    if (moved) return;
    const s = SYS[CUR];
    if (s && s.onClick && s.onClick(e)) return;
  });
  svgEl.addEventListener('dblclick', e => {
    clearTimeout(clickTimer);
    const s = SYS[CUR];
    if (s && s.onDbl && s.onDbl(e)) return;
  });

  $('#dlgX').addEventListener('click', closeDlg);
  $('#mask').addEventListener('click', e => { if (e.target === $('#mask')) closeDlg(); });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape'){ closeDlg(); closeSysMenu(); }
  });

  $('#brand').addEventListener('click', e => {
    if (e.target.closest('#sysMenu')) return;
    if ($('#sysMenu').classList.contains('on')) closeSysMenu();
    else openSysMenu();
  });
  $('#sysMenu').addEventListener('click', e => {
    const it = e.target.closest('.smi');
    if (it){ switchSys(it.dataset.k); }
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('#brand')) closeSysMenu();
  });

  $('#resetView').addEventListener('click', () => { VB = Object.assign({}, VB0); applyVB(); });

  /* 放大看图：图纸独占整屏（手机竖屏画幅太小，放大后双指缩放看细节） */
  $('#fsBtn').addEventListener('click', () => {
    const on = document.body.classList.toggle('sfull');
    $('#fsBtn').textContent = on ? '⛶ 退出放大' : '⛶ 放大看图';
    setTimeout(() => { VB = Object.assign({}, VB0); applyVB(); }, 40);
  });

  $('#helpBtn').addEventListener('click', () => popup({
    kind:'info', title:'操作说明 · 这套仿真怎么用',
    rows:[
      { k:'切换系统', v:'点头部左侧图标 → 中压 / UPS / 低压 / 水冷 / 氟泵多联机 / 间接蒸发 AHU 六个系统' },
      { k:'中压 10kV', v:'点断路器合分、点柴发机组启停；底栏选场景跑备自投；双击看手车间隔详情' },
      { k:'UPS', v:'点整流器 / 逆变器 / 静态旁路启停，点 Q1 Q2 QOP QBP QF 分合；右侧六步走完一套「转检修—恢复」，切并机页做单机退出 / 故障 / 并入' },
      { k:'低压 0.4kV', v:'点变压器注入高温 / 风机 / 柜门故障；自投自复时超温跳闸会自动合母联转供，恢复后自动分母联' },
      { k:'水冷', v:'切五种模式看 18 只阀门联动与水流方向；点阀门可手动改阀位；蓄冷罐会随充放冷升降斜温层' },
      { k:'氟泵多联机', v:'拖室外温度看三模式自动切换；氟泵、压缩机、EEV、室内机都能点；开喷淋看冷凝压力下降' },
      { k:'间接蒸发 AHU', v:'拖湿球看干模式 / 湿模式 / DX 补冷；一次风走干通道、二次风走湿通道，两股风不混' },
      { k:'五防拦截', v:'任何违规操作都弹窗说明违反了哪一条、为什么危险，日志同步留痕' },
      { k:'中压五选二', v:'判据是"不允许两个不同源的点相见"。Q1/Q2/Q5 三合二、Q3/Q4/Q5 三合二；跨段混合供电允许' },
      { k:'柴发母联 Q5G', v:'连的是同一套并机系统的两段并机母线，不参与五选二；两侧有压可合，用于借用别段柴发容量' },
      { k:'模式与联锁', v:'「优先柴发带载」禁母联属于 PLC 逻辑；系统状态打「退出」即就地手动，只受电气五选二约束' },
      { k:'为什么 UPS 要先转旁路', v:'逆变与维修旁路不同源，直接合 QBP 等于非同期并列。正确顺序：关逆变（静态旁路接管）→ 合 QBP → 断输出' }
    ],
    why:'教学顺序建议：① 中压切「退出」手动乱点，被五防拦住印象最深；② 跑一遍 A 段失电看 3S 判定与阶梯合闸；③ UPS 走一遍六步维修旁路，理解"为什么每一步都不能颠倒"；④ 低压点变压器超温，看 BZT 自动转供；⑤ 水冷从机械制冷切到板换免费冷，对比阀门组与水流方向；⑥ 氟泵拖温度看三模式；⑦ AHU 关喷淋看效率掉档。'
  }));

  const tick = () => {
    const d = new Date();
    setTxt('#clk', pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()));
  };
  tick(); setInterval(tick, 1000);
}

function init(){
  DEV.Q1.closed = true;
  DEV.Q2.closed = true;
  FEEDERS.forEach(f => { DEV[f.id].closed = true; });
  buildMenu();
  bindEvents();
  try { switchSys('ov'); } catch (e){ console.error('[ov] init failed', e); switchSys('mv'); }
  paint();
  log('系统上电自检完成 · 2N 双路市电分段运行', 'ok');
  log('Q1 / Q2 合位，12 路馈线合闸，母联 Q5 分位，柴发全部停机', 'dim');
  log('单击断路器 = 合 / 分；双击看手车与接地刀；点柴发机组 = 单台启机', 'dim');
  log('点左上角「10 kV」方块 → 可切换到 UPS / 低压 / 冷水机组 / 多联机 / 氟泵 / AHU', 'step');
  phase('待机 · 双路市电正常', '2N 分段运行，Q1 / Q2 合位，母联 Q5 分位');
  phaseBar(0);
}


/* ==================== 25. 场景库 · 本地服务器 ==================== */
/* publicConfig 是本应用开通云服务时下发的，原样固化在这里。
   endpoint 必须与发布域名完全一致——服务端按 Origin 校验，换域名发布要重新取值。 */
/* ===== 独立部署：场景库指向本服务器自带的轻量 API ===== */
const SCN_API = '/api/scenes';
let scnBusy = false, scnRows = [], scnArmed = 0;

/* 场景服务任何一步超过 12 秒就当失败处理，页面本身照常能用 */
function scnTimeout(p, ms, msg){
  return new Promise((res, rej) => {
    let done = false;
    const t = setTimeout(() => {
      if (done) return;
      done = true;
      rej(new Error(msg || '场景服务 12 秒没响应，检查服务后重试'));
    }, ms || 12000);
    Promise.resolve(p).then(
      v => { if (!done){ done = true; clearTimeout(t); res(v); } },
      e => { if (!done){ done = true; clearTimeout(t); rej(e); } }
    );
  });
}

/* 场景请求有超时保护，页面本身不会因为服务卡死 */
/* SDK 已内联在本文件里，正常情况下第一行就返回，不走网络。
   CDN 只作极端兜底：万一内联那段被裁掉或执行失败，再补一次。
   失败时清掉缓存——否则一次网络抖动会让此后每次登录都直接失败。 */
/* 统一请求本地 API；返回 {data, error} 兼容原写法 */
async function api(path, opt){
  try {
    const r = await fetch(SCN_API + path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, opt || {}));
    const j = await r.json();
    if (!r.ok) return { data: null, error: { message: j.error || ('HTTP ' + r.status) } };
    return { data: j.data, error: null };
  } catch(e){
    return { data: null, error: { message: '连不上场景服务：' + (e.message || e) } };
  }
}
function scnErr(e){
  if (!e) return '未知错误';
  const c = e.code || '';
  if (c === '42P01') return '场景数据文件还没建好';
  if (c === '42501') return '场景服务拒绝写入（检查文件权限）';
  if (c === '23505') return '同名场景已存在（23505）';
  if (c === '23503') return '关联数据不存在（23503）';
  const m = e.message || String(e);
  if (/failed to fetch|networkerror|load failed|net::/i.test(m)) return '连不上场景服务（服务没启动或被拦），本地操作照常可用';
  if (/401|credential|token/i.test(m)) return '场景服务凭证失效，请刷新页面重试';
  return m;
}
function scnEsc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
function scnTime(iso){
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function scnMsg(t, bad){
  const e = $('#scnStat');
  if (!e) return;
  e.textContent = t;
  e.classList.toggle('bad', !!bad);
}

/* ---------- 快照：把「开关位置 + 机组状态」抽出来 ---------- */
function scnSnap(){
  const dev = {}, gen = {};
  LIST.forEach(d => { dev[d.id] = (d.closed ? 1 : 0) | (d.earth ? 2 : 0); });
  GENS.forEach(g => {
    const st = GEN[g.id].state;
    gen[g.id] = st === 'stop' ? 'stop' : (st === 'on' ? 'on' : 'run');
  });
  return {
    v: 1,
    mv: { mode: ST.mode, stat: ST.stat, grid: [ST.grid.A.live ? 1 : 0, ST.grid.B.live ? 1 : 0] },
    dev: dev,
    gen: gen,
    lv: {
      hv: [LVST.hvA ? 1 : 0, LVST.hvB ? 1 : 0],
      qf: [LVST.qf1 ? 1 : 0, LVST.qf2 ? 1 : 0, LVST.tie ? 1 : 0],
      fd: Object.assign({}, LVST.fd)
    },
    up: {
      units: UPST.units.map(u => ({
        q1: u.q1 ? 1 : 0, q2: u.q2 ? 1 : 0, qop: u.qop ? 1 : 0, qbp: u.qbp ? 1 : 0, qf: u.qf ? 1 : 0,
        rect: u.rect ? 1 : 0, inv: u.inv ? 1 : 0, byp: u.byp ? 1 : 0,
        soc: u.soc, online: u.online ? 1 : 0, fault: u.fault ? 1 : 0
      }))
    },
    ch: {
      mode: CHST.mode, tank: CHST.tank, load: CHST.load, soc: CHST.soc,
      wb: CHST.wb, cwr: CHST.cwr, ret: CHST.ret, auto: CHST.auto ? 1 : 0,
      run: [CHST.chiller ? 1 : 0, CHST.tower ? 1 : 0, CHST.cwp ? 1 : 0, CHST.chwp ? 1 : 0, CHST.secp ? 1 : 0],
      vfd: Object.assign({}, CHST.vfd)
    },
    vf: {
      outdoor: VFST.outdoor, mode: VFST.mode,
      unit: VFST.unit.map(x => x ? 1 : 0),
      pump: VFST.pump ? 1 : 0, comp: VFST.comp ? 1 : 0, spray: VFST.spray ? 1 : 0,
      eev: VFST.eev.slice()
    },
    ah: {
      wet: AHST.wet, ret: AHST.ret, rh: AHST.rh, run: AHST.run ? 1 : 0,
      man: Object.assign({}, AHST.man)
    }
  };
}

/* ---------- 回灌：把快照按回去，再让当前系统整体重画一遍 ---------- */
function scnApply(p){
  if (!p || p.v !== 1) throw new Error('场景数据版本不符，无法载入');
  ST.busy = false; SEQ.active = false; ST.seqName = ''; ST.forbid = {};
  ST.mode = p.mv.mode; ST.stat = p.mv.stat;
  ST.grid.A.live = !!p.mv.grid[0]; ST.grid.B.live = !!p.mv.grid[1];
  ST.grid.A.kv = ST.grid.A.live ? 10.5 : 0;
  ST.grid.B.kv = ST.grid.B.live ? 10.5 : 0;

  Object.keys(p.dev || {}).forEach(id => {
    const d = DEV[id];
    if (!d) return;
    const v = p.dev[id] | 0;
    d.closed = !!(v & 1);
    d.earth = !!(v & 2);
    d.truck = d.earth ? 'test' : 'work';
  });

  GENS.forEach(g => {
    const st = (p.gen && p.gen[g.id]) || 'stop';
    const s = GEN[g.id];
    s.t = 0;
    if (st === 'stop'){ s.state = 'stop'; s.rpm = 0; s.kv = 0; s.sync = 0; }
    else { s.state = st; s.rpm = 1500; s.kv = 10.5; s.sync = st === 'on' ? 1 : 0; }
  });

  if (p.lv){
    LVST.hvA = !!p.lv.hv[0]; LVST.hvB = !!p.lv.hv[1];
    LVST.qf1 = !!p.lv.qf[0]; LVST.qf2 = !!p.lv.qf[1]; LVST.tie = !!p.lv.qf[2];
    Object.keys(p.lv.fd || {}).forEach(k => { LVST.fd[k] = !!p.lv.fd[k]; });
    LVST.srcMode = { A: 'auto', B: 'auto' };
  }
  if (p.up && p.up.units){
    p.up.units.forEach((v, i) => {
      const u = UPST.units[i];
      if (!u) return;
      u.q1 = !!v.q1; u.q2 = !!v.q2; u.qop = !!v.qop; u.qbp = !!v.qbp; u.qf = !!v.qf;
      u.rect = !!v.rect; u.inv = !!v.inv; u.byp = !!v.byp;
      u.soc = v.soc; u.online = !!v.online; u.fault = !!v.fault;
    });
    UPST.srcMode = { A: 'auto', B: 'auto' };
  }
  if (p.ch){
    CHST.mode = p.ch.mode; CHST.tank = p.ch.tank;
    CHST.load = p.ch.load; CHST.soc = p.ch.soc;
    CHST.wb = p.ch.wb; CHST.cwr = p.ch.cwr; CHST.ret = p.ch.ret;
    CHST.auto = !!p.ch.auto;
    CHST.chiller = !!p.ch.run[0]; CHST.tower = !!p.ch.run[1];
    CHST.cwp = !!p.ch.run[2]; CHST.chwp = !!p.ch.run[3]; CHST.secp = !!p.ch.run[4];
    Object.assign(CHST.vfd, p.ch.vfd || {});
    CHST.hold = 0;
  }
  if (p.vf){
    VFST.outdoor = p.vf.outdoor; VFST.mode = p.vf.mode;
    VFST.unit = p.vf.unit.map(x => !!x);
    VFST.pump = !!p.vf.pump; VFST.comp = !!p.vf.comp; VFST.spray = !!p.vf.spray;
    VFST.eev = p.vf.eev.slice();
  }
  if (p.ah){
    AHST.wet = p.ah.wet; AHST.ret = p.ah.ret; AHST.rh = p.ah.rh;
    AHST.run = !!p.ah.run;
    AHST.man = Object.assign({ spray: null, dx: null }, p.ah.man || {});
  }

  /* 各子系统里挂着的计时状态一并清掉，否则载入后自己又跑一段 */
  [LVST, UPST, CHST, VFST].forEach(o => { if (o) o._tk = null; });
  if (GENS.some(g => GEN[g.id].state !== 'stop')) ensureGenTimer();
  syncPower();
  switchSys(CUR);   /* 重建当前系统并重画，页面与快照严格一致 */
}

/* ---------- 场景库读写 ---------- */
async function scnFetch(){
  const { data, error } = await scnTimeout(api(''));
  if (error) throw new Error(scnErr(error));
  return data || [];
}

async function scnSave(){
  if (scnBusy) return;
  const name = ($('#scnName').value || '').trim();
  if (!name){ scnMsg('先给这个画面起个名字', 1); $('#scnName').focus(); return; }
  if (ST.busy){ scnMsg('有流程正在跑，等它结束或先点「系统复位」再存', 1); return; }
  scnBusy = true;
  $('#scnGo').disabled = true;
  scnMsg('正在保存…');
  try {
    const row = {
      name: name,
      note: ($('#scnNote').value || '').trim() || null,
      author: ($('#scnAuthor').value || '').trim() || null,
      payload: scnSnap(),
      updated_at: new Date().toISOString()
    };
    const { data, error } = await scnTimeout(api('', { method: 'POST', body: JSON.stringify(row) }));
    if (error) throw new Error(scnErr(error));
    if (!data || !data.id) throw new Error('场景服务没有返回保存结果');
    scnMsg('已保存到本地服务器：' + data.name + ' · ' + scnTime(data.updated_at) + '（同名会覆盖）');
    log('☁ 场景已保存到本地服务器：<b>' + scnEsc(name) + '</b>', 'ok');
    await scnRefresh();
  } catch (e){
    scnMsg('保存失败：' + scnErr(e), 1);
  } finally {
    scnBusy = false;
    $('#scnGo').disabled = false;
  }
}

async function scnLoad(id){
  if (scnBusy) return;
  if (ST.busy){ scnMsg('有流程正在跑，等它结束或先点「系统复位」再载入', 1); return; }
  scnBusy = true;
  scnMsg('正在载入…');
  try {
    const { data, error } = await scnTimeout(api('?id=' + encodeURIComponent(id)));
    if (error) throw new Error(scnErr(error));
    if (!data || !data.payload) throw new Error('这条场景已经不在了');
    scnApply(data.payload);
    log('☁ 已从本地服务器载入场景：<b>' + scnEsc(data.name) + '</b>　开关位置、机组状态、六个系统全部按存档恢复', 'ok');
    scnClose();
  } catch (e){
    scnMsg('载入失败：' + scnErr(e), 1);
  } finally {
    scnBusy = false;
  }
}

async function scnDel(id){
  if (scnBusy) return;
  scnBusy = true;
  scnMsg('正在删除…');
  try {
    const { data, error } = await scnTimeout(api('?id=' + encodeURIComponent(id), { method: 'DELETE' }));
    if (error) throw new Error(scnErr(error));
    if (!data || !data.ok) throw new Error('这条场景没被删掉');
    scnArmed = 0;
    scnMsg('已删除');
    await scnRefresh();
  } catch (e){
    scnMsg('删除失败：' + scnErr(e), 1);
  } finally {
    scnBusy = false;
  }
}

/* ---------- 面板渲染 ---------- */
function scnRender(){
  const box = $('#scnList');
  if (!scnRows.length){
    box.innerHTML = '<div class="scn-empty">服务器还没有存过场景。<br>把沙盘调到想讲的那一步，上面起个名字点保存，下次直接调出来。</div>';
    return;
  }
  box.innerHTML = scnRows.map(r => {
    const armed = scnArmed === r.id;
    return '<div class="scn-item" data-id="' + r.id + '">'
      + '<b>' + scnEsc(r.name) + '</b>'
      + (r.note ? '<span class="scn-note">' + scnEsc(r.note) + '</span>' : '')
      + '<div class="scn-meta">' + (r.author ? scnEsc(r.author) + ' · ' : '')
      + scnTime(r.updated_at || r.created_at) + ' · #' + r.id + '</div>'
      + '<div class="scn-acts">'
      + '<button class="scn-btn pri" data-act="load">载入</button>'
      + '<button class="scn-btn ' + (armed ? 'danger' : '') + '" data-act="del">' + (armed ? '再点一次确认删除' : '删除') + '</button>'
      + '</div></div>';
  }).join('');
}

async function scnRefresh(){
  try {
    scnRows = await scnFetch();
    scnRender();
    scnMsg('场景服务已连接 · 共 ' + scnRows.length + ' 个场景 · 同名保存会覆盖');
  } catch (e){
    $('#scnList').innerHTML = '<div class="scn-empty bad">' + scnEsc(scnErr(e)) + '</div>';
    scnMsg('场景服务连接失败：' + scnErr(e), 1);
  }
}

function scnOpen(){
  $('#scnMask').classList.add('on');
  if (!$('#scnAuthor').value){
    try { $('#scnAuthor').value = localStorage.getItem('hyScnAuthor') || ''; } catch(e){}
  }
  scnMsg('正在连接场景服务…');
  $('#scnList').innerHTML = '<div class="scn-empty">读取中…</div>';
  scnRefresh();
}
function scnClose(){ $('#scnMask').classList.remove('on'); scnArmed = 0; }

(function(){
  const btn = $('#sceneBtn');
  if (!btn) return;
  btn.addEventListener('click', scnOpen);
  $('#scnX').addEventListener('click', scnClose);
  $('#scnMask').addEventListener('click', e => { if (e.target === $('#scnMask')) scnClose(); });
  $('#scnGo').addEventListener('click', scnSave);
  $('#scnName').addEventListener('keydown', e => { if (e.key === 'Enter') scnSave(); });
  $('#scnAuthor').addEventListener('change', e => {
    try { localStorage.setItem('hyScnAuthor', e.target.value.trim()); } catch(err){}
  });
  $('#scnList').addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const item = b.closest('.scn-item');
    const id = +item.dataset.id;
    if (b.dataset.act === 'load'){ scnLoad(id); return; }
    if (scnArmed === id){ scnDel(id); }
    else { scnArmed = id; scnRender(); scnMsg('再点一次「确认删除」就真删了，删掉不可恢复', 1); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#scnMask').classList.contains('on')){ scnClose(); }
  });
})();


/* ===== 性能优化：移动端触摸手势（单指拖动 + 双指缩放，不阻断点击） ===== */
(function(){
  if (typeof svgEl === 'undefined' || !svgEl) return;
  svgEl.style.touchAction = 'none';
  var t = null;
  function mid(a,b){ return { x:(a.clientX+b.clientX)/2, y:(a.clientY+b.clientY)/2 }; }
  function dist(a,b){ var dx=a.clientX-b.clientX, dy=a.clientY-b.clientY; return Math.sqrt(dx*dx+dy*dy); }
  svgEl.addEventListener('touchstart', function(e){
    if (e.touches.length === 1){
      var p = e.touches[0];
      t = { mode:'drag', x:p.clientX, y:p.clientY, vx:VB.x, vy:VB.y, moved:false };
    } else if (e.touches.length === 2){
      var a=e.touches[0], b=e.touches[1], m=mid(a,b);
      t = { mode:'pinch', d:dist(a,b), vw:VB.w, mx:m.x, my:m.y };
    }
    /* 不 preventDefault：保留轻点(tap)触发 click 的能力，否则主画布点图元操作会失效 */
  }, {passive:true});
  svgEl.addEventListener('touchmove', function(e){
    if (!t) return;
    var r = svgEl.getBoundingClientRect();
    if (t.mode === 'drag' && e.touches.length === 1){
      var p = e.touches[0];
      var dx = p.clientX - t.x, dy = p.clientY - t.y;
      if (!t.moved && Math.abs(dx)+Math.abs(dy) < 6) return;
      t.moved = true;
      moved = true;                 /* 与桌面鼠标一致：拖动过则忽略后续 click */
      svgEl.classList.add('drag');
      VB.x = t.vx - dx / r.width * VB.w;
      VB.y = t.vy - dy / r.height * VB.h;
      applyVB();
      e.preventDefault();           /* 真正拖动时才阻止页面滚动 */
    } else if (t.mode === 'pinch' && e.touches.length === 2){
      var a=e.touches[0], b=e.touches[1], m=mid(a,b), d=dist(a,b);
      if (!d || !t.d) return;
      var k = t.d / d;
      var nw = clamp(t.vw * k, 300, 1900);
      if (Math.abs(nw - VB.w) < 0.5) return;
      moved = true;
      var wx = VB.x + (m.x - r.left) / r.width * VB.w;
      var wy = VB.y + (m.y - r.top) / r.height * VB.h;
      VB.w = nw; VB.h = nw * (VB0.h / VB0.w);
      VB.x = wx - (m.x - r.left) / r.width * VB.w;
      VB.y = wy - (m.y - r.top) / r.height * VB.h;
      applyVB();
      e.preventDefault();
    }
  }, {passive:false});
  svgEl.addEventListener('touchend', function(e){
    if (t && t.moved) setTimeout(function(){ moved = false; }, 60);  /* 与鼠标 mouseup 一致 */
    if (e.touches.length === 0){
      t = null;
      svgEl.classList.remove('drag');
    } else if (e.touches.length === 1){
      var p = e.touches[0];
      t = { mode:'drag', x:p.clientX, y:p.clientY, vx:VB.x, vy:VB.y, moved:false };
    }
  });
})();

init();
