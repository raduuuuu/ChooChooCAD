/**
 * THE CARGO CRANE (owner's photos 2026-11-08: one lying on its side on
 * millimetre paper beside a medium straight, one side-on and two end-on
 * standing): two short straights (108, the owner's) side by side, 50 apart,
 * crossing a grey base 390 long under a green gantry; a crane on the
 * gantry's beam over the cargo end.
 *
 *   side view, across the tracks (y)         x: along the tracks, 0 to 108
 *
 *        crane  ___jib___                     y (mm, + toward the cargo end)
 *          ||  /         \__ hook             223  the base's cargo end
 *    ______||_________________________        176  the first leg's foot
 *   |  ______________________________ |       124  the cargo pegs' middle
 *   | |   cargo pegs    post  ==  == | |       36  the black-and-yellow post
 *   |_|_____________________|_A__B__|_|        0   track A;  -50 track B
 *   base                                     -124  the second leg's foot; -167 the far end
 *
 * READ, NOT MEASURED, but for the tracks' length: the base's length and the
 * heights from the lying photo against the medium straight, the places along
 * from the side view, the legs' shape from the end views. Within about 10mm.
 */

import { add, fromInt, scale, zetaPow, type Cyc } from '../src/geom/cyclotomic.js';
import { domeBarrel, domeTop } from '../src/parts/dome.js';
import type { DecorDome, DecorPrism, DecorShape, DecorSlab, MultiRoadPart, Paint, SlopBudget, StraightPart } from '../src/parts/schema.js';
import { CLEARANCE } from './rampSeeds.js';

const ESTIMATED_SLOP: SlopBudget = { axialMm: 0.8, angularDeg: 1.5, calibrationStatus: 'estimated' };
const PROFILE = { heightMm: 0, gaugeWidthMm: 26, plankWidthMm: 40, plankThicknessMm: 12, grooveWidthMm: 6 } as const;
/** A point x along the tracks and y across them, in whole millimetres. */
const xy = (x: number, y: number): Cyc => add(fromInt(x), scale(zetaPow(4), y)) as Cyc;

const GREEN: Paint = { fill: '--paint-roof', line: '--ink' };
const GREY: Paint = { fill: '--paint-grey', line: '--ink' };
const RED: Paint = { fill: '--paint-red', line: '--ink' };
const YELLOW: Paint = { fill: '--paint-yellow', line: '--ink' };
const BEECH: Paint = { fill: '--track-fill', line: '--ink-soft' };
const STRIPE: Paint = { fill: '--ink', line: '--paper' };

/** The tracks: 108 long, the second 50 to the right of the first. */
const LEN = 108;
const PITCH = 50;
/** The base, as deep as the tracks are long (the end views' 128 counts the pegs), from the cargo end (223) to the far end (-167). */
const BASE = { from: 0, to: LEN, cargo: 223, far: -167, top: 10 } as const;
/** The gantry: legs 24 thick across the tracks, the beam from 112 to 146. */
/*
 * Each leg leans in to the beam (the side view, owner 2026-11-08): from the
 * cargo end, the first from 15 to 78 at the floor and 41 to 100 under the
 * beam, the second from 316 to 379 at the floor and 289 to 345 under it.
 * Drawn as sloping posts at both ends of the base.
 */
const LEG_FEET = [[15, 78, 41, 100], [316, 379, 289, 345]] as const;
const BEAM = { bottom: 112, top: 146, from: 17, to: 92 } as const;

const slab = (x: number, y: number, l: number, w: number, bottomMm: number, topMm: number, noun: string, paint: Paint, solid = true): DecorSlab =>
  ({ kind: 'slab', atMm: [x, y], lengthMm: l, widthMm: w, bottomMm, topMm, noun, paint, ...(solid ? {} : { solid: false as const }) });

/**
 * A leg seen end-on: two posts and an arch over the trains' opening between
 * them, filled to the beam. Seen side-on the real legs splay out to the
 * floor; here they step out, 40 thick to 45 up and 24 above.
 */
const leg = ([outFoot, inFoot, outTop, inTop]: readonly [number, number, number, number]): DecorShape[] => {
  // From the cargo end to across the piece; the leg's outline seen side-on, sloping from its foot to its top.
  const y = (d: number) => BASE.cargo - d;
  const section = [[y(outFoot), 0], [y(inFoot), 0], [y(inTop), BEAM.bottom], [y(outTop), BEAM.bottom]] as const;
  const archAt = (outTop + inTop + outFoot + inFoot) / 4 + ((outTop + inTop - outFoot - inFoot) / 4) * 0.7;
  return [
    // Its two posts, at either end of the base, each 18 along.
    { kind: 'prism', fromMm: BASE.from, toMm: BASE.from + 18, sectionMm: section, noun: 'gantry', paint: GREEN },
    { kind: 'prism', fromMm: BASE.to - 18, toMm: BASE.to, sectionMm: section, noun: 'gantry', paint: GREEN },
    // Over the opening between them, seen end-on: an arch near its top, as wide as the leg there.
    { kind: 'arch', fromMm: BASE.from, toMm: BASE.to, baseMm: 80, riseMm: 18, depthMm: 0, widthMm: Math.abs(inTop - outTop), acrossMm: y(archAt), fillToMm: BEAM.bottom, noun: 'gantry', paint: GREEN },
  ];
};

/*
 * The jib, side-on (the side view): a lattice from the head out to over the
 * first track's edge, a top and a bottom chord with six diagonals between.
 */
const JIB = { from: 135, to: 12, x: 54, width: 8, top: [226, 223], bottom: [208, 212], bar: 3 } as const;
const jibAt = (y: number, chord: readonly [number, number]) => chord[0] + ((chord[1] - chord[0]) * (JIB.from - y)) / (JIB.from - JIB.to);
const jib = (): DecorShape[] => {
  const member = (pts: readonly (readonly [number, number])[]): DecorShape =>
    ({ kind: 'prism', fromMm: JIB.x - JIB.width / 2, toMm: JIB.x + JIB.width / 2, sectionMm: pts, solid: false, noun: 'jib', paint: RED });
  const chord = (c: readonly [number, number], down: number) =>
    member([[JIB.from, jibAt(JIB.from, c)], [JIB.to, jibAt(JIB.to, c)], [JIB.to, jibAt(JIB.to, c) - down], [JIB.from, jibAt(JIB.from, c) - down]]);
  const n = 6;
  const diagonals = Array.from({ length: n }, (_, k) => {
    const y0 = JIB.from - ((JIB.from - JIB.to) * k) / n, y1 = JIB.from - ((JIB.from - JIB.to) * (k + 1)) / n;
    // Alternately down and up between the chords, each a bar 3 wide along the jib.
    const [a, b] = k % 2 === 0 ? [[y0, jibAt(y0, JIB.top)], [y1, jibAt(y1, JIB.bottom)]] : [[y0, jibAt(y0, JIB.bottom)], [y1, jibAt(y1, JIB.top)]];
    return member([[a[0]!, a[1]!], [a[0]! - JIB.bar, a[1]!], [b[0]! - JIB.bar, b[1]!], [b[0]!, b[1]!]]);
  });
  return [chord(JIB.top, JIB.bar), chord(JIB.bottom, -JIB.bar), ...diagonals];
};

