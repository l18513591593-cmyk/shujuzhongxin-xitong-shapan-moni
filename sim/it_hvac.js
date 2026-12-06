/* ============================================================================
 * sim/it_hvac.js — Phase 4: IT 负载与暖通末端联动模型
 * ----------------------------------------------------------------------------
 * 覆盖内容：
 *   1. IT 负载：机柜数量 × 单柜额定功率 × 利用率 → IT 总有功（与 UPS/低压联动）
 *   2. 热电转换：100% IT 电功率 + 配电/UPS 损耗转化为机房显热负荷
 *   3. CRAH 末端：风量、送/回风温湿度、与冷冻水供水温度及阀门联动
 *   4. 间接蒸发冷却 AHU：干/湿/DX 模式切换、喷淋与压缩机功耗
 *   5. 氟泵多联机（VRF）：室外温度与压缩机/氟泵/混合模式、EER 与功耗
 *   6. 局部热点（冷/热通道温度动态平衡）与实时 PUE 计算
 *
 * 模型假设：
 *   - 空气定压比热 ρ·c_p ≈ 1.206 kJ/(m³·K)，即 1 m³/h × 1K ≈ 0.000335 kW_th。
 *   - 所有参数均为示例可配置参数，未经具体机房实测校准。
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

  const KW_PER_M3H_AIR_K = 1.206 / 3600; // ≈ 0.000335 kW / (m3/h · K)

  const IT_HVAC_PARAMS = [
    { key: 'it.rack_count', label: 'IT 机柜数量', unit: '台', min: 10, max: 1000, defaultValue: 180, category: 'it_hvac', assumption: '示例 180 个机柜（对应 1800kW 满载规模）' },
    { key: 'it.kw_per_rack', label: '单柜额定功率', unit: 'kW/柜', min: 2, max: 40, defaultValue: 10.0, category: 'it_hvac', assumption: '单柜设计功率 10kW' },
    { key: 'it.utilization_pct', label: 'IT 负载利用率', unit: '%', min: 5, max: 100, defaultValue: 62.0, category: 'it_hvac', assumption: '与 UPS 初始 62% 负载率一致' },
    { key: 'hvac.crah_nom_airflow', label: '单台 CRAH 额定风量', unit: 'm³/h', min: 10000, max: 120000, defaultValue: 55000, category: 'it_hvac', assumption: '3 台 CRAH 总风量 165,000 m³/h' },
    { key: 'hvac.crah_fan_kw', label: '单台 CRAH 额定风机功率', unit: 'kW', min: 2, max: 40, defaultValue: 12.0, category: 'it_hvac', assumption: 'EC 变频风机 100% 转速功率' },
    { key: 'hvac.room_thermal_cap', label: '机房热容时间常数', unit: 'kWh/K', min: 10, max: 500, defaultValue: 45.0, category: 'it_hvac', assumption: '用于估算失冷后通道温升速率' },
    { key: 'hvac.ahu_nom_kw', label: 'AHU 额定风机与水泵功率', unit: 'kW', min: 5, max: 100, defaultValue: 28.0, category: 'it_hvac', assumption: '间接蒸发冷却 AHU 示例功耗' },
    { key: 'hvac.vrf_rated_kw', label: 'VRF 多联机额定冷量', unit: 'kW_th', min: 20, max: 500, defaultValue: 120.0, category: 'it_hvac', assumption: '配套辅助区氟泵多联机示例冷量' }
  ];

  function createDefaultItHvacState() {
    return {
      rackCount: 180,
      kwPerRack: 10.0,
      utilizationPct: 62.0,
      totalItKw: 1116.0,
      totalHeatKw: 1250.0,
      coldAisleTemp: 22.0,
      hotAisleTemp: 33.5,
      rhPct: 45.0,
      hotspotTemp: 24.5,
      hotspotLevel: 'normal', // 'normal' | 'warn' | 'critical'
      crah: [
        { id: 'CRAH-1', on: true, fanPct: 75, valveOpen: 1, airflowM3h: 41250, supplyAir: 20.5, returnAir: 32.0, coolingKw: 0, powerKw: 0 },
        { id: 'CRAH-2', on: true, fanPct: 75, valveOpen: 1, airflowM3h: 41250, supplyAir: 20.5, returnAir: 32.0, coolingKw: 0, powerKw: 0 },
        { id: 'CRAH-3', on: true, fanPct: 75, valveOpen: 1, airflowM3h: 41250, supplyAir: 20.5, returnAir: 32.0, coolingKw: 0, powerKw: 0 }
      ],
      ahu: {
        run: true,
        wetBulb: 19.0,
        returnAir: 28.0,
        rh: 45.0,
        mode: 'wet',
        spray: true,
        dx: false,
        supplyAir: 21.3,
        powerKw: 18.0
      },
      vrf: {
        outdoor: 18.0,
        mode: 'mix',
        eer: 9.4,
        powerKw: 12.8
      },
      pue: 1.32
    };
  }

  function createItHvacModel() {
    return {
      name: 'it_hvac',
      order: 30,

      init(ctx) {
        ctx.params.registerMany(IT_HVAC_PARAMS);
        if (!ctx.state.it_hvac || typeof ctx.state.it_hvac.totalItKw !== 'number') {
          ctx.state.it_hvac = createDefaultItHvacState();
        }
      },

      step(ctx) {
        const s = ctx.state.it_hvac;
        const p = ctx.params;
        const dt = ctx.dt;

        s.rackCount = p.get('it.rack_count');
        s.kwPerRack = p.get('it.kw_per_rack');
        s.utilizationPct = p.get('it.utilization_pct');

        const el = ctx.state.electrical;
        const upsPowered = !el || !el.ups || el.ups.some(u => u.mode === 'inv' || u.mode === 'bat' || u.mode === 'byp' || u.mode === 'par');

        // 1. IT 负载与显热转化
        const rawItKw = s.rackCount * s.kwPerRack * (s.utilizationPct / 100);
        s.totalItKw = upsPowered ? rawItKw : 0;
        const elecLossKw = (el && el.totals) ? el.totals.elecLossKw : 95;
        s.totalHeatKw = s.totalItKw + elecLossKw;

        // 2. CRAH 末端与冷冻水联动
        const c = ctx.state.cooling;
        const chwSup = c ? c.chwSup : 12.0;
        const chwFlowOk = !c || c.chwFlowM3h > 10;
        const nomAir = p.get('hvac.crah_nom_airflow');
        const nomFanKw = p.get('hvac.crah_fan_kw');
        const roomCap = p.get('hvac.room_thermal_cap');

        let totalCrahCoolKw = 0;
        let totalCrahPowerKw = 0;

        s.crah.forEach((unit, idx) => {
          const faulted = ctx.faults.isActive('crah_fail', unit.id) || ctx.faults.isActive('crah_fail', String(idx));
          const active = unit.on && !faulted && upsPowered;
          if (!active) {
            unit.airflowM3h = 0;
            unit.coolingKw = 0;
            unit.powerKw = 0;
            return;
          }
          const r = Math.max(0.2, Math.min(1.0, unit.fanPct / 100));
          unit.airflowM3h = nomAir * r;
          unit.powerKw = nomFanKw * Math.pow(r, 3);
          unit.returnAir = s.hotAisleTemp;
          // 若冷冻水有流量，盘管将空气冷却至接近供水温度 + 6~8K 传热温差
          const approachAir = chwFlowOk ? (6.5 + 3.0 * (1 - unit.valveOpen)) : 99;
          unit.supplyAir = chwFlowOk
            ? Math.min(unit.returnAir, Math.max(chwSup + approachAir, unit.returnAir - 13.5))
            : unit.returnAir;
          unit.coolingKw = chwFlowOk
            ? Math.max(0, unit.airflowM3h * KW_PER_M3H_AIR_K * (unit.returnAir - unit.supplyAir))
            : 0;

          totalCrahCoolKw += unit.coolingKw;
          totalCrahPowerKw += unit.powerKw;
        });

        // 3. 机房冷/热通道温度动态与局部热点
        const netHeatKw = s.totalHeatKw - totalCrahCoolKw;
        const dTemp = (netHeatKw * (dt / 3600)) / roomCap;
        s.coldAisleTemp = Math.max(15.0, Math.min(48.0, s.coldAisleTemp + dTemp));
        const activeAirflow = s.crah.reduce((acc, u) => acc + u.airflowM3h, 0);
        const deltaAir = activeAirflow > 1000
          ? Math.min(18.0, s.totalItKw / (activeAirflow * KW_PER_M3H_AIR_K))
          : 15.0;
        s.hotAisleTemp = s.coldAisleTemp + deltaAir;

        // 局部热点（若某台 CRAH 故障或负载率 > 80%，热点额外抬升）
        const failedCrah = s.crah.filter(u => u.airflowM3h === 0).length;
        s.hotspotTemp = s.coldAisleTemp + 2.2 + failedCrah * 2.8 + Math.max(0, (s.utilizationPct - 75) * 0.08);
        s.hotspotLevel = s.hotspotTemp >= 32 ? 'critical' : (s.hotspotTemp >= 27 ? 'warn' : 'normal');

        // 4. 间接蒸发冷却 AHU
        const ahu = s.ahu;
        if (ahu.run) {
          const autoM = ahu.wetBulb >= 24 ? 'dx' : (ahu.wetBulb >= 18 ? 'wet' : 'dry');
          ahu.mode = ahu.dx ? 'dx' : (ahu.spray ? 'wet' : autoM);
          const eff = ahu.mode === 'dry' ? 0.62 : 0.86;
          ahu.supplyAir = ahu.returnAir - (ahu.returnAir - ahu.wetBulb) * eff;
          const ahuNom = p.get('hvac.ahu_nom_kw');
          ahu.powerKw = ahu.mode === 'dx' ? ahuNom * 1.45 : (ahu.mode === 'wet' ? ahuNom * 0.72 : ahuNom * 0.55);
        } else {
          ahu.powerKw = 0;
        }

        // 5. 氟泵多联机 VRF
        const vrf = s.vrf;
        const tOut = vrf.outdoor;
        vrf.mode = tOut < 5 ? 'pump' : (tOut <= 25 ? 'mix' : 'comp');
        vrf.eer = vrf.mode === 'pump' ? 17.2 : (vrf.mode === 'mix' ? 9.4 : 3.1);
        vrf.powerKw = p.get('hvac.vrf_rated_kw') / vrf.eer;

        // 6. 实时 PUE 计算
        const coolPlantKw = c ? c.totalPowerKw : 320;
        const totalFacilityKw = s.totalItKw + coolPlantKw + totalCrahPowerKw + elecLossKw + ahu.powerKw + vrf.powerKw;
        s.pue = s.totalItKw > 1 ? (totalFacilityKw / s.totalItKw) : 1.0;
      }
    };
  }

  return {
    KW_PER_M3H_AIR_K,
    IT_HVAC_PARAMS,
    createDefaultItHvacState,
    createItHvacModel
  };
});
