/**
 * THE PRINTABLE MODEL, WRITTEN FROM THE LIBRARY (plan 2026-11-30).
 *
 *   bun run scad            writes models/track.scad
 *   bun run scad --list     prints the pieces it makes, as a model site's listing wants them
 *
 * One self-contained OpenSCAD file: no `include`, no library, because a model
 * site's customizer allows only its own bundled libraries and a person's own
 * OpenSCAD has none of ours.
 *
 *   printSet() ─▶ the piece table (data: runs, arcs, ends, barriers)  ┐
 *   GENERIC_CONNECTOR, the profile ─▶ the constants                   ├─▶ models/track.scad
 *   MODULES (below, copied as written) ─▶ the shapes                  ┘
 *
 * THE FILE WORKS NO PRESET'S SHAPE OUT. Each preset is the planner's own runs
 * (engine/data/printSet.ts). The modules know a straight plank, an arc of
 * plank, a peg, a socket, a groove and a buffer's barrier, and nothing about
 * any piece. A custom straight or curve is one run made from the typed
 * figures, through the same modules.
 *
 * EVERY CUT OF A FLAT PIECE IS MADE IN 2D, then pushed up in layers: the
 * outline, and the outline less the grooves on top. No 3D subtraction, so it
 * renders in the time a 2D union takes on any build. A ramp is the one piece
 * that needs a 3D operation: its plan outline intersected with its side view.
 *
 * `scadText` is pure, and the same pieces give the same bytes: the committed
 * file is compared with a fresh one by scad.test.ts.
 */

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { connectorUnmeasured, GENERIC_CONNECTOR } from '../data/connector.js';
import { GROOVE_DEPTH_MM } from '../data/generic.js';
import { BEAM_DEPTH_MM, printSet, RAMP_LANDING_MM, type PrintPiece } from '../data/printSet.js';
import { BUILT_IN } from '../data/library.js';
import type { Polarity } from '../src/parts/schema.js';

export const MODEL_PATH = fileURLToPath(new URL('../../models/track.scad', import.meta.url));

/** Slots between two roads of one piece are filled up to this width (owner, 2026-11-30: the large double curve's is 6). */
export const FILL_GAP_MM = 8;

/** A sliver of top surface narrower than this is left out: where two roads' grooves cross they leave some, too thin to print (the FDM check's minimum is 0.8). */
export const MIN_FEATURE_MM = 1;

/** The ids of the three custom pieces, after the presets in the list. */
export const CUSTOM = { straight: 'custom_straight', curve: 'custom_curve', ramp: 'custom_ramp' } as const;

/** The first lines of the file while no printed piece has been tried on real track (owner, 2026-11-30). */
export const UNTESTED_NOTICE = [
  '// UNTESTED ON REAL TRACK. No piece from this file has yet been printed and',
  '// joined to wooden track, and the peg and socket rest on sizes not all of',
  '// which were measured. Do not print for use. Print the fit test coupon first.',
];

const kindCode = (k: Polarity): number => (k === 'peg' ? 1 : -1);
const list = (rows: readonly (readonly number[])[]): string => `[${rows.map((r) => `[${r.join(',')}]`).join(',')}]`;

function row(p: PrintPiece): string {
  const ramp = p.ramp ? `[${p.ramp.runMm},${p.ramp.riseMm},${kindCode(p.ramp.low)},${kindCode(p.ramp.high)}]` : '[]';
  return `  ["${p.id}", ${p.ramp ? 1 : 0}, ${list(p.lines.map((l) => [l.x0, l.y0, l.x1, l.y1]))}, ${list(p.arcs.map((a) => [a.cx, a.cy, a.r, a.a0, a.a1]))}, ` +
    `${list(p.ends.map((e) => [e.x, e.y, e.h, kindCode(e.kind)]))}, ${list(p.beams.map((b) => [b.x, b.y, b.h]))}, ${p.fill ? 1 : 0}, ${ramp}],`;
}

/** The profile every printable piece shares; a piece that differs would be a second model. */
function profile() {
  const first = BUILT_IN.find((p) => p.id === 'A');
  if (!first || first.grooveWidthMm === undefined) throw new Error('scad: the medium straight has no groove width to take the profile from');
  return { width: first.plankWidthMm, thick: first.plankThicknessMm, gauge: first.gaugeWidthMm, groove: first.grooveWidthMm };
}

