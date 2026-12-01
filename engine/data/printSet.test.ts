import { describe, expect, it } from 'vitest';

import { BUILT_IN } from './library.js';
import { arcOf, COUPON_ID, printable, printSet } from './printSet.js';
import { isUnverified } from '../src/parts/schema.js';

const set = printSet();
const piece = (id: string) => {
  const p = set.find((x) => x.id === id);
  if (!p) throw new Error(`no ${id} in the print set`);
  return p;
};

describe('which pieces can be printed', () => {
  /*
   * Mutation run: delete `isStructure(p)` from `printable` -> the elevated
   * station ST and the tunnel with overpass TO come in, and this fails.
   * Mutation run: delete the `p.kind === 'block'` test as well -> the track support TS has no run and `printSet` throws.
   * Mutation run: delete the `p.brand !== 'GENERIC'` line -> a small-peg
   * straight comes in, and this fails.
   * Mutation run: delete the `decor` line -> the station straight SS comes in.
   */
  it('is Generic track only: no structure, no decorated piece, no other system', () => {
    const ids = new Set(set.map((p) => p.id));
    for (const id of ['A', 'E', 'F', 'T', 'EE', 'R', 'S', 'N', 'N1']) expect(ids.has(id), id).toBe(true);
    for (const id of ['ST', 'TO', 'TS', 'SS', 'TT', 'LC', 'SA', 'CC', 'GS']) {
      expect(BUILT_IN.some((p) => p.id === id), `${id} is a library piece`).toBe(true);
      expect(ids.has(id), id).toBe(false);
    }
    // Every piece of another system, whatever its id: there are some, and none is offered.
    const others = BUILT_IN.filter((p) => p.brand !== 'GENERIC');
    expect(others.length).toBeGreaterThan(10);
    for (const p of others) expect(ids.has(p.id), p.id).toBe(false);
    expect(set.filter((p) => p.id !== COUPON_ID).length).toBe(BUILT_IN.filter(printable).length);
  });

  /* Mutation run: make `coupon()` come last in `printSet` -> fails: the list must open on the piece to print first. */
  it('opens with the fit coupon: a socket, a peg, and 30mm of plank', () => {
    expect(set[0]?.id).toBe(COUPON_ID);
    expect(piece(COUPON_ID).ends.map((e) => e.kind)).toEqual(['socket', 'peg']);
    expect(piece(COUPON_ID).sizeMm).toEqual([47, 40, 12]);
  });

  /* Mutation run: make `mark` return '' -> every unverified piece loses its words, and this fails. */
  it('says "size not measured" on exactly the pieces the library holds as unverified', () => {
    for (const part of BUILT_IN.filter(printable)) {
      expect(piece(part.id).label.includes('size not measured'), part.id).toBe(isUnverified(part));
    }
  });

  /* Mutation run: stop stripping commas in `labelOf` -> "Mini straight, two pegs" keeps its comma, and this fails. */
  it('writes no label the model file\'s list could not carry', () => {
    for (const p of set) expect(/[,:\[\]"]/.test(p.label), p.label).toBe(false);
  });

  it('refuses an empty library instead of writing an empty model', () => {
    expect(() => printSet([])).toThrow('no pieces selected');
  });
});

describe('the shapes are the planner\'s own', () => {
  /*
   * The large curve: inner radius 182, so its centreline is 202 about (0, 202),
   * from straight down (-90) through 45 degrees.
   * Mutation run: in `arcOf`, write `from.x + side * r * Math.sin(from.h)` for the centre -> the centre lands at (0, -202), and this fails.
   */
  it('copies a curve as an arc about its centre', () => {
    expect(piece('E').arcs).toEqual([{ cx: 0, cy: 202, r: 202, a0: -90, a1: -45 }]);
    expect(piece('E').lines).toEqual([]);
  });

  it('copies an S-bend as the planner draws it: two arcs each way, none longer than a quarter turn', () => {
    const fork = piece('F');
    expect(fork.lines).toEqual([]);
    expect(fork.arcs.length).toBe(4);
    for (const a of fork.arcs) expect(Math.abs(a.a1 - a.a0)).toBeLessThan(90);
    expect(fork.arcs.some((a) => a.a1 > a.a0) && fork.arcs.some((a) => a.a1 < a.a0)).toBe(true);
  });

  /*
   * Two ends either side of 180 degrees, 20 degrees apart about (0, 0) at radius 100.
   * Mutation run: delete the `while (side === -1 ...)` line in `arcOf` -> the right turn runs 340 degrees round, and this fails.
   * Mutation run: delete the `while (side === 1 ...)` line -> the left turn does, and this fails.
   */
  it('runs an arc the short way round, where its ends lie either side of 180 degrees', () => {
    const at = (deg: number, turn: 1 | -1) => ({ x: 100 * Math.cos((deg * Math.PI) / 180), y: 100 * Math.sin((deg * Math.PI) / 180), h: ((deg + turn * 90) * Math.PI) / 180 });
    expect(arcOf(at(-170, -1), at(170, -1), 100, 'right')).toEqual({ cx: 0, cy: 0, r: 100, a0: -170, a1: -190 });
    expect(arcOf(at(170, 1), at(-170, 1), 100, 'left')).toEqual({ cx: 0, cy: 0, r: 100, a0: 170, a1: 190 });
  });

  /* Mutation run: delete the `if (s.stop) beams.push(...)` line -> a buffer stop is a short straight, and this fails. */
  it('keeps a buffer stop\'s barrier, and makes it two planks tall', () => {
    expect(piece('R').beams).toEqual([{ x: 40, y: 0, h: 0 }]);
    expect(piece('R').sizeMm[2]).toBe(24);
    expect(piece('A').beams).toEqual([]);
  });

  /* Mutation run: set `fill: false` for every piece -> the double curve's two roads would print apart, and this fails. */
  it('marks a piece of more than one road for filling, and a single run not', () => {
    expect(piece('EE').fill).toBe(true);
    expect(piece('A').fill).toBe(false);
    expect(piece('E').fill).toBe(false);
  });
});

describe('the size a printed piece should be', () => {
  /*
   * Worked by hand, not read back from the code:
   *   A   144 of plank + a 17mm peg = 161, 40 wide, 12 tall
   *   C   two sockets: nothing stands out, 144
   *   B   two pegs: 144 + 17 + 17 = 178
   *   E   the outer edge (radius 222 about (0,202)) at -45 degrees is 222 x cos 45 = 156.978 along;
   *       across, from the outer edge's lowest point (202 - 222 = -20) to the inner edge's far end
   *       (202 - 182 x sin 45 = 73.307): 93.307
   * Mutation run: drop the peg loop from `extent` -> A reads 144, and this fails.
   * Mutation run: use `a.r` alone (no plank width) for arcs -> E reads narrower, and this fails.
   */
  it('counts the plank\'s width, a curve\'s bulge and every peg', () => {
    expect(piece('A').sizeMm).toEqual([161, 40, 12]);
    expect(piece('C').sizeMm).toEqual([144, 40, 12]);
    expect(piece('B').sizeMm).toEqual([178, 40, 12]);
    expect(piece('E').sizeMm).toEqual([156.978, 93.307, 12]);
  });
});

describe('a ramp', () => {
  /*
   * Mutation run: take `riseMm` from `CLEARANCE.riseMm` (the planner's 61) -> the ramp prints 73 tall, and this fails.
   * Mutation run: swap `low` and `high` -> N gets its peg at the foot, and this fails.
   */
  it('prints at the published rise, with the library\'s ends, and says the planner draws another', () => {
    const n = piece('N');
    expect(n.ramp).toEqual({ runMm: 216, riseMm: 64, low: 'socket', high: 'peg' });
    expect(n.sizeMm).toEqual([233, 40, 76]);
    expect(n.label).toContain('rise 64 mm');
    expect(n.label).toContain('the planner draws a 61 mm rise');
    expect(piece('N1').ramp).toEqual({ runMm: 216, riseMm: 64, low: 'peg', high: 'peg' });
    expect(piece('N1').sizeMm).toEqual([250, 40, 76]);
  });
});
