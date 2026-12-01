/**
 * THE PIECES THAT CAN BE PRINTED, AND THEIR SHAPES (plan 2026-11-30).
 *
 * One list, read by everything that offers a piece for printing: the model
 * file's writer (engine/tools/scad.ts), its check (engine/tools/scadCheck.ts)
 * and, later, the site's page and the planner's note. A piece is on it or it
 * is not offered anywhere.
 *
 * NOTHING HERE WORKS A SHAPE OUT. Each piece is placed alone and rendered by
 * the planner's own `renderGraph`, and what comes back is copied: straight
 * runs, arcs (an S-bend is already two), ends with their headings, a buffer
 * stop's barrier. So a printed switch is the shape the canvas draws.
 *
 *   BUILT_IN ─▶ printable? ─▶ renderPlaced(one piece) ─▶ lines, arcs, ends, beams
 *                  │                                          │
 *                  │ Generic track only: no structure,        ├─▶ sizeMm: the wood's own extent
 *                  │ no decoration, no raised end              │   (plank width, arc bulge, pegs)
 *                  ▼                                          ▼
 *              left out, and nothing says otherwise      engine/tools/scad.ts
 *
 * A RAMP IS NOT COPIED FROM THE RENDER: the planner draws it as a sloping
 * plank, and it prints as a wedge standing on the floor (eng review, I1). It
 * carries its run, its rise and its two ends; the model file builds the rest.
 * It prints at the PUBLISHED rise while the planner uses the owner's reading
 * (owner, 2026-11-30): the label says so, and the printed ramp is the test.
 */

import { ESTIMATES } from './calibration.js';
import { GENERIC_CONNECTOR } from './connector.js';
import { BUILT_IN, makeResolver } from './library.js';
import { CLEARANCE } from './rampSeeds.js';
import type { FPose } from '../src/geom/fk.js';
import { portsOf, type Graph, type Piece } from '../src/graph/model.js';
import { renderPlaced } from '../src/graph/render.js';
import { BEAM_DEPTH_MM } from '../src/view3d/mesh.js';
import { isStructure, isUnverified, type Part, type Polarity } from '../src/parts/schema.js';

/** The model's page on a model site, once it is posted. Null until then: nothing links it. */
export const MODEL_URL: string | null = null;

/** The fit coupon's own id: a short plank with one socket and one peg, printed before anything long. */
export const COUPON_ID = 'coupon';
const COUPON_LENGTH_MM = 30;

/** The level landing at each end of a printed ramp, long enough for its peg or socket. */
export const RAMP_LANDING_MM = 18;