export function scadText(pieces: readonly PrintPiece[] = printSet(), untested: boolean = true): string {
  const ids = new Set<string>();
  for (const p of pieces) {
    if (ids.has(p.id)) throw new Error(`scad: two pieces share the id ${p.id}`);
    if (/[,:\[\]"]/.test(p.label)) throw new Error(`scad: the label of ${p.id} holds a character the list cannot carry: ${p.label}`);
    ids.add(p.id);
  }
  const c = GENERIC_CONNECTOR;
  const pr = profile();
  const choices = [
    ...pieces.map((p) => `${p.id}:${p.label}`),
    `${CUSTOM.straight}:Custom straight (set its length and ends)`,
    `${CUSTOM.curve}:Custom curve (set its radius and steps)`,
    `${CUSTOM.ramp}:Custom ramp (set its run and rise)`,
  ].join(', ');
  const first = pieces[0];
  if (!first) throw new Error('scad: no pieces to write');

  return [
    '// Wooden train track, to print: every plain piece of the planner at',
    '// https://woodentrain.world, sized from the same figures its layout check uses.',
    '//',
    ...(untested ? [...UNTESTED_NOTICE, '//'] : []),
    '// A piece marked "size not measured" has a size nobody has checked against a',
    '// real piece.' + (connectorUnmeasured() ? ' The joint itself is partly unmeasured: use the coupon and the clearance.' : ''),
    '//',
    '// GENERATED by engine/tools/scad.ts from the planner\'s library. Do not edit by',
    '// hand: change the library and run `bun run scad`. MIT licence, as the repository.',
    '',
    '/* [Piece] */',
    '// The piece to make. Print the fit test coupon first and try it on your track.',
    `piece = "${first.id}"; // [${choices}]`,
    '',
    '/* [Custom piece] */',
    '// A custom straight: its length in mm, from end face to end face, a peg not counted.',
    'length = 144; // [10:1:600]',
    '// A custom curve: the radius of its inner edge in mm.',
    'inner_radius = 182; // [40:1:600]',
    '// A custom curve: how many steps of 22.5 degrees it turns.',
    'steps = 2; // [1:1:15]',
    '// A custom ramp: how far it runs along the floor, in mm.',
    'ramp_run = 216; // [80:1:600]',
    '// A custom ramp: how high its far end is raised, in mm.',
    'ramp_rise = 64; // [5:1:200]',
    '// The end the piece starts with (a ramp\'s low end).',
    'start_end = "peg"; // [peg, socket, flat]',
    '// Its other end (a ramp\'s high end).',
    'far_end = "socket"; // [peg, socket, flat]',
    '',
    '/* [Fit] */',
    '// Play taken off every peg and added round every socket, in mm. Raise it if the coupon is tight.',
    'clearance = 0.15; // [0:0.05:1]',
    '// Grooves on the underside too, so the piece can be turned over.',
    'grooves_both_faces = false;',
    '',
    '/* [Hidden] */',
    `WIDTH = ${pr.width};          // the plank, across`,
    `THICK = ${pr.thick};          // the plank, tall`,
    `GAUGE = ${pr.gauge};          // groove centre to groove centre`,
    `GROOVE = ${pr.groove};          // a groove, across`,
    `GROOVE_DEPTH = ${GROOVE_DEPTH_MM};`,
    `PEG_HEAD = ${c.pegHeadDiameterMm.mm};     // ${c.pegHeadDiameterMm.origin}`,
    `PEG_NECK = ${c.pegNeckWidthMm.mm};        // ${c.pegNeckWidthMm.origin}`,
    `PEG_REACH = ${c.pegReachMm.mm};      // ${c.pegReachMm.origin}: the peg's tip, from its piece's end face`,
    `SOCKET_THROAT = ${c.socketThroatWidthMm.mm};   // ${c.socketThroatWidthMm.origin}`,
    `SOCKET_HOLE = ${c.socketHoleDiameterMm.mm}; // ${c.socketHoleDiameterMm.origin}`,
    `BEAM = ${BEAM_DEPTH_MM};            // a buffer stop's barrier, along the track`,
    `FILL = ${FILL_GAP_MM};            // slots between two roads of one piece are filled up to this`,
    `LANDING = ${RAMP_LANDING_MM};        // the level stretch at each end of a ramp`,
    `MIN_FEATURE = ${MIN_FEATURE_MM};      // wood between two grooves narrower than this is left out`,
    '',
    '// id, ramp?, straight runs [x0,y0,x1,y1], arcs [cx,cy,r,a0,a1], ends [x,y,heading,peg 1 | socket -1],',
    '// barriers [x,y,heading], fill?, ramp [run,rise,low end,high end]. Written from the planner\'s own drawing.',
    'PIECES = [',
    ...pieces.map(row),
    '];',
    '',
    MODULES,
  ].join('\n');
}

/**
 * The shapes, as OpenSCAD, copied into the file as written. Static: nothing
 * here depends on the library, so a change to a size never changes a line of
 * it, and a diff of models/track.scad shows data as data.
 */
const MODULES = String.raw`HALF = WIDTH / 2;
EPS = 0.01;
$fa = 2;
$fs = 0.2;

function end_code(s) = s == "peg" ? 1 : s == "socket" ? -1 : 0;
// The far side of a socket's hole from the end face it is cut into.
function socket_depth() = PEG_REACH - PEG_HEAD / 2 + SOCKET_HOLE / 2 + clearance;
// Facets of an arc: fine enough that the chord is never more than 0.02 mm off the curve.
function arc_steps(r, sweep) = max(2, ceil(sweep / (2 * acos(1 - 0.02 / r))));

// A straight strip along a run: half its width either side of a line off to one side of the centreline.
module line_strip(l, half, off = 0) {
  dx = l[2] - l[0];
  dy = l[3] - l[1];
  translate([l[0], l[1]]) rotate(atan2(dy, dx)) translate([0, off - half]) square([norm([dx, dy]), 2 * half]);
}

// The same along an arc: a slice of a ring.
module arc_strip(a, half, off = 0) {
  lo = min(a[3], a[4]);
  hi = max(a[3], a[4]);
  // An arc that turns clockwise has its left hand on the outside: off is measured to the left of travel.
  r = a[2] + (a[4] > a[3] ? -off : off);
  n = arc_steps(r + half, hi - lo);
  polygon(concat(
    [for (i = [0 : n]) let (t = lo + (hi - lo) * i / n) [a[0] + (r + half) * cos(t), a[1] + (r + half) * sin(t)]],
    [for (i = [n : -1 : 0]) let (t = lo + (hi - lo) * i / n) [a[0] + (r - half) * cos(t), a[1] + (r - half) * sin(t)]]
  ));
}

module strips(lines, arcs, half, off = 0) {
  for (l = lines) line_strip(l, half, off);
  for (a = arcs) arc_strip(a, half, off);
}

// A peg, in plan, standing out of the end it belongs to.
module peg(e) {
  d = PEG_REACH - PEG_HEAD / 2;
  translate([e[0], e[1]]) rotate(e[2]) {
    translate([-EPS, -PEG_NECK / 2 + clearance]) square([d + EPS, PEG_NECK - 2 * clearance]);
    translate([d, 0]) circle(d = PEG_HEAD - 2 * clearance);
  }
}

// A socket, in plan, cut back into the end it belongs to.
module socket(e) {
  d = PEG_REACH - PEG_HEAD / 2;
  translate([e[0], e[1]]) rotate(e[2] + 180) {
    translate([-EPS, -SOCKET_THROAT / 2 - clearance]) square([d + EPS, SOCKET_THROAT + 2 * clearance]);
    translate([d, 0]) circle(d = SOCKET_HOLE + 2 * clearance);
  }
}

// The wood in plan: the planks joined, narrow slots between two roads filled, pegs added, sockets cut.
module outline(lines, arcs, ends, fill) {
  difference() {
    union() {
      if (fill) offset(r = -FILL / 2) offset(r = FILL / 2) strips(lines, arcs, HALF);
      else strips(lines, arcs, HALF);
      for (e = ends) if (e[3] == 1) peg(e);
    }
    for (e = ends) if (e[3] == -1) socket(e);
  }
}

module grooves(lines, arcs) {
  for (side = [-1, 1]) strips(lines, arcs, GROOVE / 2, side * GAUGE / 2);
}

// The layer the grooves are cut in. Where two roads cross, their grooves leave slivers of wood between
// them: taking the layer in by half the minimum width and out again removes what is too thin to print.
module grooved(lines, arcs, ends, fill) {
  offset(r = MIN_FEATURE / 2) offset(r = -MIN_FEATURE / 2) difference() { outline(lines, arcs, ends, fill); grooves(lines, arcs); }
}

// A flat piece: the outline, with the grooves cut out of its top layer (and its bottom one, if asked).
module flat(lines, arcs, ends, beams, fill) {
  under = grooves_both_faces ? GROOVE_DEPTH : 0;
  if (grooves_both_faces) linear_extrude(GROOVE_DEPTH + EPS) grooved(lines, arcs, ends, fill);
  translate([0, 0, under]) linear_extrude(THICK - GROOVE_DEPTH - under + EPS) outline(lines, arcs, ends, fill);
  translate([0, 0, THICK - GROOVE_DEPTH]) linear_extrude(GROOVE_DEPTH) grooved(lines, arcs, ends, fill);
  // A buffer stop's barrier: across the track where it ends, a plank's height above the top.
  for (b = beams) translate([b[0], b[1], 0]) rotate(b[2]) translate([-BEAM, -HALF, 0]) cube([BEAM, WIDTH, 2 * THICK]);
}

// A ramp seen from the side, dropped by "drop" along its top: level at each end, a straight slope between.
// Past the high end it carries on under a peg and falls away at 45 degrees, so a high peg prints unsupported.
module ramp_side(run, rise, drop, y0, y1) {
  top = rise + THICK - drop;
  translate([0, y1, 0]) rotate([90, 0, 0]) linear_extrude(y1 - y0) polygon([
    [-PEG_REACH, 0], [run, 0], [run, max(0, rise - PEG_REACH)], [run + PEG_REACH, rise],
    [run + PEG_REACH, top], [run - LANDING, top], [LANDING, THICK - drop], [-PEG_REACH, THICK - drop]
  ]);
}

// A ramp: a wedge standing on the floor. Its plan (with its peg and socket) pushed up, cut to its side view;
// the two groove strips of the side view are lower by the groove's depth.
module ramp(run, rise, low, high) {
  ends = [[0, 0, 180, low], [run, 0, 0, high]];
  inner = GAUGE / 2 - GROOVE / 2;
  outer = GAUGE / 2 + GROOVE / 2;
  intersection() {
    linear_extrude(rise + THICK) outline([[0, 0, run, 0]], [], ends, false);
    union() {
      ramp_side(run, rise, GROOVE_DEPTH, -HALF, HALF);
      ramp_side(run, rise, 0, -HALF, -outer);
      ramp_side(run, rise, 0, -inner, inner);
      ramp_side(run, rise, 0, outer, HALF);
    }
  }
}

assert(clearance >= 0 && clearance <= 1, "Clearance must be between 0 and 1 mm.");

if (piece == "custom_straight") {
  s = end_code(start_end);
  f = end_code(far_end);
  need = ceil(5 + (s == -1 ? socket_depth() : 0) + (f == -1 ? socket_depth() : 0));
  assert(length >= need, str("With these ends a straight must be at least ", need, " mm long."));
  flat([[0, 0, length, 0]], [], [[0, 0, 180, s], [length, 0, 0, f]], [], false);
} else if (piece == "custom_curve") {
  assert(inner_radius >= HALF, str("A curve's inner radius must be at least ", HALF, " mm."));
  assert(steps >= 1 && steps <= 15 && steps == floor(steps), "A curve turns between 1 and 15 whole steps of 22.5 degrees.");
  r = inner_radius + HALF;
  a1 = -90 + steps * 22.5;
  flat([], [[0, r, r, -90, a1]], [[0, 0, 180, end_code(start_end)], [r * cos(a1), r + r * sin(a1), a1 + 90, end_code(far_end)]], [], false);
} else if (piece == "custom_ramp") {
  assert(ramp_rise > 0, "A ramp's rise must be more than 0 mm.");
  assert(ramp_run >= 2 * LANDING + 40, str("A ramp must run at least ", 2 * LANDING + 40, " mm."));
  ramp(ramp_run, ramp_rise, end_code(start_end), end_code(far_end));
} else {
  found = search([piece], PIECES);
  assert(len(found) == 1 && found[0] != [], str("There is no piece called ", piece, "."));
  p = PIECES[found[0]];
  if (p[1] == 1) ramp(p[7][0], p[7][1], p[7][2], p[7][3]);
  else flat(p[2], p[3], p[4], p[5], p[6] == 1);
}
`;

if (import.meta.main) {
  const pieces = printSet();
  if (process.argv.includes('--list')) {
    for (const p of pieces) console.log(`${p.id}\t${p.label}`);
  } else {
    writeFileSync(MODEL_PATH, scadText(pieces));
    console.log(`wrote ${MODEL_PATH}: ${pieces.length} pieces and three custom ones`);
  }
}
