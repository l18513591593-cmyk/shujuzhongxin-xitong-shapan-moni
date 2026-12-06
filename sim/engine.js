/* ============================================================================
 * sim/engine.js — Phase 1: 专业级数据中心仿真基础引擎
 * ----------------------------------------------------------------------------
 * 模块职责：
 *   1. Units          单位换算与校验
 *   2. ParamRegistry  物理参数登记（含单位、上下限、假设说明、示例/可配置标记）
 *   3. SimClock       固定步长仿真时钟（暂停/继续/单步/倍速/确定性步进）
 *   4. EventBus       事件总线、延时事件队列与操作/事件历史
 *   5. TopologyGraph  设备拓扑图与连通性/带电/流向 BFS 求解器
 *   6. FaultManager   单故障/多故障/定时故障注入与传播追踪
 *   7. StateStore     统一状态存储、版本化快照与订阅通知
 *   8. SimEngine      主调度器（注册子系统物理模型，按固定步长顺序求解）
 *
 * 工程真实性声明：
 *   所有默认参数均标注为"示例可配置参数（未经现场实测校准）"，
 *   不得直接作为真实工程设计、保护定值或现场控制的唯一依据。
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

  /* -------------------- 1. 单位体系 -------------------- */
  const Units = {
    kW_to_MW: v => v / 1000,
    MW_to_kW: v => v * 1000,
    kV_to_V: v => v * 1000,
    V_to_kV: v => v / 1000,
    C_to_K: v => v + 273.15,
    K_to_C: v => v - 273.15,
    m3h_to_Ls: v => v / 3.6,
    Ls_to_m3h: v => v * 3.6,
    kPa_to_bar: v => v / 100,
    bar_to_kPa: v => v * 100,
    rpm_to_Hz: (rpm, poles = 4) => (rpm * poles) / 120,
    Hz_to_rpm: (hz, poles = 4) => (hz * 120) / poles,
    clamp: (v, min, max) => Math.min(max, Math.max(min, v))
  };

  /* -------------------- 2. 物理参数登记 -------------------- */
  class ParamRegistry {
    constructor() {
      this._defs = new Map();
    }

    register(def) {
      if (!def || !def.key) throw new Error('ParamRegistry: key is required');
      const entry = {
        key: def.key,
        label: def.label || def.key,
        unit: def.unit || '',
        min: typeof def.min === 'number' ? def.min : -Infinity,
        max: typeof def.max === 'number' ? def.max : Infinity,
        defaultValue: def.defaultValue,
        value: def.defaultValue,
        category: def.category || 'general',
        assumption: def.assumption || '',
        source: def.source || '示例可配置参数（未经现场数据校准）'
      };
      this._defs.set(entry.key, entry);
      return entry;
    }

    registerMany(list) {
      (list || []).forEach(d => this.register(d));
    }

    get(key) {
      const e = this._defs.get(key);
      if (!e) throw new Error('ParamRegistry: unknown param ' + key);
      return e.value;
    }

    getMeta(key) {
      return this._defs.get(key) || null;
    }

    set(key, val) {
      const e = this._defs.get(key);
      if (!e) throw new Error('ParamRegistry: unknown param ' + key);
      const num = Number(val);
      if (!Number.isFinite(num)) {
        throw new Error('ParamRegistry: invalid numeric value for ' + key);
      }
      const clamped = Units.clamp(num, e.min, e.max);
      e.value = clamped;
      return clamped;
    }

    reset(key) {
      if (key) {
        const e = this._defs.get(key);
        if (e) e.value = e.defaultValue;
        return;
      }
      this._defs.forEach(e => { e.value = e.defaultValue; });
    }

    list(category) {
      const out = [];
      this._defs.forEach(e => {
        if (!category || e.category === category) out.push(Object.assign({}, e));
      });
      return out;
    }

    exportValues() {
      const obj = {};
      this._defs.forEach((e, k) => { obj[k] = e.value; });
      return obj;
    }

    importValues(obj) {
      if (!obj || typeof obj !== 'object') return;
      Object.keys(obj).forEach(k => {
        if (this._defs.has(k)) this.set(k, obj[k]);
      });
    }
  }

  /* -------------------- 3. 固定步长仿真时钟 -------------------- */
  class SimClock {
    constructor(dt = 1.0) {
      this.dt = dt;          // 每次仿真步进的物理时间（秒）
      this.simTime = 0;      // 累计仿真时间（秒）
      this.tickCount = 0;
      this.running = false;
      this.speed = 1.0;      // 实时播放倍速（仅影响自动定时器频率）
      this._listeners = new Set();
    }

    onTick(fn) {
      this._listeners.add(fn);
      return () => this._listeners.delete(fn);
    }

    step(n = 1) {
      const steps = Math.max(1, Math.floor(n));
      for (let i = 0; i < steps; i++) {
        this.tickCount += 1;
        this.simTime = Math.round((this.simTime + this.dt) * 1000) / 1000;
        this._listeners.forEach(fn => fn(this.dt, this.simTime, this.tickCount));
      }
      return this.simTime;
    }

    pause() { this.running = false; }
    resume() { this.running = true; }
    setSpeed(s) {
      const num = Number(s);
      if (Number.isFinite(num) && num > 0) this.speed = Units.clamp(num, 0.1, 20);
    }

    reset() {
      this.simTime = 0;
      this.tickCount = 0;
    }
  }

  /* -------------------- 4. 事件总线与延时事件 -------------------- */
  class EventBus {
    constructor(maxHistory = 500) {
      this._handlers = new Map();
      this._queue = [];
      this._seq = 0;
      this._history = [];
      this._maxHistory = maxHistory;
    }

    on(type, fn) {
      if (!this._handlers.has(type)) this._handlers.set(type, new Set());
      this._handlers.get(type).add(fn);
      return () => this.off(type, fn);
    }

    off(type, fn) {
      const set = this._handlers.get(type);
      if (set) set.delete(fn);
    }

    emit(type, payload = {}, simTime = 0) {
      const evt = {
        seq: ++this._seq,
        type,
        payload,
        simTime,
        ts: Date.now()
      };
      this._history.push(evt);
      if (this._history.length > this._maxHistory) {
        this._history.shift();
      }
      const exact = this._handlers.get(type);
      if (exact) exact.forEach(fn => fn(evt));
      const wild = this._handlers.get('*');
      if (wild) wild.forEach(fn => fn(evt));
      return evt;
    }

    scheduleAt(triggerTime, type, payload = {}) {
      const item = {
        id: ++this._seq,
        triggerTime,
        type,
        payload
      };
      this._queue.push(item);
      this._queue.sort((a, b) => (a.triggerTime - b.triggerTime) || (a.id - b.id));
      return item.id;
    }

    scheduleIn(currentTime, delaySec, type, payload = {}) {
      return this.scheduleAt(currentTime + Math.max(0, delaySec), type, payload);
    }

    cancelScheduled(id) {
      this._queue = this._queue.filter(q => q.id !== id);
    }

    processDue(simTime) {
      const fired = [];
      while (this._queue.length > 0 && this._queue[0].triggerTime <= simTime + 1e-9) {
        const next = this._queue.shift();
        fired.push(this.emit(next.type, next.payload, simTime));
      }
      return fired;
    }

    getHistory(limit = 100) {
      return this._history.slice(-limit);
    }

    getPending() {
      return this._queue.slice();
    }

    clear() {
      this._queue = [];
      this._history = [];
    }
  }

  /* -------------------- 5. 设备拓扑图 -------------------- */
  class TopologyGraph {
    constructor() {
      this.nodes = new Map();
      this.edges = new Map();
    }

    addNode(id, meta = {}) {
      this.nodes.set(id, Object.assign({ id, kind: 'node', energized: false }, meta));
    }

    addEdge(id, from, to, closed = true, meta = {}) {
      this.edges.set(id, Object.assign({ id, from, to, closed: !!closed, bidirectional: true }, meta));
    }

    setEdgeClosed(id, closed) {
      const e = this.edges.get(id);
      if (e) e.closed = !!closed;
    }

    getEdge(id) {
      return this.edges.get(id) || null;
    }

    /**
     * 从指定带电源节点出发，通过所有闭合边执行 BFS，返回带电节点集合
     */
    findEnergized(sourceNodeIds) {
      const visited = new Set();
      const queue = [];
      (sourceNodeIds || []).forEach(id => {
        if (this.nodes.has(id) && !visited.has(id)) {
          visited.add(id);
          queue.push(id);
        }
      });

      while (queue.length > 0) {
        const cur = queue.shift();
        this.edges.forEach(e => {
          if (!e.closed) return;
          let next = null;
          if (e.from === cur) next = e.to;
          else if (e.bidirectional && e.to === cur) next = e.from;
          if (next && this.nodes.has(next) && !visited.has(next)) {
            visited.add(next);
            queue.push(next);
          }
        });
      }

      this.nodes.forEach((n, id) => { n.energized = visited.has(id); });
      return visited;
    }

    findPath(fromId, toId) {
      if (!this.nodes.has(fromId) || !this.nodes.has(toId)) return null;
      const visited = new Set([fromId]);
      const parent = new Map();
      const queue = [fromId];
      while (queue.length > 0) {
        const cur = queue.shift();
        if (cur === toId) {
          const path = [toId];
          let p = parent.get(toId);
          while (p) {
            path.unshift(p);
            p = parent.get(p);
          }
          return path;
        }
        this.edges.forEach(e => {
          if (!e.closed) return;
          let next = null;
          if (e.from === cur) next = e.to;
          else if (e.bidirectional && e.to === cur) next = e.from;
          if (next && !visited.has(next)) {
            visited.add(next);
            parent.set(next, cur);
            queue.push(next);
          }
        });
      }
      return null;
    }

    clear() {
      this.nodes.clear();
      this.edges.clear();
    }
  }

  /* -------------------- 6. 故障注入与追踪 -------------------- */
  class FaultManager {
    constructor(events) {
      this._events = events;
      this._active = new Map(); // key = `${type}:${target}`
      this._history = [];
    }

    _key(type, target) {
      return `${type}:${target || 'global'}`;
    }

    inject(type, target = 'global', params = {}, simTime = 0) {
      const k = this._key(type, target);
      const record = {
        key: k,
        type,
        target,
        params: Object.assign({}, params),
        injectedAt: simTime,
        active: true
      };
      this._active.set(k, record);
      this._history.push(Object.assign({ action: 'inject' }, record));
      if (this._events) {
        this._events.emit('fault:injected', record, simTime);
      }
      return record;
    }

    clear(type, target = 'global', simTime = 0) {
      const k = this._key(type, target);
      const existing = this._active.get(k);
      if (!existing) return false;
      this._active.delete(k);
      this._history.push({
        key: k,
        type,
        target,
        action: 'clear',
        clearedAt: simTime
      });
      if (this._events) {
        this._events.emit('fault:cleared', { key: k, type, target }, simTime);
      }
      return true;
    }

    clearAll(simTime = 0) {
      const keys = Array.from(this._active.values());
      keys.forEach(f => this.clear(f.type, f.target, simTime));
      return keys.length;
    }

    isActive(type, target = 'global') {
      return this._active.has(this._key(type, target));
    }

    getByType(type) {
      const out = [];
      this._active.forEach(v => {
        if (v.type === type) out.push(v);
      });
      return out;
    }

    getActive() {
      return Array.from(this._active.values());
    }

    getHistory(limit = 100) {
      return this._history.slice(-limit);
    }
  }

  /* -------------------- 7. 统一状态与快照 -------------------- */
  class StateStore {
    constructor() {
      this.version = 1;
      this.state = {
        simTime: 0,
        tickCount: 0,
        electrical: {},
        cooling: {},
        it_hvac: {},
        controls: {},
        alarms: []
      };
      this._subs = new Set();
    }

    subscribe(fn) {
      this._subs.add(fn);
      return () => this._subs.delete(fn);
    }

    notify() {
      this.version += 1;
      this._subs.forEach(fn => fn(this.state, this.version));
    }

    snapshot() {
      return JSON.parse(JSON.stringify({
        schemaVersion: 2,
        stateVersion: this.version,
        state: this.state
      }));
    }

    restore(snap) {
      if (!snap || !snap.state) return false;
      this.state = JSON.parse(JSON.stringify(snap.state));
      this.notify();
      return true;
    }
  }

  /* -------------------- 8. 仿真主引擎 -------------------- */
  class SimEngine {
    constructor(opts = {}) {
      this.params = new ParamRegistry();
      this.clock = new SimClock(opts.dt || 1.0);
      this.events = new EventBus(opts.maxEvents || 500);
      this.topology = new TopologyGraph();
      this.faults = new FaultManager(this.events);
      this.store = new StateStore();
      this._models = [];      // { name, order, init, step }
      this._actionLog = [];   // 操作记录（用于回放）
      this._timer = null;

      // 延时故障事件自动监听
      this.events.on('fault:scheduled_inject', evt => {
        const p = evt.payload || {};
        this.faults.inject(p.type, p.target, p.params, evt.simTime);
      });
      this.events.on('fault:scheduled_clear', evt => {
        const p = evt.payload || {};
        this.faults.clear(p.type, p.target, evt.simTime);
      });

      this.clock.onTick((dt, simTime, tickCount) => {
        this._onClockTick(dt, simTime, tickCount);
      });
    }

    registerModel(model) {
      if (!model || typeof model.step !== 'function') {
        throw new Error('SimEngine: model must have a step(ctx) function');
      }
      this._models.push({
        name: model.name || 'model_' + this._models.length,
        order: typeof model.order === 'number' ? model.order : 100,
        init: model.init || null,
        step: model.step
      });
      this._models.sort((a, b) => a.order - b.order);
      if (typeof model.init === 'function') {
        model.init(this._ctx(0));
      }
    }

    _ctx(dt) {
      return {
        dt,
        simTime: this.clock.simTime,
        tickCount: this.clock.tickCount,
        params: this.params,
        events: this.events,
        topology: this.topology,
        faults: this.faults,
        state: this.store.state
      };
    }

    _onClockTick(dt, simTime, tickCount) {
      this.store.state.simTime = simTime;
      this.store.state.tickCount = tickCount;
      this.events.processDue(simTime);
      const ctx = this._ctx(dt);
      for (let i = 0; i < this._models.length; i++) {
        this._models[i].step(ctx);
      }
      this.store.notify();
    }

    step(n = 1) {
      return this.clock.step(n);
    }

    startLoop(intervalMs = 1000) {
      if (this._timer) return;
      this.clock.resume();
      this._timer = setInterval(() => {
        if (!this.clock.running) return;
        const steps = Math.max(1, Math.round(this.clock.speed));
        this.clock.step(steps);
      }, intervalMs);
    }

    stopLoop() {
      this.clock.pause();
      if (this._timer) {
        clearInterval(this._timer);
        this._timer = null;
      }
    }

    recordAction(kind, target, value) {
      const entry = {
        simTime: this.clock.simTime,
        kind,
        target,
        value
      };
      this._actionLog.push(entry);
      this.events.emit('action:recorded', entry, this.clock.simTime);
      return entry;
    }

    getActionLog() {
      return this._actionLog.slice();
    }

    clearActionLog() {
      this._actionLog = [];
    }

    scheduleFault(delaySec, type, target = 'global', params = {}) {
      return this.events.scheduleIn(
        this.clock.simTime,
        delaySec,
        'fault:scheduled_inject',
        { type, target, params }
      );
    }

    addAlarm(level, code, message) {
      const list = this.store.state.alarms;
      const exists = list.find(a => a.code === code && a.active);
      if (exists) {
        exists.message = message;
        exists.updatedAt = this.clock.simTime;
        return exists;
      }
      const alarm = {
        code,
        level, // 'info' | 'warn' | 'err'
        message,
        active: true,
        raisedAt: this.clock.simTime,
        updatedAt: this.clock.simTime
      };
      list.push(alarm);
      if (list.length > 100) list.shift();
      this.events.emit('alarm:raised', alarm, this.clock.simTime);
      return alarm;
    }

    clearAlarm(code) {
      const list = this.store.state.alarms;
      const hit = list.find(a => a.code === code && a.active);
      if (hit) {
        hit.active = false;
        hit.clearedAt = this.clock.simTime;
        this.events.emit('alarm:cleared', hit, this.clock.simTime);
      }
    }
  }

  return {
    Units,
    ParamRegistry,
    SimClock,
    EventBus,
    TopologyGraph,
    FaultManager,
    StateStore,
    SimEngine
  };
});