const CRANE_DECOR: readonly DecorShape[] = [
  // The base either side of the tracks; the tracks' own planks cover it between.
  slab(54, (BASE.cargo + 25) / 2, LEN, BASE.cargo - 25, 0, BASE.top, 'base', GREY),
  slab(54, (-PITCH - 25 + BASE.far) / 2, LEN, -PITCH - 25 - BASE.far, 0, BASE.top, 'base', GREY),
  // Cargo pegs: two rows of four on the cargo half.
  // Square stubs, not discs: sixteen 32-sided discs cost nearly the piece's whole triangle budget (eng D8).
  ...[78, 152].flatMap((y) => [30, 78].flatMap((x) => [-8, 8].map((d) => slab(x, y + d, 6, 6, BASE.top, BASE.top + 8, 'base', GREY)))),
  ...leg(LEG_FEET[0]),
  ...leg(LEG_FEET[1]),
  // The beam, from the first leg's top to the second's.
  slab((BEAM.from + BEAM.to) / 2, BASE.cargo - (LEG_FEET[0][2] + LEG_FEET[1][3]) / 2, BEAM.to - BEAM.from, LEG_FEET[1][3] - LEG_FEET[0][2], BEAM.bottom, BEAM.top, 'gantry', GREEN),
  // The black-and-yellow post between the cargo and the first track, floor to beam, in bands 12 tall.
  ...Array.from({ length: Math.ceil((BEAM.bottom - BASE.top) / 12) }, (_, k) =>
    slab(54, 36, 14, 14, BASE.top + 12 * k, Math.min(BEAM.bottom, BASE.top + 12 * (k + 1)), 'post', k % 2 === 0 ? YELLOW : STRIPE)),
  // The crane on the beam over the cargo end: its beech post with a red band, the yellow head, the jib out over the tracks, the hook and its spreader.
  { kind: 'wheel', axis: 'up', atMm: [54, 135], centreMm: (BEAM.top + 206) / 2, diameterMm: 46, thickMm: 206 - BEAM.top, noun: 'crane', paint: BEECH },
  { kind: 'wheel', axis: 'up', atMm: [54, 135], centreMm: 170, diameterMm: 47, thickMm: 27, noun: 'crane', paint: RED },
  { kind: 'wheel', axis: 'up', atMm: [54, 135], centreMm: 218, diameterMm: 40, thickMm: 24, noun: 'crane', paint: YELLOW },
  { kind: 'wheel', atMm: [54, 160], centreMm: 218, diameterMm: 16, thickMm: 6, noun: 'crane', paint: RED },
  ...jib(),
  // The hook's bar, from the jib's tip down to the spreader.
  slab(54, 20, 4, 4, BEAM.top + 14, 212, 'hook', RED, false),
  // The hook's spreader, just over the beam under the jib's tip, its two arms out either side.
  slab(54, 20, 30, 12, BEAM.top + 4, BEAM.top + 14, 'hook', RED, false),
  ...[-1, 1].map((d) => slab(54 + d * 22, 20, 10, 12, BEAM.top + 4, BEAM.top + 38, 'hook', RED, false)),
];

export const CARGO_CRANE: MultiRoadPart = {
  id: 'CC', brand: 'GENERIC', kind: 'multi-road', name: 'Cargo crane',
  ports: [
    { at: { pos: xy(0, 0), heading: 8 }, polarity: 'socket', name: "first track's near end" },
    { at: { pos: xy(LEN, 0), heading: 0 }, polarity: 'peg', name: "first track's far end" },
    { at: { pos: xy(0, -PITCH), heading: 8 }, polarity: 'socket', name: "second track's near end" },
    { at: { pos: xy(LEN, -PITCH), heading: 0 }, polarity: 'peg', name: "second track's far end" },
  ],
  roads: [
    { from: 0, to: 1, shape: { kind: 'straight', lengthMm: LEN } },
    { from: 2, to: 3, shape: { kind: 'straight', lengthMm: LEN } },
  ],
  sizeLabel: '2 × 108',
  decor: CRANE_DECOR,
  dimensions: {
    status: 'unverified',
    source: "the owner's photos of a real one, 2026-11-08: the tracks' length the owner's (a short straight's), the rest read off the photos",
    note: 'Two 108 tracks 50 apart crossing a base 390 long under a gantry 146 tall, its beam from 112; a crane on the beam to 230, its jib over the tracks. Within about 10mm.',
  },
  slop: ESTIMATED_SLOP, ...PROFILE,
};

/*
 * THE ACTION TUNNEL STATION (owner's photos 2026-11-08: from above on
 * millimetre paper, lying on its side, and standing, side-on and end-on): a
 * grey straight twice a medium straight's length (288, the owner's) through
 * a station: four beech posts and an orange roof arching along the track
 * between them, on a grey base with a round plate in its middle.
 *
 *   side view                      roof: a dome 174 along, 120 across at
 *         ___ crown 162 _____            its ends and 200 in its middle,
 *        /      vents        \\          its rim 100 up
 *       || post            post ||       posts 20 square at 85 and 203 along,
 *   ====||======== track ========||====  42 either side, up to the roof
 *      (______ round plate 170 ______)   base 288, plate 170 across, 8 tall
 *
 * READ, NOT MEASURED, but for the track's length: scaled by it (side view)
 * and by the track's 26 gauge (end view), so within about 10mm. Its track
 * is drawn in beech, as all track is; the real one is grey plastic.
 */
const ORANGE: Paint = { fill: '--paint-orange', line: '--ink' };
const AT_LEN = 288;
const AT_POSTS = { along: [85, 203], across: 42, size: 20 } as const;
/*
 * The roof: a groin vault (dome.ts), 140 along, 104 across at its ends and
 * 160 in its middle (the top view), thin plastic 4 thick. Its round arch
 * springs at the posts, 118 apart, from 90 to its crown at 162 (the side
 * view); the hoods over the posts are arched to 134 in their middle (the end
 * view, the arch's ends the wings behind them); the two meet in the orange X
 * of the top view.
 * Each post stands up to meet it.
 */
