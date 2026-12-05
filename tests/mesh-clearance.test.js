'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { config, gearProfile } = require('../src');

const MIN_TOOTH_CLEARANCE = 0.30;
const QA_ORBIT_ANGLES_DEG = [0, 1, 2.5, 5, 7.5, 10, 15, 20, 30];

function shippedConfig() {
  return config.normalizeConfig({});
}

test('ring inner profile is the planet sweep complement and keeps printable ring teeth', () => {
  const cfg = shippedConfig();
  const profile = gearProfile.ringInnerProfile(cfg);
  assert.ok(Math.abs(profile.minRadius - cfg.ringTipRadius) < 1e-9, 'ring tooth tips must sit on the derived floor radius');
  assert.ok(profile.rootRadius <= cfg.ringRootRadius + 1e-6, 'nothing may sweep beyond the derived ring root radius');
  assert.ok(profile.rootRadius > cfg.ringPitchRadius, 'the ring root must lie outside the ring pitch circle');
  assert.ok(profile.tipRadius < cfg.ringPitchRadius, 'ring teeth must reach inside the ring pitch circle');
  assert.ok(gearProfile.ringToothMinWidth(cfg) >= cfg.minFeature);
});

test('meshing gear pair has 0 interpenetration across 360 canonical no-slip poses', () => {
  const cfg = shippedConfig();
  const report = gearProfile.meshClearance(cfg, { poses: 360, stepDeg: 1 });
  assert.equal(report.poses, 360);
  assert.equal(report.intersections, 0);
  assert.ok(report.minClearance >= MIN_TOOTH_CLEARANCE, 'min clearance ' + report.minClearance + ' mm at ' + report.minPoseDeg + ' deg');
});

test('meshing gear pair stays clear at every canonical orbit angle from the published audit', () => {
  const cfg = shippedConfig();
  for (const deg of QA_ORBIT_ANGLES_DEG) {
    const report = gearProfile.meshClearance(cfg, { poses: 1, startDeg: deg });
    assert.equal(report.intersections, 0, 'overlap at orbit angle ' + deg);
    assert.ok(report.minClearance >= MIN_TOOTH_CLEARANCE, 'clearance at orbit angle ' + deg + ' was ' + report.minClearance);
  }
});

test('meshing gear pair has 0 interpenetration across 1440 fine poses at 0.25 degree steps', () => {
  const cfg = shippedConfig();
  const report = gearProfile.meshClearance(cfg, { poses: 1440, stepDeg: 0.25 });
  assert.equal(report.poses, 1440);
  assert.equal(report.intersections, 0);
  assert.ok(report.minClearance >= cfg.backlash - 0.02, 'min clearance ' + report.minClearance + ' mm at ' + report.minPoseDeg + ' deg');
});

test('minimum clearance is tight to the configured backlash on both sides', () => {
  const cfg = shippedConfig();
  const report = gearProfile.meshClearance(cfg, { poses: 360, stepDeg: 1 });
  assert.ok(report.minClearance >= cfg.backlash - 0.02, 'clearance fell below the backlash guarantee: ' + report.minClearance);
  assert.ok(report.minClearance <= cfg.backlash + 0.02, 'clearance is looser than the backlash guarantee: ' + report.minClearance);
});

test('tooth phase scan at theta 0 finds one contiguous overlap-free band sized by the backlash', () => {
  const cfg = shippedConfig();
  const samples = 240;
  const toothPitchDeg = 360 / cfg.r;
  const clear = [];
  for (let i = 0; i <= samples; i += 1) {
    const report = gearProfile.meshClearance(cfg, { poses: 1, extraSpin: (i / samples) * toothPitchDeg * Math.PI / 180 });
    clear.push(report.intersections === 0);
  }
  // Phase 0 and phase one-tooth-pitch are the same assembly, so the scan is cyclic.
  assert.equal(clear[0], true, 'the assembled phase must be overlap-free');
  assert.equal(clear[samples], clear[0]);
  let blocked = clear.indexOf(false);
  assert.ok(blocked > 0, 'an out-of-phase planet must interpenetrate somewhere in the scan');
  let band = 0;
  for (let k = 0; k < samples; k += 1) {
    if (clear[(blocked + k) % samples]) band += 1;
    else if (band > 0) break;
  }
  assert.equal(band, clear.filter(Boolean).length - 1, 'overlap-free phases must form one band around the assembled phase');
  const halfBandDeg = (band - 1) / 2 * toothPitchDeg / samples;
  const expectedDeg = cfg.backlash / cfg.planetPitchRadius * 180 / Math.PI;
  assert.ok(halfBandDeg > expectedDeg * 0.6 && halfBandDeg < expectedDeg * 1.6,
    'overlap-free half band ' + halfBandDeg.toFixed(3) + ' deg should track the backlash play ' + expectedDeg.toFixed(3) + ' deg');
});

test('an out-of-phase planet is reported as interpenetrating', () => {
  const cfg = shippedConfig();
  const report = gearProfile.meshClearance(cfg, { poses: 1, extraSpin: Math.PI / cfg.r });
  assert.equal(report.intersections, 1);
  assert.equal(report.minClearance, 0);
});

test('independent polar section check finds no shared area between planet and ring', () => {
  const cfg = shippedConfig();
  const step = 0.1;
  const limit = cfg.planetTipRadius + step;
  const offsets = [];
  for (let v = -limit; v <= limit; v += step) offsets.push(v);
  let shared = 0;
  let sampled = 0;
  for (let deg = 0; deg < 360; deg += 20) {
    const theta = deg * Math.PI / 180;
    const pose = gearProfile.planetPose(cfg, theta);
    const cr = Math.cos(pose.spin);
    const sr = Math.sin(pose.spin);
    for (let ix = 0; ix < offsets.length; ix += 1) {
      for (let iy = 0; iy < offsets.length; iy += 1) {
        const x = pose.cx + offsets[ix];
        const y = pose.cy + offsets[iy];
        const dx = x - pose.cx;
        const dy = y - pose.cy;
        const localRadius = Math.hypot(dx, dy);
        if (localRadius >= gearProfile.planetRadiusAt(cfg, Math.atan2(dy, dx) - pose.spin) - 1e-6) continue;
        sampled += 1;
        const radius = Math.hypot(x, y);
        if (radius >= gearProfile.ringInnerRadiusAt(cfg, Math.atan2(y, x)) + 1e-6) shared += 1;
      }
    }
  }
  assert.ok(sampled > 100000, 'section check must sample the planet body, sampled ' + sampled);
  assert.equal(shared, 0);
});

test('a second tooth-count pair also meshes without interpenetration', () => {
  const cfg = config.normalizeConfig({ R: 48, r: 15, module: 2 });
  const report = gearProfile.meshClearance(cfg, { poses: 240, stepDeg: 1.5 });
  assert.equal(report.intersections, 0);
  assert.ok(report.minClearance >= MIN_TOOTH_CLEARANCE);
});
