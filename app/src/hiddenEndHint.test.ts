/**
 * A FREE END UNDER A BRIDGE IS POINTED TO THE LIST (generic-TODOS.md P3).
 *
 * Raised track is drawn after the floor's ends, so where raised wood covers a
 * free floor end the wood takes the click, and the end is reachable only from
 * the layout list. The canvas says so in one line.
 *
 * Value: protects=the plank test (`onPlank`) and the hint's count and wording
 * Value: fails_when=an end under raised wood goes uncounted, one beside it is
 * counted, or the hint shows with nothing hidden
 * Value: why_new=nothing told a mouse user the list exists
 * Value: seam=renderToStaticMarkup for the canvas; `onPlank` directly
 * Value: no_claim=that the wood really takes the click (no hit testing
 * without a layout engine)
 */

import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BUILT_IN, makeResolver } from '../../engine/data/library.js';
import { add, fromInt, scale, zetaPow, type Cyc } from '../../engine/src/geom/cyclotomic.js';
import { placeAll } from '../../engine/src/graph/frames.js';
import { portsOf, type Frame, type Graph, type Piece } from '../../engine/src/graph/model.js';
import { onPlank } from '../../engine/src/graph/overlap.js';
import { renderGraph } from '../../engine/src/graph/render.js';
import { TrackCanvas } from './TrackCanvas.js';
import { weldTargets } from './trackPath.js';

const resolve = makeResolver(BUILT_IN);
const ports = (p: Piece) => portsOf(resolve(p.partId), p.turn);
const half = (id: string) => resolve(id).plankWidthMm / 2;
const at = (x: number, y: number, heading: number, level = 0): Frame => {
  const pos = add(fromInt(x), scale(zetaPow(4), y)) as Cyc;
  return level === 0 ? { pos, heading } : { pos, heading, level };
};

/** A floor straight `f` from (0, fy), and a raised straight `u` across x = 144. */
const bridge = (fy: number): Graph => ({
  pieces: [
    { pieceId: 'f', partId: 'A', turn: 'left' },
    { pieceId: 'u', partId: 'A', turn: 'left' },
  ],
  welds: [],
  anchors: new Map([
    ['f', at(0, fy, 0)],
    ['u', at(144, -72, 4, 1)],
  ]),
});
const drawn = (g: Graph) => renderGraph(g, ports, resolve, placeAll(g, ports));
const text = (g: Graph) =>
  renderToStaticMarkup(createElement(TrackCanvas, { render: drawn(g), resolve })).replace(/<[^>]+>/g, ' ');

describe('onPlank', () => {
  /*
   * MUTATION PROOF, run: the edge test flipped to `<= 0`: fails with
   * `expected false to be true`.
   */
  it('on the wood, at its edge, and just off it', () => {
    const segs = drawn(bridge(0)).segments.filter((s) => s.pieceId === 'u');
    expect(onPlank(144, 0, segs, half)).toBe(true);
    expect(onPlank(144 + 19, 0, segs, half)).toBe(true);
    expect(onPlank(144 + 21, 0, segs, half)).toBe(false);
  });

  /*
   * Wood all round a point is asked of all the planks together. A curve's
   * plank is a row of slices (eight, for the large curve's eighth of a
   * turn), and a point on the line between two of them is on the edge of
   * each: asked of one slice at a time, 1mm inside, it was inside neither.
   * MUTATION PROOF, run: `onPlank` asking each plank alone for the 1mm (the
   * points round it tested against one quad at a time): fails with
   * `expected [ 7, 7 ] to deeply equal [ +0, 7 ]`.
   */
  it('a point on the line between two slices of a raised curve has wood all round it', () => {
    const curve: Graph = { pieces: [{ pieceId: 'c', partId: 'E', turn: 'left' }], welds: [], anchors: new Map([['c', at(0, 0, 0, 1)]]) };
    const segs = drawn(curve).segments;
    const [seg] = segs;
    if (!seg || seg.kind === 'straight') throw new Error('the large curve is one curved segment');
    const r = seg.centrelineRadiusMm!;
    let turn = seg.to.h - seg.from.h;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn <= -Math.PI) turn += 2 * Math.PI;
    // The centre the curve turns about: on the left of its start for a left turn.
    const side = Math.sign(turn);
    const cx = seg.from.x - Math.sin(seg.from.h) * r * side, cy = seg.from.y + Math.cos(seg.from.h) * r * side;
    const a0 = Math.atan2(seg.from.y - cy, seg.from.x - cx);
    // The middle of the wood at each of the seven lines between its eight slices.
    const seams = [1, 2, 3, 4, 5, 6, 7].map((k) => a0 + (turn * k) / 8).map((a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const);
    // The same lines half a millimetre in from the wood's inner side: no wood all round those.
    const nearSide = seams.map(([x, y]) => [x + (cx - x) * ((half('E') - 0.5) / r), y + (cy - y) * ((half('E') - 0.5) / r)] as const);
    expect([
      seams.filter(([x, y]) => !onPlank(x, y, segs, half, 1)).length,
      nearSide.filter(([x, y]) => onPlank(x, y, segs, half) && !onPlank(x, y, segs, half, 1)).length,
    ]).toEqual([0, 7]);
  });
});

