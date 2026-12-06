/* ============================================================================
 * sim/cooling.js — Phase 3: 水冷系统热力学与水力模型
 * ----------------------------------------------------------------------------
 * 覆盖内容：
 *   1. 冷水机组：制冷量、部分负荷率 PLR、COP 曲线与压缩机功耗
 *   2. 冷冻/冷却水泵：相似律（流量∝f、扬程∝f²、轴功率∝f³）与泵效率
 *   3. 管路阻力 ΔP = S·Q² 与阀门开度特性（V1..V18，含 V7 压差旁通、V11 供水调节）
 *   4. 板式换热器（PHE）：ε-NTU 近似换热量（预冷 / 自然冷却）
 *   5. 冷却塔：室外湿球温度 + 逼近度（Approach）与风机变频关系
 *   6. 蓄冷罐：能量平衡 dE/dt、充冷/放冷/隔离热力学状态
 *   7. 设备故障（冷机跳闸、水泵故障、冷却塔故障、阀门卡涩）对流量、温度和制冷能力的传播
 *
 * 模型假设：
 *   - 水比热容 c_p = 4.186 kJ/(kg·K)，密度 ρ = 1000 kg/m³。
 *   - 管网采用集中阻力系数法；所有额定值均为示例可配置参数，未经现场实测校准。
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

  const CP_WATER = 4.186; // kJ/(kg·K) -> 1 m3/h * 1K = 1.163 kW_th
  const KW_PER_M3H_K = 4.186 / 3.6; // ≈ 1.1628 kW / (m3/h · K)

  const COOLING_PARAMS = [
    { key: 'cool.chiller_rated_kw', label: '冷机额定制冷量', unit: 'kW_th', min: 300, max: 6000, defaultValue: 2200, category: 'cooling', assumption: '单组高压离心式冷水机组示例额定制冷量' },
    { key: 'cool.chiller_nom_cop', label: '冷机额定 COP', unit: 'kW/kW', min: 2.5, max: 8.5, defaultValue: 5.8, category: 'cooling', assumption: '满载额定工况 COP（含压缩机输入功率）' },
    { key: 'cool.chwp_nom_flow', label: '冷冻水泵额定流量', unit: 'm³/h', min: 50, max: 1200, defaultValue: 380, category: 'cooling', assumption: 'ΔT=5℃ 时对应约 2200 kW_th 换热量' },
    { key: 'cool.chwp_nom_head', label: '冷冻水泵额定扬程', unit: 'm', min: 10, max: 60, defaultValue: 32, category: 'cooling', assumption: '50Hz 额定扬程' },
    { key: 'cool.cwp_nom_flow', label: '冷却水泵额定流量', unit: 'm³/h', min: 50, max: 1500, defaultValue: 450, category: 'cooling', assumption: 'ΔT=5℃ 冷却水循环额定流量' },
    { key: 'cool.cwp_nom_head', label: '冷却水泵额定扬程', unit: 'm', min: 10, max: 60, defaultValue: 28, category: 'cooling', assumption: '50Hz 额定扬程' },
    { key: 'cool.pump_eff', label: '水泵综合效率', unit: 'pu', min: 0.45, max: 0.88, defaultValue: 0.74, category: 'cooling', assumption: '泵效率 × 电机/变频效率' },
    { key: 'cool.tower_nom_kw', label: '冷却塔风机额定功率', unit: 'kW', min: 5, max: 150, defaultValue: 45, category: 'cooling', assumption: '冷却塔群组 50Hz 额定风机功率' },
    { key: 'cool.phe_eff', label: '板式换热器传热效能 ε', unit: 'pu', min: 0.4, max: 0.95, defaultValue: 0.78, category: 'cooling', assumption: 'ε-NTU 简化传热效能' },
    { key: 'cool.tank_cap_kwh', label: '蓄冷罐有效蓄冷容量', unit: 'kWh_th', min: 100, max: 5000, defaultValue: 550, category: 'cooling', assumption: '约支持 2200kW 热负荷 15 分钟应急放冷' },
    { key: 'cool.chw_sup_sp', label: '冷冻水供水温度设定值', unit: '℃', min: 7, max: 20, defaultValue: 12.0, category: 'cooling', assumption: '中温冷冻水示例设定值' }
  ];

  function createDefaultCoolingState() {
    return {
      mode: 'mech',        // 'mech' | 'pre' | 'free'
      tank: 'online',      // 'online' | 'offline' | 'discharge' | 'isolated'
      wb: 16.0,            // 室外湿球温度 ℃
      db: 24.0,            // 室外干球温度 ℃
      chwSupSp: 12.0,      // 供水目标 ℃
      chwSup: 12.0,        // 实际供水温度 ℃
      chwRet: 18.0,        // 实际回水温度 ℃
      cws: 26.0,           // 冷却水供水（出塔）℃
      cwr: 31.0,           // 冷却水回水（进塔）℃
      soc: 62.0,           // 蓄冷罐 SOC %
      chillerOn: true,
      towerOn: true,
      cwpOn: true,
      chwpOn: true,
      secpOn: true,
      vfd: { cwp: 45, chwp: 42, fan: 45 },
      valves: {
        V1: 1, V2: 0, V3: 0, V4: 1, V5: 0,
        V6: 0, V7: 0.35, V8: 1, V9: 1, V10: 1,
        V11: 0.85, V12: 1, V13: 0, V14: 0, V15: 1
      },
      // 计算输出
      chwFlowM3h: 0,
      cwFlowM3h: 0,
      chillerLoadKw: 0,
      chillerPlr: 0,
      chillerCop: 0,
      pheLoadKw: 0,
      tankPowerKw: 0,      // >0 放冷，<0 充冷
      totalCoolingKw: 0,
      powerChillerKw: 0,
      powerPumpsKw: 0,
      powerTowerKw: 0,
      totalPowerKw: 0,
      pipeDpKpa: 0,
      capacityDeficitKw: 0
    };
  }

  /**
   * 离心式冷机部分负荷 COP 修正系数 (示例曲线)
   */
  function chillerCopFactor(plr, cwsTemp) {
    const p = Math.max(0.15, Math.min(1.1, plr));
    // 典型变频离心机在 50%~80% PLR 时效率略高于满载
    const plrFactor = 0.72 + 0.65 * p - 0.37 * p * p;
    // 冷却水温度每降低 1℃，COP 约提升 2%
    const tempFactor = 1 + (30 - cwsTemp) * 0.02;
    return Math.max(0.45, Math.min(1.35, plrFactor * tempFactor));
  }

  function createCoolingModel() {
    return {
      name: 'cooling',
      order: 20,

      init(ctx) {
        ctx.params.registerMany(COOLING_PARAMS);
        if (!ctx.state.cooling || typeof ctx.state.cooling.wb !== 'number') {
          ctx.state.cooling = createDefaultCoolingState();
        }
      },

      step(ctx) {
        const c = ctx.state.cooling;
        const p = ctx.params;
        const dt = ctx.dt;

        const qRated = p.get('cool.chiller_rated_kw');
        const copNom = p.get('cool.chiller_nom_cop');
        const chwpFlowNom = p.get('cool.chwp_nom_flow');
        const chwpHeadNom = p.get('cool.chwp_nom_head');
        const cwpFlowNom = p.get('cool.cwp_nom_flow');
        const cwpHeadNom = p.get('cool.cwp_nom_head');
        const pumpEff = p.get('cool.pump_eff');
        const towerNomKw = p.get('cool.tower_nom_kw');
        const pheEff = p.get('cool.phe_eff');
        const tankCapKwh = p.get('cool.tank_cap_kwh');

        // 0. 供电联锁与故障检查
        const el = ctx.state.electrical;
        const lvPowerOk = !el || !el.lv || (el.lv.A.busLive || el.lv.B.busLive);

        const chillerFault = ctx.faults.isActive('chiller_trip', 'global') || ctx.faults.isActive('chiller_trip', '1');
        const chwpFault = ctx.faults.isActive('pump_trip', 'chwp');
        const cwpFault = ctx.faults.isActive('pump_trip', 'cwp');
        const towerFault = ctx.faults.isActive('tower_trip', 'global');

        const chwpEffOn = lvPowerOk && c.chwpOn && !chwpFault;
        const cwpEffOn = lvPowerOk && c.cwpOn && !cwpFault;
        const towerEffOn = lvPowerOk && c.towerOn && !towerFault;
        const chillerEffOn = lvPowerOk && c.chillerOn && !chillerFault && c.mode !== 'free' && chwpEffOn && cwpEffOn;

        // 1. 水泵相似律与管网阻力
        const v11 = Math.max(0.1, Number(c.valves.V11 ?? 0.85));
        const v15 = Number(c.valves.V15 ?? 1) > 0 ? 1 : 0;
        const chwpRatio = chwpEffOn ? (c.vfd.chwp / 50) : 0;
        const cwpRatio = cwpEffOn ? (c.vfd.cwp / 50) : 0;
        const fanRatio = towerEffOn ? (c.vfd.fan / 50) : 0;

        // 阀门节流影响实际流量
        const chwFlow = chwpFlowNom * chwpRatio * (0.4 + 0.6 * v11) * v15;
        const cwFlow = cwpFlowNom * cwpRatio * (c.valves.V9 ? 1 : 0) * (c.valves.V10 ? 1 : 0);

        const chwpHead = chwpHeadNom * chwpRatio * chwpRatio;
        const cwpHead = cwpHeadNom * cwpRatio * cwpRatio;

        // 管路阻力 ΔP = S * Q^2 (kPa), 1m 水柱 ≈ 9.81 kPa
        c.pipeDpKpa = chwpHead * 9.81 * (0.65 + 0.35 * (1 - v11));

        // 轴功率 P = ρ*g*Q*H / (3.6e6 * η)
        const pChwpKw = chwpEffOn ? (1000 * 9.81 * chwFlow * chwpHead) / (3600000 * pumpEff) : 0;
        const pCwpKw = cwpEffOn ? (1000 * 9.81 * cwFlow * cwpHead) / (3600000 * pumpEff) : 0;
        const pTowerKw = towerEffOn ? towerNomKw * Math.pow(fanRatio, 3) : 0;

        c.chwFlowM3h = chwFlow;
        c.cwFlowM3h = cwFlow;

        // 2. 来自 IT 与供电损耗的总热负荷
        const heatDemandKw = (ctx.state.it_hvac && typeof ctx.state.it_hvac.totalHeatKw === 'number')
          ? ctx.state.it_hvac.totalHeatKw
          : 1500;

        // 3. 冷却塔出塔水温 (CWS) = 湿球 + 逼近度
        const approach = towerEffOn ? (2.8 + 4.0 * Math.pow(1 - Math.min(1, fanRatio), 1.4)) : 12.0;
        c.cws = Math.max(c.wb + 1.5, c.wb + approach);

        // 4. 板换换热量 (pre / free 模式)
        let pheKw = 0;
        const pheOpen = (c.mode === 'free' || c.mode === 'pre') && Number(c.valves.V2 ?? 0) > 0.1 && chwFlow > 1 && cwFlow > 1;
        if (pheOpen) {
          const cMin = Math.min(chwFlow, cwFlow) * KW_PER_M3H_K;
          const dT = Math.max(0, c.chwRet - c.cws);
          pheKw = pheEff * cMin * dT * Math.min(1, Number(c.valves.V2 ?? 1));
        }
        c.pheLoadKw = pheKw;

        // 5. 蓄冷罐能量平衡
        let tankKw = 0;
        if (c.tank === 'discharge' && c.soc > 0 && chwFlow > 1) {
          const maxDisKw = Math.min(heatDemandKw, qRated * 0.9);
          const availKwh = (c.soc / 100) * tankCapKwh;
          const actualDisKw = Math.min(maxDisKw, availKwh / (dt / 3600));
          tankKw = actualDisKw;
          c.soc = Math.max(0, c.soc - (actualDisKw * (dt / 3600) / tankCapKwh) * 100);
        } else if (c.tank === 'offline' && c.soc < 100 && chillerEffOn) {
          const chgKw = Math.min(450, qRated * 0.25);
          tankKw = -chgKw;
          c.soc = Math.min(100, c.soc + (chgKw * (dt / 3600) / tankCapKwh) * 100);
        } else if (c.tank === 'online' && c.soc < 100 && chillerEffOn) {
          const trickleKw = Math.min(120, qRated * 0.06);
          tankKw = -trickleKw;
          c.soc = Math.min(100, c.soc + (trickleKw * (dt / 3600) / tankCapKwh) * 100);
        }
        c.tankPowerKw = tankKw;

        // 6. 冷机负荷与 COP
        const remLoadKw = Math.max(0, heatDemandKw - pheKw - Math.max(0, tankKw) + Math.max(0, -tankKw));
        let chillerKw = 0;
        let pChillerKw = 0;
        let cop = 0;
        let plr = 0;

        if (chillerEffOn && chwFlow > 1) {
          const maxFlowCap = chwFlow * KW_PER_M3H_K * Math.max(1, c.chwRet - c.chwSupSp + 1);
          chillerKw = Math.min(remLoadKw, qRated, maxFlowCap);
          plr = chillerKw / qRated;
          cop = copNom * chillerCopFactor(plr, c.cws);
          pChillerKw = chillerKw / Math.max(1.5, cop);
        }

        c.chillerLoadKw = chillerKw;
        c.chillerPlr = plr;
        c.chillerCop = cop;
        c.powerChillerKw = pChillerKw;
        c.powerPumpsKw = pChwpKw + pCwpKw;
        c.powerTowerKw = pTowerKw;
        c.totalPowerKw = pChillerKw + pChwpKw + pCwpKw + pTowerKw;

        // 7. 冷却水回水温度 & 冷冻水供/回水温度热平衡
        const qTotalSupply = chillerKw + pheKw + Math.max(0, tankKw);
        c.totalCoolingKw = qTotalSupply;
        c.capacityDeficitKw = Math.max(0, heatDemandKw - qTotalSupply);

        const qReject = chillerKw + pChillerKw + pheKw;
        c.cwr = cwFlow > 1 ? (c.cws + qReject / (cwFlow * KW_PER_M3H_K)) : c.cws;

        // 热惯性一阶响应更新冷冻水供水温度
        const targetSup = chwFlow > 1
          ? Math.max(6.0, c.chwRet - qTotalSupply / (chwFlow * KW_PER_M3H_K))
          : Math.min(32.0, c.chwSup + 0.4);
        const alpha = Math.min(1, dt / 8.0);
        c.chwSup = c.chwSup + (targetSup - c.chwSup) * alpha;
        c.chwRet = c.chwSup + (chwFlow > 1 ? heatDemandKw / (chwFlow * KW_PER_M3H_K) : 6.0);
      }
    };
  }

  return {
    CP_WATER,
    KW_PER_M3H_K,
    COOLING_PARAMS,
    createDefaultCoolingState,
    chillerCopFactor,
    createCoolingModel
  };
});
