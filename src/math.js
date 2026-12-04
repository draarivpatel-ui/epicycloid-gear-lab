(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SpiroMath = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  function assertPositiveInteger(value, name) {
    if (!Number.isInteger(value) || value <= 0) {
      throw new Error(name + ' must be a positive integer, got ' + value);
    }
  }

  function gcd(a, b) {
    assertPositiveInteger(a, 'gcd first argument');
    assertPositiveInteger(b, 'gcd second argument');
    a = Math.abs(a);
    b = Math.abs(b);
    while (b !== 0) {
      const t = a % b;
      a = b;
      b = t;
    }
    return a;
  }

  function lcm(a, b) {
    return Math.abs(a / gcd(a, b) * b);
  }

  function petalCount(R, r) {
    return R / gcd(R, r);
  }

  function revolutionsToClose(R, r) {
    return r / gcd(R, r);
  }

  function closureParameterTurns(R, r) {
    return revolutionsToClose(R, r);
  }

  function normalizeAngle(angle) {
    const tau = Math.PI * 2;
    return ((angle % tau) + tau) % tau;
  }

  function signedAngleDelta(a, b) {
    const tau = Math.PI * 2;
    return ((a - b + Math.PI) % tau + tau) % tau - Math.PI;
  }

  function clamp(value, lo, hi) {
    return Math.min(hi, Math.max(lo, value));
  }

  function nearlyEqual(a, b, tolerance) {
    return Math.abs(a - b) <= (tolerance || 1e-9);
  }

  return {
    gcd,
    lcm,
    petalCount,
    revolutionsToClose,
    closureParameterTurns,
    normalizeAngle,
    signedAngleDelta,
    clamp,
    nearlyEqual,
    TAU: Math.PI * 2
  };
});
