'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  CP_WATER,
  KW_PER_M3H_K,
  COOLING_PARAMS,
  createDefaultCoolingState,
  chillerCopFactor,
  createCoolingModel
} = require('../sim/cooling.js');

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

describe('sim/cooling.js', () => {
  it('exports physical constants with expected values', () => {
    assert.equal(CP_WATER, 4.186);
    assert.ok(Math.abs(KW_PER_M3H_K - 4.186 / 3.6) < 1e-9);
  });

  it('chillerCopFactor returns positive factor within [0.45, 1.35] for valid PLR', () => {
    const fLow = chillerCopFactor(0.2, 30);
    const fMid = chillerCopFactor(0.6, 30);
    const fFull = chillerCopFactor(1.0, 30);
    assert.ok(fLow >= 0.45 && fLow <= 1.35);
    assert.ok(fMid >= 0.45 && fMid <= 1.35);
    assert.ok(fFull >= 0.45 && fFull <= 1.35);
    assert.ok(fMid > fLow, 'mid PLR should have higher COP factor than low load at same CWS temp');
  });

  it('createDefaultCoolingState returns expected initial structure', () => {
    const state = createDefaultCoolingState();
    assert.ok(state && typeof state === 'object');
    assert.equal(typeof state.wb, 'number');
  });

  it('createCoolingModel init and step run without throwing', () => {
    const model = createCoolingModel();
    const ctx = {
      state: {},
      params: makeParamsMap(COOLING_PARAMS),
      faults: { isActive: () => false },
      dt: 1.0
    };
    model.init(ctx);
    assert.ok(ctx.state.cooling);
    model.step(ctx);
    assert.equal(typeof ctx.state.cooling.wb, 'number');
  });
});
