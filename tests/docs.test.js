'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

test('Instructables draft maintains CAD-render-only honesty boundary', () => {
  const guide = fs.readFileSync(path.join(root, 'INSTRUCTABLES_GUIDE.md'), 'utf8');
  assert.match(guide, /CAD-render-only/);
  assert.match(guide, /no claim/i);
  assert.doesNotMatch(guide, /I printed|we printed|print succeeded|tested on my printer|photograph of the printed/i);
  assert.doesNotMatch(guide, /[A-Z]:\\|\/home\/|\/Users\//);
});

test('OpenSCAD source is self-contained and exposes closure echo', () => {
  const scad = fs.readFileSync(path.join(root, 'scad', 'spirograph_lab.scad'), 'utf8');
  assert.notEqual(scad.charCodeAt(0), 0xfeff);
  assert.doesNotMatch(scad, /^\s*(use|include)\s*</m);
  assert.match(scad, /function gcd/);
  assert.match(scad, /echo\(str\("closure:/);
});
