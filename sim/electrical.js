/* ============================================================================
 * sim/electrical.js — Phase 2: 电气系统物理模型
 * ----------------------------------------------------------------------------
 * 覆盖内容：
 *   1. 中压母线、电源、馈线与变压器参数模型
 *   2. 线路阻抗、电压降与潮流计算（P / Q / S / I / ΔU / 损耗）
 *   3. 柴油发电机转速、频率、电压、同期检查（ΔU<5%, Δf<0.2Hz, Δφ<10°）与并机负载分配
 *   4. UPS 整流、逆变、电池 SOC 能量平衡、旁路切换与容量约束
 *   5. 三相短路电流估算、过流/欠压保护动作与故障隔离/备自投（BZT）传播
 *
 * 模型假设（教学与仿真层级）：
 *   - 潮流采用辐射状/分段简化潮流（忽略相位角高阶迭代，压降按 ΔU ≈ (PR+QX)/U 估算）。
 *   - 短路电流按对称三相短路标幺/有名值估算 I_k'' = U_n / (√3 * |Z_eq|)。
 *   - 所有参数均为示例可配置参数，未经具体工程现场数据校准。
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DCSim = root.DCSim || {};
    Object.assign(root.DCSim, factory());
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ELECTRICAL_PARAMS = [
    { key: 'elec.mv_nominal_kv', label: '中压标称线电压', unit: 'kV', min: 6, max: 35, defaultValue: 10.5, category: 'electrical', assumption: '10kV 系统标称运行电压 10.5kV' },
    { key: 'elec.lv_nominal_v', label: '低压标称线电压', unit: 'V', min: 360, max: 440, defaultValue: 400, category: 'electrical', assumption: '0.4kV 系统标称线电压 400V' },
    { key: 'elec.grid_sc_mva', label: '市电系统短路容量', unit: 'MVA', min: 50, max: 2000, defaultValue: 500, category: 'electrical', assumption: '用于估算系统等效阻抗 Z_s = U^2 / S_sc' },
    { key: 'elec.feeder_r_ohm_km', label: '中压电缆单位电阻', unit: 'Ω/km', min: 0.02, max: 1.0, defaultValue: 0.16, category: 'electrical', assumption: '示例 YJV22-8.7/15kV 3×120mm² 电缆' },
    { key: 'elec.feeder_x_ohm_km', label: '中压电缆单位电抗', unit: 'Ω/km', min: 0.02, max: 0.5, defaultValue: 0.095, category: 'electrical', assumption: '示例三芯交联电缆电抗' },
    { key: 'elec.feeder_len_km', label: '馈线典型长度', unit: 'km', min: 0.05, max: 5.0, defaultValue: 0.25, category: 'electrical', assumption: '中压开关柜至干变典型电缆长度' },
    { key: 'elec.tx_rated_kva', label: '干式变压器额定容量', unit: 'kVA', min: 500, max: 5000, defaultValue: 2500, category: 'electrical', assumption: '10/0.4kV 干式变压器示例容量' },
    { key: 'elec.tx_uk_pct', label: '变压器短路阻抗百分比', unit: '%', min: 3, max: 12, defaultValue: 6.0, category: 'electrical', assumption: '标准 2500kVA 干变阻抗电压 Uk%' },
    { key: 'elec.tx_p0_kw', label: '变压器空载损耗', unit: 'kW', min: 0.5, max: 20, defaultValue: 3.8, category: 'electrical', assumption: '铁损（不随负载变化）' },
    { key: 'elec.tx_pk_kw', label: '变压器额定负载损耗', unit: 'kW', min: 5, max: 80, defaultValue: 22.0, category: 'electrical', assumption: '铜损 P_cu = P_k * (S/S_n)^2' },
    { key: 'elec.power_factor', label: '系统综合功率因数', unit: 'cosφ', min: 0.7, max: 1.0, defaultValue: 0.92, category: 'electrical', assumption: 'IT + 暖通综合功率因数' },
    { key: 'elec.gen_rated_kw', label: '单组柴发额定有功', unit: 'kW', min: 500, max: 5000, defaultValue: 1800, category: 'electrical', assumption: '单台 1800kW 10.5kV 高压柴发' },
    { key: 'elec.gen_droop_pct', label: '柴发有功调差率', unit: '%', min: 1, max: 8, defaultValue: 4.0, category: 'electrical', assumption: '频率下垂 f = f0 * (1 - droop * P/Pn)' },
    { key: 'elec.gen_sync_du_pct', label: '同期电压差阈值', unit: '%', min: 1, max: 10, defaultValue: 5.0, category: 'electrical', assumption: 'ΔU < 5% 允许合闸' },
    { key: 'elec.gen_sync_df_hz', label: '同期频差阈值', unit: 'Hz', min: 0.05, max: 1.0, defaultValue: 0.2, category: 'electrical', assumption: 'Δf < 0.2Hz 允许合闸' },
    { key: 'elec.gen_sync_dphi_deg', label: '同期角差阈值', unit: '°', min: 2, max: 25, defaultValue: 10.0, category: 'electrical', assumption: 'Δφ < 10° 允许合闸' },
    { key: 'elec.ups_rated_kva', label: '单台 UPS 额定视在功率', unit: 'kVA', min: 100, max: 1200, defaultValue: 500, category: 'electrical', assumption: '500kVA 模块化 UPS，pf=0.9 (450kW)' },
    { key: 'elec.ups_eff_rect', label: 'UPS 整流器效率', unit: 'pu', min: 0.85, max: 0.99, defaultValue: 0.96, category: 'electrical', assumption: '双变换整流级效率' },
    { key: 'elec.ups_eff_inv', label: 'UPS 逆变器效率', unit: 'pu', min: 0.85, max: 0.99, defaultValue: 0.96, category: 'electrical', assumption: '双变换逆变级效率' },
    { key: 'elec.ups_bat_kwh', label: '单台 UPS 电池组可用容量', unit: 'kWh', min: 20, max: 1000, defaultValue: 150, category: 'electrical', assumption: '约支持 450kW 满载 20 分钟' },
    { key: 'elec.oc_pickup_ka', label: '中压速断过流保护定值', unit: 'kA', min: 1, max: 30, defaultValue: 6.0, category: 'electrical', assumption: 'ANSI 50 速断定值示例' }
  ];

  function createDefaultElectricalState() {
    return {
      grid: {
        A: { live: true, kv: 10.5, hz: 50.0, phaseDeg: 0 },
        B: { live: true, kv: 10.5, hz: 50.0, phaseDeg: 0 }
      },
      breakers: {
        Q1: true, Q2: true, Q3: false, Q4: false, Q5: false, Q5G: false,
        '1AH6': true, '1AH7': true, '1AH8': true, '1AH9': true, '1AH10': true, '1AH11': true,
        '2AH6': true, '2AH7': true, '2AH8': true, '2AH9': true, '2AH10': true, '2AH11': true
      },
      bus: {
        A: { live: true, kv: 10.5, hz: 50.0, pKw: 0, qKvar: 0, sKva: 0, amp: 0, dvPct: 0, source: 'gridA', tripLockout: false, scKa: 0 },
        B: { live: true, kv: 10.5, hz: 50.0, pKw: 0, qKvar: 0, sKva: 0, amp: 0, dvPct: 0, source: 'gridB', tripLockout: false, scKa: 0 }
      },
      genbus: {
        A: { live: false, kv: 0, hz: 0, count: 0, totalCapKw: 0, loadKw: 0, loadPct: 0 },
        B: { live: false, kv: 0, hz: 0, count: 0, totalCapKw: 0, loadKw: 0, loadPct: 0 }
      },
      gens: {
        G1: { seg: 'A', state: 'stop', rpm: 0, hz: 0, kv: 0, phaseDeg: 0, pKw: 0, qKvar: 0, closed: false, syncOk: false, syncDetail: '' },
        G2: { seg: 'A', state: 'stop', rpm: 0, hz: 0, kv: 0, phaseDeg: 0, pKw: 0, qKvar: 0, closed: false, syncOk: false, syncDetail: '' },
        G3: { seg: 'A', state: 'stop', rpm: 0, hz: 0, kv: 0, phaseDeg: 0, pKw: 0, qKvar: 0, closed: false, syncOk: false, syncDetail: '' },
        G4: { seg: 'B', state: 'stop', rpm: 0, hz: 0, kv: 0, phaseDeg: 0, pKw: 0, qKvar: 0, closed: false, syncOk: false, syncDetail: '' },
        G5: { seg: 'B', state: 'stop', rpm: 0, hz: 0, kv: 0, phaseDeg: 0, pKw: 0, qKvar: 0, closed: false, syncOk: false, syncDetail: '' },
        G6: { seg: 'B', state: 'stop', rpm: 0, hz: 0, kv: 0, phaseDeg: 0, pKw: 0, qKvar: 0, closed: false, syncOk: false, syncDetail: '' }
      },
      feeders: {},
      lv: {
        A: { hvLive: true, txTemp: 62, txTrip: false, busLive: true, v: 398.5, pKw: 0, amp: 0 },
        B: { hvLive: true, txTemp: 61, txTrip: false, busLive: true, v: 398.5, pKw: 0, amp: 0 },
        tie: false
      },
      ups: [0, 1, 2, 3].map(i => ({
        id: i,
        seg: i < 2 ? 'A' : 'B',
        gridIn: true,
        q1: true, q2: true, qop: true, qbp: false, qf: true,
        rect: true, inv: true, byp: false,
        online: true, fault: false,
        mode: 'inv',
        soc: 98 - i * 2,
        pOutKw: 0, sOutKva: 0, pInKw: 0, pLossKw: 0,
        runtimeMin: 999, overload: false
      })),
      totals: {
        mvPowerKw: 0,
        txLossKw: 0,
        upsLossKw: 0,
        elecLossKw: 0,
        illegalParallel: false
      }
    };
  }

  /**
   * 同期检查：|ΔU| < duMax%, |Δf| < dfMax Hz, |Δφ| < dphiMax °
   */
  function checkGeneratorSync(gen, targetKv, targetHz, targetPhaseDeg, params) {
    const uNom = params.get('elec.mv_nominal_kv');
    const duMax = params.get('elec.gen_sync_du_pct');
    const dfMax = params.get('elec.gen_sync_df_hz');
    const dphiMax = params.get('elec.gen_sync_dphi_deg');

    if (!targetKv || targetKv < 0.5) {
      // 死母线合闸（黑启动首台建压）：只要本机建压且转速稳定即可
      const ready = gen.kv >= uNom * 0.95 && Math.abs(gen.hz - 50) <= 0.5;
      return {
        ok: ready,
        duPct: 0,
        dfHz: 0,
        dphiDeg: 0,
        reason: ready ? '死母线建压合闸条件满足' : '发电机电压或频率未建立'
      };
    }

    const duPct = Math.abs(gen.kv - targetKv) / uNom * 100;
    const dfHz = Math.abs(gen.hz - targetHz);
    let dphi = Math.abs((gen.phaseDeg - targetPhaseDeg) % 360);
    if (dphi > 180) dphi = 360 - dphi;

    const ok = duPct <= duMax && dfHz <= dfMax && dphi <= dphiMax;
    const reason = ok
      ? `同期满足 (ΔU=${duPct.toFixed(2)}%, Δf=${dfHz.toFixed(2)}Hz, Δφ=${dphi.toFixed(1)}°)`
      : `同期闭锁 (ΔU=${duPct.toFixed(2)}%>${duMax}% 或 Δf=${dfHz.toFixed(2)}Hz>${dfMax}Hz 或 Δφ=${dphi.toFixed(1)}°>${dphiMax}°)`;

    return { ok, duPct, dfHz, dphiDeg: dphi, reason };
  }

  /**
   * 三相短路电流估算 (kA)
   */
  function calcShortCircuitKa(uNomKv, scMva, rOhm, xOhm) {
    const zGrid = (uNomKv * uNomKv) / Math.max(1, scMva); // Ω
    const zEq = Math.hypot(rOhm, xOhm + zGrid);
    return uNomKv / (Math.sqrt(3) * Math.max(1e-4, zEq));
  }

  function createElectricalModel() {
    return {
      name: 'electrical',
      order: 10,

      init(ctx) {
        ctx.params.registerMany(ELECTRICAL_PARAMS);
        if (!ctx.state.electrical || !ctx.state.electrical.bus) {
          ctx.state.electrical = createDefaultElectricalState();
        }
      },

      step(ctx) {
        const el = ctx.state.electrical;
        const p = ctx.params;
        const dt = ctx.dt;

        const uNomKv = p.get('elec.mv_nominal_kv');
        const lvNomV = p.get('elec.lv_nominal_v');
        const scMva = p.get('elec.grid_sc_mva');
        const rLine = p.get('elec.feeder_r_ohm_km') * p.get('elec.feeder_len_km');
        const xLine = p.get('elec.feeder_x_ohm_km') * p.get('elec.feeder_len_km');
        const txKva = p.get('elec.tx_rated_kva');
        const txUk = p.get('elec.tx_uk_pct') / 100;
        const txP0 = p.get('elec.tx_p0_kw');
        const txPk = p.get('elec.tx_pk_kw');
        const pf = p.get('elec.power_factor');
        const genRatedKw = p.get('elec.gen_rated_kw');
        const droop = p.get('elec.gen_droop_pct') / 100;
        const ocPickup = p.get('elec.oc_pickup_ka');

        // 1. 检查市电失压故障注入
        const gridALoss = ctx.faults.isActive('grid_loss', 'A');
        const gridBLoss = ctx.faults.isActive('grid_loss', 'B');
        el.grid.A.live = !gridALoss;
        el.grid.A.kv = el.grid.A.live ? uNomKv : 0;
        el.grid.B.live = !gridBLoss;
        el.grid.B.kv = el.grid.B.live ? uNomKv : 0;

        // 2. 更新中压拓扑连通性
        const br = el.breakers;
        const genOnA = Object.values(el.gens).filter(g => g.seg === 'A' && g.state === 'on' && g.closed);
        const genOnB = Object.values(el.gens).filter(g => g.seg === 'B' && g.state === 'on' && g.closed);
        const gt = !!br.Q5G;

        const genBusLiveA = genOnA.length > 0 || (gt && genOnB.length > 0);
        const genBusLiveB = genOnB.length > 0 || (gt && genOnA.length > 0);

        const q1 = br.Q1 && el.grid.A.live;
        const q2 = br.Q2 && el.grid.B.live;
        const tie = !!br.Q5;

        let aLive = false, bLive = false;
        for (let i = 0; i < 4; i++) {
          aLive = q1 || (br.Q3 && genBusLiveA) || (tie && bLive);
          bLive = q2 || (br.Q4 && genBusLiveB) || (tie && aLive);
        }

        // 3. 短路故障与 ANSI 50/51 过流保护动作
        const scFaultA = ctx.faults.isActive('short_circuit', 'A');
        const scFaultB = ctx.faults.isActive('short_circuit', 'B');
        const scKaA = calcShortCircuitKa(uNomKv, scMva, rLine, xLine);
        const scKaB = calcShortCircuitKa(uNomKv, scMva, rLine, xLine);
        el.bus.A.scKa = scFaultA ? scKaA : 0;
        el.bus.B.scKa = scFaultB ? scKaB : 0;

        if (scFaultA && aLive && scKaA >= ocPickup) {
          br.Q1 = false;
          br.Q3 = false;
          br.Q5 = false;
          el.bus.A.tripLockout = true;
          aLive = false;
          ctx.events.emit('protection:trip', {
            bus: 'A',
            reason: `I段母线三相短路 I_k''=${scKaA.toFixed(2)}kA ≥ ${ocPickup}kA，速断跳闸并闭锁 BZT`
          }, ctx.simTime);
        } else if (!scFaultA) {
          el.bus.A.tripLockout = false;
        }

        if (scFaultB && bLive && scKaB >= ocPickup) {
          br.Q2 = false;
          br.Q4 = false;
          br.Q5 = false;
          el.bus.B.tripLockout = true;
          bLive = false;
          ctx.events.emit('protection:trip', {
            bus: 'B',
            reason: `II段母线三相短路 I_k''=${scKaB.toFixed(2)}kA ≥ ${ocPickup}kA，速断跳闸并闭锁 BZT`
          }, ctx.simTime);
        } else if (!scFaultB) {
          el.bus.B.tripLockout = false;
        }

        // 检查非同期并列
        const illegalPar = tie
          ? ((br.Q1 && br.Q2) || (br.Q3 && br.Q4) || ((br.Q1 || br.Q2) && (br.Q3 || br.Q4)))
          : ((br.Q1 && br.Q3) || (br.Q2 && br.Q4));
        el.totals.illegalParallel = illegalPar;

        // 4. 计算 IT + 冷却末端传入的总负荷（若 it_hvac / cooling 已计算则使用，否则使用默认基础负载）
        const itLoadKw = (ctx.state.it_hvac && typeof ctx.state.it_hvac.totalItKw === 'number')
          ? ctx.state.it_hvac.totalItKw
          : 1116; // 默认约 62% * 1800kW
        const coolingKw = (ctx.state.cooling && typeof ctx.state.cooling.totalPowerKw === 'number')
          ? ctx.state.cooling.totalPowerKw
          : 380;

        // 5. UPS 整流、逆变、电池 SOC 能量平衡
        const upsRatedKva = p.get('elec.ups_rated_kva');
        const effRect = p.get('elec.ups_eff_rect');
        const effInv = p.get('elec.ups_eff_inv');
        const batKwh = p.get('elec.ups_bat_kwh');

        // 先确定各段低压母线是否带电
        el.lv.A.hvLive = aLive;
        el.lv.B.hvLive = bLive;
        const lvSecOkA = aLive && !el.lv.A.txTrip;
        const lvSecOkB = bLive && !el.lv.B.txTrip;
        el.lv.A.busLive = lvSecOkA || (el.lv.tie && lvSecOkB);
        el.lv.B.busLive = lvSecOkB || (el.lv.tie && lvSecOkA);

        const activeUps = el.ups.filter(u => !u.fault && u.online && u.qop && !ctx.faults.isActive('ups_fault', String(u.id)));
        const loadCount = Math.max(1, activeUps.length);
        let totalUpsLossKw = 0;
        let segAPowerKw = coolingKw * 0.5;
        let segBPowerKw = coolingKw * 0.5;

        el.ups.forEach(u => {
          const faulted = u.fault || ctx.faults.isActive('ups_fault', String(u.id));
          const segLive = u.seg === 'A' ? el.lv.A.busLive : el.lv.B.busLive;
          u.gridIn = segLive;

          if (faulted) {
            u.mode = 'fault';
            u.pOutKw = 0; u.sOutKva = 0; u.pInKw = 0; u.pLossKw = 0;
            u.overload = false;
            return;
          }
          if (u.qbp && !u.qop) {
            u.mode = 'maint';
            u.pOutKw = 0; u.sOutKva = 0; u.pInKw = 0; u.pLossKw = 0;
            return;
          }
          if (!u.qop || !u.online) {
            u.mode = 'off';
            u.pOutKw = 0; u.sOutKva = 0; u.pInKw = 0; u.pLossKw = 0;
            return;
          }

          u.pOutKw = itLoadKw / loadCount;
          u.sOutKva = u.pOutKw / 0.9;
          u.overload = u.sOutKva > upsRatedKva;

          const rectOn = u.rect && u.gridIn && u.q1;
          if (u.qbp && u.qop) {
            u.mode = 'par';
          } else if (u.inv && rectOn && !u.overload) {
            u.mode = 'inv';
          } else if (u.inv && !rectOn && u.qf && u.soc > 0) {
            u.mode = 'bat';
          } else if (u.byp && u.gridIn && u.q2) {
            u.mode = 'byp';
          } else {
            u.mode = 'off';
          }

          if (u.mode === 'inv') {
            const pDc = u.pOutKw / effInv;
            // 若电池未满，增加 5% 浮充/均充功率
            const pChg = u.soc < 99.9 ? Math.min(25, (100 - u.soc) * 1.5) : 0;
            u.soc = Math.min(100, u.soc + (pChg * 0.92 / batKwh) * (dt / 3600) * 100);
            u.pInKw = (pDc + pChg) / effRect;
            u.pLossKw = Math.max(0, u.pInKw - u.pOutKw - pChg);
            u.runtimeMin = (u.soc / 100 * batKwh * 0.93) / Math.max(1, u.pOutKw) * 60;
          } else if (u.mode === 'bat') {
            const pBat = u.pOutKw / effInv;
            u.soc = Math.max(0, u.soc - (pBat / (batKwh * 0.93)) * (dt / 3600) * 100);
            u.pInKw = 0;
            u.pLossKw = pBat - u.pOutKw;
            u.runtimeMin = (u.soc / 100 * batKwh * 0.93) / Math.max(1, u.pOutKw) * 60;
          } else if (u.mode === 'byp' || u.mode === 'par') {
            u.pInKw = u.pOutKw / 0.99;
            u.pLossKw = u.pInKw - u.pOutKw;
          } else {
            u.pInKw = 0;
            u.pLossKw = 0;
          }

          totalUpsLossKw += u.pLossKw;
          if (u.seg === 'A') segAPowerKw += u.pInKw;
          else segBPowerKw += u.pInKw;
        });

        // 6. 变压器损耗与低压压降
        const calcTx = (side, busLive, loadKw) => {
          if (!busLive) return { sKva: 0, lossKw: 0, vLv: 0, amp: 0 };
          const sKva = loadKw / pf;
          const beta = sKva / txKva;
          const lossKw = txP0 + beta * beta * txPk;
          const dvPct = beta * txUk * 100 * 0.65; // 近似综合功率因数下压降
          const vLv = lvNomV * (1 - dvPct / 100);
          const amp = (sKva * 1000) / (Math.sqrt(3) * Math.max(1, vLv));
          return { sKva, lossKw, vLv, amp };
        };

        const txA = calcTx('A', el.lv.A.busLive, aLive ? segAPowerKw : 0);
        const txB = calcTx('B', el.lv.B.busLive, bLive ? segBPowerKw : 0);
        el.lv.A.pKw = aLive ? segAPowerKw : 0;
        el.lv.A.v = txA.vLv;
        el.lv.A.amp = txA.amp;
        el.lv.B.pKw = bLive ? segBPowerKw : 0;
        el.lv.B.v = txB.vLv;
        el.lv.B.amp = txB.amp;

        // 7. 中压母线潮流与电压降
        const pTotalA = aLive ? (segAPowerKw + txA.lossKw) : 0;
        const pTotalB = bLive ? (segBPowerKw + txB.lossKw) : 0;
        const tanPhi = Math.tan(Math.acos(pf));

        const updateBusPower = (seg, live, pKw) => {
          const b = el.bus[seg];
          b.live = live;
          if (!live) {
            b.kv = 0; b.hz = 0; b.pKw = 0; b.qKvar = 0; b.sKva = 0; b.amp = 0; b.dvPct = 0;
            return;
          }
          const qKvar = pKw * tanPhi;
          const sKva = Math.hypot(pKw, qKvar);
          const dvKv = (pKw * rLine + qKvar * xLine) / (1000 * uNomKv);
          b.kv = Math.max(0, uNomKv - dvKv);
          b.dvPct = (dvKv / uNomKv) * 100;
          b.pKw = pKw;
          b.qKvar = qKvar;
          b.sKva = sKva;
          b.amp = sKva / (Math.sqrt(3) * Math.max(0.1, b.kv));
          b.hz = 50.0;
        };

        updateBusPower('A', aLive, pTotalA);
        updateBusPower('B', bLive, pTotalB);

        // 8. 柴发动态、同期检查与并机负载分配
        const totalGenLoadA = (!q1 && br.Q3 && aLive) ? pTotalA : 0;
        const totalGenLoadB = (!q2 && br.Q4 && bLive) ? pTotalB : 0;

        Object.keys(el.gens).forEach(gid => {
          const g = el.gens[gid];
          const tgtBus = el.genbus[g.seg];
          const syncRes = checkGeneratorSync(
            g,
            tgtBus.live ? tgtBus.kv : 0,
            tgtBus.live ? tgtBus.hz : 50.0,
            0,
            p
          );
          g.syncOk = syncRes.ok;
          g.syncDetail = syncRes.reason;
        });

        const assignGenIsland = (gensList, loadKw, busObj) => {
          const count = gensList.length;
          busObj.count = count;
          busObj.live = count > 0;
          if (count === 0) {
            busObj.kv = 0; busObj.hz = 0; busObj.totalCapKw = 0; busObj.loadKw = 0; busObj.loadPct = 0;
            return;
          }
          const cap = count * genRatedKw;
          const perKw = loadKw / count;
          const perKvar = perKw * tanPhi;
          const loadRatio = perKw / genRatedKw;
          const hz = 50.0 * (1 - droop * (loadRatio - 0.5));
          const kv = uNomKv * (1 - 0.015 * Math.max(0, loadRatio - 0.5));

          gensList.forEach(g => {
            g.pKw = perKw;
            g.qKvar = perKvar;
            g.hz = hz;
            g.kv = kv;
            g.rpm = hz * 30; // 4极电机 50Hz = 1500rpm
          });

          busObj.totalCapKw = cap;
          busObj.loadKw = loadKw;
          busObj.loadPct = (loadKw / cap) * 100;
          busObj.hz = hz;
          busObj.kv = kv;
        };

        if (gt) {
          const allOn = genOnA.concat(genOnB);
          assignGenIsland(allOn, totalGenLoadA + totalGenLoadB, el.genbus.A);
          el.genbus.B = Object.assign({}, el.genbus.A);
        } else {
          assignGenIsland(genOnA, totalGenLoadA, el.genbus.A);
          assignGenIsland(genOnB, totalGenLoadB, el.genbus.B);
        }

        el.totals.txLossKw = txA.lossKw + txB.lossKw;
        el.totals.upsLossKw = totalUpsLossKw;
        el.totals.elecLossKw = el.totals.txLossKw + el.totals.upsLossKw;
        el.totals.mvPowerKw = pTotalA + pTotalB;
      }
    };
  }

  return {
    ELECTRICAL_PARAMS,
    createDefaultElectricalState,
    checkGeneratorSync,
    calcShortCircuitKa,
    createElectricalModel
  };
});
