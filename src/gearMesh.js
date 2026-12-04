(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./mesh'), require('./gearProfile'));
  } else root.GearMesh = factory(root.MeshTools, root.GearProfile);
})(typeof self !== 'undefined' ? self : globalThis, function (meshTools, gearProfile) {
  'use strict';

  function polarPoint(angleIndex, radiusIndex, z, angularSteps, radialStep) {
    const theta = (angleIndex % angularSteps) * Math.PI * 2 / angularSteps;
    const rho = radiusIndex * radialStep;
    return [rho * Math.cos(theta), rho * Math.sin(theta), z];
  }

  // Builds a closed extrusion of a polar raster region. Cells are complete annular
  // sectors; internal faces are omitted, yielding a deterministic single solid.
  function buildPolarSolid(options) {
    const angularSteps = options.angularSteps;
    const radialSteps = options.radialSteps;
    const maxRadius = options.maxRadius;
    const thickness = options.thickness;
    const include = options.include;
    if (!Number.isInteger(angularSteps) || angularSteps < 8) throw new Error('angularSteps must be >= 8');
    if (!Number.isInteger(radialSteps) || radialSteps < 2) throw new Error('radialSteps must be >= 2');
    if (!(maxRadius > 0) || !(thickness > 0)) throw new Error('maxRadius and thickness must be positive');

    const radialStep = maxRadius / radialSteps;
    const z0 = -thickness / 2;
    const z1 = thickness / 2;
    const mask = new Array(angularSteps);
    let cellCount = 0;
    for (let i = 0; i < angularSteps; i += 1) {
      mask[i] = new Uint8Array(radialSteps);
      const theta = (i + 0.5) * Math.PI * 2 / angularSteps;
      for (let j = 0; j < radialSteps; j += 1) {
        const rho = (j + 0.5) * radialStep;
        if (include(rho, theta, i, j)) {
          mask[i][j] = 1;
          cellCount += 1;
        }
      }
    }
    if (cellCount === 0) throw new Error('polar solid inclusion mask is empty');

    const builder = new meshTools.MeshBuilder();
    function vertex(angleIndex, radiusIndex, z) {
      const p = polarPoint(angleIndex, radiusIndex, z, angularSteps, radialStep);
      return builder.addVertex(p[0], p[1], p[2]);
    }

    for (let i = 0; i < angularSteps; i += 1) {
      const ip = (i + 1) % angularSteps;
      const im = (i + angularSteps - 1) % angularSteps;
      for (let j = 0; j < radialSteps; j += 1) {
        if (!mask[i][j]) continue;
        const v0 = vertex(i, j, z0);
        const v1 = vertex(ip, j, z0);
        const v2 = vertex(ip, j + 1, z0);
        const v3 = vertex(i, j + 1, z0);
        const v4 = vertex(i, j, z1);
        const v5 = vertex(ip, j, z1);
        const v6 = vertex(ip, j + 1, z1);
        const v7 = vertex(i, j + 1, z1);

        builder.addTriangle(v4, v5, v6);
        builder.addTriangle(v4, v6, v7);
        builder.addTriangle(v0, v3, v2);
        builder.addTriangle(v0, v2, v1);

        if (j === 0 || !mask[i][j - 1]) {
          builder.addTriangle(v0, v1, v5);
          builder.addTriangle(v0, v5, v4);
        }
        if (j === radialSteps - 1 || !mask[i][j + 1]) {
          builder.addTriangle(v2, v3, v7);
          builder.addTriangle(v2, v7, v6);
        }
        if (!mask[ip][j]) {
          builder.addTriangle(v1, v2, v6);
          builder.addTriangle(v1, v6, v5);
        }
        if (!mask[im][j]) {
          builder.addTriangle(v3, v0, v4);
          builder.addTriangle(v3, v4, v7);
        }
      }
    }

    const mesh = builder.finish();
    mesh.cellCount = cellCount;
    mesh.kind = options.kind || 'polar-solid';
    return mesh;
  }

  function buildPlanetMesh(cfg, holes) {
    const penHoles = holes || gearProfile.makePenHoleLayout(cfg);
    const boreRadius = cfg.boreDiameter / 2 + cfg.clearance / 2;
    return buildPolarSolid({
      kind: 'planet-gear',
      angularSteps: cfg.angularResolution,
      radialSteps: cfg.radialResolution,
      maxRadius: cfg.planetTipRadius,
      thickness: cfg.thickness,
      include: function (rho, theta) {
        if (rho <= boreRadius) return false;
        if (rho > gearProfile.planetRadiusAt(cfg, theta)) return false;
        return !gearProfile.pointInPenHoles(penHoles, rho, theta);
      }
    });
  }

  function buildRingMesh(cfg) {
    return buildPolarSolid({
      kind: 'ring-gear',
      angularSteps: cfg.angularResolution,
      radialSteps: cfg.radialResolution,
      maxRadius: cfg.ringOuterRadius,
      thickness: cfg.thickness,
      include: function (rho, theta) {
        return rho >= gearProfile.ringInnerRadiusAt(cfg, theta) && rho <= cfg.ringOuterRadius;
      }
    });
  }

  return { buildPolarSolid, buildPlanetMesh, buildRingMesh };
});
