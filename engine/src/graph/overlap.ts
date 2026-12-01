/**
 * WOOD ON WOOD: two pieces whose planks cover the same floor.
 *
 * `findVertexClashes` asks whether two ENDS share an exact lattice point, and
 * that catches every pile-up that lands end on end: the 16xE double circle,
 * the 8L+8R tangency. It cannot see a plank crossing a plank mid-span, with
 * no end anywhere near the crossing, and that layout was a live false pass:
 * two straights laid in a plus sign, or a curve run across a straight, drew
 * as one merged shape that read as a crossing piece or a switch, and the
 * verdict said nothing. Generic track cannot cross itself on the flat; only a
 * crossing piece or a bridge does that, and both would be parts.
 *
 * THIS IS FLOAT GEOMETRY, deliberately, and the vertex check stays exact.
 * Wood has width, and the question "do two areas share area" has no lattice
 * answer. A tolerance is therefore part of the rule, stated once:
 * OVERLAP_MIN_AREA_MM2 below.
 *
 * HOW. Every plank is cut into convex quadrilaterals: a straight is one
 * rectangle; a curve is a run of thin annular slices, each the quad between
 * two radii, so the chord error is under 0.3 mm on the largest Generic curve.
 * Two quads from different pieces are clipped against each other
 * (Sutherland-Hodgman, exact for convex shapes) and the shared area summed
 * per pair of pieces. A spatial hash keeps it near-linear: an all-pairs scan
 * over pieces is the defect `solve.ts` records as a real freeze.
 *
 * WHAT IS EXEMPT, and why each is not a gap in the check:
 * - a piece against itself: a switch's two roads share their heel by design.
 * - two pieces joined by a weld: they meet along the joint, which is zero
 *   area when the joint is exact, and a closing joint that needs give may
 *   push a few millimetres into its neighbour, which is the give, reported
 *   by the loop figures, not a crossing.
 * - a body wholly under a ramp, or wholly over it, where the two meet: a
 *   ramp's plank rises off the floor (eng D23, as the 3D view draws it), so a
 *   bridge's floor feet under the high end of the ramp joined to it touch
 *   nothing. Levels alone can't say that: a ramp fills both of its levels.
 *   Found on a shared layout, 2026-11-09: 1.3mm of foot under a ramp's edge
 *   refused the whole layout.
 * - a pair with ends on the same exact spot: the vertex check already
 *   reports that spot, exactly, and saying it twice would draw two markers
 *   for one fault. Full membership per spot (`connectorSites`), not the clash
 *   records, which keep one representative pair per spot: keyed on those,
 *   the 16xE double circle still reported one stacked pair as an overlap.
 */

import { CLEARANCE } from '../../data/rampSeeds.js';
import type { Segment } from '../geom/fk.js';
import type { Graph } from './model.js';
import type { ConnectorSites } from './feasible.js';

/** Two pieces whose wood covers the same floor, and the middle of that shared area. */
export interface PlankOverlap {
  readonly a: string;
  readonly b: string;
  readonly at: [number, number];
  /** The shared area, in square millimetres. */
  readonly areaMm2: number;
  /**
   * The middle of each piece of shared wood, one per pair of drawn segments
   * (a curve is one segment, however many quads it is cut into),
   * for track over track only (`findBridges`). `at` is the middle of them
   * all, which is on no road when one piece crosses several roads of another
   * (raised track over a terminus's tracks): the route needs each.
   */
  readonly places?: readonly (readonly [number, number])[];
  /**
   * When wood that is not track is in it (plan 2026-11-02, design decision
   * 5): which piece's body, and which part of it, so the verdict can name the
   * building. Absent for track over track.
   */
  readonly body?: { readonly pieceId: string; readonly role: BodyRole };
}

type BodyRole = NonNullable<Segment['body']>;

/**
 * Below this, two planks are touching, not overlapping. 100 mm² is a 40 mm
 * plank pushed 2.5 mm into another end on, or a corner nicked by about 14 mm
 * square: more than float noise and chord error by orders of magnitude, and
 * well under any real crossing (two 40 mm planks crossing square share
 * 1600 mm²).
 */
