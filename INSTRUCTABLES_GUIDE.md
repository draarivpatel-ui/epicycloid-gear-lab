# Draft Instructables Guide: Parametric Epicycloid & Hypocycloid Spirograph Gear-Train Lab

> **Publication status and honesty boundary:** This is a CAD-render-only draft for a future Instructables "Made with Math" entry. It deliberately makes **no claim** that any physical copy has been printed, assembled, photographed, measured, or tested. All geometry statements are computational unless explicitly marked as a required user verification step. This draft contains no personal information and no machine-specific file paths.

## Contest concept

**Working title:** Parametric Epicycloid & Hypocycloid Spirograph Gear-Train Lab

**Deadline noted for planning:** January 25, 2027

**One-sentence summary:** Turn integer gear ratios into living mathematics: generate a parametric internal ring gear and planet gear, watch exact no-slip rolling kinematics close a hypotrochoid after `r/gcd(R,r)` revolutions, and export deterministic STL/SVG artifacts for fabrication-oriented inspection.

## Why this is "Made with Math"

A spirograph is not just a decorative curve. It is a visible proof of number theory:

```text
g = gcd(R, r)
petals or lobes    = R / g
revolutions needed = r / g
```

The greatest common divisor controls symmetry. A coprime pair explores maximum complexity before closing; a pair with a large common factor closes early. Readers can change two integers and immediately see number theory become motion.

## Learning outcomes

Readers will be able to:

1. Derive hypotrochoid and epitrochoid equations from rolling-without-slipping constraints.
2. Explain why `R/gcd(R,r)` counts petals and `r/gcd(R,r)` counts planet revolutions to closure.
3. Identify the exact cusp condition `d = r` in tooth-count pitch-radius units.
4. Relate gear module, tooth count, pitch radius, backlash, and printable feature size.
5. Generate and validate manifold STL geometry locally without cloud services.
6. Inspect deterministic SVG templates and computational validation reports before deciding whether to fabricate.

## Materials and tools

### Required for the digital lab

- A computer running a modern browser
- Node.js 20 or newer
- OpenSCAD 2021.01 or newer

### Optional for reader-directed fabrication

- FDM printer and filament selected by the reader
- Slicer software
- Pen or pencil selected by the reader
- Calipers for independent dimensional inspection

No brand, store, printer model, or filament performance is endorsed or claimed here.

## Step 1: Derive the curve

For inside rolling, place the fixed ring center at the origin. Let `R` and `r` be tooth counts. Because all teeth share the same module, tooth counts are proportional to pitch radii and can be used as dimensionless radii in the curve equations.

The planet center travels on a circle of radius `R-r`. No-slip rolling makes the planet spin by the ratio `(R-r)/r`. A pen at dimensionless radial offset `d` traces:

```text
x(t) = (R-r) cos(t) + d cos(((R-r)/r)t)
y(t) = (R-r) sin(t) - d sin(((R-r)/r)t)
```

For outside rolling, the center radius is `R+r`, and the epitrochoid is:

```text
x(t) = (R+r) cos(t) - d cos(((R+r)/r)t)
y(t) = (R+r) sin(t) - d sin(((R+r)/r)t)
```

**Suggested CAD-render figure:** side-by-side annotated diagrams of the pitch circles, planet center, contact point, spin angle, and pen vector. Use a CAD or browser-studio render; do not use a physical photo unless actually made later.

## Step 2: Prove closure with GCD

The curve closes when both the orbital angle and the planet spin angle complete integer turns. The least positive solution is controlled by:

```text
g = gcd(R, r)
closure parameter = 2πr/g
```

During that interval, the curve has:

```text
R/g lobes or petals
```

and the planet makes:

```text
r/g revolutions
```

Examples readers can try:

| R | r | gcd | Petals | Revolutions |
|---:|---:|----:|-------:|------------:|
| 72 | 30 | 6 | 12 | 5 |
| 35 | 8 | 1 | 35 | 8 |
| 96 | 36 | 12 | 8 | 3 |

**Interactive prompt:** Ask readers which pair closes sooner and why. The answer is not simply "the smaller gear"; the common divisor matters.

## Step 3: Understand cusps

A true cusped hypocycloid or epicycloid occurs when the pen lies exactly on the planet pitch circle:

```text
d = r
```

in tooth-count units. If `d < r`, the curve is a smooth hypotrochoid/epitrochoid inside the pitch-circle envelope; if `d > r`, loops can appear. In millimetres:

```text
d_teeth = 2 d_mm / module
```

This unit conversion is a useful teaching moment: the CAD model lives in millimetres, while the elegant closure equations live in tooth-count units.

## Step 4: Generate the gear-train geometry

The project contains two independent ways to inspect the same parametric design intent:

1. **OpenSCAD source** for parametric CAD inspection and rendering.
2. **Pure JavaScript generator** for deterministic binary STL files and validation reports.

Typical local generation command:

```sh
node scripts/generate.js --out=dist --R=72 --r=30 --module=1.75 --penOffset=12 --backlash=0.35 --clearance=0.25
```

