(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./math'));
  else root.GearProfile = factory(root.SpiroMath);
})(typeof self !== 'undefined' ? self : globalThis, function (math) {
  'use strict';

  function cyclicToothPhase(theta, teeth) {
    const u = (theta * teeth / (Math.PI * 2)) % 1;
    return u < 0 ? u + 1 : u;
  }

  // Piecewise-linear trapezoidal tooth factor: 1 at the tip plateau, 0 at the root plateau.
  function trapezoidalToothFactor(theta, teeth, tipFraction, rootFraction) {
    const phase = cyclicToothPhase(theta, teeth);
    const x = Math.abs(phase - 0.5) * 2; // 0 at tooth center, 1 exactly between teeth
    const tipEnd = Math.min(0.95, tipFraction);
    const rootStart = Math.max(tipEnd + 1e-6, 1 - rootFraction);
    if (x <= tipEnd) return 1;
    if (x >= rootStart) return 0;
    return (rootStart - x) / (rootStart - tipEnd);
  }

  function planetRadiusAt(cfg, theta) {
    const s = trapezoidalToothFactor(theta, cfg.r, cfg.tipFraction, cfg.rootFraction);
    return cfg.planetRootRadius + (cfg.planetTipRadius - cfg.planetRootRadius) * s;
  }

  function ringInnerRadiusAt(cfg, theta) {
    const s = trapezoidalToothFactor(theta, cfg.R, cfg.tipFraction, cfg.rootFraction);
    return cfg.ringInnerRootRadius - (cfg.ringInnerRootRadius - cfg.ringInnerTipRadius) * s;
  }

  function makePenHoleLayout(cfg) {
    const boreRadius = cfg.boreDiameter / 2 + cfg.clearance / 2;
    const inner = boreRadius + Math.max(1.5, cfg.module * 1.2);
    const outer = cfg.planetRootRadius - Math.max(2.0, cfg.module * 1.5);
    if (!(outer > inner)) throw new Error('planet gear has no usable web area for pen holes');
    const diameter = cfg.penDiameter + cfg.clearance * 2;
    const holes = [];
    const clampedPrimary = math.clamp(cfg.penOffset, inner + diameter / 2, outer - diameter / 2);
    for (let i = 0; i < cfg.penHoleCount; i += 1) {
      let radius;
      if (i === 0) radius = clampedPrimary;
      else radius = inner + diameter / 2 + (outer - inner - diameter) * (i / Math.max(1, cfg.penHoleCount - 1));
      radius = math.clamp(radius, inner + diameter / 2, outer - diameter / 2);
      const angularWidth = Math.min(Math.PI / cfg.penHoleCount * 0.55, diameter / Math.max(radius, 1));
      holes.push(Object.freeze({
        index: i,
        centerRadius: radius,
        centerAngle: math.TAU * i / cfg.penHoleCount,
        radialWidth: diameter,
        angularWidth,
        primary: i === 0,
        requestedPenOffset: cfg.penOffset
      }));
    }
    return Object.freeze(holes);
  }

  function pointInPenHoles(holes, rho, theta) {
    for (const hole of holes) {
      const radial = Math.abs(rho - hole.centerRadius) <= hole.radialWidth / 2;
      const angular = Math.abs(math.signedAngleDelta(theta, hole.centerAngle)) <= hole.angularWidth / 2;
      if (radial && angular) return hole;
    }
    return null;
  }

  function checkClearances(cfg, holes) {
    const circularPitch = Math.PI * cfg.module;
    const tipArc = circularPitch * cfg.tipFraction - cfg.backlash;
    const rootArc = circularPitch * cfg.rootFraction;
    const holeDiameter = cfg.penDiameter + cfg.clearance * 2;
    const boreDiameter = cfg.boreDiameter + cfg.clearance;
    const gearToothHeight = cfg.addendum + cfg.dedendum - cfg.backlash * 0.5;
    const checks = [
      {
        id: 'module-fdm-resolution',
        pass: cfg.module >= 0.8,
        value: cfg.module,
        limit: '>= 0.8 mm',
        message: 'tooth module is large enough for typical 0.4 mm nozzle FDM extrusion'
      },
      {
        id: 'backlash-positive',
        pass: cfg.backlash >= 0.12,
        value: cfg.backlash,
        limit: '>= 0.12 mm',
        message: 'backlash allowance compensates for FDM bead swelling'
      },
      {
        id: 'tooth-tip-width',
        pass: tipArc >= cfg.minFeature,
        value: tipArc,
        limit: '>= ' + cfg.minFeature + ' mm',
        message: 'tooth tip plateau remains printable after backlash allowance'
      },
      {
        id: 'tooth-root-width',
        pass: rootArc >= cfg.minFeature,
        value: rootArc,
        limit: '>= ' + cfg.minFeature + ' mm',
        message: 'tooth root plateau remains printable'
      },
      {
        id: 'tooth-height',
        pass: gearToothHeight >= 1.4,
        value: gearToothHeight,
        limit: '>= 1.4 mm',
        message: 'tooth height is unambiguous after slicing'
      },
      {
        id: 'pen-hole-size',
        pass: holeDiameter >= cfg.penDiameter + 0.2,
        value: holeDiameter,
        limit: '> pen diameter + 0.2 mm',
        message: 'pen opening includes deterministic radial clearance'
      },
      {
        id: 'bore-size',
        pass: boreDiameter >= cfg.boreDiameter + 0.15,
        value: boreDiameter,
        limit: '> bore diameter + 0.15 mm',
        message: 'center bore includes deterministic clearance'
      },
      {
        id: 'ring-rim',
        pass: cfg.rimWidth >= Math.max(4, cfg.module * 3),
        value: cfg.rimWidth,
        limit: '>= max(4 mm, 3 modules)',
        message: 'ring rim is stiff enough for printing and handling'
      },
      {
        id: 'planet-web',
        pass: holes.length > 0 && holes.every(h => h.centerRadius - h.radialWidth / 2 > cfg.boreDiameter / 2),
        value: holes.length,
        limit: '>= 1 isolated pen opening',
        message: 'at least one pen opening is present and separated from the bore'
      }
    ];
    return {
      pass: checks.every(c => c.pass),
      checks,
      derived: { circularPitch, tipArc, rootArc, holeDiameter, boreDiameter, gearToothHeight }
    };
  }

  return {
    cyclicToothPhase,
    trapezoidalToothFactor,
    planetRadiusAt,
    ringInnerRadiusAt,
    makePenHoleLayout,
    pointInPenHoles,
    checkClearances
  };
});
