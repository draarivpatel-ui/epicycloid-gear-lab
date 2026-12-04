'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { math } = require('../src');

test('gcd and lcm are exact for closure arithmetic', () => {
  assert.equal(math.gcd(72, 30), 6);
  assert.equal(math.gcd(96, 36), 12);
  assert.equal(math.gcd(35, 8), 1);
  assert.equal(math.lcm(72, 30), 360);
  assert.equal(math.lcm(35, 8), 280);
});

test('petal count and revolutions use R/gcd and r/gcd', () => {
  assert.equal(math.petalCount(72, 30), 12);
  assert.equal(math.revolutionsToClose(72, 30), 5);
  assert.equal(math.petalCount(96, 36), 8);
  assert.equal(math.revolutionsToClose(96, 36), 3);
  assert.equal(math.petalCount(35, 8), 35);
  assert.equal(math.revolutionsToClose(35, 8), 8);
});

test('gcd rejects non-positive or non-integer inputs', () => {
  assert.throws(() => math.gcd(0, 5), /positive integer/);
  assert.throws(() => math.gcd(3.5, 5), /positive integer/);
});

test('angle helpers are deterministic and signed', () => {
  assert.equal(math.normalizeAngle(-Math.PI / 2), Math.PI * 1.5);
  assert.ok(Math.abs(math.signedAngleDelta(0.1, Math.PI * 2 - 0.1) - 0.2) < 1e-12);
});
