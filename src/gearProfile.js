(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./math'));
  else root.GearProfile = factory(root.SpiroMath);
})(typeof self !== 'undefined' ? self : globalThis, function (math) {
  'use strict';

  const TAU = Math.PI * 2;
  const DILATION_ARC_SEGMENTS = 4;
  const HOLE_ARC_SEGMENTS = 8;
  const FINE_FACTOR = 4;
  const ANGLE_TOLERANCE = 1e-7;
  const CHORD_TOLERANCE = 0.008;
  const FLANK_SLOPE = 60;
  const CACHE_LIMIT = 8;
  const cache = new Map();

  function polar(radius, angle) {
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  }

  function cached(key, build) {
    if (cache.has(key)) return cache.get(key);
    const value = build();
    cache.set(key, value);
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
    return value;
  }

  function shapeKey(cfg, prefix) {
    return prefix + ':' + [
      cfg.R, cfg.r, cfg.module, cfg.backlash, cfg.addendumFactor, cfg.dedendumFactor,
      cfg.tipFraction, cfg.rootFraction, cfg.angularResolution, cfg.envelopeStepDeg
    ].join('|');
  }

  function cyclicToothPhase(theta, teeth) {
    const u = (theta * teeth / (Math.PI * 2)) % 1;
    return u < 0 ? u + 1 : u;
  }

  // Piecewise-linear trapezoidal tooth factor: 1 at the tip plateau, 0 at the root plateau.
  // Tooth centres sit at phase 0.5, roots at phase 0.
  function trapezoidalToothFactor(theta, teeth, tipFraction, rootFraction) {
    const phase = cyclicToothPhase(theta, teeth);
    const x = Math.abs(phase - 0.5) * 2;
    const tipEnd = Math.min(0.95, tipFraction);
    const rootStart = Math.max(tipEnd + 1e-6, 1 - rootFraction);
    if (x <= tipEnd) return 1;
    if (x >= rootStart) return 0;
    return (rootStart - x) / (rootStart - tipEnd);
  }

  // Counter-clockwise planet outline. Each tooth contributes a root midpoint, two root
  // corners and two tip corners; root arcs and tip plateaus are straight chords.
  function planetOutline(cfg) {
    const betaTip = Math.asin(Math.min(1, cfg.toothTipWidth / 2 / cfg.planetTipRadius));
    const betaRoot = Math.asin(Math.min(1, cfg.toothRootWidth / 2 / cfg.planetRootRadius));
    const points = [];
    for (let k = 0; k < cfg.r; k += 1) {
      const center = (k + 0.5) * TAU / cfg.r;
      points.push(polar(cfg.planetRootRadius, k * TAU / cfg.r));
      points.push(polar(cfg.planetRootRadius, center - betaRoot));
      points.push(polar(cfg.planetTipRadius, center - betaTip));
      points.push(polar(cfg.planetTipRadius, center + betaTip));
      points.push(polar(cfg.planetRootRadius, center + betaRoot));
    }
    return points;
  }

  function planetProfile(cfg) {
    return cached(shapeKey(cfg, 'planet'), () => {
      const points = planetOutline(cfg);
      const angles = points.map(p => math.normalizeAngle(Math.atan2(p[1], p[0])));
      return { points, angles };
    });
  }

  function rayEdgeIntersection(angle, p, q) {
    const ux = q[0] - p[0];
    const uy = q[1] - p[1];
    const cx = Math.cos(angle);
    const cy = Math.sin(angle);
    const denom = cx * uy - cy * ux;
    const t = (p[0] * uy - p[1] * ux) / denom;
    return [t * cx, t * cy];
  }

  // Exact outline point seen from the planet centre at a given polar angle.
  function outlinePointAt(profile, angle) {
    const angles = profile.angles;
    const n = angles.length;
    const a = math.normalizeAngle(angle);
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (angles[mid] <= a) lo = mid;
      else hi = mid - 1;
    }
    const i = lo;
    const j = (i + 1) % n;
    if (a - angles[i] < ANGLE_TOLERANCE) return profile.points[i];
    const nextAngle = j === 0 ? TAU : angles[j];
    if (nextAngle - a < ANGLE_TOLERANCE) return profile.points[j];
    return rayEdgeIntersection(a, profile.points[i], profile.points[j]);
  }

  function planetRadiusAt(cfg, theta) {
    const p = outlinePointAt(planetProfile(cfg), theta);
    return Math.hypot(p[0], p[1]);
  }

  // Outward offset of a counter-clockwise polygon. Convex corners are rounded with
  // inscribed chords (a subset of the true offset), concave corners are mitred.
  function dilatePolygon(points, radius, arcSegments) {
    const n = points.length;
    const normals = new Float64Array(n * 2);
    for (let i = 0; i < n; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % n];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      normals[i * 2] = dy / len;
      normals[i * 2 + 1] = -dx / len;
    }
    const out = [];
    for (let i = 0; i < n; i += 1) {
      const v = points[i];
      const prev = (i + n - 1) % n;
      const n1x = normals[prev * 2];
      const n1y = normals[prev * 2 + 1];
      const n2x = normals[i * 2];
      const n2y = normals[i * 2 + 1];
      if (n1x * n2y - n1y * n2x > 1e-12) {
        const a0 = Math.atan2(n1y, n1x);
        let span = Math.atan2(n2y, n2x) - a0;
        if (span < 0) span += TAU;
        for (let s = 0; s <= arcSegments; s += 1) {
          const ang = a0 + span * s / arcSegments;
          out.push([v[0] + radius * Math.cos(ang), v[1] + radius * Math.sin(ang)]);
        }
      } else {
        const denom = 1 + n1x * n2x + n1y * n2y;
        out.push([v[0] + radius * (n1x + n2x) / denom, v[1] + radius * (n1y + n2y) / denom]);
      }
    }
    return out;
  }

  function planetPose(cfg, theta) {
    return {
      cx: cfg.centerDistance * Math.cos(theta),
      cy: cfg.centerDistance * Math.sin(theta),
      spin: -(cfg.R - cfg.r) / cfg.r * theta
    };
  }

  // Inner ring boundary: the complement of the region swept by the planet dilated by the
  // backlash radius while rolling without slip. The sweep repeats every ring pitch, so one
  // pitch is computed on a fine grid and replicated by rotation.
  function buildRingProfile(cfg) {
    const perPitch = Math.ceil(cfg.angularResolution * FINE_FACTOR / cfg.R / FINE_FACTOR) * FINE_FACTOR;
    const count = perPitch * cfg.R;
    const step = TAU / count;
    const pitch = TAU / cfg.R;
    const floorRadius = cfg.ringTipRadius;
    const dilated = dilatePolygon(planetOutline(cfg), cfg.backlash, DILATION_ARC_SEGMENTS);
    const m = dilated.length;
    const dtheta = cfg.envelopeStepDeg * Math.PI / 180;
    const cosTable = new Float64Array(count);
    const sinTable = new Float64Array(count);
    for (let i = 0; i < count; i += 1) {
      cosTable[i] = Math.cos(i * step);
      sinTable[i] = Math.sin(i * step);
    }
    const radii = new Float64Array(count).fill(floorRadius);

    function posed(theta) {
      const pose = planetPose(cfg, theta);
      const cr = Math.cos(pose.spin);
      const sr = Math.sin(pose.spin);
      const xs = new Float64Array(m);
      const ys = new Float64Array(m);
      for (let j = 0; j < m; j += 1) {
        const px = dilated[j][0];
        const py = dilated[j][1];
        xs[j] = pose.cx + px * cr - py * sr;
        ys[j] = pose.cy + px * sr + py * cr;
      }
      return { xs, ys };
    }

    function scanRange(ax, ay, ux, uy, i0, i1) {
      const lo = Math.max(0, i0);
      const hi = Math.min(count - 1, i1);
      for (let i = lo; i <= hi; i += 1) {
        const cx = cosTable[i];
        const cy = sinTable[i];
        const denom = cx * uy - cy * ux;
        if (Math.abs(denom) < 1e-18) continue;
        const t = (ax * uy - ay * ux) / denom;
        if (!(t > radii[i])) continue;
        const s = (ax * cy - ay * cx) / denom;
        if (s < -1e-9 || s > 1 + 1e-9) continue;
        radii[i] = t;
      }
    }

    function scatterEdge(ax, ay, bx, by) {
      const ux = bx - ax;
      const uy = by - ay;
      const a0 = math.normalizeAngle(Math.atan2(ay, ax));
      const a1 = math.normalizeAngle(Math.atan2(by, bx));
      const lo = Math.min(a0, a1);
      const hi = Math.max(a0, a1);
      if (hi - lo <= Math.PI) {
        scanRange(ax, ay, ux, uy, Math.ceil(lo / step - 1e-9), Math.floor(hi / step + 1e-9));
      } else {
        scanRange(ax, ay, ux, uy, Math.ceil(hi / step - 1e-9), count - 1);
        scanRange(ax, ay, ux, uy, 0, Math.floor(lo / step + 1e-9));
      }
    }

    function sweepPose(theta) {
      const { xs, ys } = posed(theta);
      for (let j = 0; j < m; j += 1) {
        const j1 = (j + 1) % m;
        if (Math.max(Math.hypot(xs[j], ys[j]), Math.hypot(xs[j1], ys[j1])) < floorRadius - 1e-9) continue;
        scatterEdge(xs[j], ys[j], xs[j1], ys[j1]);
      }
    }

    const fundamentalPoses = Math.max(1, Math.ceil(pitch / dtheta - 1e-9));
    let reach = 0;
    for (let p = 0; p < fundamentalPoses; p += 1) {
      const theta = p * dtheta;
      const { xs, ys } = posed(theta);
      for (let j = 0; j < m; j += 1) {
        if (Math.hypot(xs[j], ys[j]) < floorRadius - 1e-9) continue;
        reach = Math.max(reach, Math.abs(math.signedAngleDelta(Math.atan2(ys[j], xs[j]), theta)));
      }
    }
    const margin = reach + 2 * dtheta + 2 * step + 1e-9;
    const first = Math.round(-margin / dtheta);
    const last = Math.ceil((pitch + margin) / dtheta);
    for (let p = first; p <= last; p += 1) sweepPose(p * dtheta);

    // Export polygon: coarse samples everywhere, refined to the fine grid inside every
    // coarse interval whose boundary departs from the straight chord by more than the
    // chord tolerance. This bounds how far the polygon can cut into the clearance band.
    const fundamental = radii.slice(0, perPitch + 1);
    const keep = new Uint8Array(perPitch);
    for (let c = 0; c < perPitch; c += FINE_FACTOR) {
      keep[c] = 1;
      keep[(c + FINE_FACTOR) % perPitch] = 1;
      const r0 = fundamental[c];
      const r1 = fundamental[c + FINE_FACTOR];
      let worst = 0;
      for (let s = 1; s < FINE_FACTOR; s += 1) {
        const deviation = Math.abs(fundamental[c + s] - (r0 + (r1 - r0) * s / FINE_FACTOR));
        if (deviation > worst) worst = deviation;
      }
      if (worst > CHORD_TOLERANCE) {
        for (let s = 0; s <= FINE_FACTOR; s += 1) keep[(c + s) % perPitch] = 1;
      }
    }
    const kept = [];
    for (let i = 0; i < perPitch; i += 1) if (keep[i]) kept.push(i);

    const points = [];
    const angles = [];
    const outRadii = [];
    let rootRadius = 0;
    let minRadius = Infinity;
    for (let k = 0; k < cfg.R; k += 1) {
      for (let i = 0; i < kept.length; i += 1) {
        const idx = kept[i];
        const angle = (k * perPitch + idx) * step;
        const radius = fundamental[idx];
        points.push(polar(radius, angle));
        angles.push(angle);
        outRadii.push(radius);
      }
    }
    for (let i = 0; i < perPitch; i += 1) {
      rootRadius = Math.max(rootRadius, fundamental[i]);
      minRadius = Math.min(minRadius, fundamental[i]);
    }
    return {
      count: points.length,
      step,
      fineCount: count,
      tipRadius: floorRadius,
      rootRadius,
      minRadius,
      points,
      angles,
      radii: outRadii,
      fundamental
    };
  }

  function ringInnerProfile(cfg) {
    return cached(shapeKey(cfg, 'ring'), () => buildRingProfile(cfg));
  }

  // Exact polygon radius of the ring inner boundary along a chord between kept samples.
  function ringInnerRadiusAt(cfg, theta) {
    const prof = ringInnerProfile(cfg);
    const angles = prof.angles;
    const n = angles.length;
    const a = math.normalizeAngle(theta);
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (angles[mid] <= a) lo = mid;
      else hi = mid - 1;
    }
    const i = lo;
    const j = (i + 1) % n;
    const a0 = angles[i];
    const a1 = j === 0 ? TAU : angles[j];
    const r0 = prof.radii[i];
    const r1 = prof.radii[j];
    if (a1 - a < 1e-15) return r1;
    const sinSpan = Math.sin(a1 - a0);
    return 1 / (Math.sin(a1 - a) / (sinSpan * r0) + Math.sin(a - a0) / (sinSpan * r1));
  }

  function pointSegmentDistance(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function orient(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  }

  function segmentsCross(ax, ay, bx, by, cx, cy, dx, dy) {
    const o1 = orient(ax, ay, bx, by, cx, cy);
    const o2 = orient(ax, ay, bx, by, dx, dy);
    const o3 = orient(cx, cy, dx, dy, ax, ay);
    const o4 = orient(cx, cy, dx, dy, bx, by);
    return o1 * o2 < 0 && o3 * o4 < 0;
  }

  // Narrowest ring tooth width: minimum distance between the two flanks of each tooth.
  function ringToothMinWidth(cfg) {
    const prof = ringInnerProfile(cfg);
    const n = prof.angles.length;
    const pitch = TAU / cfg.R;
    let minWidth = Infinity;
    for (let k = 0; k < cfg.R; k += 1) {
      const center = k * pitch;
      const left = [];
      const right = [];
      for (let i = 0; i < n; i += 1) {
        const d = math.signedAngleDelta(prof.angles[i], center);
        if (Math.abs(d) > pitch / 2 + 1e-12) continue;
        const prev = (i + n - 1) % n;
        const next = (i + 1) % n;
        const dPrev = Math.max(1e-12, Math.abs(math.signedAngleDelta(prof.angles[i], prof.angles[prev])));
        const dNext = Math.max(1e-12, Math.abs(math.signedAngleDelta(prof.angles[next], prof.angles[i])));
        const slope = Math.max(
          Math.abs(prof.radii[i] - prof.radii[prev]) / dPrev,
          Math.abs(prof.radii[next] - prof.radii[i]) / dNext
        );
        if (slope < FLANK_SLOPE) continue;
        (d < 0 ? left : right).push(prof.points[i]);
      }
      for (let p = 0; p < left.length; p += 1) {
        for (let q = 0; q < right.length; q += 1) {
          const a = right[q];
          const b = right[Math.min(q + 1, right.length - 1)];
          minWidth = Math.min(minWidth, pointSegmentDistance(left[p][0], left[p][1], a[0], a[1], b[0], b[1]));
        }
      }
    }
    return minWidth;
  }

  // Minimum distance between the planet outline and the ring inner boundary over a set of
  // no-slip rolling poses, plus a count of poses where the two bodies overlap. Alternate
  // planet and ring point loops (for example outlines decoded from an exported STL) can be
  // audited with the same routine by passing planetPoints, ringPoints and a tolerance.
  function meshClearance(cfg, options) {
    const opts = options || {};
    const stepDeg = opts.stepDeg || 1;
    const startDeg = opts.startDeg || 0;
    const poses = opts.poses || Math.round(360 / stepDeg);
    const extraSpin = opts.extraSpin || 0;
    const tolerance = opts.tolerance == null ? 1e-9 : opts.tolerance;
    const planet = opts.planetPoints || planetProfile(cfg).points;
    const ringPoints = opts.ringPoints || ringInnerProfile(cfg).points;
    const ringCount = ringPoints.length;
    const reach = cfg.planetTipRadius + cfg.backlash + 1.0;
    const reachSquared = reach * reach;
    const n = planet.length;
    const px = new Float64Array(n);
    const py = new Float64Array(n);
    const near = [];
    let minClearance = Infinity;
    let minPoseDeg = startDeg;
    let intersections = 0;

    for (let p = 0; p < poses; p += 1) {
      const poseDeg = startDeg + p * stepDeg;
      const theta = poseDeg * Math.PI / 180;
      const pose = planetPose(cfg, theta);
      const spin = pose.spin + extraSpin;
      const cr = Math.cos(spin);
      const sr = Math.sin(spin);
      for (let i = 0; i < n; i += 1) {
        const vx = planet[i][0];
        const vy = planet[i][1];
        px[i] = pose.cx + vx * cr - vy * sr;
        py[i] = pose.cy + vx * sr + vy * cr;
      }
      near.length = 0;
      for (let i = 0; i < ringCount; i += 1) {
        const dx = ringPoints[i][0] - pose.cx;
        const dy = ringPoints[i][1] - pose.cy;
        if (dx * dx + dy * dy < reachSquared) near.push(i);
      }
      let overlap = false;
      for (let i = 0; i < n && !overlap; i += 1) {
        if (Math.hypot(px[i], py[i]) > ringInnerRadiusAt(cfg, Math.atan2(py[i], px[i])) + tolerance) overlap = true;
      }
      for (let q = 0; q < near.length && !overlap; q += 1) {
        const v = ringPoints[near[q]];
        const dx = v[0] - pose.cx;
        const dy = v[1] - pose.cy;
        if (Math.hypot(dx, dy) < planetRadiusAt(cfg, Math.atan2(dy, dx) - spin) - tolerance) overlap = true;
      }
      const edges = new Set();
      for (let q = 0; q < near.length; q += 1) {
        edges.add((near[q] + ringCount - 1) % ringCount);
        edges.add(near[q]);
      }
      const ringEdges = Array.from(edges);
      const mids = ringEdges.map(i => {
        const a = ringPoints[i];
        const b = ringPoints[(i + 1) % ringCount];
        return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2];
      });
      let best = minClearance;
      for (let i = 0; i < n; i += 1) {
        const i1 = (i + 1) % n;
        const mx = (px[i] + px[i1]) / 2;
        const my = (py[i] + py[i1]) / 2;
        const half = Math.hypot(px[i1] - px[i], py[i1] - py[i]) / 2;
        for (let e = 0; e < ringEdges.length; e += 1) {
          const mid = mids[e];
          if (Math.hypot(mid[0] - mx, mid[1] - my) - half - mid[2] > best) continue;
          const j = ringEdges[e];
          const c = ringPoints[j];
          const d = ringPoints[(j + 1) % ringCount];
          let distance;
          if (segmentsCross(px[i], py[i], px[i1], py[i1], c[0], c[1], d[0], d[1])) {
            distance = 0;
            overlap = true;
          } else {
            distance = Math.min(
              pointSegmentDistance(px[i], py[i], c[0], c[1], d[0], d[1]),
              pointSegmentDistance(px[i1], py[i1], c[0], c[1], d[0], d[1]),
              pointSegmentDistance(c[0], c[1], px[i], py[i], px[i1], py[i1]),
              pointSegmentDistance(d[0], d[1], px[i], py[i], px[i1], py[i1])
            );
          }
          if (distance < best) best = distance;
        }
      }
      if (overlap) intersections += 1;
      if (best < minClearance) {
        minClearance = best;
        minPoseDeg = poseDeg;
      }
    }
    return {
      poses,
      stepDeg,
      startDeg,
      extraSpin,
      minClearance,
      minPoseDeg,
      intersections,
      pass: intersections === 0 && minClearance > 0
    };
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

  function checkClearances(cfg, holes) {
    const circularPitch = Math.PI * cfg.module;
    const holeDiameter = cfg.penDiameter + cfg.clearance * 2;
    const boreDiameter = cfg.boreDiameter + cfg.clearance;
    const ringToothWidth = ringToothMinWidth(cfg);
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
        pass: cfg.backlash >= 0.30,
        value: cfg.backlash,
        limit: '>= 0.30 mm',
        message: 'minimum normal clearance between planet and ring on every flank at every pose'
      },
      {
        id: 'tooth-tip-width',
        pass: cfg.toothTipWidth >= cfg.minFeature,
        value: cfg.toothTipWidth,
        limit: '>= ' + cfg.minFeature + ' mm',
        message: 'planet tooth tip plateau is printable'
      },
      {
        id: 'tooth-root-width',
        pass: cfg.toothRootWidth >= cfg.minFeature,
        value: cfg.toothRootWidth,
        limit: '>= ' + cfg.minFeature + ' mm',
        message: 'planet tooth root plateau is printable'
      },
      {
        id: 'ring-tooth-width',
        pass: ringToothWidth >= cfg.minFeature,
        value: ringToothWidth,
        limit: '>= ' + cfg.minFeature + ' mm',
        message: 'derived ring teeth keep a printable minimum width between their flanks'
      },
      {
        id: 'tooth-height',
        pass: cfg.addendum + cfg.dedendum >= 1.4,
        value: cfg.addendum + cfg.dedendum,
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
      derived: { circularPitch, holeDiameter, boreDiameter, ringToothWidth }
    };
  }

  return {
    HOLE_ARC_SEGMENTS,
    cyclicToothPhase,
    trapezoidalToothFactor,
    planetOutline,
    planetProfile,
    planetPose,
    planetRadiusAt,
    outlinePointAt,
    dilatePolygon,
    ringInnerProfile,
    ringInnerRadiusAt,
    ringToothMinWidth,
    meshClearance,
    pointSegmentDistance,
    segmentsCross,
    makePenHoleLayout,
    checkClearances
  };
});
