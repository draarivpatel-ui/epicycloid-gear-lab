'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { config, gearProfile } = require('../src');

function smallConfig(overrides) {
  return config.normalizeConfig(Object.assign({
    R: 32,
    r: 20,
    module: 1.2,
    penOffset: 6.5,
    angularResolution: 360
  }, overrides || {}));
}

test('default printable configuration passes deterministic FDM clearance checks', () => {
  const cfg = config.normalizeConfig({});
  const holes = gearProfile.makePenHoleLayout(cfg);
  const report = gearProfile.checkClearances(cfg, holes);
  assert.equal(report.pass, true, JSON.stringify(report.checks, null, 2));
  assert.ok(report.derived.holeDiameter > cfg.penDiameter);
  assert.ok(report.derived.ringToothWidth >= cfg.minFeature);
});

test('insufficient backlash is rejected by clearance bounds', () => {
  const cfg = smallConfig({ backlash: 0.02 });
  const holes = gearProfile.makePenHoleLayout(cfg);
  const report = gearProfile.checkClearances(cfg, holes);
  const backlash = report.checks.find(c => c.id === 'backlash-positive');
  assert.equal(backlash.pass, false);
  assert.equal(report.pass, false);
});

test('tiny tooth module is rejected as an FDM resolution risk', () => {
  const cfg = smallConfig({ R: 64, r: 40, module: 0.5 });
  const holes = gearProfile.makePenHoleLayout(cfg);
  const report = gearProfile.checkClearances(cfg, holes);
  assert.equal(report.checks.find(c => c.id === 'module-fdm-resolution').pass, false);
});

test('pen hole layout is deterministic and primary hole follows requested offset', () => {
  const cfg = smallConfig();
  const a = gearProfile.makePenHoleLayout(cfg);
  const b = gearProfile.makePenHoleLayout(cfg);
  assert.deepEqual(a, b);
  assert.equal(a.length, cfg.penHoleCount);
  assert.ok(Math.abs(a[0].centerRadius - cfg.penOffset) < 1e-9);
});

test('invalid tooth count relation is rejected', () => {
  assert.throws(() => config.normalizeConfig({ R: 10, r: 9 }), /R must exceed r/);
});

test('angular resolution below four samples per ring tooth is rejected', () => {
  assert.throws(() => config.normalizeConfig({ R: 72, r: 30, angularResolution: 287 }), /angularResolution/);
});

test('trapezoidal tooth factor has tip plateau, root plateau, and bounded flank', () => {
  assert.equal(gearProfile.trapezoidalToothFactor(Math.PI / 12, 12, 0.36, 0.24), 1);
  assert.equal(gearProfile.trapezoidalToothFactor(0, 12, 0.36, 0.24), 0);
  const flank = gearProfile.trapezoidalToothFactor(Math.PI / 24, 12, 0.36, 0.24);
  assert.ok(flank >= 0 && flank <= 1);
});
