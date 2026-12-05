(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./math'));
  else root.SpiroConfig = factory(root.SpiroMath);
})(typeof self !== 'undefined' ? self : globalThis, function (math) {
  'use strict';

  // backlash is the minimum normal clearance kept between the planet and the ring on
  // every flank at every rolling pose. The ring tooth spaces are generated as the
  // swept envelope of the planet dilated by this radius, so the total circular play
  // of the assembled pair is approximately twice this value.
  const DEFAULTS = Object.freeze({
    R: 72,
    r: 30,
    module: 1.75,
    penOffset: 12,
    backlash: 0.35,
    clearance: 0.25,
    thickness: 6,
    rimWidth: 8,
    boreDiameter: 4.2,
    penDiameter: 3.2,
    penHoleCount: 5,
    addendumFactor: 1.0,
    dedendumFactor: 1.25,
    tipFraction: 0.33,
    rootFraction: 0.40,
    angularResolution: 1440,
    envelopeStepDeg: 0.01,
    minFeature: 1.6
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
    if (cfg.angularResolution < 4 * cfg.R || cfg.angularResolution > 5760) {
      errors.push('angularResolution must be within 4*R..5760');
    }
    if (cfg.envelopeStepDeg < 0.001 || cfg.envelopeStepDeg > 0.1) errors.push('envelopeStepDeg must be within 0.001..0.1');
    if (cfg.tipFraction <= 0.05 || cfg.tipFraction >= 1.0) errors.push('tipFraction must be within (0.05,1.0)');
    if (cfg.rootFraction <= 0.05 || cfg.rootFraction >= 1.0) errors.push('rootFraction must be within (0.05,1.0)');
    if (errors.length) throw new Error('Invalid gear configuration: ' + errors.join('; '));

    cfg.ringPitchRadius = cfg.module * cfg.R / 2;
    cfg.planetPitchRadius = cfg.module * cfg.r / 2;
    cfg.centerDistance = cfg.module * (cfg.R - cfg.r) / 2;
    cfg.addendum = cfg.module * cfg.addendumFactor;
    cfg.dedendum = cfg.module * cfg.dedendumFactor;
    cfg.circularPitch = Math.PI * cfg.module;
    cfg.planetTipRadius = cfg.planetPitchRadius + cfg.addendum;
    cfg.planetRootRadius = cfg.planetPitchRadius - cfg.dedendum;
    cfg.toothTipWidth = cfg.circularPitch * cfg.tipFraction;
    cfg.toothRootWidth = cfg.circularPitch * cfg.rootFraction;
    // Innermost ring tooth radius and outermost radius reached by the swept planet.
    cfg.ringTipRadius = cfg.centerDistance + cfg.planetRootRadius + cfg.backlash;
    cfg.ringRootRadius = cfg.centerDistance + cfg.planetTipRadius + cfg.backlash;
    cfg.ringOuterRadius = cfg.ringRootRadius + cfg.rimWidth;
    cfg.closure = {
      gcd: math.gcd(cfg.R, cfg.r),
      petals: math.petalCount(cfg.R, cfg.r),
      revolutionsToClose: math.revolutionsToClose(cfg.R, cfg.r)
    };

    const halfPitchAngle = Math.PI / cfg.r;
    const tipHalfAngle = Math.asin(Math.min(1, cfg.toothTipWidth / 2 / cfg.planetTipRadius));
    const rootHalfAngle = Math.asin(Math.min(1, cfg.toothRootWidth / 2 / cfg.planetRootRadius));
    const geometryErrors = [];
    if (!(cfg.planetRootRadius > 0)) geometryErrors.push('dedendum exceeds the planet pitch radius');
    if (!(tipHalfAngle < halfPitchAngle)) geometryErrors.push('tooth tip width leaves no gap between planet teeth');
    if (!(rootHalfAngle < halfPitchAngle)) geometryErrors.push('tooth root width leaves no gap between planet teeth');
    if (!(cfg.ringTipRadius < cfg.ringPitchRadius)) geometryErrors.push('ring teeth do not reach the ring pitch circle');
    if (cfg.planetRootRadius <= cfg.boreDiameter / 2 + cfg.clearance + 4) {
      geometryErrors.push('planet root radius leaves no web area');
    }
    if (geometryErrors.length) throw new Error('Invalid gear configuration: ' + geometryErrors.join('; '));

    return Object.freeze(cfg);
  }

  return { DEFAULTS, normalizeConfig };
});
