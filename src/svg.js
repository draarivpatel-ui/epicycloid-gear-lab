(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./spirograph'), require('./gearProfile'));
  } else root.SpiroSVG = factory(root.SpirographMath, root.GearProfile);
})(typeof self !== 'undefined' ? self : globalThis, function (spiro, gearProfile) {
  'use strict';

  function fmt(n) {
    return Number(n).toFixed(4);
  }

  function pointsToPath(points, close) {
    if (!points.length) return '';
    let d = 'M ' + fmt(points[0].x) + ' ' + fmt(points[0].y);
    for (let i = 1; i < points.length; i += 1) d += ' L ' + fmt(points[i].x) + ' ' + fmt(points[i].y);
    if (close) d += ' Z';
    return d;
  }

  function polarPoint(radius, theta) {
    return { x: radius * Math.cos(theta), y: radius * Math.sin(theta) };
  }

  function samplePolarRadius(fn, steps) {
    const pts = [];
    for (let i = 0; i < steps; i += 1) {
      const theta = Math.PI * 2 * i / steps;
      pts.push(polarPoint(fn(theta), theta));
    }
    return pts;
  }

  function polarHolePath(hole, segments) {
    const n = segments || 12;
    const pts = [];
    const a0 = hole.centerAngle - hole.angularWidth / 2;
    const a1 = hole.centerAngle + hole.angularWidth / 2;
    const r0 = hole.centerRadius - hole.radialWidth / 2;
    const r1 = hole.centerRadius + hole.radialWidth / 2;
    for (let i = 0; i <= n; i += 1) pts.push(polarPoint(r1, a0 + (a1 - a0) * i / n));
    for (let i = 0; i <= n; i += 1) pts.push(polarPoint(r0, a1 - (a1 - a0) * i / n));
    return pointsToPath(pts, true);
  }

  function curveSvg(R, r, d, kind, options) {
    const opts = options || {};
    const steps = opts.steps || 1200;
    const scale = opts.scale || 1;
    const samples = spiro.sampleCurve(kind === 'epicycloid' ? 'epicycloid' : 'hypocycloid', R, r, d, steps)
      .map(p => ({ x: p.x * scale, y: p.y * scale }));
    const maxRadius = (kind === 'epicycloid' ? R + r + d : Math.abs(R - r) + d) * scale;
    const margin = Math.max(2, maxRadius * 0.04);
    const size = (maxRadius + margin) * 2;
    const path = pointsToPath(samples, true);
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + fmt(size) + 'mm" height="' + fmt(size) + 'mm" viewBox="' + fmt(-size / 2) + ' ' + fmt(-size / 2) + ' ' + fmt(size) + ' ' + fmt(size) + '">\n' +
      '  <title>' + (kind === 'epicycloid' ? 'Epicycloid' : 'Hypocycloid') + ' R=' + R + ' r=' + r + ' d=' + d + '</title>\n' +
      '  <path d="' + path + '" fill="none" stroke="#111111" stroke-width="0.25" vector-effect="non-scaling-stroke"/>\n' +
      '</svg>\n';
  }

  function gearSetSvg(cfg, holes) {
    const planetOutline = samplePolarRadius(theta => gearProfile.planetRadiusAt(cfg, theta), cfg.angularResolution);
    const ringInner = samplePolarRadius(theta => gearProfile.ringInnerRadiusAt(cfg, theta), cfg.angularResolution);
    const ringOuter = samplePolarRadius(() => cfg.ringOuterRadius, Math.max(96, cfg.angularResolution / 4));
    const margin = 5;
    const size = (cfg.ringOuterRadius + margin) * 2;
    const holePaths = holes.map(h => '    <path d="' + polarHolePath(h) + '"/>').join('\n');
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + fmt(size) + 'mm" height="' + fmt(size) + 'mm" viewBox="' + fmt(-size / 2) + ' ' + fmt(-size / 2) + ' ' + fmt(size) + ' ' + fmt(size) + '">\n' +
      '  <title>Parametric ring and planet gear templates</title>\n' +
      '  <g fill="none" stroke="#111111" stroke-width="0.2" vector-effect="non-scaling-stroke">\n' +
      '    <path d="' + pointsToPath(planetOutline, true) + '"/>\n' +
      '    <circle cx="0" cy="0" r="' + fmt(cfg.boreDiameter / 2 + cfg.clearance / 2) + '"/>\n' +
      holePaths + '\n' +
      '  </g>\n' +
      '  <g fill="none" stroke="#0055aa" stroke-width="0.2" vector-effect="non-scaling-stroke" transform="translate(0 0)">\n' +
      '    <path d="' + pointsToPath(ringOuter, true) + '"/>\n' +
      '    <path d="' + pointsToPath(ringInner, true) + '"/>\n' +
      '  </g>\n' +
      '</svg>\n';
  }

  return { fmt, pointsToPath, polarHolePath, curveSvg, gearSetSvg };
});