const AT_ROOF: DecorDome = {
  kind: 'dome', atMm: [AT_LEN / 2, 0], lengthMm: 140, widthMm: 104, bulgeMm: 28, archMm: AT_POSTS.along[1] - AT_POSTS.along[0],
  baseMm: 90, alongRiseMm: 72, acrossRiseMm: 44, thickMm: 4, noun: 'roof', paint: ORANGE,
};
/*
 * The roof's vent windows (the top view): 11 square on an 18 grid round its
 * middle, five rows along and seven across, but where the roof's orange X
 * creases, where there are none: each window lies on one barrel.
 */
const AT_WINDOWS: DecorDome = {
  ...AT_ROOF,
  noun: 'roof',
  paint: { fill: '--ink', line: '--paper' },
  patches: [-2, -1, 0, 1, 2].flatMap((row) =>
    [-3, -2, -1, 0, 1, 2, 3]
      .map((col) => [row * 18, col * 18, 11, 11] as const)
      .filter(([a, c, l, w]) => new Set([-1, 1].flatMap((i) => [-1, 1].map((j) => domeBarrel(AT_ROOF, a + (i * l) / 2, c + (j * w) / 2)))).size === 1),
  ),
};
/** A post's top: 2 under the roof's underside, as the roof is drawn in flat facets that sag a little between its points. */
const postTop = (x: number, y: number) => Math.floor(domeTop(AT_ROOF, x - AT_LEN / 2, y) - AT_ROOF.thickMm - 2);
/** The sign hangs 15 in from the front posts, where the roof has risen clear of its hood (the end view). */
const SIGN_AT = AT_POSTS.along[0] + 15;
const SIGN_WIDTH = 2 * AT_POSTS.across - AT_POSTS.size;
/** Under the roof at both its ends, where the vault is lowest. */
const signTop = postTop(SIGN_AT, SIGN_WIDTH / 2);
export const ACTION_TUNNEL_STATION: StraightPart = {
  id: 'AT', brand: 'GENERIC', kind: 'straight', name: 'Action Tunnel Station',
  lengthMm: AT_LEN, ends: { start: 'socket', end: 'peg' },
  decor: [
    { kind: 'wheel', axis: 'up', atMm: [AT_LEN / 2, 0], centreMm: 4, diameterMm: 170, thickMm: 8, noun: 'base', paint: GREY },
    ...[-1, 1].flatMap((side) => [AT_LEN / 2 - 103, AT_LEN / 2 + 103].map((x) => slab(x, side * 35, 44, 30, 0, 8, 'base', GREY))),
    ...AT_POSTS.along.flatMap((x) => [-1, 1].map((side) => slab(x, side * AT_POSTS.across, AT_POSTS.size, AT_POSTS.size, 8, postTop(x, side * AT_POSTS.across), 'post', BEECH))),
    AT_ROOF,
    AT_WINDOWS,
    // The sign just inside the roof's front, behind the front posts, 14 tall, 2 under the roof.
    slab(SIGN_AT, 0, 2, SIGN_WIDTH, signTop - 14, signTop, 'sign', { fill: '--paper', line: '--ink' }, false),
  ],
  dimensions: {
    status: 'unverified',
    source: "the owner's photos of a real one, 2026-11-08: the track's length the owner's (two medium straights'), the rest read off the photos",
    note: 'A 288 straight through four posts 20 square, 42 either side, at 85 and 203 along, to about 104; an orange domed roof on them, 140 along, 120 across at its ends and 200 in its middle, its crown 165, its ends curling down over the posts and its corners flaring up; a round plate 170 across in the middle. Within about 10mm.',
  },
  slop: ESTIMATED_SLOP, ...PROFILE,
};

/*
 * THE DOUBLE-ARCH BRIDGE (a contributor's photos, 2026-11-09, issue #231): a 240
 * straight, socket to peg, between two orange sides, each a row of
 * overlapping arches on a flat band, joined over the road by two round
 * cross bars at the big arches' tops. No deck and no supports of its own:
 * like any straight it lies on the floor, or at a level on separate
 * supports.
 *
 *   side view            cross bars 118 to 124, at 86.5 and 156.5 along
 *          ___ crown 126 ___     ___ crown 126 ___
 *         /    inner 110    \ X /    inner 110    \
 *        |                   X                     |
 *    ====|=== band, 23 tall ===================== |====  road, 0 to 240
 *   socket 15                85  158              228  peg
 *
 * - Four equal arches each side, each 143 across, springing at the band's
 *   top: the two big ones whole (15 to 158, 85 to 228); the two at the ends,
 *   centred on the band's ends (15 and 228), show only their lower inner
 *   legs, as ribs inside the big arches, cut where each meets its big arch
 *   (`drawnFromMm`, `drawnToMm`). Each arch is a flat solid band (`band`),
 *   half an ellipse standing upright on the band (`elliptical`), 126 at its
 *   outer edge's crown down to 110 at the opening's, its legs about 11 across.
 *   One plate each side: no edge shows where the arches overlap (decor.ts).
 * - Where the arches rise past one level they block raised track (library.ts);
 *   the low ends and the band never do.
 * - The sides 28.6 either side of the road's middle (the top views, at
 *   the cross bars).
 *
 * READ, NOT MEASURED, but for the length: the side view traced off the side
 * photo, scaled by the 240 along its bottom edge, so within about 5mm.
 */
