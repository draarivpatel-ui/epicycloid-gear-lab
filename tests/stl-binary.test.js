'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { config, gearProfile, gearMesh, mesh, stl } = require('../src');

const distDir = path.resolve(__dirname, '..', 'dist');
const MIN_TOOTH_CLEARANCE = 0.30;

function shippedTag() {
  const cfg = config.normalizeConfig({});
  return 'R' + cfg.R + '-r' + cfg.r + '-m' + String(cfg.module).replace('.', 'p');
}

function readStl(name) {
  const file = path.join(distDir, name + '-' + shippedTag() + '.stl');
  const buffer = fs.readFileSync(file);
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
}

function sha256(bytes) {
  return crypto.createHash('sha256').update(Buffer.from(bytes)).digest('hex');
}

function loopMaxRadius(loop) {
  let max = 0;
  for (const p of loop) max = Math.max(max, Math.hypot(p[0], p[1]));
  return max;
}

function assertAuditedSolid(name, triangles) {
  const bytes = readStl(name);
  const header = new DataView(bytes).getUint32(80, true);
  assert.equal(bytes.byteLength, 84 + header * 50, name + ' byte length must match its triangle count');
  const decoded = stl.decodeBinarySTL(bytes, name);
  assert.equal(decoded.triangleCount, triangles);
  const report = mesh.validateMesh(decoded);
  assert.equal(report.pass, true, name + ': ' + report.errors.join('; '));
  assert.equal(report.stats.connectedComponents, 1, name + ' must be a single watertight shell');
  assert.equal(report.stats.boundaryEdges, 0);
  assert.equal(report.stats.nonmanifoldEdges, 0);
  assert.equal(report.warnings.length, 0);
  assert.ok(report.stats.volume > 0);
  const stats = mesh.printabilityStats(decoded);
  assert.equal(stats.zmin, 0, name + ' must sit on the print bed');
  assert.equal(stats.overhangAreaAbove45, 0);
  assert.equal(stats.downFacingAreaAboveBed, 0);
  assert.ok(stats.bedContactArea > 0);
  return { bytes, decoded, report, stats };
}

test('committed planet STL is one watertight shell bedded at zmin 0 with no overhang', () => {
  const cfg = config.normalizeConfig({});
  const solid = assertAuditedSolid('planet', 8612);
  assert.ok(Math.abs(solid.stats.zmax - cfg.thickness) < 1e-5);
  assert.ok(solid.stats.bedContactArea > 1000);
  const loops = mesh.outlineLoopsAtZ(solid.decoded, 0);
  assert.equal(loops.length, cfg.penHoleCount + 2);
});

test('committed ring STL is one watertight shell bedded at zmin 0 with no overhang', () => {
  const cfg = config.normalizeConfig({});
  const solid = assertAuditedSolid('ring', 14320);
  assert.ok(Math.abs(solid.stats.zmax - cfg.thickness) < 1e-5);
  assert.ok(solid.stats.bedContactArea > 1000);
  const loops = mesh.outlineLoopsAtZ(solid.decoded, 0);
  assert.equal(loops.length, 2);
});

test('committed planet and ring STL outlines keep the meshing clearance across 360 poses', () => {
  const cfg = config.normalizeConfig({});
  const planet = stl.decodeBinarySTL(readStl('planet'), 'planet');
  const ring = stl.decodeBinarySTL(readStl('ring'), 'ring');
  const planetLoops = mesh.outlineLoopsAtZ(planet, 0);
  const ringLoops = mesh.outlineLoopsAtZ(ring, 0);
  let outer = planetLoops[0];
  for (const loop of planetLoops) if (loopMaxRadius(loop) > loopMaxRadius(outer)) outer = loop;
  let inner = ringLoops[0];
  for (const loop of ringLoops) if (loopMaxRadius(loop) < loopMaxRadius(inner)) inner = loop;
  const planetOutline = outer.map(p => [p[0], p[1]]);
  const ringOutline = inner.map(p => [p[0], p[1]]);
  const report = gearProfile.meshClearance(cfg, {
    poses: 360,
    stepDeg: 1,
    planetPoints: planetOutline,
    ringPoints: ringOutline,
    tolerance: 1e-3
  });
  assert.equal(report.intersections, 0);
  assert.ok(report.minClearance >= MIN_TOOTH_CLEARANCE, 'decoded outline clearance ' + report.minClearance + ' mm at ' + report.minPoseDeg + ' deg');
});

test('committed STL files are byte-identical to a fresh deterministic generation', () => {
  const cfg = config.normalizeConfig({});
  const holes = gearProfile.makePenHoleLayout(cfg);
  const tag = shippedTag();
  const planet = stl.encodeBinarySTL(gearMesh.buildPlanetMesh(cfg, holes), 'planet-' + tag);
  const ring = stl.encodeBinarySTL(gearMesh.buildRingMesh(cfg), 'ring-' + tag);
  assert.equal(sha256(planet), sha256(readStl('planet')));
  assert.equal(sha256(ring), sha256(readStl('ring')));
});