export const OVERLAP_MIN_AREA_MM2 = 100;

/**
 * The same line where a BODY is one of the two (measured structures,
 * 2026-11-03). The 100 mm² above allows for plank ends pushed together at a
 * joint, which a body never has, and a riser's leg is only 8 by 8: track laid
 * straight through one shares 64 mm² and went unreported. 16 mm² is a 2 mm
 * graze along a whole leg, still far above float noise and chord error.
 */
export const OVERLAP_MIN_AREA_BODY_MM2 = 16;

/**
 * Whether `body` lies wholly under `ramp`'s plank, or wholly over it, across
 * the `region` they share in plan: the plank's underside rises linearly along
 * its axis (eng D23), so its lowest and highest points over the region are at
 * the region's corners.
 */
export function clearOfRamp(body: Pick<Quad, 'z'>, ramp: Pick<Quad, 'slope'>, region: readonly Pt[]): boolean {
  if (!body.z || !ramp.slope) return false;
  const { x, y, dx, dy, zFrom, zTo } = ramp.slope;
  const len2 = dx * dx + dy * dy;
  const under = region.map(([px, py]) => zFrom + (zTo - zFrom) * Math.min(1, Math.max(0, ((px - x) * dx + (py - y) * dy) / len2)));
  return body.z.top <= Math.min(...under) || body.z.bottom >= Math.max(...under) + CLEARANCE.plankMm;
}

/** Slice a curve this finely: 1/32 of a half turn, 5.6 degrees. */
const SLICE_RAD = Math.PI / 32;

type Pt = readonly [number, number];

interface Quad {
  readonly pieceId: string;
  /** The levels this quad's wood fills, low and high (eng EO1: per shape, not per piece). */
  readonly lo: number;
  readonly hi: number;
  /** A body box (plan 2026-11-02): never exempt as a welded neighbour (OV4), never a bridge. */
  readonly body: boolean;
  readonly role?: BodyRole;
  /** A ramp's plank: where its axis starts and runs, and its underside's height at either end, mm. */
  readonly slope?: { readonly x: number; readonly y: number; readonly dx: number; readonly dy: number; readonly zFrom: number; readonly zTo: number };
  /** A body with measured heights: its bottom and top above the floor, mm. */
  readonly z?: { readonly bottom: number; readonly top: number };
  /** Which drawn segment this quad is a slice of (a curve is several quads), for a crossing's places. */
  readonly seg?: number;
  readonly pts: readonly Pt[];
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

function quad(pieceId: string, pts: readonly Pt[], lo = 0, hi = 0, role?: BodyRole): Quad {
  const body = role !== undefined;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { pieceId, lo, hi, body, ...(role ? { role } : {}), pts, minX, minY, maxX, maxY };
}

/** A segment's plank as convex quads, each wound counter-clockwise. */
export function plankQuads(s: Segment, half: number, pieceId: string): readonly Quad[] {
  const side = (x: number, y: number, h: number, sign: 1 | -1): Pt => [
    x - Math.sin(h) * half * sign,
    y + Math.cos(h) * half * sign,
  ];
  const ccw = (pts: Pt[]): Pt[] => (signedArea(pts) < 0 ? pts.reverse() : pts);
  if (s.kind === 'straight') {
    return [
      quad(pieceId, ccw([
        side(s.from.x, s.from.y, s.from.h, -1),
        side(s.to.x, s.to.y, s.to.h, -1),
        side(s.to.x, s.to.y, s.to.h, 1),
        side(s.from.x, s.from.y, s.from.h, 1),
      ])),
    ];
  }
  // Walk the centreline in exact chords, as the heading turns.
  const r = s.centrelineRadiusMm ?? 0;
  let turn = s.to.h - s.from.h;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn <= -Math.PI) turn += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(turn) / SLICE_RAD));
  const d = turn / n;
  const chord = 2 * r * Math.sin(Math.abs(d) / 2);
  const out: Quad[] = [];
  let x = s.from.x, y = s.from.y, h = s.from.h;
  for (let i = 0; i < n; i++) {
    const nx = x + Math.cos(h + d / 2) * chord;
    const ny = y + Math.sin(h + d / 2) * chord;
    const nh = h + d;
    out.push(quad(pieceId, ccw([side(x, y, h, -1), side(nx, ny, nh, -1), side(nx, ny, nh, 1), side(x, y, h, 1)])));
    x = nx; y = ny; h = nh;
  }
  return out;
}