describe('the hint on the canvas', () => {
  /*
   * MUTATION PROOFS, run (the markup's tags become spaces, hence the blank
   * start of each quoted value):
   * - the hint never rendered (`hiddenEnds > 0` as `false`): fails with
   *   `expected '                                     …' to contain '1 free
   *   end is under raised track. Rea…'`.
   * - every free floor end counted, covered or not (`onPlank(…)` as `true`):
   *   the same failure, and the second spec fails with
   *   `expected '                                     …' not to contain
   *   'under raised track'`.
   */
  it('one free floor end under the bridge: says so, and where to reach it', () => {
    expect(text(bridge(0))).toContain('1 free end is under raised track. Reach it from “This layout, as a list”.');
  });

  it('with the floor straight clear of the bridge, no hint', () => {
    expect(text(bridge(200))).not.toContain('under raised track');
  });

  /*
   * A two-level station's own raised roads lie over the edge its floor ends
   * are on; those ends are in the open and stay clickable.
   * MUTATION PROOF, run: TrackCanvas counting ends of a piece drawn in the
   * raised pass (`!drawnLast.has(p.pieceId) &&` removed): fails with
   * `expected '                                     …' not to contain
   * 'under raised track'`.
   */
  it('a station on two levels, alone: its own deck hides none of its floor ends', () => {
    const station: Graph = { pieces: [{ pieceId: 'p', partId: 'EM', turn: 'left' }], welds: [], anchors: new Map([['p', at(0, 0, 0)]]) };
    expect(text(station)).not.toContain('under raised track');
  });

  /*
   * Raised track joined to the deck ends on the very line the floor ends
   * beside it sit on. They are still drawn last and take clicks, so the
   * hint must not send anyone to the list for them.
   * MUTATION PROOF, run: TrackCanvas counting ends of a piece drawn in the
   * raised pass (`!drawnLast.has(p.pieceId) &&` removed): the same message
   * as the test before this one.
   */
  it('a station on two levels with raised track on its deck: still none of its floor ends is hidden', () => {
    const joined: Graph = {
      pieces: [{ pieceId: 'p', partId: 'EM', turn: 'left' }, { pieceId: 'u', partId: 'A', turn: 'left' }],
      welds: [{ a: { pieceId: 'p', port: 5 }, b: { pieceId: 'u', port: 1 } }],
      anchors: new Map([['p', at(0, 0, 0)]]),
    };
    expect(text(joined)).not.toContain('under raised track');
  });

  /*
   * Eight ends of one piece, some 10mm apart: each says which level it is
   * on, and each raised one casts the raised shadow (design review
   * 2026-12-01, D1 and D3). A piece on one level keeps its ends' names; its
   * raised ends still cast the shadow.
   * MUTATION PROOFS, run:
   * - TrackCanvas naming no level (`bothLevels` always empty): `expected
   *   [ +0, +0, 4 ] to deeply equal [ 4, 4, 4 ]`.
   * - the shadow drawn under every end (`(p.level ?? 0) >= 1 &&` removed
   *   before the `port-shadow` circle): `expected [ 4, 4, 8 ] to deeply
   *   equal [ 4, 4, 4 ]`.
   */
  it('a station on two levels names each end\'s level, and its raised ends cast the raised shadow', () => {
    const html = (g: Graph) => renderToStaticMarkup(createElement(TrackCanvas, { render: drawn(g), resolve, onPortClick: () => {} }));
    const count = (s: string, re: RegExp) => [...s.matchAll(re)].length;
    const station = html({ pieces: [{ pieceId: 'p', partId: 'EM', turn: 'left' }], welds: [], anchors: new Map([['p', at(0, 0, 0)]]) });
    expect([count(station, /socket end, on the floor"/g), count(station, /socket end, raised"/g), count(station, /class="port-shadow"/g)]).toEqual([4, 4, 4]);
    // The bridge of the first tests: a floor straight and a raised one, each a piece on one level.
    const plain = html(bridge(200));
    expect([count(plain, /end, on the floor"/g), count(plain, /end, raised"/g), count(plain, /class="port-shadow"/g)]).toEqual([0, 0, 2]);
  });

  /*
   * Every shadow is drawn before any end's dot. Drawn with its own end, the
   * shadow of a raised end fell over the floor end 10mm from it wherever
   * that one came first in the drawing: with the station turned half round
   * it covered the middle of the dot and more than half of it.
   * MUTATION PROOF, run: the shadow's circle drawn inside its own end's
   * `port-marks` group again, before the dot: `expected [ 4, false ] to
   * deeply equal [ 4, true ]`.
   */
  it('a raised end\'s shadow never lies over another end\'s dot: all shadows are drawn before any end', () => {
    const turned: Graph = { pieces: [{ pieceId: 'p', partId: 'EM', turn: 'left' }], welds: [], anchors: new Map([['p', at(0, 0, 8)]]) };
    const html = renderToStaticMarkup(createElement(TrackCanvas, { render: drawn(turned), resolve, onPortClick: () => {} }));
    const shadows = [...html.matchAll(/class="port-shadow"/g)].map((m) => m.index);
    expect([shadows.length, shadows.every((i) => i < html.indexOf('<g class="port"'))]).toEqual([4, true]);
  });

  /*
   * A raised end that can't be joined dims, and its shadow with it (design
   * review 2026-12-01, D5). The shadow is drawn apart from its end, so it
   * carries the refusal itself, and the stylesheet dims it by the same
   * token the end uses.
   * MUTATION PROOFS, run:
   * - TrackCanvas giving every shadow the plain class (`'port-shadow-mark
   *   is-unjoinable'` as `'port-shadow-mark'`): `expected [ +0, 4, true ]
   *   to deeply equal [ 1, 4, true ]`.
   * - app.css dimming the shadow by a figure of its own (`opacity: 0.3`):
   *   `expected [ 1, 4, false ] to deeply equal [ 1, 4, true ]`.
   */
  it('a refused raised end\'s shadow dims with it', () => {
    const station: Graph = { pieces: [{ pieceId: 'p', partId: 'EM', turn: 'left' }], welds: [], anchors: new Map([['p', at(0, 0, 0)]]) };
    const markup = renderToStaticMarkup(createElement(TrackCanvas, {
      render: drawn(station), resolve, onPortClick: () => {}, unjoinable: new Map([['p#4', 'levels' as const]]),
    }));
    const css = readFileSync(new URL('./app.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = [...css.matchAll(/\.port-shadow-mark\.is-unjoinable\s*\{([^}]*)\}/g)].at(-1)?.[1] ?? '';
    expect([
      [...markup.matchAll(/class="port-shadow-mark is-unjoinable"/g)].length,
      [...markup.matchAll(/class="port-shadow-mark/g)].length,
      /opacity:\s*var\(--unjoinable-opacity\)/.test(rule),
    ]).toEqual([1, 4, true]);
  });

  /*
   * A ramp has an end on each level too, and only the two: its ends keep
   * their names. The level is said on a station's ends, where it is needed.
   * MUTATION PROOF, run: TrackCanvas naming the level on any piece with ends
   * on two levels (`&& s.ends > 2` removed): `expected [ true, true, 2 ] to
   * deeply equal [ false, false, 2 ]`.
   */
  it('a ramp\'s two ends keep their names', () => {
    const ramp: Graph = { pieces: [{ pieceId: 'n', partId: 'N', turn: 'left' }], welds: [], anchors: new Map([['n', at(0, 0, 0)]]) };
    const html = renderToStaticMarkup(createElement(TrackCanvas, { render: drawn(ramp), resolve, onPortClick: () => {} }));
    expect([/on the floor"/.test(html), /, raised"/.test(html), [...html.matchAll(/<g class="port"/g)].length]).toEqual([false, false, 2]);
  });

  /*
   * A raised straight laid right over a floor one: each floor end is only on
   * the raised wood's edge, but a raised end sits on the same spot, covers
   * its dot and takes its click. Both are hidden, and the hint says so.
   * MUTATION PROOF, run: TrackCanvas counting only ends well under the wood
   * (the `|| (onPlank(...) && underAnEnd(p))` clause removed): `expected
   * '      …' to contain '2 free ends are under raised track'`.
   */
  it('a floor end with a raised end on the same spot is hidden, though it is only on the wood\'s edge', () => {
    const stacked: Graph = {
      pieces: [{ pieceId: 'f', partId: 'A', turn: 'left' }, { pieceId: 'u', partId: 'A', turn: 'left' }],
      welds: [],
      anchors: new Map([['f', at(0, 0, 0)], ['u', at(0, 0, 0, 1)]]),
    };
    expect(text(stacked)).toContain('2 free ends are under raised track');
  });

  /*
   * The shadow is the raised track's own colour, never a new one (DESIGN.md
   * rules 1 and 11), and it takes no click. Read from the stylesheet as
   * text, comments stripped, the last matching rule.
   * MUTATION PROOF, run: app.css giving `.port-shadow` the ink (`fill:
   * var(--ink)`): `expected [ false, true ] to deeply equal [ true, true ]`.
   */
  it('the end\'s shadow is the track shadow\'s colour and takes no click', () => {
    const css = readFileSync(new URL('./app.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = [...css.matchAll(/\.port-shadow\s*\{([^}]*)\}/g)].at(-1)![1]!;
    expect([/fill:\s*var\(--track-shadow\)/.test(rule), /pointer-events:\s*none/.test(rule)]).toEqual([true, true]);
  });

  /*
   * Track leaving the station side by side on both levels ends on one line,
   * 10 apart: the floor straight's free end lies on the very edge of the
   * raised straight's wood, half its dot showing. It is not under it.
   * MUTATION PROOF, run: TrackCanvas counting the edge as under (the `1`
   * passed to `onPlank` for `insideMm` removed): `expected '      …' not to
   * contain 'under raised track'`.
   */
  it('floor track and raised track leaving a station together: the floor end on the raised wood\'s edge is not hidden', () => {
    const both: Graph = {
      pieces: [{ pieceId: 'p', partId: 'EM', turn: 'left' }, { pieceId: 'f', partId: 'A', turn: 'left' }, { pieceId: 'u', partId: 'A', turn: 'left' }],
      welds: [{ a: { pieceId: 'p', port: 0 }, b: { pieceId: 'f', port: 1 } }, { a: { pieceId: 'p', port: 4 }, b: { pieceId: 'u', port: 1 } }],
      anchors: new Map([['p', at(0, 0, 0)]]),
    };
    expect(text(both)).not.toContain('under raised track');
    // Well under the wood, an end is still hidden: the bridge of the first tests.
    expect(text(bridge(0))).toContain('under raised track');
  });

  /*
   * Two raised straights in line off the station's deck, and a floor
   * straight under them: its free end is under the line where the two join,
   * on the edge of each one's wood and 10mm from the nearest raised end,
   * its whole dot covered. It is hidden.
   * MUTATION PROOF, run: `onPlank` asking each plank alone for the 1mm:
   * `expected '      …' to contain '1 free end is under raised track'`.
   */
  it('a floor end under the line where two raised straights join is hidden', () => {
    const under: Graph = {
      pieces: [{ pieceId: 'p', partId: 'EM', turn: 'left' }, { pieceId: 'f', partId: 'A', turn: 'left' }, { pieceId: 'u', partId: 'A', turn: 'left' }, { pieceId: 'v', partId: 'A', turn: 'left' }],
      welds: [{ a: { pieceId: 'p', port: 0 }, b: { pieceId: 'f', port: 1 } }, { a: { pieceId: 'p', port: 4 }, b: { pieceId: 'u', port: 1 } }, { a: { pieceId: 'u', port: 0 }, b: { pieceId: 'v', port: 1 } }],
      anchors: new Map([['p', at(0, 0, 0)]]),
    };
    expect(text(under)).toContain('1 free end is under raised track');
  });

  /*
   * The Join button between two floor ends is drawn after both. An end of a
   * piece drawn in the last pass (this station, any up-and-over bridge) is
   * drawn there too, so the button must be, or the end's dot covers it.
   * MUTATION PROOF, run: TrackCanvas drawing a suggestion by its level alone
   * (the filter as `(g.level >= 1) === raised`): `expected [ [ true, false
   * ], …(2) ] to deeply equal [ Array(3) ]`.
   */
  it('a Join button at a floor end of a station or a bridge is drawn after that end', () => {
    const after = (partId: string) => {
      const g: Graph = {
        pieces: [{ pieceId: 'p', partId, turn: 'left' }, { pieceId: 's', partId: 'A', turn: 'left' }],
        welds: [],
        anchors: new Map([['p', at(0, 0, 0)], ['s', at(-150, 0, 0)]]),
      };
      const html = renderToStaticMarkup(createElement(TrackCanvas, {
        render: drawn(g), resolve, onPieceSelect: () => {}, onPortClick: () => {},
        suggestions: [{ a: { pieceId: 's', port: 1 }, b: { pieceId: 'p', port: 0 }, at: [-3, 0], level: 0 }], onSuggest: () => {},
      }));
      const button = html.indexOf('class="join-suggest"');
      return [button > 0, [...html.matchAll(/<g class="port"/g)].every((m) => m.index < button)];
    };
    expect([after('EM'), after('SA'), after('A')]).toEqual([[true, true], [true, true], [true, true]]);
  });

  /*
   * A JOINT (the target that breaks it) at a floor end of a piece drawn in
   * the last pass is drawn there too, after that piece: left in the floor
   * pass, the station's own hit area, drawn later, lay over it and took the
   * click, and the joint could not be broken with a mouse. Whichever of the
   * joint's two ends is the station's.
   *
   * Value: protects=the joint between a floor end of a two-level station (or
   * an up-and-over bridge) and floor track is drawn after that piece, so it
   * takes its own click; fails_when=TrackCanvas sorts a joint into a pass by
   * the level of its first end alone; why_new=weldBreak.test.ts pins joints
   * against free ends on one level, and the pins here cover ends and the
   * Join button, not joints; seam=none; no_claim=a real pointer's hit test
   * (document order stands in for paint order, as in weldBreak.test.ts)
   *
   * MUTATION PROOF, run: TrackCanvas drawing a joint by its first end's
   * level alone (the welds filter as `raisedPort(w.a) === raised`):
   * `expected [ false, false, false, true ] to deeply equal [ true, true,
   * true, true ]`.
   */
  it('a joint at a floor end of a station or a bridge is drawn after that piece', () => {
    const after = (partId: string, stationFirst: boolean) => {
      const p = { pieceId: 'p', port: 0 }, s = { pieceId: 's', port: 1 };
      const g: Graph = {
        pieces: [{ pieceId: 'p', partId, turn: 'left' }, { pieceId: 's', partId: 'A', turn: 'left' }],
        welds: [stationFirst ? { a: p, b: s } : { a: s, b: p }],
        anchors: new Map([['p', at(0, 0, 0)]]),
      };
      const html = renderToStaticMarkup(createElement(TrackCanvas, {
        render: drawn(g), resolve, welds: weldTargets(g.welds, drawn(g).ports), onWeldClick: () => {}, onPieceSelect: () => {}, onPortClick: () => {},
      }));
      // With no label given, a piece's target is named by its id.
      const piece = html.indexOf('<g class="piece" role="button" tabindex="0" aria-label="p"');
      const joint = html.indexOf('class="weld"');
      return piece > 0 && joint > piece;
    };
    // The last is plain floor track joined to floor track: one pass, its joint after both pieces as ever.
    expect([after('EM', true), after('EM', false), after('SA', false), after('A', false)]).toEqual([true, true, true, true]);
  });

  /*
   * The station is drawn in the raised pass, hit area and all. Its floor
   * ends must be drawn after that, or the station takes the clicks meant
   * for them.
   * MUTATION PROOF, run: TrackCanvas drawing free ends by their own level
   * alone (the filter's `inLastPass(p.level, p.pieceId, drawnLast)` as
   * `(p.level ?? 0) >= 1`): `expected 4 to be +0`.
   */
  it('a station on two levels: every one of its ends is drawn after its own hit area', () => {
    const station: Graph = { pieces: [{ pieceId: 'p', partId: 'EM', turn: 'left' }], welds: [], anchors: new Map([['p', at(0, 0, 0)]]) };
    const html = renderToStaticMarkup(createElement(TrackCanvas, { render: drawn(station), resolve, onPieceSelect: () => {}, onPortClick: () => {} }));
    const ends = [...html.matchAll(/<g class="port"/g)].map((m) => m.index);
    expect(ends.length).toBe(8);
    expect(ends.filter((i) => i < html.indexOf('<g class="piece"')).length).toBe(0);
  });
});