const DA_LEN = 240;
const DA_SIDE = 28.6;
const DA_BAND = { from: 15, to: 228, top: 23 } as const;
const DA_ARCH = { crown: 126, inner: 110, span: 143 } as const;
const DA_BARS = [86.5, 156.5] as const;
const daArch = (fromMm: number, cut: { drawnFromMm?: number; drawnToMm?: number } = {}): DecorShape => ({
  kind: 'truss', fromMm, toMm: fromMm + DA_ARCH.span, springMm: DA_BAND.top, crownMm: DA_ARCH.crown, innerCrownMm: DA_ARCH.inner,
  sideMm: DA_SIDE, hangers: 0, elliptical: true, braced: false, band: true, ...cut, noun: 'arch', paint: ORANGE,
});
export const DOUBLE_ARCH_BRIDGE: StraightPart = {
  id: 'DA', brand: 'GENERIC', kind: 'straight', name: 'Double-arch bridge',
  lengthMm: DA_LEN, ends: { start: 'socket', end: 'peg' },
  decor: [
    // The flat band along the bottom of each side, 4 thick.
    ...[-1, 1].map((side) => slab((DA_BAND.from + DA_BAND.to) / 2, side * DA_SIDE, DA_BAND.to - DA_BAND.from, 4, 0, DA_BAND.top, 'side', ORANGE)),
    // The two big arches each side, overlapping in the middle.
    daArch(DA_BAND.from),
    daArch(DA_BAND.to - DA_ARCH.span),
    // The half arches at the ends, centred on the band's ends: only their lower inner legs show, from where each
    // meets its big arch, halfway between their middles (equal arches, so there both edges coincide).
    daArch(DA_BAND.from - DA_ARCH.span / 2, { drawnFromMm: DA_BAND.from + DA_ARCH.span / 4 }),
    daArch(DA_BAND.to - DA_ARCH.span / 2, { drawnToMm: DA_BAND.to - DA_ARCH.span / 4 }),
    // The cross bars over the road, about 6 round, at the big arches' tops: they collide as boxes and draw round
    // (the contributor's chat, 2026-11-10).
    ...DA_BARS.flatMap((x): DecorShape[] => [
      { ...slab(x, 0, 6, 2 * DA_SIDE, 118, 124, 'cross bar', ORANGE), drawn: false },
      { kind: 'wheel', atMm: [x, 0], centreMm: 121, diameterMm: 6, thickMm: 2 * DA_SIDE, ringsMm: [], noun: 'cross bar', paint: ORANGE },
    ]),
  ],
  dimensions: {
    status: 'unverified',
    source:
      "a contributor's photos of a real one, 2026-11-09 (issue #231): the length read off two top views beside a medium straight (240.01 and 240.22, agreed 240.11); " +
      'the side view (the band, the arches, the cross bars) traced off a side photo and scaled by that length, the arches\' shape and the opening\'s crown checked against the full-size photo (2026-11-10); ' +
      "the sides' place across read off both top views at the cross bars; nothing from a ruler",
    note: 'A 240 straight between two orange sides 28.6 either side of it: a band 23 tall from 15 to 228 along, two overlapping upright arches each side (15 to 158 and 85 to 228, crowns 126 outer and 110 inner), two round cross bars 118 to 124 up at 86.5 and 156.5, and the inner leg of a half arch at each end of each side. Within about 5mm.',
  },
  slop: ESTIMATED_SLOP, ...PROFILE,
};

/*
 * TWO PRINTED STATIONS (2026-11-21), each one print: a long straight (216)
 * with a station on a base beside it, read off the printable design's own
 * mesh. Where each comes from is in engine/data/origins.ts.
 *
 *   seen along the track, from its start        across in mm, the road's middle at 0
 *
 *                       /\  roof                 the building stands to the LEFT of
 *              canopy  /  \                      the road as it runs from its start
 *   ====|     ___|____|walls|__ trees
 *   road| 24 |      base, 15 tall     |
 *  -20  20   24  26..48  50 ..... 118 120 (Gstaad)   24 ..... 165 (Lausanne)
 *
 * - The road is a plain long straight on the floor. Past its edge the print
 *   runs on 4 more at the road's own height, then the base, 15 tall.
 * - Nothing stands closer than 24 to the road's middle at any height, so a
 *   train passes; a second track cannot lie on the base.
 * - One colour, as printed: every shape wears the same grey, and the road is
 *   beech, as all track is drawn.
 *
 * READ OFF THE MESH, to the millimetre, but for the platform canopies'
 * posts, whose places under the canopy a view from above does not show:
 * those are spaced evenly. Not measured on a printed one.
 */
const PRINT: Paint = GREY;
const ST_LEN = 216;
/** A point of the design, whose own origin is the road's middle: along from the piece's start. */
const sx = (x: number) => x + ST_LEN / 2;
const BASE_TOP = 15;
/** A box of the design: from x0 to x1 along (its own origin) and y0 to y1 across, between two heights. */
const box = (x0: number, x1: number, y0: number, y1: number, bottomMm: number, topMm: number, noun: string): DecorSlab =>
  slab(sx((x0 + x1) / 2), (y0 + y1) / 2, x1 - x0, y1 - y0, bottomMm, topMm, noun, PRINT);
/** A fir tree: a cone, drawn as three steps. */
const fir = (x: number, y: number, acrossMm: number, topMm: number): DecorSlab[] =>
  [1, 0.65, 0.3].map((f, k) => {
    const step = (topMm - BASE_TOP) / 3;
    return slab(sx(x), y, Math.round(acrossMm * f), Math.round(acrossMm * f), BASE_TOP + k * step, BASE_TOP + (k + 1) * step, 'tree', PRINT);
  });
/** A name sign at a platform's end: a board on two posts. */
const nameSign = (x0: number, x1: number, y: number, topMm: number): DecorSlab[] => [
  box(x0, x1, y - 2, y + 2, topMm - 9, topMm, 'sign'),
  box(x0, x0 + 3, y - 2, y + 2, BASE_TOP, topMm - 9, 'sign'),
  box(x1 - 3, x1, y - 2, y + 2, BASE_TOP, topMm - 9, 'sign'),
];
/** A platform canopy: a flat roof 4 thick on posts 3 square along its track side, evenly spaced (their places are not read). */
const platformCanopy = (x0: number, x1: number, y0: number, y1: number, posts: number): DecorSlab[] => [
  box(x0, x1, y0, y1, 44, 48, 'canopy'),
  ...Array.from({ length: posts }, (_, k) => {
    const x = x0 + 2 + (k * (x1 - x0 - 4)) / (posts - 1);
    return box(x - 1.5, x + 1.5, y0 + 1, y0 + 4, BASE_TOP, 44, 'canopy');
  }),
];
const prism = (x0: number, x1: number, sectionMm: readonly (readonly [number, number])[], noun: string): DecorPrism =>
  ({ kind: 'prism', fromMm: sx(x0), toMm: sx(x1), sectionMm, noun, paint: PRINT });
const printedStation = (what: string): StraightPart['dimensions'] => ({
  status: 'unverified',
  source: "a printable design's own mesh, read on 2026-11-21",
  note: `${what} The canopy's posts are spaced evenly, not read. Unverified until a printed one is measured.`,
});

/*
 * THE GSTAAD STATION: a chalet. Walls 120 by 68 to 83, a balcony 8 deep and
 * 55 up at each gable, and a separate roof that drops on: 140 along and 88
 * across, its eaves at 84 and its ridge at 117 along the track, two
 * chimneys to 120 and a clock turret to 139 under a spire to 143. A
 * platform canopy 108 by 22, lamps, name signs, benches and eight firs.
 * Socket at its start, peg at its end.
 */