/** Eight ways out from a point, for asking whether the wood goes on all round it. */
const AROUND: readonly Pt[] = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as Pt);
/** What a point on a shared edge may miss both of its planks by, in the arithmetic, mm. */
const SEAM_SLACK_MM = 1e-6;

/**
 * Whether the point lies on any of these segments' planks (P3, the hidden-end
 * hint): a free floor end under raised wood is covered, and the wood takes
 * its clicks. Each quad is convex and wound counter-clockwise, so inside means
 * on the left of (or on) every edge.
 *
 * `insideMm` asks for wood all round the point, that far out, and the wood
 * is ALL the planks together: a point on the line where two raised pieces
 * join, or where two slices of one curve meet, is on the edge of each plank
 * and well inside the wood. Asked of one plank at a time it was inside none.
 */
export function onPlank(
  x: number,
  y: number,
  segments: readonly Segment[],
  plankHalfWidth: (partId: string) => number,
  /** How far the wood must go on round the point, mm. 0: on the wood's edge counts. */
  insideMm = 0,
): boolean {
  const quads = segments.flatMap((s) => plankQuads(s, plankHalfWidth(s.partId), s.pieceId ?? ''));
  const on = (px: number, py: number, slackMm: number): boolean =>
    quads.some(
      (q) =>
        px >= q.minX - slackMm && px <= q.maxX + slackMm && py >= q.minY - slackMm && py <= q.maxY + slackMm &&
        q.pts.every((a, i) => {
          const b = q.pts[(i + 1) % q.pts.length]!;
          // The cross product is the distance from the edge times the edge's length.
          return (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]) >= -slackMm * Math.hypot(b[0] - a[0], b[1] - a[1]);
        }),
    );
  if (!on(x, y, 0)) return false;
  return insideMm <= 0 || AROUND.every(([dx, dy]) => on(x + dx * insideMm, y + dy * insideMm, SEAM_SLACK_MM));
}

function signedArea(pts: readonly Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/** The shared region of two convex counter-clockwise polygons (Sutherland-Hodgman). */
export function clipConvex(subject: readonly Pt[], clip: readonly Pt[]): Pt[] {
  let out: Pt[] = [...subject];
  for (let i = 0; i < clip.length && out.length > 0; i++) {
    const [ax, ay] = clip[i]!;
    const [bx, by] = clip[(i + 1) % clip.length]!;
    const inside = ([px, py]: Pt) => (bx - ax) * (py - ay) - (by - ay) * (px - ax) >= 0;
    const cross = ([px, py]: Pt, [qx, qy]: Pt): Pt => {
      const dx = qx - px, dy = qy - py;
      const den = (bx - ax) * dy - (by - ay) * dx;
      const t = ((ax - px) * (by - ay) - (ay - py) * (bx - ax)) / -den;
      return [px + t * dx, py + t * dy];
    };
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j]!;
      const q = input[(j + 1) % input.length]!;
      const pin = inside(p);
      const qin = inside(q);
      if (pin) out.push(p);
      if (pin !== qin) out.push(cross(p, q));
    }
  }
  return out;
}

/**
 * Every pair of pieces whose planks share more than OVERLAP_MIN_AREA_MM2,
 * once per pair, marked at the middle of the shared area.
 */
