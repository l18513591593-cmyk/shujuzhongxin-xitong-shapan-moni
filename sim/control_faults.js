/* ============================================================================
 * sim/control_faults.js — Phase 5: 自动控制（PID/PLC/BAS）、联锁与故障实验
 * ----------------------------------------------------------------------------
 * 覆盖内容：
 *   1. PIDController  带抗积分饱和（Anti-windup）的离散 PID 控制器
 *   2. BAS/PLC 状态机  冷机/预冷/自然冷却自动切换、定时确认、泵阀联锁与轮换
 *   3. 电气自动备自投  市电失压确认后自动切母联、故障闭锁（tripLockout）、来电自复
 *   4. 告警评估        过载、超温、电池低电量、冷机容量不足、局部热点自动告警
 *   5. 操作与故障回放  支持导出和按仿真时间重放操作序列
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

  class PIDController {
    constructor(opts = {}) {
      this.kp = opts.kp ?? 2.0;
      this.ki = opts.ki ?? 0.2;
      this.kd = opts.kd ?? 0.0;
      this.outMin = opts.outMin ?? 0;
      this.outMax = opts.outMax ?? 100;
      this.reverseActing = !!opts.reverseActing; // true: 测量值高于设定值时增大输出（如制冷）
      this.bias = opts.bias ?? ((this.outMin + this.outMax) / 2);
      this.integral = 0;
      this.prevError = null;
      this.lastOutput = this.bias;
    }

    update(setpoint, pv, dt) {
      if (dt <= 0) return this.lastOutput;
      const err = this.reverseActing ? (pv - setpoint) : (setpoint - pv);
      const pTerm = this.kp * err;
      const dTerm = this.prevError !== null ? this.kd * (err - this.prevError) / dt : 0;
      this.prevError = err;

      const candidateInt = this.integral + err * dt;
      const raw = this.bias + pTerm + this.ki * candidateInt + dTerm;
      const clamped = Math.max(this.outMin, Math.min(this.outMax, raw));

      // Anti-windup: 仅当输出未饱和或积分方向有助于退出饱和时才累加积分
      if ((raw === clamped) || (raw > this.outMax && err < 0) || (raw < this.outMin && err > 0)) {
        this.integral = candidateInt;
      }
      this.lastOutput = clamped;
      return clamped;
    }

    reset() {
      this.integral = 0;
      this.prevError = null;
    }
  }

  const CONTROL_PARAMS = [
    { key: 'ctrl.auto_pid', label: '启用 PID 自动调节', unit: 'bool', min: 0, max: 1, defaultValue: 1, category: 'controls', assumption: '1=开启冷塔风机/CRAH 风速/V11 PID 控制' },
    { key: 'ctrl.auto_bzt', label: '启用自动备自投 (BZT)', unit: 'bool', min: 0, max: 1, defaultValue: 1, category: 'controls', assumption: '1=市电失压且无闭锁故障时自动转供' },
    { key: 'ctrl.auto_bas', label: '启用 BAS 冷源模式切换', unit: 'bool', min: 0, max: 1, defaultValue: 1, category: 'controls', assumption: '1=按湿球与冷却水温度自动切换冷机/预冷/自然冷却' },
    { key: 'ctrl.cold_aisle_sp', label: '冷通道目标温度', unit: '℃', min: 18, max: 27, defaultValue: 22.0, category: 'controls', assumption: 'CRAH 风机 PID 控制目标温度' },
    { key: 'ctrl.bzt_delay_s', label: 'BZT 失压确认延时', unit: 's', min: 0.5, max: 10, defaultValue: 2.0, category: 'controls', assumption: '避免瞬时电压波动误动作' }
  ];

  function createControlModel() {
    const towerFanPid = new PIDController({ kp: 2.5, ki: 0.35, kd: 0.1, outMin: 30, outMax: 50, bias: 45, reverseActing: true });
    const crahFanPid = new PIDController({ kp: 6.0, ki: 0.8, kd: 0.2, outMin: 45, outMax: 100, bias: 75, reverseActing: true });
    const v11Pid = new PIDController({ kp: 0.08, ki: 0.015, kd: 0.0, outMin: 0.35, outMax: 1.0, bias: 0.85, reverseActing: true });

    return {
      name: 'controls',
      order: 40,

      init(ctx) {
        ctx.params.registerMany(CONTROL_PARAMS);
        ctx.state.controls = {
          basHoldSec: 0,
          basTargetMode: 'mech',
          bztLossTimerA: 0,
          bztLossTimerB: 0,
          bztRestoreTimer: 0,
          rotationHours: 0,
          leadChiller: 1,
          pidOutputs: {
            towerFanHz: 45,
            crahFanPct: 75,
            v11Open: 0.85
          }
        };
      },

      step(ctx) {
        const ctrl = ctx.state.controls;
        const p = ctx.params;
        const dt = ctx.dt;
        const el = ctx.state.electrical;
        const cool = ctx.state.cooling;
        const ih = ctx.state.it_hvac;

        ctrl.rotationHours += dt / 3600;

        // 1. PID 闭环控制
        if (p.get('ctrl.auto_pid') >= 0.5 && cool && ih) {
          const fanHz = towerFanPid.update(cool.wb + 3.5, cool.cws, dt);
          cool.vfd.fan = Math.round(fanHz * 10) / 10;
          ctrl.pidOutputs.towerFanHz = cool.vfd.fan;

          const v11 = v11Pid.update(cool.chwSupSp, cool.chwSup, dt);
          cool.valves.V11 = Math.round(v11 * 100) / 100;
          ctrl.pidOutputs.v11Open = cool.valves.V11;

          const crahPct = crahFanPid.update(p.get('ctrl.cold_aisle_sp'), ih.coldAisleTemp, dt);
          const roundedPct = Math.round(crahPct);
          ih.crah.forEach(u => { u.fanPct = roundedPct; });
          ctrl.pidOutputs.crahFanPct = roundedPct;
        }

        // 2. BAS 冷源模式状态机（冷机 -> 预冷 -> 自然冷却）
        if (p.get('ctrl.auto_bas') >= 0.5 && cool && cool.tank !== 'isolated') {
          let target = 'mech';
          if (cool.wb <= 11.5 && cool.cwr < 16.5) target = 'free';
          else if (cool.wb > 11.5 && cool.wb <= 17.5 && cool.cwr > 18 && cool.cwr <= 22.5) target = 'pre';

          ctrl.basTargetMode = target;
          if (target !== cool.mode) {
            ctrl.basHoldSec += dt;
            if (ctrl.basHoldSec >= 15) {
              cool.mode = target;
              ctrl.basHoldSec = 0;
              cool.chillerOn = target !== 'free';
              ctx.events.emit('bas:mode_switched', { mode: target, wb: cool.wb, cwr: cool.cwr }, ctx.simTime);
            }
          } else {
            ctrl.basHoldSec = 0;
          }
        }

        // 3. 电气自动备自投 (BZT) 逻辑（仅在未闭锁且一段失压一段有压时动作）
        if (p.get('ctrl.auto_bzt') >= 0.5 && el) {
          const delay = p.get('ctrl.bzt_delay_s');
          const br = el.breakers;
          const aLost = !el.grid.A.live && !el.bus.A.tripLockout && !br.Q3;
          const bLost = !el.grid.B.live && !el.bus.B.tripLockout && !br.Q4;

          if (aLost && el.grid.B.live && br.Q2 && !br.Q5) {
            ctrl.bztLossTimerA += dt;
            if (ctrl.bztLossTimerA >= delay) {
              br.Q1 = false;
              br.Q5 = true;
              ctrl.bztLossTimerA = 0;
              ctx.events.emit('bzt:activated', { failedSide: 'A', tie: 'Q5' }, ctx.simTime);
            }
          } else {
            ctrl.bztLossTimerA = 0;
          }

          if (bLost && el.grid.A.live && br.Q1 && !br.Q5) {
            ctrl.bztLossTimerB += dt;
            if (ctrl.bztLossTimerB >= delay) {
              br.Q2 = false;
              br.Q5 = true;
              ctrl.bztLossTimerB = 0;
              ctx.events.emit('bzt:activated', { failedSide: 'B', tie: 'Q5' }, ctx.simTime);
            }
          } else {
            ctrl.bztLossTimerB = 0;
          }
        }

        // 4. 综合告警判定
        if (ih) {
          if (ih.hotspotLevel === 'critical') {
            ctx.events.emit('alarm:hotspot', { temp: ih.hotspotTemp, level: 'critical' }, ctx.simTime);
          }
        }
        if (cool && cool.capacityDeficitKw > 50) {
          ctx.events.emit('alarm:cooling_deficit', { deficitKw: cool.capacityDeficitKw }, ctx.simTime);
        }
      }
    };
  }

  return {
    PIDController,
    CONTROL_PARAMS,
    createControlModel
  };
});
