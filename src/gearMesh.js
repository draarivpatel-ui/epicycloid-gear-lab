(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./math'), require('./mesh'), require('./gearProfile'));
  } else root.GearMesh = factory(root.SpiroMath, root.MeshTools, root.GearProfile);
})(typeof self !== 'undefined' ? self : globalThis, function (math, meshTools, gearProfile) {
  'use strict';

  const TAU = Math.PI * 2;
  const GRID_TOLERANCE = 1e-7;
  const CELL_TOLERANCE = 1e-6;

  function polar(radius, angle) {
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  }

  // Wall along a boundary edge p -> q, traversed with the body on its left.
  function emitWall(builder, p, q, z0, z1) {
    const p0 = builder.addVertex(p[0], p[1], z0);
    const q0 = builder.addVertex(q[0], q[1], z0);
    const q1 = builder.addVertex(q[0], q[1], z1);
    const p1 = builder.addVertex(p[0], p[1], z1);
    builder.addTriangle(p0, q0, q1);
    builder.addTriangle(p0, q1, p1);
  }

  // Top and bottom faces of one counter-clockwise cap triangle.
  function emitCap(builder, a, b, c, z0, z1) {
    const a0 = builder.addVertex(a[0], a[1], z0);
    const b0 = builder.addVertex(b[0], b[1], z0);
    const c0 = builder.addVertex(c[0], c[1], z0);
    const a1 = builder.addVertex(a[0], a[1], z1);
    const b1 = builder.addVertex(b[0], b[1], z1);
    const c1 = builder.addVertex(c[0], c[1], z1);
    builder.addTriangle(a1, b1, c1);
    builder.addTriangle(a0, c0, b0);
  }

  function sortedUnique(values, tolerance) {
    const sorted = values.slice().sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < sorted.length; i += 1) {
      if (!out.length || sorted[i] - out[out.length - 1] > tolerance) out.push(sorted[i]);
    }
    return out;
  }

  // Polar grid for the planet web: angular lines at every outline vertex and every pen
  // opening arc station, radial lines at the bore and at both ends of every opening.
  function planetGrid(cfg, holes) {
    const profile = gearProfile.planetProfile(cfg);
    const angles = profile.angles.slice();
    const segments = gearProfile.HOLE_ARC_SEGMENTS;
    for (let h = 0; h < holes.length; h += 1) {
      const hole = holes[h];
      const a0 = hole.centerAngle - hole.angularWidth / 2;
      const a1 = hole.centerAngle + hole.angularWidth / 2;
      for (let s = 0; s <= segments; s += 1) angles.push(math.normalizeAngle(a0 + (a1 - a0) * s / segments));
    }
    const radii = [cfg.boreDiameter / 2 + cfg.clearance / 2];
    for (let h = 0; h < holes.length; h += 1) {
      radii.push(holes[h].centerRadius - holes[h].radialWidth / 2);
      radii.push(holes[h].centerRadius + holes[h].radialWidth / 2);
    }
    return {
      profile,
      angles: sortedUnique(angles, GRID_TOLERANCE),
      levels: sortedUnique(radii, GRID_TOLERANCE)
    };
  }

  function cellInsideOpening(hole, angleA, angleB, lowRadius, highRadius) {
    const half = hole.angularWidth / 2 + CELL_TOLERANCE;
    if (Math.abs(math.signedAngleDelta(angleA, hole.centerAngle)) > half) return false;
    if (Math.abs(math.signedAngleDelta(angleB, hole.centerAngle)) > half) return false;
    if (lowRadius < hole.centerRadius - hole.radialWidth / 2 - CELL_TOLERANCE) return false;
    return highRadius <= hole.centerRadius + hole.radialWidth / 2 + CELL_TOLERANCE;
  }

  function buildPlanetMesh(cfg, holes) {
    const penHoles = holes || gearProfile.makePenHoleLayout(cfg);
    const grid = planetGrid(cfg, penHoles);
    const angles = grid.angles;
    const levels = grid.levels;
    const n = angles.length;
    const levelCount = levels.length;
    const excluded = new Uint8Array(n * levelCount);
    for (let c = 0; c < n; c += 1) {
      const c1 = (c + 1) % n;
      for (let k = 0; k < levelCount; k += 1) {
        const high = k === levelCount - 1 ? Infinity : levels[k + 1];
        for (let h = 0; h < penHoles.length; h += 1) {
          if (cellInsideOpening(penHoles[h], angles[c], angles[c1], levels[k], high)) {
            excluded[c * levelCount + k] = 1;
            break;
          }
        }
      }
    }

    const z0 = 0;
    const z1 = cfg.thickness;
    const builder = new meshTools.MeshBuilder();
    const top = levelCount - 1;
    for (let c = 0; c < n; c += 1) {
      const c1 = (c + 1) % n;
      const cPrev = (c + n - 1) % n;
      const angleA = angles[c];
      const angleB = angles[c1];
      for (let k = 0; k < levelCount; k += 1) {
        if (excluded[c * levelCount + k]) continue;
        const bottom = polar(levels[k], angleA);
        const bottomNext = polar(levels[k], angleB);
        let outerNext;
        let outer;
        if (k === top) {
          outer = gearProfile.outlinePointAt(grid.profile, angleA);
          outerNext = gearProfile.outlinePointAt(grid.profile, angleB);
        } else {
          outerNext = polar(levels[k + 1], angleB);
          outer = polar(levels[k + 1], angleA);
        }
        emitCap(builder, bottom, outer, outerNext, z0, z1);
        emitCap(builder, bottom, outerNext, bottomNext, z0, z1);
        if (excluded[cPrev * levelCount + k]) emitWall(builder, bottom, outer, z0, z1);
        if (k === top || excluded[c * levelCount + k + 1]) emitWall(builder, outer, outerNext, z0, z1);
        if (excluded[c1 * levelCount + k]) emitWall(builder, outerNext, bottomNext, z0, z1);
        if (k === 0 || excluded[c * levelCount + k - 1]) emitWall(builder, bottomNext, bottom, z0, z1);
      }
    }
    const mesh = builder.finish();
    mesh.kind = 'planet-gear';
    return mesh;
  }

  // Side of the body for the counter-clockwise inner edge k -> k+1 of the ring: 'minus'
  // means the body lies towards smaller angles (a flank rising with angle), 'plus' means
  // larger angles (a flank falling with angle), null means the edge is arc-like.
  function ringEdgeSide(inner, radii, k) {
    const k1 = (k + 1) % inner.length;
    const dx = inner[k1][0] - inner[k][0];
    const dy = inner[k1][1] - inner[k][1];
    const ratio = (radii[k1] - radii[k]) / (Math.hypot(dx, dy) || 1);
    if (ratio < -0.25) return 'plus';
    if (ratio > 0.25) return 'minus';
    return null;
  }

  // Outer vertex count chosen so one outer edge never spans both a 'plus' flank and a
  // following 'minus' flank, which keeps every cap section to at most two fan runs.
  function ringOuterCount(inner, radii, angles) {
    const n = inner.length;
    const groups = [];
    for (let k = 0; k < n; k += 1) {
      const side = ringEdgeSide(inner, radii, k);
      if (!side) continue;
      const a0 = angles[k];
      const a1 = (k + 1) % n === 0 ? TAU : angles[k + 1];
      const last = groups[groups.length - 1];
      if (last && last.side === side && Math.abs(a0 - last.end) < 1e-9) last.end = a1;
      else groups.push({ side, start: a0, end: a1 });
    }
    let minSwitchGap = Infinity;
    for (let g = 0; g < groups.length; g += 1) {
      const current = groups[g];
      const next = groups[(g + 1) % groups.length];
      if (current.side !== 'plus' || next.side !== 'minus') continue;
      let gap = next.start - current.end;
      if (gap < 0) gap += TAU;
      if (gap > 0 && gap < minSwitchGap) minSwitchGap = gap;
    }
    const spacing = Math.min(TAU / 96, minSwitchGap / 2);
    return Math.max(96, Math.ceil(TAU / spacing - 1e-9));
  }

  function buildRingMesh(cfg) {
    const profile = gearProfile.ringInnerProfile(cfg);
    const inner = profile.points;
    const radii = profile.radii;
    const angles = profile.angles;
    const n = inner.length;
    const outerCount = ringOuterCount(inner, radii, angles);
    const outer = [];
    for (let j = 0; j < outerCount; j += 1) outer.push(polar(cfg.ringOuterRadius, j * TAU / outerCount));

    const z0 = 0;
    const z1 = cfg.thickness;
    const builder = new meshTools.MeshBuilder();
    let firstInner = 0;
    for (let j = 0; j < outerCount; j += 1) {
      const j1 = (j + 1) % outerCount;
      const phi = j * TAU / outerCount;
      while (firstInner < n && angles[firstInner] < phi - 1e-12) firstInner += 1;
      const start = firstInner;
      let next = firstInner;
      const phiNext = (j + 1) * TAU / outerCount;
      while (next < n && angles[next] < phiNext - 1e-12) next += 1;
      const end = next;
      let plusStart = -1;
      for (let k = start; k < end; k += 1) {
        const side = ringEdgeSide(inner, radii, k);
        if (side === 'plus' && plusStart === -1) plusStart = k;
        else if (side === 'minus' && plusStart !== -1) {
          throw new Error('ring cap section spans opposing flanks; increase the outer vertex count');
        }
      }
      const minusEnd = plusStart === -1 ? end : plusStart;
      for (let k = start; k < minusEnd; k += 1) emitCap(builder, outer[j], inner[(k + 1) % n], inner[k], z0, z1);
      for (let k = plusStart; k >= 0 && k < end; k += 1) emitCap(builder, outer[j1], inner[(k + 1) % n], inner[k], z0, z1);
      let closing;
      if (minusEnd > start) closing = plusStart === -1 ? inner[end % n] : inner[plusStart];
      else closing = inner[start % n];
      emitCap(builder, outer[j], outer[j1], closing, z0, z1);
    }
    for (let i = 0; i < n; i += 1) emitWall(builder, inner[(i + 1) % n], inner[i], z0, z1);
    for (let j = 0; j < outerCount; j += 1) emitWall(builder, outer[j], outer[(j + 1) % outerCount], z0, z1);
    const mesh = builder.finish();
    mesh.kind = 'ring-gear';
    return mesh;
  }

  return { buildPlanetMesh, buildRingMesh, planetGrid };
});