export function findPlankOverlaps(
  graph: Graph,
  segments: readonly Segment[],
  plankHalfWidth: (partId: string) => number,
  sites: ConnectorSites,
): readonly PlankOverlap[] {
  // A decoration that is not solid (a thin barrier arm) never collides (eng D4).
  const solid = segments.filter((sg) => sg.decor?.solid !== false);
  return planksSharingArea(graph, solid, plankHalfWidth, sites, true);
}

/**
 * Every pair of planks crossing on DIFFERENT levels: the bridges. Counted for
 * the clearance note (design decision 3A), which names how many places raised
 * track passes over floor track. Never a fault: clearance is estimated, not
 * checked (decision L3).
 */
export function findBridges(
  graph: Graph,
  segments: readonly Segment[],
  plankHalfWidth: (partId: string) => number,
  sites: ConnectorSites,
): readonly PlankOverlap[] {
  return planksSharingArea(graph, segments, plankHalfWidth, sites, false);
}

function planksSharingArea(
  graph: Graph,
  segments: readonly Segment[],
  plankHalfWidth: (partId: string) => number,
  sites: ConnectorSites,
  wantSameLevel: boolean,
): readonly PlankOverlap[] {
  const pairKey = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);
  const exempt = new Set<string>();
  for (const w of graph.welds) exempt.add(pairKey(w.a.pieceId, w.b.pieceId));
  for (const group of sites.at.values()) {
    for (let m = 0; m < group.length; m++) {
      for (let n = m + 1; n < group.length; n++) {
        const a = sites.placed[group[m]!]!.pieceId;
        const b = sites.placed[group[n]!]!.pieceId;
        if (a !== b) exempt.add(pairKey(a, b));
      }
    }
  }

  /*
   * LEVELS (two-layer plan, core 3). Planks cross freely on different levels:
   * that is a bridge. A ramp spans the levels of both its ends, so it clashes
   * with track on either, which is the safe reading of a plank whose height
   * changes along its length. Each quad keeps its own segment's span (eng
   * EO1): a station's floor footprint and its raised roof are one piece at
   * two heights, and a single span per piece would let the last one win.
   */
  const quads: Quad[] = [];
  for (const [seg, s] of segments.entries()) {
    if (s.pieceId === undefined) continue;
    const lo = s.level ?? 0;
    const hi = lo + (s.rise ?? 0);
    const [zFrom, zTo] = (s.highAtStart ? [hi, lo] : [lo, hi]).map((l) => l * CLEARANCE.riseMm) as [number, number];
    const slope = !s.body && s.kind === 'straight' && hi !== lo
      ? { x: s.from.x, y: s.from.y, dx: s.to.x - s.from.x, dy: s.to.y - s.from.y, zFrom, zTo }
      : undefined;
    const z = s.body && s.decor
      ? { bottom: s.decor.floorLevel * CLEARANCE.riseMm + s.decor.bottomMm, top: s.decor.floorLevel * CLEARANCE.riseMm + s.decor.topMm }
      : undefined;
    for (const q of plankQuads(s, s.halfWidthMm ?? plankHalfWidth(s.partId), s.pieceId)) {
      quads.push({ ...quad(q.pieceId, q.pts, lo, hi, s.body), seg, ...(slope ? { slope } : {}), ...(z ? { z } : {}) });
    }
  }

  // A uniform grid, a cell about two plank widths, so a quad spans few cells.
  const CELL = 100;
  const grid = new Map<string, number[]>();
  quads.forEach((q, i) => {
    for (let cx = Math.floor(q.minX / CELL); cx <= Math.floor(q.maxX / CELL); cx++) {
      for (let cy = Math.floor(q.minY / CELL); cy <= Math.floor(q.maxY / CELL); cy++) {
        const k = `${cx},${cy}`;
        const cell = grid.get(k);
        if (cell) cell.push(i);
        else grid.set(k, [i]);
      }
    }
  });

  const seen = new Set<string>();
  /** The shared wood of one pair of drawn segments: its area, and its middle weighted by area. */
  interface Place { area: number; sx: number; sy: number }
  const shared = new Map<string, { a: string; b: string; area: number; sx: number; sy: number; places: Map<string, Place>; body?: PlankOverlap['body'] }>();
  for (const cell of grid.values()) {
    for (let m = 0; m < cell.length; m++) {
      for (let n = m + 1; n < cell.length; n++) {
        const i = Math.min(cell[m]!, cell[n]!);
        const j = Math.max(cell[m]!, cell[n]!);
        const p = quads[i]!;
        const q = quads[j]!;
        if (p.pieceId === q.pieceId) continue;
        if (p.maxX <= q.minX || q.maxX <= p.minX || p.maxY <= q.minY || q.maxY <= p.minY) continue;
        const pk = pairKey(p.pieceId, q.pieceId);
        // Welded neighbours may touch, plank to plank; a body is never let off (OV4).
        if (!p.body && !q.body && exempt.has(pk)) continue;
        const sameLevel = p.lo <= q.hi && q.lo <= p.hi;
        if (sameLevel !== wantSameLevel) continue;
        // A body under or over track is not a bridge; only track over track is.
        if (!wantSameLevel && (p.body || q.body)) continue;
        // Two quads can share several cells; clip each pair once.
        const qk = `${i},${j}`;
        if (seen.has(qk)) continue;
        seen.add(qk);
        const region = clipConvex(p.pts, q.pts);
        if (region.length < 3) continue;
        const area = signedArea(region);
        if (!(area > 0)) continue;
        if (clearOfRamp(p, q, region) || clearOfRamp(q, p, region)) continue;
        let cx = 0, cy = 0;
        for (const [x, y] of region) { cx += x; cy += y; }
        const entry = shared.get(pk) ?? {
          a: p.pieceId < q.pieceId ? p.pieceId : q.pieceId,
          b: p.pieceId < q.pieceId ? q.pieceId : p.pieceId,
          area: 0, sx: 0, sy: 0, places: new Map<string, Place>(),
        };
        // The first body seen names the pair; a track quad never displaces it.
        const hit = p.role ? { pieceId: p.pieceId, role: p.role } : q.role ? { pieceId: q.pieceId, role: q.role } : undefined;
        if (hit && !entry.body) entry.body = hit;
        entry.area += area;
        entry.sx += (cx / region.length) * area;
        entry.sy += (cy / region.length) * area;
        /*
         * ONE PLACE PER PAIR OF DRAWN SEGMENTS, not per pair of quads: a
         * curve is cut into several quads, and a place for each would stop a
         * train at the first slice of a curve it passes under, where one
         * place stops it at the middle, as a single `at` always has.
         */
        const sk = `${p.seg},${q.seg}`;
        const place = entry.places.get(sk) ?? { area: 0, sx: 0, sy: 0 };
        place.area += area;
        place.sx += (cx / region.length) * area;
        place.sy += (cy / region.length) * area;
        entry.places.set(sk, place);
        shared.set(pk, entry);
      }
    }
  }

  const out: PlankOverlap[] = [];
  for (const e of shared.values()) {
    if (e.area < (e.body ? OVERLAP_MIN_AREA_BODY_MM2 : OVERLAP_MIN_AREA_MM2)) continue;
    out.push({
      a: e.a, b: e.b, at: [e.sx / e.area, e.sy / e.area], areaMm2: e.area,
      ...(e.body ? { body: e.body } : {}),
      // Places are the route's (track over track); a same-level overlap is one marker.
      // A place of its own only when it is wood enough to be a crossing: an edge nicked by half a millimetre stops no train.
      ...(wantSameLevel ? {} : { places: [...e.places.values()].filter((pl) => pl.area >= OVERLAP_MIN_AREA_MM2).map((pl) => [pl.sx / pl.area, pl.sy / pl.area] as const) }),
    });
  }
  // Stable order, so markers and counts do not reshuffle between edits.
  return out.sort((x, y) => (x.a === y.a ? x.b.localeCompare(y.b) : x.a.localeCompare(y.a)));
}
