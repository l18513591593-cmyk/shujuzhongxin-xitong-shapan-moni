/* ============================================================================
 * sim/adapter.js — 渐进式兼容适配层与专业仿真实验台 UI
 * ----------------------------------------------------------------------------
 * 职责：
 *   1. 将原有 index.html 全局状态（ST, DEV, GEN, LVST, UPST, CHST, VFST, AHST）
 *      与 SimEngine 物理模型双向同步，不推倒重写任何原有 SVG 或交互逻辑。
 *   2. 保持 scnSnap() / scnApply() v1 场景格式完全向后兼容。
 *   3. 提供非侵入式「仿真引擎控制条 + 故障/参数/回放实验台」悬浮抽屉。
 * ============================================================================ */
(function (root) {
  'use strict';

  function createEngineBundle() {
    const D = root.DCSim;
    const engine = new D.SimEngine({ dt: 1.0 });
    engine.registerModel(D.createElectricalModel());
    engine.registerModel(D.createCoolingModel());
    engine.registerModel(D.createItHvacModel());
    engine.registerModel(D.createControlModel());
    return engine;
  }

  function syncLegacyToEngine(engine) {
    if (!engine || typeof DEV === 'undefined' || typeof ST === 'undefined') return;
    const st = engine.store.state;
    const el = st.electrical;
    if (el && el.breakers) {
      Object.keys(el.breakers).forEach(k => {
        if (DEV[k]) el.breakers[k] = !!DEV[k].closed;
      });
    }
    if (el && el.grid && ST.grid) {
      el.grid.A.live = !!ST.grid.A.live;
      el.grid.B.live = !!ST.grid.B.live;
    }
    if (el && el.gens && typeof GEN !== 'undefined') {
      Object.keys(el.gens).forEach(gid => {
        if (GEN[gid]) {
          el.gens[gid].state = GEN[gid].state;
          el.gens[gid].rpm = GEN[gid].rpm;
          el.gens[gid].kv = GEN[gid].kv;
          el.gens[gid].hz = GEN[gid].rpm / 30;
          el.gens[gid].closed = !!(DEV[gid + 'C'] && DEV[gid + 'C'].closed);
        }
      });
    }
    if (el && el.lv && typeof LVST !== 'undefined') {
      el.lv.tie = !!LVST.tie;
      el.lv.A.txTrip = !!LVST.t1.trip;
      el.lv.B.txTrip = !!LVST.t2.trip;
      el.lv.A.txTemp = LVST.t1.temp;
      el.lv.B.txTemp = LVST.t2.temp;
    }
    if (el && el.ups && typeof UPST !== 'undefined') {
      UPST.units.forEach((u, i) => {
        if (!el.ups[i]) return;
        const eu = el.ups[i];
        eu.q1 = u.q1; eu.q2 = u.q2; eu.qop = u.qop; eu.qbp = u.qbp; eu.qf = u.qf;
        eu.rect = u.rect; eu.inv = u.inv; eu.byp = u.byp;
        eu.online = u.online; eu.fault = u.fault;
      });
    }
    const cool = st.cooling;
    if (cool && typeof CHST !== 'undefined') {
      cool.mode = CHST.mode;
      cool.tank = CHST.tank;
      cool.wb = CHST.wb;
      cool.chillerOn = !!CHST.chiller;
      cool.towerOn = !!CHST.tower;
      cool.cwpOn = !!CHST.cwp;
      cool.chwpOn = !!CHST.chwp;
      cool.secpOn = !!CHST.secp;
      if (CHST.vfd) {
        cool.vfd.cwp = CHST.vfd.cwp;
        cool.vfd.chwp = CHST.vfd.chwp;
      }
    }
    const ih = st.it_hvac;
    if (ih) {
      if (typeof VFST !== 'undefined' && ih.vrf) ih.vrf.outdoor = VFST.outdoor;
      if (typeof AHST !== 'undefined' && ih.ahu) {
        ih.ahu.wetBulb = AHST.wet;
        ih.ahu.returnAir = AHST.ret;
        ih.ahu.rh = AHST.rh;
        ih.ahu.run = !!AHST.run;
      }
    }
  }

  function syncEngineToLegacy(engine) {
    if (!engine || typeof ST === 'undefined') return;
    const st = engine.store.state;
    const el = st.electrical;
    const cool = st.cooling;
    const ih = st.it_hvac;

    // 仅在发动机未处于手动动画序列时同步测量值
    if (el && el.bus && !ST.busy) {
      if (ST.bus.A.live && el.bus.A.live) {
        ST.bus.A.kv = Number(el.bus.A.kv.toFixed(2));
      }
      if (ST.bus.B.live && el.bus.B.live) {
        ST.bus.B.kv = Number(el.bus.B.kv.toFixed(2));
      }
    }
    if (cool && typeof CHST !== 'undefined') {
      CHST.supply = Number(cool.chwSup.toFixed(1));
      CHST.cws = Number(cool.cws.toFixed(1));
      CHST.cwrS = Number(cool.cwr.toFixed(1));
    }
    if (ih && typeof UPST !== 'undefined') {
      const pct = Math.round(engine.params.get('it.utilization_pct'));
      if (Number.isFinite(pct) && pct > 0) {
        // 保持原有滑块联动一致性
      }
    }
  }

  function injectProUiStyles() {
    if (document.getElementById('dcSimProStyles')) return;
    const style = document.createElement('style');
    style.id = 'dcSimProStyles';
    style.textContent = `
      .simbar {
        display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
        background: linear-gradient(90deg, #0b1322, #101b30);
        border-bottom: 1px solid #1e2d48;
        padding: 4px 12px; font-size: 11px; color: #cbd5e1;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      }
      .simbar .sb-title { color: #38bdf8; font-weight: 700; letter-spacing: 0.4px; }
      .simbar .sb-btn {
        background: #17253e; color: #e2e8f0; border: 1px solid #2b4066;
        border-radius: 4px; padding: 2px 8px; cursor: pointer; font-size: 11px;
      }
      .simbar .sb-btn:hover { background: #1e3254; border-color: #38bdf8; }
      .simbar .sb-btn.on { background: #0369a1; border-color: #38bdf8; color: #fff; }
      .simbar .sb-btn.warn { background: #7c2d12; border-color: #f97316; }
      .simbar .sb-kpi {
        background: #0f172a; border: 1px solid #1e293b; border-radius: 4px;
        padding: 2px 7px; display: inline-flex; gap: 4px; align-items: center;
      }
      .simbar .sb-kpi b { color: #38bdf8; font-weight: 600; }
      .simbar .sb-kpi.bad b { color: #f87171; }
      .simbar .sb-kpi.ok b { color: #4ade80; }
      .simlab-mask {
        position: fixed; inset: 0; background: rgba(2, 6, 23, 0.72);
        z-index: 9999; display: none; align-items: center; justify-content: center;
      }
      .simlab-mask.open { display: flex; }
      .simlab-dlg {
        width: min(920px, 94vw); max-height: 86vh; overflow: auto;
        background: #0f172a; border: 1px solid #334155; border-radius: 10px;
        color: #e2e8f0; padding: 16px; box-shadow: 0 24px 60px rgba(0,0,0,.6);
        font-size: 12px;
      }
      .simlab-hd { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #1e293b; padding-bottom: 10px; margin-bottom: 12px; }
      .simlab-hd h3 { margin: 0; font-size: 15px; color: #38bdf8; }
      .simlab-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
      .simlab-card { background: #131c31; border: 1px solid #1e293b; border-radius: 8px; padding: 10px; }
      .simlab-card h4 { margin: 0 0 8px 0; font-size: 12px; color: #93c5fd; border-bottom: 1px solid #1e293b; padding-bottom: 4px; }
      .simlab-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin: 5px 0; }
      .simlab-row input { width: 76px; background: #0b1322; border: 1px solid #334155; color: #f8fafc; border-radius: 4px; padding: 2px 5px; font-size: 11px; }
      .simlab-log { max-height: 170px; overflow: auto; background: #090e1a; border: 1px solid #1e293b; border-radius: 6px; padding: 6px; font-family: monospace; font-size: 11px; }
      @media (max-width:860px){
        .simbar{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;gap:5px;padding:5px 8px}
        .simbar::-webkit-scrollbar{display:none}
        .simbar .sb-title,.simbar .sb-btn,.simbar .sb-kpi{flex:0 0 auto}
        .simbar .sb-tfull{display:none}
        .simbar .sb-aux{display:none}
        .simbar .sb-btn{padding:3px 9px}
      }
    `;
    document.head.appendChild(style);
  }

  function mountProUi(engine) {
    if (typeof document === 'undefined' || document.getElementById('simEngineBar')) return;
    injectProUiStyles();

    const rig = document.querySelector('.rig');
    const topbar = document.querySelector('.topbar');
    if (!rig || !topbar) return;

    const bar = document.createElement('div');
    bar.id = 'simEngineBar';
    bar.className = 'simbar';
    bar.innerHTML = `
      <span class="sb-title">⚙ SIM<span class="sb-tfull"> ENGINE v2</span></span>
      <button class="sb-btn" id="sbPlayBtn">▶ 运行</button>
      <button class="sb-btn" id="sbStepBtn">⏭ 单步(+1s)</button>
      <button class="sb-btn" id="sbSpeedBtn">倍速 1x</button>
      <span class="sb-kpi">t=<b id="sbTime">0s</b></span>
      <span class="sb-kpi ok">PUE <b id="sbPue">1.32</b></span>
      <span class="sb-kpi sb-aux">IT <b id="sbItKw">1116kW</b></span>
      <span class="sb-kpi">COP <b id="sbCop">5.80</b></span>
      <span class="sb-kpi sb-aux">冷通道 <b id="sbColdT">22.0℃</b></span>
      <span class="sb-kpi" id="sbFaultBadge">故障 <b>0</b></span>
      <button class="sb-btn" id="sbLabBtn" style="margin-left:auto">🧪 故障实验台</button>
    `;
    topbar.insertAdjacentElement('afterend', bar);

    const mask = document.createElement('div');
    mask.id = 'simLabMask';
    mask.className = 'simlab-mask';
    mask.innerHTML = `
      <div class="simlab-dlg">
        <div class="simlab-hd">
          <h3>专业仿真实验台 · 参数 / 故障注入 / 事件回放</h3>
          <button class="sb-btn" id="sbLabClose">✕ 关闭</button>
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-bottom:10px">
          模型层级声明：所有默认参数为可配置示例值（未经具体现场数据校准），仅用于教学、培训与方案仿真研究。
        </div>
        <div class="simlab-grid">
          <div class="simlab-card">
            <h4>故障注入实验（支持多故障叠加）</h4>
            <div class="simlab-row"><span>A路市电失压</span><button class="sb-btn warn" data-flt="grid_loss:A">注入/清除</button></div>
            <div class="simlab-row"><span>I段母线三相短路</span><button class="sb-btn warn" data-flt="short_circuit:A">注入/清除</button></div>
            <div class="simlab-row"><span>冷水机组跳闸</span><button class="sb-btn warn" data-flt="chiller_trip:1">注入/清除</button></div>
            <div class="simlab-row"><span>冷冻水泵故障</span><button class="sb-btn warn" data-flt="pump_trip:chwp">注入/清除</button></div>
            <div class="simlab-row"><span>CRAH-1 末端停机</span><button class="sb-btn warn" data-flt="crah_fail:CRAH-1">注入/清除</button></div>
            <div class="simlab-row" style="margin-top:8px">
              <button class="sb-btn" id="sbSchedFault">+5s 定时短路</button>
              <button class="sb-btn" id="sbClearFaults">清除全部故障</button>
            </div>
          </div>
          <div class="simlab-card">
            <h4>核心物理参数配置</h4>
            <div id="sbParamList"></div>
          </div>
          <div class="simlab-card">
            <h4>仿真输出与电气/热力遥测</h4>
            <div id="sbTelemetry" style="line-height:1.6"></div>
          </div>
        </div>
        <div class="simlab-card" style="margin-top:12px">
          <h4>事件总线与操作回放日志</h4>
          <div class="simlab-log" id="sbEventLog"></div>
        </div>
      </div>
    `;
    document.body.appendChild(mask);

    const speeds = [1, 2, 5, 10];
    let spIdx = 0;

    function refreshBar() {
      const st = engine.store.state;
      const el = st.electrical || {};
      const cool = st.cooling || {};
      const ih = st.it_hvac || {};
      const playBtn = document.getElementById('sbPlayBtn');
      if (playBtn) {
        playBtn.textContent = engine.clock.running ? '⏸ 暂停' : '▶ 运行';
        playBtn.classList.toggle('on', engine.clock.running);
      }
      const setText = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v; };
      setText('sbTime', st.simTime.toFixed(0) + 's');
      setText('sbPue', ih.pue ? ih.pue.toFixed(2) : '—');
      setText('sbItKw', ih.totalItKw ? Math.round(ih.totalItKw) + 'kW' : '—');
      setText('sbCop', cool.chillerCop ? cool.chillerCop.toFixed(2) : '0.00');
      setText('sbColdT', ih.coldAisleTemp ? ih.coldAisleTemp.toFixed(1) + '℃' : '—');

      const fCount = engine.faults.getActive().length;
      const fb = document.getElementById('sbFaultBadge');
      if (fb) {
        fb.classList.toggle('bad', fCount > 0);
        fb.innerHTML = '故障 <b>' + fCount + '</b>';
      }

      if (mask.classList.contains('open')) {
        const tel = document.getElementById('sbTelemetry');
        if (tel && el.bus && cool && ih) {
          tel.innerHTML = [
            `中压 I段: ${el.bus.A.live ? el.bus.A.kv.toFixed(2) + 'kV' : '失压'} | ${el.bus.A.pKw.toFixed(0)}kW | ΔU=${el.bus.A.dvPct.toFixed(2)}%`,
            `中压 II段: ${el.bus.B.live ? el.bus.B.kv.toFixed(2) + 'kV' : '失压'} | ${el.bus.B.pKw.toFixed(0)}kW | ΔU=${el.bus.B.dvPct.toFixed(2)}%`,
            `变压器+UPS 损耗: ${el.totals.elecLossKw.toFixed(1)} kW`,
            `冷机冷量: ${cool.chillerLoadKw.toFixed(0)} kW_th | PLR ${(cool.chillerPlr * 100).toFixed(0)}% | COP ${cool.chillerCop.toFixed(2)}`,
            `冷冻水流量: ${cool.chwFlowM3h.toFixed(0)} m³/h | 供/回 ${cool.chwSup.toFixed(1)}/${cool.chwRet.toFixed(1)}℃`,
            `冷/热通道: ${ih.coldAisleTemp.toFixed(1)} / ${ih.hotAisleTemp.toFixed(1)}℃ | 热点 ${ih.hotspotTemp.toFixed(1)}℃ (${ih.hotspotLevel})`
          ].join('<br>');
        }
        const evLog = document.getElementById('sbEventLog');
        if (evLog) {
          const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
          const hist = engine.events.getHistory(30).slice().reverse();
          evLog.innerHTML = hist.map(e => `[t=${esc(e.simTime)}s] ${esc(e.type)} ${esc(JSON.stringify(e.payload))}`).join('<br>') || '暂无事件';
        }
      }
    }

    function renderParams() {
      const box = document.getElementById('sbParamList');
      if (!box) return;
      const keys = ['it.rack_count', 'it.kw_per_rack', 'it.utilization_pct', 'cool.chiller_nom_cop', 'ctrl.auto_bzt', 'ctrl.auto_pid'];
      box.innerHTML = keys.map(k => {
        const m = engine.params.getMeta(k);
        if (!m) return '';
        return `<div class="simlab-row" title="${m.assumption} (${m.source})">
          <span>${m.label} (${m.unit})</span>
          <input type="number" step="any" data-pkey="${k}" value="${m.value}">
        </div>`;
      }).join('');
      box.querySelectorAll('input[data-pkey]').forEach(inp => {
        inp.addEventListener('change', () => {
          try {
            engine.params.set(inp.dataset.pkey, inp.value);
            engine.recordAction('param:set', inp.dataset.pkey, Number(inp.value));
            engine.step(1);
            refreshBar();
          } catch (e) {}
        });
      });
    }

    document.getElementById('sbPlayBtn').addEventListener('click', () => {
      if (engine.clock.running) engine.stopLoop();
      else engine.startLoop(1000);
      refreshBar();
    });
    document.getElementById('sbStepBtn').addEventListener('click', () => {
      syncLegacyToEngine(engine);
      engine.step(1);
      syncEngineToLegacy(engine);
      refreshBar();
    });
    document.getElementById('sbSpeedBtn').addEventListener('click', (e) => {
      spIdx = (spIdx + 1) % speeds.length;
      engine.clock.setSpeed(speeds[spIdx]);
      e.target.textContent = '倍速 ' + speeds[spIdx] + 'x';
    });
    document.getElementById('sbLabBtn').addEventListener('click', () => {
      renderParams();
      mask.classList.add('open');
      refreshBar();
    });
    document.getElementById('sbLabClose').addEventListener('click', () => mask.classList.remove('open'));
    mask.addEventListener('click', e => { if (e.target === mask) mask.classList.remove('open'); });

    mask.querySelectorAll('button[data-flt]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [type, target] = btn.dataset.flt.split(':');
        if (engine.faults.isActive(type, target)) {
          engine.faults.clear(type, target, engine.clock.simTime);
        } else {
          engine.faults.inject(type, target, {}, engine.clock.simTime);
        }
        engine.step(1);
        refreshBar();
      });
    });
    document.getElementById('sbSchedFault').addEventListener('click', () => {
      engine.scheduleFault(5, 'short_circuit', 'A', { note: '定时短路实验' });
      refreshBar();
    });
    document.getElementById('sbClearFaults').addEventListener('click', () => {
      engine.faults.clearAll(engine.clock.simTime);
      engine.step(1);
      refreshBar();
    });

    engine.store.subscribe(() => {
      syncEngineToLegacy(engine);
      refreshBar();
    });

    // 初始执行一次步进以填充实时遥测
    syncLegacyToEngine(engine);
    engine.step(1);
    refreshBar();
  }

  function bootstrap() {
    if (!root.DCSim || !root.DCSim.SimEngine) return;
    const engine = createEngineBundle();
    root.SIM_ENGINE = engine;
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => mountProUi(engine));
      } else {
        setTimeout(() => mountProUi(engine), 80);
      }
    }
    return engine;
  }

  root.DCSimAdapter = {
    createEngineBundle,
    syncLegacyToEngine,
    syncEngineToLegacy,
    bootstrap
  };

  if (typeof window !== 'undefined') {
    bootstrap();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
