import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { brandWords } from '../data/brandWords.js';
import { printSet } from '../data/printSet.js';
import { CUSTOM, MODEL_PATH, scadText, UNTESTED_NOTICE } from './scad.js';
import { measure, readStl } from './scadCheck.js';

const text = scadText();

describe('models/track.scad', () => {
  /*
   * Mutation run: change the medium straight's 144 to 145 in engine/data/generic.ts
   * and do not run `bun run scad` -> the committed file is stale, and this fails.
   * Mutation run: hand-edit one digit of models/track.scad -> fails.
   */
  it('is the file the library writes today: run `bun run scad` after changing a size', () => {
    expect(readFileSync(MODEL_PATH, 'utf8')).toBe(text);
  });

  /* Mutation run: put `Date.now()` into the header -> two writes differ, and this fails. */
  it('is the same bytes each time', () => {
    expect(scadText()).toBe(text);
  });

  /*
   * Mutation run: write `p.arcs.map((a) => [a.cx, a.cy, a.r, a.a0 * 1.0000001, a.a1])` in `row`
   * -> a number with more digits than a print needs reaches the file, and this fails.
   */
  it('holds no figure finer than a thousandth of a millimetre, so every engine writes the same digits', () => {
    const table = text.slice(text.indexOf('PIECES = ['), text.indexOf('];'));
    expect(table.length).toBeGreaterThan(1000);
    expect(/\d\.\d{4,}/.test(table)).toBe(false);
  });

  /* Mutation run: call `scadText(pieces, false)` as the default -> the notice is gone before any piece was tried, and this fails. */
  it('says it is untested, first thing, until a printed piece has been tried', () => {
    for (const line of UNTESTED_NOTICE) expect(text).toContain(line);
    expect(text.indexOf(UNTESTED_NOTICE[0]!)).toBeLessThan(text.indexOf('/* [Piece] */'));
    expect(scadText(printSet(), false)).not.toContain(UNTESTED_NOTICE[0]!);
  });

  /* Mutation run: add a maker's name to the file's first comment -> this fails (AGENTS.md, "Names and sources"). */
  it('names no maker', () => {
    expect(brandWords(text)).toEqual([]);
  });

  /* Mutation run: drop the custom ids from `choices` -> a person cannot choose a custom piece, and this fails. */
  it('offers every piece and the three custom ones in its list, and holds a row for each piece', () => {
    const choices = text.split('\n').find((l) => l.startsWith('piece = '));
    expect(choices).toBeDefined();
    for (const p of printSet()) {
      expect(choices, p.id).toContain(`${p.id}:${p.label}`);
      expect(text, p.id).toContain(`  ["${p.id}", `);
    }
    for (const id of Object.values(CUSTOM)) {
      expect(choices, id).toContain(`${id}:`);
      expect(text, id).toContain(`piece == "${id}"`);
    }
  });

  /* Mutation run: delete the label test in `scadText` -> a comma splits one choice into two, silently; with it, this throws. */
  it('refuses a label its list cannot carry, and two pieces with one id', () => {
    const [first] = printSet();
    expect(() => scadText([{ ...first!, label: 'Mini straight, two pegs' }])).toThrow('holds a character the list cannot carry');
    expect(() => scadText([first!, first!])).toThrow('share the id');
  });
});

/** A binary STL of the given triangles (nine numbers each), as OpenSCAD writes one. */
function stl(tris: readonly number[]): Uint8Array {
  const n = tris.length / 9;
  const bytes = new Uint8Array(84 + n * 50);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, n, true);
  for (let t = 0; t < n; t++) for (let i = 0; i < 9; i++) view.setFloat32(84 + t * 50 + 12 + i * 4, tris[t * 9 + i]!, true);
  return bytes;
}

describe('reading a rendered piece', () => {
  // Two triangles sharing an edge, and a third well away from them.
  const joined = [0, 0, 0, 10, 0, 0, 0, 5, 0, 10, 0, 0, 10, 5, 2, 0, 5, 0];
  const apart = [100, 0, 0, 110, 0, 0, 100, 5, 0];

  /* Mutation run: make `measure` return `bodies: 1` always -> a piece in two parts passes; with the count, this fails. */
  it('counts bodies by shared corners', () => {
    expect(measure(readStl(stl(joined))).bodies).toBe(1);
    expect(measure(readStl(stl([...joined, ...apart]))).bodies).toBe(2);
  });

  /* Mutation run: read vertices from byte 0 of each triangle (its normal) -> the extent is wrong, and this fails. */
  it('measures the extent across all three axes', () => {
    expect(measure(readStl(stl(joined))).sizeMm).toEqual([10, 5, 2]);
  });

  it('refuses a file that is not a whole binary STL', () => {
    expect(() => readStl(new Uint8Array(10))).toThrow('shorter than its header');
    expect(() => readStl(stl(joined).slice(0, 120))).toThrow('do not fill');
  });
});
