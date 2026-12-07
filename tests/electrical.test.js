'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  ELECTRICAL_PARAMS,
  createDefaultElectricalState,
  checkGeneratorSync,
  calcShortCircuitKa,
  createElectricalModel
} = require('../sim/electrical.js');

function makeParamsMap(paramDefs) {
  const map = new Map(paramDefs.map(p => [p.key, p.defaultValue]));
  return {
    registerMany(defs) {
      for (const d of defs) {
        if (!map.has(d.key)) map.set(d.key, d.defaultValue);
      }
    },
    get(key) {
      return map.get(key);
    }
  };
}

describe('sim/electrical.js', () => {
  it('createDefaultElectricalState returns expected initial structure', () => {
    const state = createDefaultElectricalState();
    assert.ok(state && typeof state === 'object');
    assert.ok(state.bus, 'state.bus should be defined');
  });

  it('checkGeneratorSync allows sync within thresholds and rejects out-of-range', () => {
    const params = makeParamsMap(ELECTRICAL_PARAMS);
    const gen = { kv: 10.5, hz: 50.0, phaseDeg: 2.0 };

    const ok = checkGeneratorSync(gen, 10.4, 50.1, 0, params);
    assert.equal(ok.ok, true);

    const badVolt = checkGeneratorSync({ kv: 9.0, hz: 50.0, phaseDeg: 0 }, 10.5, 50.0, 0, params);
    assert.equal(badVolt.ok, false);

    const badFreq = checkGeneratorSync({ kv: 10.5, hz: 50.5, phaseDeg: 0 }, 10.5, 50.0, 0, params);
    assert.equal(badFreq.ok, false);

    const badPhase = checkGeneratorSync({ kv: 10.5, hz: 50.0, phaseDeg: 15.0 }, 10.5, 50.0, 0, params);
    assert.equal(badPhase.ok, false);
  });

  it('calcShortCircuitKa returns positive finite current for valid inputs', () => {
    const ik = calcShortCircuitKa(10.5, 500, 0.2, 0.4);
    assert.ok(Number.isFinite(ik) && ik > 0, `expected positive kA, got ${ik}`);
  });

  it('createElectricalModel init and step run without throwing', () => {
    const model = createElectricalModel();
    const ctx = {
      state: {},
      params: makeParamsMap(ELECTRICAL_PARAMS),
      faults: { isActive: () => false },
      dt: 1.0
    };
    model.init(ctx);
    assert.ok(ctx.state.electrical);
    model.step(ctx);
    assert.ok(ctx.state.electrical.bus);
  });
});
