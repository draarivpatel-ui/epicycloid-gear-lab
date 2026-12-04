// Parametric Epicycloid & Hypocycloid Spirograph Gear-Train Lab
// OpenSCAD CAD source. Render with OpenSCAD 2021.01 or newer; no external libraries.

part = "assembly"; // "assembly", "planet", "ring", or "print_plate"
R = 72;             // fixed internal ring teeth
r = 30;             // planet gear teeth
module_mm = 1.25;   // gear module, millimetres per tooth geometry
pen_offset = 12;    // primary pen radial offset from planet center, mm
backlash = 0.20;
clearance = 0.25;
thickness = 6;
rim_width = 8;
bore_diameter = 4.2;
pen_diameter = 3.2;
pen_hole_count = 5;
tip_fraction = 0.36;
root_fraction = 0.24;
steps = 360;
hole_arc_steps = 12;

function gcd(a, b) = b == 0 ? a : gcd(b, a % b);
function clamp(x, lo, hi) = min(hi, max(lo, x));
function tooth_phase(theta, teeth) = ((theta / 360 * teeth) % 1 + 1) % 1;
function tooth_factor(theta, teeth) =
  let(phase = tooth_phase(theta, teeth),
      x = abs(phase - 0.5) * 2,
      tip_end = tip_fraction,
      root_start = 1 - root_fraction)
  x <= tip_end ? 1 : (x >= root_start ? 0 : (root_start - x) / (root_start - tip_end));

ring_pitch = module_mm * R / 2;
planet_pitch = module_mm * r / 2;
center_distance = module_mm * (R - r) / 2;
addendum = module_mm;
dedendum = module_mm * 1.15;
ring_tip_radius = ring_pitch - addendum;
ring_root_radius = ring_pitch + dedendum;
ring_outer_radius = ring_root_radius + rim_width;
planet_tip_radius = planet_pitch + addendum - backlash * 0.25;
planet_root_radius = planet_pitch - dedendum + backlash * 0.25;

function planet_radius(theta) =
  planet_root_radius + (planet_tip_radius - planet_root_radius) * tooth_factor(theta, r);
function ring_inner_radius(theta) =
  ring_root_radius - (ring_root_radius - ring_tip_radius) * tooth_factor(theta, R);
function planet_outline() =
  [for (i = [0:steps - 1]) let(theta = 360 * i / steps, rr = planet_radius(theta)) [rr * cos(theta), rr * sin(theta)]];
function ring_inner_outline() =
  [for (i = [0:steps - 1]) let(theta = 360 * i / steps, rr = ring_inner_radius(theta)) [rr * cos(theta), rr * sin(theta)]];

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

// Curved trapezoidal pen openings exactly match the deterministic polar-cell STL generator:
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

module planet_gear() {
  linear_extrude(height = thickness, center = true, convexity = 10)
    difference() {
      polygon(planet_outline());
      circle(r = bore_print_radius, $fn = 96);
      for (i = [0:pen_hole_count - 1]) polygon(hole_outline(i));
    }
}

module ring_gear() {
  linear_extrude(height = thickness, center = true, convexity = 8)
    difference() {
      circle(r = ring_outer_radius, $fn = steps);
      polygon(ring_inner_outline());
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
