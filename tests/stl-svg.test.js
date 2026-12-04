'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { config, gearProfile, gearMesh, mesh, stl, svg } = require('../src');

function testConfig() {
  return config.normalizeConfig({
    R: 32,
    r: 20,
    module: 1.2,
    penOffset: 6.5,
    angularResolution: 144,
    radialResolution: 32
  });
}

function sha256(bytes) {
  return crypto.createHash('sha256').update(Buffer.from(bytes)).digest('hex');
}

test('planet STL mesh is manifold, connected, and positive-volume', () => {
  const cfg = testConfig();
  const holes = gearProfile.makePenHoleLayout(cfg);
  const planet = gearMesh.buildPlanetMesh(cfg, holes);
  const report = mesh.validateMesh(planet);
  assert.equal(report.pass, true, report.errors.join('; '));
  assert.equal(report.stats.connectedComponents, 1);
  assert.ok(report.stats.volume > 0);
});

test('ring STL mesh is manifold, connected, and positive-volume', () => {
  const cfg = testConfig();
  const ring = gearMesh.buildRingMesh(cfg);
  const report = mesh.validateMesh(ring);
  assert.equal(report.pass, true, report.errors.join('; '));
  assert.equal(report.stats.connectedComponents, 1);
  assert.ok(report.stats.volume > 0);
});

test('binary STL encoding has exact byte length, triangle count, and deterministic hash', () => {
  const cfg = testConfig();
  const holes = gearProfile.makePenHoleLayout(cfg);
  const planetA = gearMesh.buildPlanetMesh(cfg, holes);
  const planetB = gearMesh.buildPlanetMesh(cfg, holes);
  const bytesA = stl.encodeBinarySTL(planetA, 'deterministic-planet');
  const bytesB = stl.encodeBinarySTL(planetB, 'deterministic-planet');
  assert.equal(bytesA.byteLength, stl.stlByteLength(planetA));
  assert.equal(new DataView(bytesA).getUint32(80, true), planetA.triangleCount);
  assert.equal(sha256(bytesA), sha256(bytesB));
});

test('SVG curve export is deterministic and uses millimetre units', () => {
  const cfg = testConfig();
  const scale = cfg.module / 2;
  const dTeeth = cfg.penOffset / scale;
  const a = svg.curveSvg(cfg.R, cfg.r, dTeeth, 'hypocycloid', { scale, steps: 128 });
  const b = svg.curveSvg(cfg.R, cfg.r, dTeeth, 'hypocycloid', { scale, steps: 128 });
  assert.equal(a, b);
  assert.match(a, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(a, /width="[0-9.]+mm"/);
  assert.match(a, /<path d="M /);
});

test('SVG gear template export is deterministic and contains both gear paths plus holes', () => {
  const cfg = testConfig();
  const holes = gearProfile.makePenHoleLayout(cfg);
  const a = svg.gearSetSvg(cfg, holes);
  const b = svg.gearSetSvg(cfg, holes);
  assert.equal(a, b);
  assert.equal((a.match(/<path d=/g) || []).length, holes.length + 3);
  assert.match(a, /Parametric ring and planet gear templates/);
});
