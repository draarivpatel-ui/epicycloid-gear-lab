(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./math'));
  else root.SpirographMath = factory(root.SpiroMath);
})(typeof self !== 'undefined' ? self : globalThis, function (math) {
  'use strict';

  function validateInput(R, r, d) {
    if (!Number.isInteger(R) || !Number.isInteger(r) || R <= 0 || r <= 0) {
      throw new Error('R and r must be positive integer tooth counts');
    }
    if (!Number.isFinite(d) || d < 0) throw new Error('d must be a non-negative finite number');
  }

  // Dimensionless hypotrochoid. Tooth counts are proportional to pitch radii.
  function hypocycloidPoint(R, r, d, t) {
    validateInput(R, r, d);
    const a = R - r;
    const k = a / r;
    return {
      x: a * Math.cos(t) + d * Math.cos(k * t),
      y: a * Math.sin(t) - d * Math.sin(k * t)
    };
  }

  // Dimensionless epitrochoid for a planet rolling around the outside of a fixed gear.
  function epicycloidPoint(R, r, d, t) {
    validateInput(R, r, d);
    const a = R + r;
    const k = a / r;
    return {
      x: a * Math.cos(t) - d * Math.cos(k * t),
      y: a * Math.sin(t) - d * Math.sin(k * t)
    };
  }

  function closureMath(R, r) {
    const g = math.gcd(R, r);
    return {
      gcd: g,
      lcm: math.lcm(R, r),
      petals: R / g,
      revolutionsToClose: r / g,
      parameterTurnsToClose: r / g,
      parameterMax: Math.PI * 2 * (r / g)
    };
  }

  function cuspInfo(R, r, d, tolerance) {
    validateInput(R, r, d);
    const closure = closureMath(R, r);
    const tol = tolerance == null ? 1e-9 : tolerance;
    const onPitchCircle = math.nearlyEqual(d, r, tol);
    return {
      hasCusps: onPitchCircle && d !== 0,
      reason: onPitchCircle ? 'pen offset equals planet pitch radius (d = r)' : 'pen offset differs from planet pitch radius',
      cuspCount: onPitchCircle ? closure.petals : 0,
      dMinusR: d - r
    };
  }

  function sampleCurve(kind, R, r, d, steps) {
    if (!Number.isInteger(steps) || steps <= 0) throw new Error('steps must be a positive integer');
    const fn = kind === 'epicycloid' ? epicycloidPoint : hypocycloidPoint;
    const max = closureMath(R, r).parameterMax;
    const out = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = max * i / steps;
      const p = fn(R, r, d, t);
      out.push({ t, x: p.x, y: p.y });
    }
    return out;
  }

  function rollingKinematics(R, r, theta, mode) {
    // theta is the orbital angle of the planet center. The no-slip spin is exact
    // for pitch circles whose radii are proportional to tooth counts.
    const inside = mode !== 'epicycloid';
    const centerRadius = inside ? R - r : R + r;
    const spin = inside ? -(R - r) * theta / r : (R + r) * theta / r;
    return {
      centerX: centerRadius * Math.cos(theta),
      centerY: centerRadius * Math.sin(theta),
      centerRadius,
      planetRotation: spin,
      contactAngle: theta
    };
  }

  return {
    hypocycloidPoint,
    epicycloidPoint,
    closureMath,
    cuspInfo,
    sampleCurve,
    rollingKinematics
  };
});