export const GSTAAD_STATION: StraightPart = {
  id: 'GS', brand: 'GENERIC', kind: 'straight', name: 'Gstaad station',
  lengthMm: ST_LEN, ends: { start: 'socket', end: 'peg' },
  decor: [
    box(-108, 108, 20, 24, 0, 12, 'base'),
    box(-108, 108, 24, 120, 0, BASE_TOP, 'base'),
    box(-60, 60, 50, 118, BASE_TOP, 83, 'station'),
    box(-68, -60, 56, 112, BASE_TOP, 55, 'balcony'),
    box(60, 68, 56, 112, BASE_TOP, 55, 'balcony'),
    // The roof: a gable, its ridge along the track over the walls' middle.
    prism(-70, 70, [[40, 84], [128, 84], [84, 117]], 'roof'),
    box(-42, -34, 92, 100, 108, 120, 'chimney'),
    box(34, 42, 92, 100, 108, 120, 'chimney'),
    box(-7, 7, 77, 91, 111, 139, 'clock'),
    box(-2, 2, 82, 86, 139, 143, 'clock'),
    ...platformCanopy(-54, 54, 26, 48, 4),
    box(-63, -57, 32, 36, BASE_TOP, 52, 'lamp'),
    box(57, 63, 32, 36, BASE_TOP, 52, 'lamp'),
    ...nameSign(-94, -70, 28, 47),
    ...nameSign(70, 94, 28, 47),
    box(-99, -81, 36, 42, BASE_TOP, 27, 'bench'),
    box(81, 99, 36, 42, BASE_TOP, 27, 'bench'),
    ...fir(-94, 80, 16, 45), ...fir(92, 84, 14, 43), ...fir(-90, 108, 12, 38), ...fir(96, 110, 10, 36),
    ...fir(-73, 66, 6, 39), ...fir(73, 70, 6, 37), ...fir(74, 104, 8, 39), ...fir(-74, 104, 7, 36),
  ],
  dimensions: printedStation('A 216 straight beside a base 216 by 96 and 15 tall, 24 from the road\'s middle: walls 120 by 68 to 83 under a gable roof 140 by 88, eaves 84 and ridge 117, a clock turret to 143; a platform canopy 108 by 22 at 48.'),
  slop: ESTIMATED_SLOP, ...PROFILE,
};

/*
 * THE LAUSANNE STATION: a long front in five parts, all 58 or so deep. A
 * hall in the middle (58 along, walls to 69, a mansard to 82, a lantern to
 * 104 and its finial to 111), a wing either side (50 along, to 64, two
 * chimneys each to 75) and a corner pavilion at each end (26 along, walls
 * to 61 under a mansard to 83). A platform canopy 148 by 29, a departure
 * board, name signs; on the town side benches, lamps, a fountain, a kiosk
 * and seven trees. Both ends are sockets: it joins through an adapter.
 */
const mansard = (y0: number, y1: number, wallMm: number, kneeMm: number, topMm: number, inMm: number, kneeInMm: number): readonly (readonly [number, number])[] =>
  [[y0, wallMm], [y1, wallMm], [y1 - kneeInMm, kneeMm], [y1 - inMm, topMm], [y0 + inMm, topMm], [y0 + kneeInMm, kneeMm]];
export const LAUSANNE_STATION: StraightPart = {
  id: 'LS', brand: 'GENERIC', kind: 'straight', name: 'Lausanne station',
  lengthMm: ST_LEN, ends: { start: 'socket', end: 'socket' },
  decor: [
    box(-108, 108, 20, 24, 0, 12, 'base'),
    box(-108, 108, 24, 165, 0, BASE_TOP, 'base'),
    // The corner pavilions.
    ...[[-105, -79], [79, 105]].flatMap(([x0, x1]): DecorShape[] => [
      box(x0!, x1!, 53, 111, BASE_TOP, 61, 'station'),
      prism(x0!, x1!, mansard(53, 111, 61, 74, 83, 11, 4), 'roof'),
    ]),
    // The wings, two chimneys on each.
    ...[[-79, -29], [29, 79]].flatMap(([x0, x1]): DecorShape[] => [
      box(x0!, x1!, 55, 109, BASE_TOP, 56, 'station'),
      prism(x0!, x1!, [[55, 56], [109, 56], [107, 64], [57, 64]], 'roof'),
      box(x0! + 10, x0! + 16, 77, 83, 64, 75, 'chimney'),
      box(x1! - 16, x1! - 10, 77, 83, 64, 75, 'chimney'),
    ]),
    // The hall, its lantern and the clock's gable over the platform.
    box(-29, 29, 51, 113, BASE_TOP, 69, 'station'),
    prism(-29, 29, [[51, 69], [113, 69], [104, 82], [60, 82]], 'roof'),
    box(-10, 10, 54, 58, 69, 85, 'clock'),
    box(-7, 7, 75, 89, 82, 104, 'roof'),
    box(-2, 2, 80, 84, 104, 111, 'roof'),
    ...platformCanopy(-74, 74, 26, 55, 5),
    box(-81, -76, 38, 50, BASE_TOP, 55, 'sign'),
    ...nameSign(-107, -75, 28, 45),
    ...nameSign(75, 107, 28, 45),
    // The town side.
    box(-93, -79, 115, 121, BASE_TOP, 26, 'bench'),
    box(77, 91, 115, 121, BASE_TOP, 26, 'bench'),
    ...[[-62, 122], [62, 122], [-12, 124], [12, 124]].map(([x, y]) => box(x! - 3, x! + 3, y! - 3, y! + 3, BASE_TOP, 53, 'lamp')),
    box(-33, -15, 127, 145, BASE_TOP, 25, 'fountain'),
    box(34, 60, 126, 140, BASE_TOP, 31, 'kiosk'),
    ...fir(-96, 152, 16, 44), ...fir(-50, 152, 16, 44), ...fir(96, 152, 16, 44),
    ...fir(26, 155, 14, 40), ...fir(-74, 156, 14, 40), ...fir(-28, 157, 12, 39), ...fir(74, 157, 12, 39),
  ],
  dimensions: printedStation('A 216 straight, a socket at both ends, beside a base 216 by 141 and 15 tall, 24 from the road\'s middle: a hall to 82 under a lantern to 111, two wings to 64 and two corner pavilions to 83, 210 along in all; a platform canopy 148 by 29 at 48.'),
  slop: ESTIMATED_SLOP, ...PROFILE,
};

/*
 * TWO PRINTED STATIONS WITH FOUR TRACKS EACH (2026-11-30), read off the
 * printable designs' own meshes like the two before them, and drawn the same
 * way: every shape the print's one grey, the track beech. Where each comes
 * from is in engine/data/origins.ts. Each is several prints put together;
 * here it is one piece, as it stands when built.
 *
 * A point of either design is (along, across) from the middle of its own
 * footprint, as the mesh has it; `designBox` moves it to the piece's frame,
 * whose origin is the first track's near end: each design gives where that
 * end is, across and along.
 */
const designBox = (acrossOfFirstTrack: number, alongOfFirstTrack: number) =>
  (x0: number, x1: number, y0: number, y1: number, bottomMm: number, topMm: number, noun: string, more: Partial<DecorSlab> = {}): DecorSlab =>
    ({ ...slab((x0 + x1) / 2 - alongOfFirstTrack, (y0 + y1) / 2 - acrossOfFirstTrack, x1 - x0, y1 - y0, bottomMm, topMm, noun, PRINT), ...more });
