'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spirograph } = require('../src');

function assertPointClose(a, b, eps) {
  assert.ok(Math.abs(a.x - b.x) < eps, 'x differs: ' + a.x + ' vs ' + b.x);
  assert.ok(Math.abs(a.y - b.y) < eps, 'y differs: ' + a.y + ' vs ' + b.y);
}

test('hypocycloid closes exactly after r/gcd parameter turns', () => {
  const R = 72;
  const r = 30;
  const d = 10;
  const closure = spirograph.closureMath(R, r);
  assert.equal(closure.revolutionsToClose, 5);
  const first = spirograph.hypocycloidPoint(R, r, d, 0);
  const last = spirograph.hypocycloidPoint(R, r, d, closure.parameterMax);
  assertPointClose(first, last, 1e-9);
});

test('epicycloid closes exactly after r/gcd parameter turns', () => {
  const R = 35;
  const r = 8;
  const d = 4;
  const closure = spirograph.closureMath(R, r);
  assert.equal(closure.petals, 35);
  assert.equal(closure.revolutionsToClose, 8);
  const first = spirograph.epicycloidPoint(R, r, d, 0);
  const last = spirograph.epicycloidPoint(R, r, d, closure.parameterMax);
  assertPointClose(first, last, 1e-9);
});

test('initial parametric points match signed equations', () => {
  assert.deepEqual(spirograph.hypocycloidPoint(10, 4, 2, 0), { x: 8, y: 0 });
  assert.deepEqual(spirograph.epicycloidPoint(10, 4, 2, 0), { x: 12, y: 0 });
});

test('cusp condition is exactly d equal to planet pitch radius in tooth units', () => {
  const cusps = spirograph.cuspInfo(72, 30, 30);
  assert.equal(cusps.hasCusps, true);
  assert.equal(cusps.cuspCount, 12);
  assert.equal(spirograph.cuspInfo(72, 30, 29.999).hasCusps, false);
  assert.equal(spirograph.cuspInfo(72, 30, 0).hasCusps, false);
});

test('rolling kinematics satisfy the no-slip pitch arc relation', () => {
  const inside = spirograph.rollingKinematics(72, 30, 0.37, 'hypocycloid');
  assert.ok(Math.abs(Math.abs(inside.planetRotation * 30) - (72 - 30) * 0.37) < 1e-12);
  const outside = spirograph.rollingKinematics(72, 30, 0.37, 'epicycloid');
  assert.ok(Math.abs(outside.planetRotation * 30 - (72 + 30) * 0.37) < 1e-12);
});

test('curve sampling is deterministic and includes closure endpoint', () => {
  const a = spirograph.sampleCurve('hypocycloid', 24, 12, 6, 32);
  const b = spirograph.sampleCurve('hypocycloid', 24, 12, 6, 32);
  assert.deepEqual(a, b);
  assert.equal(a.length, 33);
  assertPointClose(a[0], a[32], 1e-9);
});
