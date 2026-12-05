// Parametric Epicycloid & Hypocycloid Spirograph Gear-Train Lab
// OpenSCAD CAD source. Render with OpenSCAD 2021.01 or newer; no external libraries.
//
// The ring tooth spaces are derived by sweeping the planet through its no-slip rolling
// motion while it is grown by the backlash radius. That sweep is many boolean operations,
// so rendering the ring or the assembly is slow. scripts/generate.js builds the same
// geometry and is the verified export path for STL files.

part = "assembly"; // "assembly", "planet", "ring", or "print_plate"
R = 72;             // fixed internal ring teeth
r = 30;             // planet gear teeth
module_mm = 1.75;   // gear module, millimetres per tooth geometry
pen_offset = 12;    // primary pen radial offset from planet center, mm
backlash = 0.35;    // minimum normal clearance between planet and ring on every flank
clearance = 0.25;
thickness = 6;
rim_width = 8;
bore_diameter = 4.2;
pen_diameter = 3.2;
pen_hole_count = 5;
tip_fraction = 0.33;
root_fraction = 0.40;
steps = 360;
sweep_steps = 40;       // planet poses per ring pitch used to derive the ring tooth spaces
hole_arc_steps = 12;

function gcd(a, b) = b == 0 ? a : gcd(b, a % b);
function clamp(x, lo, hi) = min(hi, max(lo, x));

ring_pitch = module_mm * R / 2;
planet_pitch = module_mm * r / 2;
center_distance = module_mm * (R - r) / 2;
addendum = module_mm;
dedendum = module_mm * 1.25;
circular_pitch = PI * module_mm;
planet_tip_radius = planet_pitch + addendum;
planet_root_radius = planet_pitch - dedendum;
beta_tip = asin(circular_pitch * tip_fraction / 2 / planet_tip_radius);
beta_root = asin(circular_pitch * root_fraction / 2 / planet_root_radius);
// Innermost ring tooth radius and outermost radius reached by the swept planet.
ring_tip_radius = center_distance + planet_root_radius + backlash;
ring_root_radius = center_distance + planet_tip_radius + backlash;
ring_outer_radius = ring_root_radius + rim_width;
ring_pitch_angle = 360 / R;

// Trapezoidal planet outline: a root midpoint, two root corners and two tip corners per
// tooth, with tooth centres half a pitch away from each root midpoint.
function tooth_point(k, i) =
  let(gap = k * 360 / r,
      center = (k + 0.5) * 360 / r,
      angle = i == 0 ? gap
             : i == 1 ? center - beta_root
             : i == 2 ? center - beta_tip
             : i == 3 ? center + beta_tip
             : center + beta_root,
      radius = (i == 2 || i == 3) ? planet_tip_radius : planet_root_radius)
    [radius * cos(angle), radius * sin(angle)];

function planet_outline() = [for (k = [0:r - 1], i = [0:4]) tooth_point(k, i)];

bore_print_radius = bore_diameter / 2 + clearance / 2;
web_inner = bore_print_radius + max(1.5, module_mm * 1.2);
web_outer = planet_root_radius - max(2.0, module_mm * 1.5);
pen_print_diameter = pen_diameter + 2 * clearance;
function hole_radius(i) =
  i == 0 ? clamp(pen_offset, web_inner + pen_print_diameter / 2, web_outer - pen_print_diameter / 2)
         : clamp(web_inner + pen_print_diameter / 2 + (web_outer - web_inner - pen_print_diameter) * i / max(1, pen_hole_count - 1),
                 web_inner + pen_print_diameter / 2, web_outer - pen_print_diameter / 2);
function hole_angle(i) = 360 * i / pen_hole_count;
function hole_angular_width(i) = min(180 / pen_hole_count * 0.55, pen_print_diameter / max(hole_radius(i), 1) * 180 / PI);

// Curved trapezoidal pen openings exactly match the deterministic STL generator:
// radial sides, circular-arc ends, radial width pen_print_diameter.
function hole_outline(i) =
  let(rr = hole_radius(i),
      aw = hole_angular_width(i),
      ac = hole_angle(i),
      a0 = ac - aw / 2,
      a1 = ac + aw / 2,
      r0 = rr - pen_print_diameter / 2,
      r1 = rr + pen_print_diameter / 2)
  [for (side = [0:1], k = [0:hole_arc_steps])
    let(a = side == 0 ? a0 + (a1 - a0) * k / hole_arc_steps : a1 - (a1 - a0) * k / hole_arc_steps,
        rad = side == 0 ? r1 : r0)
    [rad * cos(a), rad * sin(a)]];

// Extrusions start at z = 0 so every part sits on the print bed.
module planet_gear() {
  linear_extrude(height = thickness, convexity = 10)
    difference() {
      polygon(planet_outline());
      circle(r = bore_print_radius, $fn = 96);
      for (i = [0:pen_hole_count - 1]) polygon(hole_outline(i));
    }
}

// Planet at no-slip orbit angle theta (degrees), grown by the backlash radius.
module dilated_planet(theta) {
  rotate([0, 0, theta])
    translate([center_distance, 0])
      rotate([0, 0, -(R - r) * theta / r])
        offset(r = backlash, $fn = 12)
          polygon(planet_outline());
}

// The swept region repeats every ring pitch, so one pitch of poses is rotated R times.
module swept_planet() {
  union() {
    for (p = [0:R - 1])
      rotate([0, 0, p * ring_pitch_angle])
        for (k = [0:sweep_steps - 1])
          dilated_planet(ring_pitch_angle * k / sweep_steps);
  }
}

module ring_gear() {
  linear_extrude(height = thickness, convexity = 8)
    difference() {
      circle(r = ring_outer_radius, $fn = steps);
      circle(r = ring_tip_radius, $fn = steps);
      swept_planet();
    }
}

module assembly() {
  color("#4f81bd") ring_gear();
  color("#e6a23c") translate([center_distance, 0, 0]) planet_gear();
}

module print_plate() {
  translate([-ring_outer_radius - planet_tip_radius - 4, 0, 0]) planet_gear();
  ring_gear();
}

g = gcd(R, r);
echo(str("closure: petals=", R / g, ", planet revolutions to close=", r / g, ", gcd=", g));
echo(str("pitch radii mm: ring=", ring_pitch, ", planet=", planet_pitch, ", center distance=", center_distance));

if (part == "planet") planet_gear();
else if (part == "ring") ring_gear();
else if (part == "print_plate") print_plate();
else assembly();