const designPrism = (acrossOfFirstTrack: number, alongOfFirstTrack: number) =>
  (x0: number, x1: number, sectionMm: readonly (readonly [number, number])[], noun: string, more: Partial<DecorPrism> = {}): DecorPrism =>
    ({ kind: 'prism', fromMm: x0 - alongOfFirstTrack, toMm: x1 - alongOfFirstTrack, sectionMm: sectionMm.map(([y, z]) => [y - acrossOfFirstTrack, z] as const), noun, paint: PRINT, ...more });
/** The same shape either side of a design's middle line. */
const bothSides = <T>(make: (y0: number, y1: number) => T) => (y0: number, y1: number): T[] => [make(y0, y1), make(-y1, -y0)];

/*
 * THE ZÜRICH HB STATION: a terminus. Four tracks, 92 and 68 apart, run in
 * from one side under a roof and end at buffers; none goes through.
 *
 *   from above (mm from the footprint's middle; the tracks' ends at -108)
 *
 *   across
 *    160 +--------------------------+---------+--+
 *    126 |== track 4 ============[] |         |  |   [] buffer, its face 236
 *     80 |  platform, 2 columns  Y  |concourse|fa|      from the track's end
 *     34 |== track 3 ============[] |         |ca|
 *      0 |  platform                |         |de|   facade: 12 thick, an
 *    -34 |== track 2 ============[] |         |  |      arch in its middle
 *    -80 |  platform, 2 columns  Y  |         |  |
 *   -126 |== track 1 ============[] |         |  |
 *   -160 +--------------------------+---------+--+
 *      -108                       128       204 218   along
 *
 * - Platforms 16 tall; the tracks lie in beds between them, on the floor.
 * - Eight columns, each a Y, hold two platform roofs and two concourse roofs
 *   at 97. The roofs are drawn in 3D only and stop nothing: track one level
 *   up passes under them, and is stopped by the columns and the facade.
 * - The facade: a middle block to 123 with an arched doorway 40 wide and 84
 *   to its crown, an attic to 143 under a mast to 149, a range either side to 104 and a pavilion
 *   at each end to 128.
 *
 * READ OFF THE MESH, to the millimetre, but for the furniture on the
 * platforms and the concourse, drawn as plain boxes where the mesh has
 * something standing, and the concourse roof's slope, drawn in three steps.
 * Not measured on a printed one.
 */
const ZH_FIRST = -126;
/** Along, where the tracks' near ends are. */
const ZH_START = -108;
const ZH_TRACKS = [-126, -34, 34, 126] as const;
/** From a track's end to its buffer's face. */
const ZH_ROAD = 236;
const zb = designBox(ZH_FIRST, ZH_START);
const zp = designPrism(ZH_FIRST, ZH_START);
const ZH_ROOF = { solid: false } as const;
const zhFacade = (): DecorShape[] => {
  const F0 = 204, F1 = 216;
  return [
    // The middle block: two piers, and over the doorway a wall from its arch's crown.
    ...bothSides((y0, y1) => zb(F0, F1, y0, y1, 16, 123, 'station'))(20, 44),
    zb(F0, F1, -20, 20, 84, 123, 'station'),
    // The arch's two haunches, from where it springs (70) to its crown.
    zp(F0, F1, [[-20, 70], [-20, 84], [-6, 84]], 'station'),
    zp(F0, F1, [[20, 70], [6, 84], [20, 84]], 'station'),
    zb(F0, F1, -16, 16, 123, 132, 'station'),
    zb(F0, F1, -4, 4, 132, 143, 'station'),
    // A mast on the attic, the station's highest point.
    zb(F0, 212, -9, -7, 132, 149, 'station'),
    // A range either side, and a pavilion at each end under a stepped gable.
    ...bothSides((y0, y1) => zb(F0, F1, y0, y1, 16, 104, 'station'))(44, 133),
    ...bothSides((y0, y1) => zp(F0, F1, [[y0, 16], [y1, 16], [y1, 119], [y1 > 0 ? 153 : -141, 128], [y1 > 0 ? 141 : -153, 128], [y0, 119]], 'station'))(133, 160),
  ];
};
/** A column: a Y across the platform, 6 along, from the platform to the roof it holds. */
const zhColumn = (x: number, y: number): DecorPrism => zp(x - 3, x + 3, [[y - 3, 16], [y + 3, 16], [y + 18.5, 97], [y - 18.5, 97]], 'column');
const ZH_DECOR: readonly DecorShape[] = [
  // The platforms, from the tracks' ends to the concourse, one floor with it as the mesh has it; the tracks' own planks lie between them.
  zb(-108, 137, -10, 10, 0, 16, 'platform'),
  ...bothSides((y0, y1) => zb(-108, 137, y0, y1, 0, 16, 'platform'))(57, 103),
  ...bothSides((y0, y1) => zb(-108, 137, y0, y1, 0, 16, 'platform'))(149, 160),
  // The buffers, 9 deep and 36 across, behind each track's end beam.
  ...ZH_TRACKS.map((y) => zb(128, 137, y - 18, y + 18, 0, 26, 'buffer')),
  // The concourse, from the buffers to the street edge.
  zb(137, 218, -160, 160, 0, 16, 'concourse'),
  ...ZH_TRACKS.flatMap((y) => [zb(128, 137, y - 23, y - 18, 0, 16, 'concourse'), zb(128, 137, y + 18, y + 23, 0, 16, 'concourse')]),
  ...zhFacade(),
  ...[-80, 80].flatMap((y) => [-45, 55, 136, 178].map((x) => zhColumn(x, y))),
  // On each platform between two tracks: a name sign, a bench, a stairwell, a lift, a departure board, a clock and a bench.
  ...[-80, 80].flatMap((y) => [
    zb(-106, -103, y - 9, y + 9, 16, 47, 'sign'),
    zb(-96, -80, y - 8, y + 8, 16, 27, 'bench'),
    zb(-37, 5, y - 10, y + 10, 16, 25, 'stairs'),
    zb(12, 26, y - 8, y + 8, 16, 55, 'lift'),
    zb(35, 41, y - 14, y + 14, 16, 64, 'sign'),
    zb(68, 76, y - 6, y + 6, 16, 62, 'clock'),
    zb(87, 103, y - 10, y + 10, 16, 37, 'bench'),
  ]),
  // On the concourse: a stairwell at each side; on one half a clock, a kiosk and two benches, on the other the departure board and three posts.
  ...bothSides((y0, y1) => zb(142, 178, y0, y1, 16, 25, 'stairs'))(134, 156),
  zb(156, 164, 51, 69, 16, 78, 'clock'),
  zb(160, 176, 100, 118, 16, 57, 'kiosk'),
  zb(181, 199, 106, 126, 16, 37, 'bench'),
  zb(184, 202, 70, 90, 16, 37, 'bench'),
  zb(165, 171, -131, -53, 16, 80, 'sign'),
  ...[-64, -54, -44].map((y) => zb(191, 197, y - 3, y + 3, 16, 36, 'post')),
  // The platform roofs: a plate at 97, 3 thick, and a glazed ridge to 115 over each row of columns.
  ...bothSides((y0, y1) => zb(-107, 107, y0, y1, 97, 100, 'roof', ZH_ROOF))(0.5, 159.5),
  ...[-80, 80].map((y) => zp(-103, 103, [[y - 17, 100], [y + 17, 100], [y, 115]], 'roof', ZH_ROOF)),
  // The concourse roofs: a plate, and a ridge across the tracks to 119, in three steps.
  ...bothSides((y0, y1) => zb(108, 203.5, y0, y1, 97, 100, 'roof', ZH_ROOF))(0.5, 159.5),
  ...([[125, 188, 100, 106], [135, 178, 106, 113], [146, 166, 113, 119]] as const).flatMap(([x0, x1, z0, z1]) =>
    bothSides((y0, y1) => zb(x0, x1, y0, y1, z0, z1, 'roof', ZH_ROOF))(5, 155)),
];
export const ZURICH_HB_STATION: MultiRoadPart = {
  id: 'ZH', brand: 'GENERIC', kind: 'multi-road', name: 'Zürich HB station',
  ports: ZH_TRACKS.map((y, k) => ({ at: { pos: xy(0, y - ZH_FIRST), heading: 8 }, polarity: 'socket' as const, name: `track ${k + 1}'s end` })),
  roads: [],
  stubs: ZH_TRACKS.map((_, k) => ({ from: k, lengthMm: ZH_ROAD })),
  // Its footprint, as a crossing's or a pier's label is: 326 along (tracks, buffers and concourse) by 320 across.
  sizeLabel: '326×320',
  decor: ZH_DECOR,
  dimensions: {
    status: 'unverified',
    source: "a printable design's own mesh, read on 2026-11-30",
    note: 'A terminus 326 by 320 and 149 tall: four tracks 236 long, 92, 68 and 92 apart, each a socket at its end and a buffer at its head; platforms 16 tall between them, a concourse behind the buffers and a facade 12 thick along the street edge, an arched doorway in its middle. Roofs at 97 on eight columns. The furniture is drawn as plain boxes and the concourse roof in steps. Unverified until a printed one is measured.',
  },
  slop: ESTIMATED_SLOP, ...PROFILE,
};

