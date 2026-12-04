(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./math'));
  else root.SpiroConfig = factory(root.SpiroMath);
})(typeof self !== 'undefined' ? self : globalThis, function (math) {
  'use strict';

  const DEFAULTS = Object.freeze({
    R: 72,
    r: 30,
    module: 1.25,
    penOffset: 12,
    backlash: 0.20,
    clearance: 0.25,
    thickness: 6,
    rimWidth: 8,
    boreDiameter: 4.2,
    penDiameter: 3.2,
    penHoleCount: 5,
    addendumFactor: 1.0,
    dedendumFactor: 1.15,
    tipFraction: 0.36,
    rootFraction: 0.24,
    angularResolution: 720,
    radialResolution: 64,
    minFeature: 0.6
  });

  function numberOrDefault(value, fallback) {
    return Number.isFinite(value) ? Number(value) : fallback;
  }

  function normalizeConfig(input) {
    const raw = input || {};
    const cfg = {};
    for (const key of Object.keys(DEFAULTS)) cfg[key] = numberOrDefault(raw[key], DEFAULTS[key]);
    cfg.R = Math.trunc(cfg.R);
    cfg.r = Math.trunc(cfg.r);
    cfg.penHoleCount = Math.trunc(cfg.penHoleCount);
    cfg.angularResolution = Math.trunc(cfg.angularResolution);
    cfg.radialResolution = Math.trunc(cfg.radialResolution);

    const errors = [];
    if (!Number.isInteger(cfg.R) || cfg.R < 8) errors.push('R must be an integer >= 8');
    if (!Number.isInteger(cfg.r) || cfg.r < 4) errors.push('r must be an integer >= 4');
    if (cfg.R <= cfg.r + 2) errors.push('R must exceed r by at least 3 teeth for an internal gear pair');
    if (cfg.module < 0.5 || cfg.module > 5) errors.push('module must be in the printable range 0.5..5 mm');
    if (cfg.penOffset < 0) errors.push('penOffset must be non-negative');
    if (cfg.backlash < 0 || cfg.backlash > 1.0) errors.push('backlash must be within 0..1 mm');
    if (cfg.clearance < 0 || cfg.clearance > 1.5) errors.push('clearance must be within 0..1.5 mm');
    if (cfg.thickness < 2) errors.push('thickness must be at least 2 mm');
    if (cfg.rimWidth < 2) errors.push('rimWidth must be at least 2 mm');
    if (cfg.penDiameter < 1 || cfg.penDiameter > 12) errors.push('penDiameter must be within 1..12 mm');
    if (cfg.penHoleCount < 1 || cfg.penHoleCount > 16) errors.push('penHoleCount must be within 1..16');
    if (cfg.angularResolution < 96 || cfg.angularResolution > 2880) errors.push('angularResolution must be within 96..2880');
    if (cfg.radialResolution < 20 || cfg.radialResolution > 160) errors.push('radialResolution must be within 20..160');
    if (cfg.tipFraction <= 0.05 || cfg.tipFraction >= 0.8) errors.push('tipFraction must be within (0.05,0.8)');
    if (cfg.rootFraction < 0 || cfg.rootFraction >= 0.8) errors.push('rootFraction must be within [0,0.8)');
    if (cfg.tipFraction + cfg.rootFraction >= 0.95) errors.push('tipFraction + rootFraction must leave a flank');
    if (errors.length) throw new Error('Invalid gear configuration: ' + errors.join('; '));

    cfg.ringPitchRadius = cfg.module * cfg.R / 2;
    cfg.planetPitchRadius = cfg.module * cfg.r / 2;
    cfg.centerDistance = cfg.module * (cfg.R - cfg.r) / 2;
    cfg.addendum = cfg.module * cfg.addendumFactor;
    cfg.dedendum = cfg.module * cfg.dedendumFactor;
    cfg.ringInnerTipRadius = cfg.ringPitchRadius - cfg.addendum;
    cfg.ringInnerRootRadius = cfg.ringPitchRadius + cfg.dedendum;
    cfg.ringOuterRadius = cfg.ringInnerRootRadius + cfg.rimWidth;
    cfg.planetTipRadius = cfg.planetPitchRadius + cfg.addendum - cfg.backlash * 0.25;
    cfg.planetRootRadius = Math.max(1, cfg.planetPitchRadius - cfg.dedendum + cfg.backlash * 0.25);
    cfg.closure = {
      gcd: math.gcd(cfg.R, cfg.r),
      petals: math.petalCount(cfg.R, cfg.r),
      revolutionsToClose: math.revolutionsToClose(cfg.R, cfg.r)
    };
    return Object.freeze(cfg);
  }

  return { DEFAULTS, normalizeConfig };
});