/** A straight run of plank, along its centreline. */
export interface PrintLine { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
/** An arc of plank: its centre, its CENTRELINE radius, and the angles it runs between, in degrees. */
export interface PrintArc { readonly cx: number; readonly cy: number; readonly r: number; readonly a0: number; readonly a1: number }
/** An end: where it is, the way track continues from it (degrees), and which half of a joint it is. */
export interface PrintEnd { readonly x: number; readonly y: number; readonly h: number; readonly kind: Polarity }
/** A buffer stop's barrier: where the track ends and the way it was heading (degrees). */
export interface PrintBeam { readonly x: number; readonly y: number; readonly h: number }

export interface PrintPiece {
  /** The library id, or `COUPON_ID`. The value the model file's list selects by. */
  readonly id: string;
  /** What the list shows: the name, its size, and any mark. No comma and no colon: the list is written `id:label, id:label`. */
  readonly label: string;
  /** True when the library holds this piece's sizes as unverified. The label says so. */
  readonly unmeasured: boolean;
  readonly lines: readonly PrintLine[];
  readonly arcs: readonly PrintArc[];
  readonly ends: readonly PrintEnd[];
  readonly beams: readonly PrintBeam[];
  /** More than one road: slots up to 8mm between them are filled (owner, 2026-11-30). */
  readonly fill: boolean;
  /** A ramp: built by the model file as a wedge, from these. `low` and `high` are its two ends. */
  readonly ramp?: { readonly runMm: number; readonly riseMm: number; readonly low: Polarity; readonly high: Polarity };
  /** The printed piece's extent: [across x, across y, tall], in millimetres, pegs included. */
  readonly sizeMm: readonly [number, number, number];
}

const DEG = 180 / Math.PI;
/** Three decimals: enough for a print, and the same digits whichever engine wrote them. */
export const round3 = (n: number): number => {
  const r = Math.round(n * 1000) / 1000;
  return r === 0 ? 0 : r;
};

/** Generic track that lies flat or is a ramp: what the model can make from the library's own figures. */
export function printable(p: Part): boolean {
  if (p.brand !== 'GENERIC') return false;
  if (p.kind === 'block' || isStructure(p)) return false;
  if (p.decor !== undefined || p.decorBody !== undefined || p.decoratedFrom !== undefined) return false;
  return true;
}

const isRamp = (p: Part): boolean => p.kind === 'straight' && p.rise !== undefined;

const mark = (p: Part): string => (isUnverified(p) ? ' (size not measured)' : '');

function labelOf(p: Part): string {
  const clean = (s: string) => s.replace(/,/g, '');
  if (isRamp(p) && p.kind === 'straight') {
    return clean(`${p.name} ${p.lengthMm} mm rise ${ESTIMATES.riseMm} mm (size not measured - the planner draws a ${CLEARANCE.riseMm} mm rise)`);
  }
  if (p.kind === 'straight' || p.kind === 'buffer') return clean(`${p.name} ${p.lengthMm} mm${mark(p)}`);
  if (p.kind === 'curve') return clean(`${p.name} radius ${p.innerRadiusMm} mm ${p.arcSteps * 22.5} degrees${mark(p)}`);
  return clean(`${p.name}${mark(p)}`);
}

interface Box { minX: number; minY: number; maxX: number; maxY: number }
const grow = (b: Box, x: number, y: number) => {
  if (x < b.minX) b.minX = x;
  if (y < b.minY) b.minY = y;
  if (x > b.maxX) b.maxX = x;
  if (y > b.maxY) b.maxY = y;
};

/** The wood's own extent in plan: each run its plank's width, each arc with its bulge, each peg with its head. */
function extent(piece: Pick<PrintPiece, 'lines' | 'arcs' | 'ends'>, halfMm: number): Box {
  const b: Box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const l of piece.lines) {
    const len = Math.hypot(l.x1 - l.x0, l.y1 - l.y0);
    const nx = (-(l.y1 - l.y0) / len) * halfMm, ny = ((l.x1 - l.x0) / len) * halfMm;
    for (const [x, y] of [[l.x0, l.y0], [l.x1, l.y1]] as const) { grow(b, x + nx, y + ny); grow(b, x - nx, y - ny); }
  }
  for (const a of piece.arcs) {
    const lo = Math.min(a.a0, a.a1), hi = Math.max(a.a0, a.a1);
    // The two ends, and every compass point the arc passes: where a circle reaches furthest.
    const at = [lo, hi];
    for (let q = Math.ceil(lo / 90) * 90; q <= hi; q += 90) at.push(q);
    for (const deg of at) for (const r of [a.r - halfMm, a.r + halfMm]) grow(b, a.cx + r * Math.cos(deg / DEG), a.cy + r * Math.sin(deg / DEG));
  }
  const headR = GENERIC_CONNECTOR.pegHeadDiameterMm.mm / 2;
  for (const e of piece.ends) {
    if (e.kind !== 'peg') continue;
    const d = GENERIC_CONNECTOR.pegReachMm.mm - headR;
    const cx = e.x + d * Math.cos(e.h / DEG), cy = e.y + d * Math.sin(e.h / DEG);
    grow(b, cx - headR, cy - headR);
    grow(b, cx + headR, cy + headR);
  }
  return b;
}

/**
 * A curved run as an arc: its centre is `r` to the left of travel for a left
 * turn, to the right for a right turn, and its angles are those of its two
 * ends seen from there. The second is unwound so the arc runs the short way:
 * anticlockwise from `a0` for a left turn, clockwise for a right, even where
 * the two ends lie either side of 180 degrees.
 */
export function arcOf(from: FPose, to: FPose, r: number, sweep: 'left' | 'right'): PrintArc {
  const side = sweep === 'left' ? 1 : -1;
  const cx = from.x - side * r * Math.sin(from.h), cy = from.y + side * r * Math.cos(from.h);
  const a0 = Math.atan2(from.y - cy, from.x - cx) * DEG;
  let a1 = Math.atan2(to.y - cy, to.x - cx) * DEG;
  while (side === 1 && a1 <= a0) a1 += 360;
  while (side === -1 && a1 >= a0) a1 -= 360;
  return { cx: round3(cx), cy: round3(cy), r: round3(r), a0: round3(a0), a1: round3(a1) };
}

