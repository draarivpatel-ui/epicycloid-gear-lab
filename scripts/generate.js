#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const lab = require('../src');

function usage() {
  console.log('Usage: node scripts/generate.js [--out=dist] [--R=72] [--r=30] [--module=1.25] [--penOffset=12]');
  console.log('Additional numeric options: backlash clearance thickness rimWidth boreDiameter penDiameter penHoleCount angularResolution radialResolution');
}

function parseArgs(argv) {
  const out = { out: 'dist' };
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') return { help: true };
    if (!arg.startsWith('--')) throw new Error('Unexpected argument: ' + arg);
    const eq = arg.indexOf('=');
    if (eq < 0) throw new Error('Expected --key=value: ' + arg);
    const key = arg.slice(2, eq);
    const value = arg.slice(eq + 1);
    if (key === 'out') out.out = value;
    else out[key] = Number(value);
  }
  return out;
}

function bufferFromArrayBuffer(arrayBuffer) {
  return Buffer.from(new Uint8Array(arrayBuffer));
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }
  const cfg = lab.config.normalizeConfig(args);
  const outDir = path.resolve(process.cwd(), args.out || 'dist');
  fs.mkdirSync(outDir, { recursive: true });

  const holes = lab.gearProfile.makePenHoleLayout(cfg);
  const clearanceReport = lab.gearProfile.checkClearances(cfg, holes);
  const planet = lab.gearMesh.buildPlanetMesh(cfg, holes);
  const ring = lab.gearMesh.buildRingMesh(cfg);
  const planetValidation = lab.mesh.validateMesh(planet);
  const ringValidation = lab.mesh.validateMesh(ring);

  const tag = 'R' + cfg.R + '-r' + cfg.r + '-m' + String(cfg.module).replace('.', 'p');
  const planetStl = lab.stl.encodeBinarySTL(planet, 'planet-' + tag);
  const ringStl = lab.stl.encodeBinarySTL(ring, 'ring-' + tag);
  fs.writeFileSync(path.join(outDir, 'planet-' + tag + '.stl'), bufferFromArrayBuffer(planetStl));
  fs.writeFileSync(path.join(outDir, 'ring-' + tag + '.stl'), bufferFromArrayBuffer(ringStl));

  const scale = cfg.module / 2;
  const dTeeth = cfg.penOffset / scale;
  fs.writeFileSync(path.join(outDir, 'hypocycloid-' + tag + '.svg'), lab.svg.curveSvg(cfg.R, cfg.r, dTeeth, 'hypocycloid', { scale }));
  fs.writeFileSync(path.join(outDir, 'epicycloid-' + tag + '.svg'), lab.svg.curveSvg(cfg.R, cfg.r, dTeeth, 'epicycloid', { scale }));
  fs.writeFileSync(path.join(outDir, 'gear-templates-' + tag + '.svg'), lab.svg.gearSetSvg(cfg, holes));

  const manifest = {
    generator: 'epicycloid-gear-lab deterministic local generator',
    configuration: cfg,
    penHoles: holes,
    clearanceReport,
    artifacts: {
      planetStl: 'planet-' + tag + '.stl',
      ringStl: 'ring-' + tag + '.stl',
      hypocycloidSvg: 'hypocycloid-' + tag + '.svg',
      epicycloidSvg: 'epicycloid-' + tag + '.svg',
      gearTemplatesSvg: 'gear-templates-' + tag + '.svg'
    },
    validation: {
      planet: planetValidation,
      ring: ringValidation,
      pass: clearanceReport.pass && planetValidation.pass && ringValidation.pass
    }
  };
  fs.writeFileSync(path.join(outDir, 'manifest-' + tag + '.json'), JSON.stringify(manifest, null, 2) + '\n');

  console.log('Wrote artifacts to ' + outDir);
  console.log('planet triangles=' + planet.triangleCount + ' volume=' + planetValidation.stats.volume.toFixed(4) + ' mm^3 valid=' + planetValidation.pass);
  console.log('ring triangles=' + ring.triangleCount + ' volume=' + ringValidation.stats.volume.toFixed(4) + ' mm^3 valid=' + ringValidation.pass);
  console.log('clearance checks pass=' + clearanceReport.pass);
  if (!manifest.validation.pass) {
    for (const err of planetValidation.errors.concat(ringValidation.errors)) console.error(err);
    process.exitCode = 2;
  }
}

try {
  main();
} catch (err) {
  console.error(err && err.message ? err.message : err);
  process.exitCode = 1;
}