The user may choose another output directory. This guide intentionally does not prescribe a machine-specific absolute path. The binary STL parts and manifest for the default configuration are also committed under `dist/`.

## Step 5: Inspect the printable features

The generator gives the planet trapezoidal tooth tip and root plateaus rather than knife-edge ideal teeth. This choice makes feature widths explicit and inspectable. The ring is then derived from the planet: its inner boundary is the complement of the region the planet sweeps while rolling without slip, with the planet grown by the backlash radius. The pair therefore keeps at least the backlash clearance on every flank at every rolling pose by construction. Important dimensions include:

- gear module `m`;
- addendum and dedendum;
- planet tip plateau fraction;
- planet root plateau fraction;
- backlash allowance, which is the guaranteed minimum normal clearance between the two parts;
- ring rim width;
- center bore clearance;
- pen-opening clearance.

The JavaScript STL mesh represents pen openings as curved trapezoids: radial sides with circular-arc ends in polar coordinates. This is intentional and disclosed; the openings are not represented as perfect Euclidean cylinders in the JavaScript polygon mesh. Both parts are extruded from `z = 0`, so they lie flat on the print bed.

**Reader verification step:** Inspect the generated STL in a slicer. Confirm that tooth plateaus, bore, ring rim, and pen openings slice as continuous features on the selected printer profile. Do not assume computational clearance validation guarantees a physical fit.

## Step 6: Run deterministic self-checks

The automated test suite checks:

- exact GCD/LCM closure arithmetic;
- hypocycloid and epicycloid closure at the predicted parameter;
- no-slip rolling kinematics;
- exact cusp conditions;
- backlash and clearance lower bounds;
- zero interpenetration and a minimum tooth clearance of at least 0.30 mm between the planet and the ring across 360 and 1440 no-slip rolling poses;
- a tooth-phase scan showing that only the assembled phase and its backlash play are overlap-free;
- direct decoding of the committed binary STL files;
- manifold edge incidence;
- absence of boundary edges;
- one connected mesh body;
- positive signed mesh volume;
- bed contact at `zmin = 0` with no unsupported overhang steeper than 45 degrees;
- deterministic binary STL bytes; and
- deterministic SVG bytes.

Run:

```sh
node --test tests
```

A passing report is computational evidence about the generated mesh, not a fabricated physical-print claim.

## Step 7: Animate the math studio

The offline HTML5 Canvas studio displays:

- the fixed ring;
- the rolling planet;
- center bore and pen openings;
- no-slip planet rotation;
- the developing red curve;
- full faint closure preview;
- exact closure facts; and
- cusp status.

The studio can export SVG templates and validated STL files locally. It does not contact a CDN or cloud rendering service.

**Suggested CAD-render figure:** capture the browser canvas at several fractions of closure, such as 0%, 25%, 50%, and 100%, and label them as software renders.

## Step 8: Compare integer ratios

A strong Instructables entry can present a table or grid of CAD-rendered curves for several ratios. Readers can predict first, then render:

- coprime versus non-coprime tooth counts;
- small versus large `gcd`;
- pen inside versus exactly on the pitch circle;
- inside rolling versus outside rolling.

Every figure should be labeled as a CAD/software render unless a real experiment is later performed and documented accurately.

## Step 9: Optional reader-directed fabrication

If a reader chooses to fabricate the design, the honest workflow is:

1. Generate STL locally.
2. Read the manifest validation report.
3. Inspect the mesh in a slicer.
4. Select printer-specific orientation and settings.
5. Print a small clearance test before committing to a full set.
6. Measure the printed result independently.
7. Adjust clearance, backlash, or module based on measurement.
8. Record only observations that actually occurred.

This guide does not provide print-time promises, dimensional-fit promises, or photographic evidence because no physical print claim is part of this draft.

## Step 10: Attribution and reproducibility

A reproducible figure caption should include:

```text
R, r, module, pen offset, backlash, clearance, software version, and whether the image is a CAD render or a physical experiment.
```

The generated manifest already records the numerical configuration and validation output. This makes the mathematical claim auditable and prevents accidental overclaiming.

## Draft conclusion

The gear train turns abstract number theory into motion. The GCD is not a footnote; it is the visible symmetry count. Closure is not a numerical accident; it is exact integer arithmetic. By keeping generation local, deterministic, and validated, the project gives readers a transparent path from equation to mesh while maintaining a strict boundary between computational evidence and physical fabrication claims.

## Pre-publication checklist

Before any future publication, verify every item again:

- [ ] All images are labeled as CAD/software renders unless they are genuine physical photos.
- [ ] No sentence asserts successful fabrication unless it actually occurred and is documented.
- [ ] No personal information appears in images, manifests, metadata, or captions.
- [ ] No machine-specific absolute file paths appear in the published text.
- [ ] The exact software and parameter set is stated for each figure.
- [ ] Nothing has been automatically registered, uploaded, submitted, or entered.
