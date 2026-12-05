'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

// The offline studio loads the source files as plain script tags. This Node-only check
// (no browser, no Chrome, no Playwright) loads them the same way, without CommonJS, and
// verifies that every module still registers its global and exposes the same API.
function loadScriptGlobals() {
  const context = { console, Math, Number, Object, Array, Float64Array, Uint8Array, Map, Set, Infinity };
  context.self = context;
  context.globalThis = context;
  vm.createContext(context);
  for (const file of ['math.js', 'spirograph.js', 'config.js', 'gearProfile.js', 'mesh.js', 'gearMesh.js', 'stl.js', 'svg.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'src', file), 'utf8'), context, { filename: file });
  }
  return context;
}

test('script-tag globals register without CommonJS and mirror the Node API', () => {
  const globals = loadScriptGlobals();
  for (const name of ['SpiroMath', 'SpirographMath', 'SpiroConfig', 'GearProfile', 'MeshTools', 'GearMesh', 'BinarySTL', 'SpiroSVG']) {
    assert.ok(globals[name], name + ' global is missing');
  }
  const cfg = globals.SpiroConfig.normalizeConfig({
    R: Number(72),
    r: Number(30),
    module: Number(1.75),
    penOffset: Number(12),
    backlash: Number(0.35),
    clearance: Number(0.25),
    thickness: Number(6),
    angularResolution: 720,
    envelopeStepDeg: 0.02
  });
  const holes = globals.GearProfile.makePenHoleLayout(cfg);
  assert.equal(holes.length, cfg.penHoleCount);
  let trace = 0;
  for (let i = 0; i < 360; i += 1) {
    const angle = i * Math.PI / 180;
    trace += globals.GearProfile.ringInnerRadiusAt(cfg, angle);
    trace += globals.GearProfile.planetRadiusAt(cfg, angle);
  }
  assert.ok(Number.isFinite(trace) && trace > 0);
  const planet = globals.GearMesh.buildPlanetMesh(cfg, holes);
  const ring = globals.GearMesh.buildRingMesh(cfg);
  assert.equal(globals.MeshTools.validateMesh(planet).pass, true);
  assert.equal(globals.MeshTools.validateMesh(ring).pass, true);
  assert.ok(globals.BinarySTL.encodeBinarySTL(ring, 'ring').byteLength > 84);
  assert.match(globals.SpiroSVG.gearSetSvg(cfg, holes), /Parametric ring and planet gear templates/);
});
