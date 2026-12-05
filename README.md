# Parametric Epicycloid & Hypocycloid Spirograph Gear-Train Lab

A complete, local-only, zero-runtime-dependency math studio and geometry generator for a printable spirograph gear train. It combines:

- exact hypocycloid/epicycloid closure math;
- a parametric OpenSCAD model;
- a pure-JavaScript polygon-prism solid mesher;
- deterministic binary STL export;
- deterministic SVG curve and gear-template export;
- manifold, positive-volume, connectedness, meshing-clearance, backlash, clearance, and FDM feature-size self-checks;
- an offline HTML5 Canvas animation studio; and
- a `node --test` deterministic test suite.

This repository does not use npm packages, CDNs, network APIs, analytics, or external runtime services.

## Mathematical core

Tooth counts are dimensionless in the parametric curve equations because pitch radius is proportional to tooth count for a fixed module `m`.

For a planet of tooth count `r` rolling inside a fixed ring of tooth count `R`, the hypotrochoid traced by a pen at dimensionless radial offset `d` is:

```text
x(t) = (R-r) cos(t) + d cos(((R-r)/r)t)
y(t) = (R-r) sin(t) - d sin(((R-r)/r)t)
```

For outside rolling, the epitrochoid is:

```text
x(t) = (R+r) cos(t) - d cos(((R+r)/r)t)
y(t) = (R+r) sin(t) - d sin(((R+r)/r)t)
```

Closure is exact:

```text
g = gcd(R, r)
petals or lobes        = R / g
planet revolutions     = r / g
parameter interval     = 0 <= t <= 2πr/g
```

A true cusped hypocycloid/epicycloid occurs when the pen lies exactly on the planet pitch circle, `d = r` in tooth-count units. In millimetres, the dimensionless pen offset is `d = 2 d_mm / m`.

## Repository layout

```text
src/                    dependency-free shared math, geometry, mesh, STL, SVG code
web/index.html          offline HTML5 Canvas studio
web/app.js              animation, UI, browser-side STL/SVG export
web/styles.css          studio styling
scad/spirograph_lab.scad parametric OpenSCAD source
scripts/generate.js     command-line deterministic artifact generator
scripts/serve.js        optional localhost static server
dist/                   committed binary STL parts and validation manifest for the default configuration
tests/                  node:test suite
INSTRUCTABLES_GUIDE.md  CAD-render-only draft guide
```

## Requirements

- Node.js 20 or newer for tests and command-line generation.
- OpenSCAD 2021.01 or newer if you want to inspect or render the `.scad` source.
- A modern browser for the local studio. No internet connection is required.

## Run the tests

```sh
npm test
```

Equivalent direct command:

```sh
node --test tests
```

The suite covers GCD/LCM closure arithmetic, curve closure, no-slip rolling kinematics, cusp conditions, backlash/clearance bounds, deterministic mesh generation, manifoldness, positive volume, connectedness, zero interpenetration and minimum tooth clearance across 360 and 1440 no-slip rolling poses, a tooth-phase scan, direct decoding of the committed binary STL files (single watertight shell, `zmin = 0`, bed contact, overhang area), binary STL encoding, and deterministic SVG output.

## Generate STL and SVG artifacts

```sh
node scripts/generate.js --out=dist
```

Example with custom parameters:

```sh
node scripts/generate.js --out=dist --R=72 --r=30 --module=1.75 --penOffset=12 --backlash=0.35 --clearance=0.25
```

Generated files include:

- `planet-....stl`
- `ring-....stl`
- `hypocycloid-....svg`
- `epicycloid-....svg`
- `gear-templates-....svg`
- `manifest-....json`

The command exits nonzero if a clearance or mesh self-check fails, or if the planet and ring interpenetrate at any of 360 rolling poses. The manifest records the complete configuration, validation statistics, triangle counts, edge checks, bed contact and overhang areas, positive signed volumes, and the minimum tooth clearance.

The binary STL parts and the manifest for the default configuration (`R = 72`, `r = 30`, `m = 1.75 mm`) are committed under `dist/` so the printable geometry is available directly from the repository.

## Use the offline studio

Either open `web/index.html` directly in a browser or run:

```sh
node scripts/serve.js
```

Then use the localhost address printed by the server. The studio can:

- edit `R`, `r`, `m`, pen offset, backlash, clearance, thickness, curve mode, and mesh quality;
- display exact GCD/LCM closure facts and cusp status;
- animate the no-slip rolling planet;
- draw the developing hypocycloid or epicycloid trace;
- export SVG curve and gear templates; and
- export browser-generated binary STL files after local mesh validation.

## OpenSCAD

Open `scad/spirograph_lab.scad` in OpenSCAD. Set the `part` variable near the top:

- `assembly` — ring and planet in meshing position;
- `planet` — planet gear only;
- `ring` — ring gear only;
- `print_plate` — separated layout for slicer-oriented inspection.

The OpenSCAD version uses the same trapezoidal planet teeth and derives the ring the same way, by subtracting the planet swept through its rolling motion with a backlash offset. It also mirrors the curved-trapezoid pen openings, deterministic bore/pen clearance allowances, ring rim allowance, and closure echo calculations.

## Geometry and validation notes

The planet is a trapezoidal tooth polygon. The ring is not an independent profile: its inner boundary is the complement of the region the planet sweeps while rolling without slip, with the planet dilated by the `backlash` radius. The two parts therefore clear each other by at least the backlash on every flank at every rolling pose, by construction rather than by tuning. The total circular play of the assembled pair is approximately twice the backlash. For the default configuration the measured minimum tooth clearance over 1440 poses is about 0.34 mm, the narrowest ring tooth is about 1.87 mm wide, and the ring is about 146 mm in diameter.

The JavaScript mesher extrudes exact polygons from `z = 0` to the configured thickness, so every part sits flat on the print bed with real planar bed contact and no downward-facing faces above the bed. Pen openings are curved trapezoids with radial sides and circular-arc ends. The validator checks that every welded edge is incident to exactly two oppositely oriented triangles, that no boundary edges remain, that all triangles form one connected body, and that signed volume is positive.

Physical printing depends on printer calibration, material, slicer orientation, nozzle diameter, and user judgment. Computational validation is necessary but not sufficient for a successful print; inspect the STL in a slicer before fabrication.

## Honesty and scope

This project is CAD-render-only in its current form. No physical print result is claimed in the documentation or guide. No personal information is embedded in generated artifacts. The project does not register, upload, deploy, or submit anything.