/*
 * THE EMBARCADERO STATION: two levels. Two tracks on the floor either side
 * of an island platform, and two more one level up on a deck over them,
 * beside a raised platform with three shelters. All four are 216 long with
 * a socket at both ends, so each joins through an adapter or to a peg.
 *
 *   seen along the tracks, from their near ends (across in mm from the middle)
 *
 *                              clock tower, to 195
 *        shelters  ___            | |   palms, a kiosk
 *    __==A==__|platform|__==B==___|_|______      deck, its roads one level up:
 *   |post          column                 |wall  A at -52, B at 22
 *   |__==1==__|  platform  |__==2==_______|____  floor roads: 1 at -42, 2 at 42
 *   -80      -19          19             70  80
 *
 * - The front (the first track's side) is open between four posts; the back
 *   is a wall the deck's whole height.
 * - The printed deck's rails are 75 above the table. Here its roads are on
 *   the raised level, as every raised road is, and everything standing on
 *   the deck keeps its height above the rails.
 *
 * READ OFF THE MESH, to the millimetre, but for the two signs on the raised
 * platform, whose boards are drawn as plain boxes. Not measured on a
 * printed one, and the deck's height on a printed one is not either.
 */
const EM_FIRST = -42;
const EM_LEN = 216;
const eb = designBox(EM_FIRST, -EM_LEN / 2);
/** The deck's underside and its roads' top, and a height of the print's upper part (whose rails are at 75) above them. */
const EM_DECK = CLEARANCE.riseMm;
const EM_TOP = EM_DECK + PROFILE.plankThicknessMm;
const up = (printMm: number) => printMm - 75 + EM_TOP;
/** A square stack about one middle: the clock tower, widest first. */
const emTower = (x: number, y: number, steps: readonly (readonly [number, number, number])[]): DecorSlab[] =>
  steps.map(([size, z0, z1]) => eb(x - size / 2, x + size / 2, y - size / 2, y + size / 2, up(z0), up(z1), 'clock tower'));