function shapeOf(part: Part, resolve: (id: string) => Part): PrintPiece {
  const half = part.plankWidthMm / 2;
  const label = labelOf(part);
  const unmeasured = isUnverified(part);

  if (isRamp(part) && part.kind === 'straight') {
    // Its entry is the low end and its far end the high one (schema.ts, `rise`).
    const ramp = { runMm: part.lengthMm, riseMm: ESTIMATES.riseMm, low: part.ends.start, high: part.ends.end };
    const reach = GENERIC_CONNECTOR.pegReachMm.mm;
    const x = ramp.runMm + (ramp.low === 'peg' ? reach : 0) + (ramp.high === 'peg' ? reach : 0);
    return {
      id: part.id, label, unmeasured: true, lines: [], arcs: [], ends: [], beams: [], fill: false, ramp,
      sizeMm: [round3(x), round3(part.plankWidthMm), round3(ramp.riseMm + part.plankThicknessMm)],
    };
  }

  const graph: Graph = { pieces: [{ pieceId: 'piece', partId: part.id, turn: 'left' }], welds: [] };
  const render = renderPlaced(graph, (p: Piece) => portsOf(resolve(p.partId), p.turn), resolve);
  const lines: PrintLine[] = [];
  const arcs: PrintArc[] = [];
  const beams: PrintBeam[] = [];
  for (const s of render.segments) {
    if (s.rise !== undefined || s.level !== undefined || s.profileMm !== undefined) {
      throw new Error(`printSet: ${part.id} has a raised run, which the flat model cannot make`);
    }
    if (s.kind === 'straight') {
      lines.push({ x0: round3(s.from.x), y0: round3(s.from.y), x1: round3(s.to.x), y1: round3(s.to.y) });
      if (s.stop) beams.push({ x: round3(s.to.x), y: round3(s.to.y), h: round3(s.from.h * DEG) });
      continue;
    }
    if (s.kind === 'curve' && s.centrelineRadiusMm !== undefined && s.sweep !== undefined) {
      arcs.push(arcOf(s.from, s.to, s.centrelineRadiusMm, s.sweep));
      continue;
    }
    throw new Error(`printSet: ${part.id} has a run of a kind the model has no shape for (${String((s as { kind: unknown }).kind)})`);
  }
  if (lines.length + arcs.length === 0) throw new Error(`printSet: ${part.id} has no run to print`);
  const ends: PrintEnd[] = render.ports.map((p) => ({ x: round3(p.x), y: round3(p.y), h: round3(p.h * DEG), kind: p.polarity }));
  const box = extent({ lines, arcs, ends }, half);
  const tall = part.plankThicknessMm * (beams.length > 0 ? 2 : 1);
  return {
    id: part.id, label, unmeasured, lines, arcs, ends, beams, fill: lines.length + arcs.length > 1,
    sizeMm: [round3(box.maxX - box.minX), round3(box.maxY - box.minY), round3(tall)],
  };
}

function coupon(): PrintPiece {
  const lines = [{ x0: 0, y0: 0, x1: COUPON_LENGTH_MM, y1: 0 }];
  const ends: PrintEnd[] = [{ x: 0, y: 0, h: 180, kind: 'socket' }, { x: COUPON_LENGTH_MM, y: 0, h: 0, kind: 'peg' }];
  const box = extent({ lines, arcs: [], ends }, 20);
  return {
    id: COUPON_ID, label: `Fit test coupon ${COUPON_LENGTH_MM} mm (print this first)`, unmeasured: false,
    lines, arcs: [], ends, beams: [], fill: false, sizeMm: [round3(box.maxX - box.minX), round3(box.maxY - box.minY), 12],
  };
}

/** Every piece the model makes: the coupon first, then the library's printable pieces in the library's order. */
export function printSet(parts: readonly Part[] = BUILT_IN): readonly PrintPiece[] {
  const chosen = parts.filter(printable);
  if (chosen.length === 0) throw new Error('printSet: no pieces selected');
  const resolve = makeResolver(parts);
  return [coupon(), ...chosen.map((p) => shapeOf(p, resolve))];
}

export { BEAM_DEPTH_MM };