const emPalm = (x0: number, y0: number, topMm: number): DecorSlab[] => [
  eb(x0 + 6, x0 + 9, y0 + 6, y0 + 9, up(76), up(topMm - 6), 'palm'),
  eb(x0, x0 + 15, y0, y0 + 15, up(topMm - 6), up(topMm), 'palm'),
];
const EM_DECOR: readonly DecorShape[] = [
  // THE FLOOR LEVEL: the base beside and between the two tracks, and the island platform.
  eb(-108, 108, -80, -62, 0, 13, 'base'),
  eb(-108, 108, -22, 22, 0, 12, 'base'),
  eb(-108, 108, 62, 70, 0, 14, 'base'),
  eb(-102, 102, -19, 19, 12, 16, 'platform'),
  // The back wall, and the four posts along the open front.
  eb(-108, 108, 70, 80, 0, EM_DECK, 'wall'),
  ...[-102, -34, 34, 102].map((x) => eb(x - 3, x + 3, -78, -72, 13, EM_DECK, 'post')),
  // Five columns on the platform, three benches, and an escalator climbing in three steps.
  ...[-80, -40, 0, 40, 80].map((x) => eb(x - 4, x + 4, -4, 4, 16, EM_DECK, 'column')),
  ...[-60, -20, 20].map((x) => eb(x - 7, x + 7, -2, 2, 16, 21, 'bench')),
  ...([[44, 52, 31], [52, 60, 40], [60, 66, 47]] as const).map(([x0, x1, top]) => eb(x0, x1, -8, 8, 16, top, 'escalator')),
  // THE DECK: its slab between and beside the two raised tracks, whose own planks complete it.
  eb(-108, 108, -80.8, -72, EM_DECK, EM_TOP, 'deck'),
  eb(-108, 108, -32, 2, EM_DECK, EM_TOP, 'deck'),
  eb(-108, 108, 42, 80, EM_DECK, EM_TOP, 'deck'),
  // The raised platform between the tracks, a step down at each end, and the plaza along the back.
  eb(-92, 92, -29, -5, EM_TOP, up(79), 'platform'),
  eb(-96, -92, -29, -5, EM_TOP, up(77), 'platform'),
  eb(92, 96, -29, -5, EM_TOP, up(77), 'platform'),
  eb(-108, 108, 45, 80, EM_TOP, up(76.2), 'plaza'),
  // Three shelters: a roof 4 thick on a back panel.
  ...[-50, 0, 50].flatMap((x) => [
    eb(x - 16, x + 16, -27, -8, up(101), up(105), 'shelter'),
    eb(x - 14, x + 14, -20, -18, up(79), up(101), 'shelter'),
  ]),
  // Two signs on the platform: one on a post at its near end, one a long board behind two shelters.
  eb(-86, -68, -19, -17, up(100), up(115), 'sign'),
  eb(-84, -81, -19, -17, up(79), up(100), 'sign'),
  eb(21, 77, -19, -17, up(105), up(115), 'sign'),
  // On the plaza: a kiosk, a pylon, five palms and the clock tower.
  eb(24, 56, 52, 71, up(76.2), up(92.2), 'kiosk'),
  eb(61, 66, 59, 64, up(76.2), up(106.2), 'sign'),
  ...emPalm(-57, 48, 102.8), ...emPalm(-52, 64, 98.8), ...emPalm(-22, 48, 102.8), ...emPalm(73, 48, 102.8), ...emPalm(89, 64, 98.8),
  ...emTower(-80, 62, [[30, 76.2, 78], [26, 78, 86], [20, 86, 148], [24, 148, 163], [16, 163, 178], [13, 178, 183], [7, 183, 188], [2, 188, 196.7]]),
];
const EM_ROADS = [
  { across: -42, raised: false, name: 'first floor track' },
  { across: 42, raised: false, name: 'second floor track' },
  { across: -52, raised: true, name: 'first raised track' },
  { across: 22, raised: true, name: 'second raised track' },
] as const;
export const EMBARCADERO_STATION: MultiRoadPart = {
  id: 'EM', brand: 'GENERIC', kind: 'multi-road', name: 'Embarcadero station',
  ports: EM_ROADS.flatMap((r) => [
    { at: { pos: xy(0, r.across - EM_FIRST), heading: 8 }, polarity: 'socket' as const, name: `${r.name}'s near end`, ...(r.raised ? { level: 1 as const } : {}) },
    { at: { pos: xy(EM_LEN, r.across - EM_FIRST), heading: 0 }, polarity: 'socket' as const, name: `${r.name}'s far end`, ...(r.raised ? { level: 1 as const } : {}) },
  ]),
  roads: EM_ROADS.map((_, k) => ({ from: 2 * k, to: 2 * k + 1, shape: { kind: 'straight' as const, lengthMm: EM_LEN } })),
  // Its footprint: 216 along by 161 across.
  sizeLabel: '216×161',
  // The floor tracks run under the deck: a train on them is checked against it, as under plain raised track.
  deckClearanceMm: EM_DECK,
  decor: EM_DECOR,
  dimensions: {
    status: 'unverified',
    source: "a printable design's own mesh, read on 2026-11-30",
    note: 'Two levels, 216 by 161: two floor tracks 84 apart either side of an island platform, and two raised tracks 74 apart on a deck over them, 10 and 20 off the floor tracks; all four 216 long, a socket at both ends. Open between four posts on the first track\'s side, a wall on the other; on the deck a platform with three shelters, a plaza and a clock tower. The printed deck\'s rails are 75 off the table; here they are on the raised level. Unverified until a printed one is measured.',
  },
  slop: ESTIMATED_SLOP, ...PROFILE,
};

/*
 * THE ZÜRICH HB TRACK FAN: the switch that comes with the terminus. One
 * heel, and four roads that spread to the station's four tracks, so one
 * line of track reaches every platform.
 *
 *   seen from over it (along in mm from the heel, across from its middle)
 *
 *                         ____________ road 4, at 126
 *                   _____/ ___________ road 3, at 34
 *    heel ========<_______ ___________ road 2, at -34
 *                        \____________ road 1, at -126
 *         0                          243
 *
 * - Every end is a socket, the station's ends too: the kit joins each road
 *   to its track with a peg-to-peg adapter, which adds no length.
 * - Its mirror image is itself, so it has no F.
 *
 * READ OFF THE MESH (2026-12-02): the heel's end face and the four ends'
 * faces are 242.9 apart, ROUNDED to 243 for the whole-millimetre grid; the
 * four ends are at the station's own track positions to 0.1mm. Each road is
 * drawn as an S-bend of two equal arcs; the printed roads run straight for a
 * stretch before each end, so the drawing and its overlap footprint between
 * the ends are approximate, the ends exact. Not measured on a printed one.
 */
const ZF_LENGTH = 243;
const ZF_ROADS = ['first road', 'second road', 'third road', 'fourth road'] as const;
export const ZURICH_HB_TRACK_FAN: MultiRoadPart = {
  id: 'ZF', brand: 'GENERIC', kind: 'multi-road', name: 'Zürich HB track fan',
  ports: [
    { at: { pos: xy(0, 0), heading: 8 }, polarity: 'socket', name: 'heel', kind: 'heel' },
    ...ZH_TRACKS.map((y, k) => ({ at: { pos: xy(ZF_LENGTH, y), heading: 0 }, polarity: 'socket' as const, name: ZF_ROADS[k]! })),
  ],
  roads: ZH_TRACKS.map((y, k) => ({ from: 0, to: k + 1, shape: { kind: 's-bend' as const, lengthMm: ZF_LENGTH, offsetMm: y } })),
  sizeLabel: '243mm',
  dimensions: {
    status: 'unverified',
    source: "a printable design's own mesh, read on 2026-12-02",
    note: 'A fan 243 long and 292 across: one heel and four roads ending 92, 68 and 92 apart, where the Zürich HB station\'s tracks are, every end a socket. The ends are exact (242.9 along, rounded to 243); each road is an S-bend, drawn as two arcs, so the drawing and its overlap footprint are approximate.',
  },
  slop: ESTIMATED_SLOP, ...PROFILE,
};

export const CRANE_SEEDS: readonly MultiRoadPart[] = [CARGO_CRANE];
/** Stations of several tracks in one piece: a terminus, and one on two levels. */
export const STATION_SEEDS: readonly MultiRoadPart[] = [ZURICH_HB_STATION, EMBARCADERO_STATION];
/** Track that comes with a station: the terminus's fan of four roads. */
export const STATION_TRACK_SEEDS: readonly MultiRoadPart[] = [ZURICH_HB_TRACK_FAN];
/** Straights with their own decoration that work like no standard part. */
export const TRACK_DECOR_SEEDS: readonly StraightPart[] = [ACTION_TUNNEL_STATION, DOUBLE_ARCH_BRIDGE, GSTAAD_STATION, LAUSANNE_STATION];
