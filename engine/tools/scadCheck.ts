/**
 * THE PRINTABLE MODEL, RENDERED AND CHECKED (plan 2026-11-30; owner D17, eng D5, D7).
 *
 *   bun run scad:check            every piece, and a fixed set of custom ones
 *   bun run scad:check --fetch    first downloads the pinned OpenSCAD into .tools/
 *
 * scad.test.ts proves the file is the one the library writes. This proves the
 * file is a model: each piece renders, to one solid, of the size the library
 * holds, in time, and passes the FDM print check.
 *
 *   models/track.scad ─▶ OpenSCAD (the pinned build) ─▶ one STL per piece
 *                                                          │
 *        one closed body? ─ its size = printSet's? ─ rendered in time? ─ FDM check PASS?
 *
 * A MISSING TOOL IS A FAILURE, NEVER A SKIP. A run that could not render or
 * could not check must not look like a run that passed.
 *
 * NEEDS, each named in its error when absent:
 *   OpenSCAD   the build pinned below: `--fetch`, or OPENSCAD=<path to its binary>
 *   the FDM check   FDM_CHECK_DIR=<a checkout of the fdm-print-ready-models repository
 *                   at FDM_CHECK_COMMIT>, run through `uv`
 *
 * WHAT A GREEN RUN DOES NOT PROVE: that a printed piece fits real track (the
 * owner's prints do), nor that a groove or an end sits where it should on the
 * solid (declined, owner D25: only the overall size is compared).
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ESTIMATES } from '../data/calibration.js';
import { BUILT_IN } from '../data/library.js';
import { printSet, type PrintPiece } from '../data/printSet.js';
import type { Part } from '../src/parts/schema.js';
import { CUSTOM, MODEL_PATH } from './scad.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TOOLS = join(ROOT, '.tools');
const EXCEPTIONS = join(ROOT, 'models', 'exceptions');

/** The one OpenSCAD build the check runs (owner, eng D5): a 2026 development snapshot, by address and checksum. */
export const OPENSCAD = {
  version: '2026.10.11',
  darwin: { url: 'https://files.openscad.org/snapshots/OpenSCAD-2026.10.11.dmg', sha256: '79fe93d09169c1f6d1fbb68320a8f1cdded2383d504088ad241a435ffd3431df' },
  linux: { url: 'https://files.openscad.org/snapshots/OpenSCAD-2026.10.11-x86_64.AppImage', sha256: '35b7248e033563cbb6dc0dbe562ef37deeca13bc98de27f64ec9126f13ecad0c' },
} as const;

/** The FDM check's release this was written against: tag v0.3.0 of the fdm-print-ready-models repository. */
export const FDM_CHECK_COMMIT = 'b19a0e39426dbf5422d60f2b85e95f208e29cf6c';
const FDM_SCRIPTS = 'skills/fdm-print-ready-models/scripts';

/** A piece may take this long to render. The slowest took under 0.1s on the pinned build when this was set (2026-11-30). */
export const RENDER_BUDGET_S = 5;
/** Plan size may differ by the peg's clearance and an arc's facets; height by nothing. */
const PLAN_TOLERANCE_MM = 0.35;
const HEIGHT_TOLERANCE_MM = 0.02;

export class ToolMissingError extends Error {}

/** The triangles of a binary STL, nine numbers each. */
export function readStl(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 84) throw new Error('not a binary STL: shorter than its header');
  const count = view.getUint32(80, true);
  if (bytes.byteLength !== 84 + count * 50) throw new Error(`not a binary STL: ${count} triangles do not fill ${bytes.byteLength} bytes`);
  const out = new Float32Array(count * 9);
  for (let t = 0; t < count; t++) for (let i = 0; i < 9; i++) out[t * 9 + i] = view.getFloat32(84 + t * 50 + 12 + i * 4, true);
  return out;
}

/** How many separate bodies the triangles make (joined when they share a corner), and their extent. */
export function measure(tris: Float32Array): { bodies: number; sizeMm: [number, number, number] } {
  const ids = new Map<string, number>();
  const parent: number[] = [];
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r]!;
    while (parent[i] !== r) { const n = parent[i]!; parent[i] = r; i = n; }
    return r;
  };
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < tris.length; t += 9) {
    const corner: number[] = [];
    for (let v = 0; v < 3; v++) {
      const p = [tris[t + v * 3]!, tris[t + v * 3 + 1]!, tris[t + v * 3 + 2]!];
      for (let a = 0; a < 3; a++) { if (p[a]! < min[a]!) min[a] = p[a]!; if (p[a]! > max[a]!) max[a] = p[a]!; }
      const key = p.map((n) => Math.round(n * 1000)).join(',');
      let id = ids.get(key);
      if (id === undefined) { id = parent.length; parent.push(id); ids.set(key, id); }
      corner.push(id);
    }
    parent[find(corner[1]!)] = find(corner[0]!);
    parent[find(corner[2]!)] = find(corner[0]!);
  }
  const roots = new Set<number>();
  for (let i = 0; i < parent.length; i++) roots.add(find(i));
  return { bodies: roots.size, sizeMm: [max[0]! - min[0]!, max[1]! - min[1]!, max[2]! - min[2]!] };
}

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** Download the pinned build into .tools/, refusing a file whose checksum is not the pinned one. */
async function fetchOpenscad(): Promise<void> {
  const pin = process.platform === 'darwin' ? OPENSCAD.darwin : process.platform === 'linux' ? OPENSCAD.linux : null;
  if (!pin) throw new ToolMissingError(`No pinned OpenSCAD build for ${process.platform}: set OPENSCAD to a ${OPENSCAD.version} binary.`);
  mkdirSync(TOOLS, { recursive: true });
  const file = join(TOOLS, process.platform === 'darwin' ? 'OpenSCAD.dmg' : 'OpenSCAD.AppImage');
  if (!existsSync(file) || sha256(file) !== pin.sha256) {
    const res = await fetch(pin.url);
    if (!res.ok) throw new ToolMissingError(`Could not download OpenSCAD ${OPENSCAD.version} from ${pin.url}: ${res.status}. Update the pin in engine/tools/scadCheck.ts.`);
    writeFileSync(file, new Uint8Array(await res.arrayBuffer()));
  }
  const got = sha256(file);
  if (got !== pin.sha256) throw new ToolMissingError(`The OpenSCAD download is not the pinned file: sha256 ${got}, wanted ${pin.sha256}.`);
  if (process.platform === 'linux') { chmodSync(file, 0o755); return; }
  const app = join(TOOLS, 'OpenSCAD.app');
  if (existsSync(app)) return;
  const mount = mkdtempSync(join(tmpdir(), 'openscad-'));
  const run = (cmd: string, args: string[]) => {
    const r = spawnSync(cmd, args, { encoding: 'utf8' });
    if (r.status !== 0) throw new ToolMissingError(`${cmd} ${args.join(' ')} failed: ${r.stderr}`);
  };
  run('hdiutil', ['attach', '-nobrowse', '-readonly', '-mountpoint', mount, file]);
  try { run('cp', ['-R', join(mount, 'OpenSCAD.app'), app]); } finally { run('hdiutil', ['detach', mount]); }
}

/** The command that runs the pinned OpenSCAD, checked to be that version. */
function openscad(): string[] {
  const local = process.platform === 'darwin' ? [join(TOOLS, 'OpenSCAD.app', 'Contents', 'MacOS', 'OpenSCAD')] : [join(TOOLS, 'OpenSCAD.AppImage'), '--appimage-extract-and-run'];
  const cmd = process.env.OPENSCAD ? [process.env.OPENSCAD] : local;
  if (!existsSync(cmd[0]!)) throw new ToolMissingError(`OpenSCAD is not installed at ${cmd[0]}. Run \`bun run scad:check --fetch\`, or set OPENSCAD to a ${OPENSCAD.version} binary.`);
  const v = spawnSync(cmd[0]!, [...cmd.slice(1), '--version'], { encoding: 'utf8' });
  const said = `${v.stdout}${v.stderr}`;
  if (v.status !== 0 || !said.includes(OPENSCAD.version)) throw new ToolMissingError(`OpenSCAD at ${cmd[0]} is not the pinned ${OPENSCAD.version}: it said "${said.trim()}".`);
  return cmd;
}

/** The command that runs the FDM check, from a checkout named by FDM_CHECK_DIR. */
function fdmCheck(): string[] {
  const dir = process.env.FDM_CHECK_DIR;
  if (!dir) throw new ToolMissingError(`FDM_CHECK_DIR is not set. Point it at a checkout of the fdm-print-ready-models repository at ${FDM_CHECK_COMMIT} (tag v0.3.0).`);
  const script = join(dir, FDM_SCRIPTS, 'check.py');
  if (!existsSync(script)) throw new ToolMissingError(`No FDM check at ${script}.`);
  if (spawnSync('uv', ['--version']).status !== 0) throw new ToolMissingError('`uv` is not installed: the FDM check runs through it (https://docs.astral.sh/uv/).');
  return ['uv', 'run', '--no-project', '--python', '3.12', '--with-requirements', join(dir, FDM_SCRIPTS, 'requirements.txt'), script, '--slicer', 'none'];
}

interface Case {
  /** What the report calls it, and its file name. */
  readonly name: string;
  /** OpenSCAD `-D` values. */
  readonly set: Readonly<Record<string, string | number>>;
  readonly expect: PrintPiece;
  /** The exceptions file this piece's STL is checked with, if one is recorded. */
  readonly exceptions?: string;
}

/**
 * THE FIXED CUSTOM PIECES (eng D7). A custom piece's run is worked out inside
 * the model file, not by the planner, so each is compared with what the
 * planner makes of a library piece given the same figures.
 */
function customCases(): Case[] {
  const base = (id: string) => {
    const p = BUILT_IN.find((x) => x.id === id);
    if (!p) throw new Error(`scadCheck: the library has no ${id} to build a custom piece from`);
    return p;
  };
  const of = (part: Part): PrintPiece => {
    const made = printSet([...BUILT_IN, part]).find((p) => p.id === part.id);
    if (!made) throw new Error(`scadCheck: ${part.id} was not printable`);
    return made;
  };
  const straight = (lengthMm: number): Case => ({
    name: `custom-straight-${lengthMm}`,
    set: { piece: CUSTOM.straight, length: lengthMm, start_end: 'socket', far_end: 'peg' },
    expect: of({ ...base('A'), id: `ZS${lengthMm}`, lengthMm } as Part),
  });
  const curve = (innerRadiusMm: number, arcSteps: number): Case => ({
    name: `custom-curve-${innerRadiusMm}-${arcSteps}`,
    set: { piece: CUSTOM.curve, inner_radius: innerRadiusMm, steps: arcSteps, start_end: 'socket', far_end: 'peg' },
    expect: of({ ...base('E'), id: `ZC${innerRadiusMm}x${arcSteps}`, innerRadiusMm, arcSteps } as Part),
  });
  const ramp: Case = {
    name: 'custom-ramp-300',
    set: { piece: CUSTOM.ramp, ramp_run: 300, ramp_rise: ESTIMATES.riseMm, start_end: 'socket', far_end: 'peg' },
    expect: of({ ...base('N'), id: 'ZR300', lengthMm: 300 } as Part),
    exceptions: 'custom-ramp-300',
  };
  return [straight(37), straight(400), curve(90, 1), curve(300, 15), ramp];
}

export interface Finding { readonly name: string; readonly problem: string }

function checkCase(c: Case, scad: string[], fdm: string[], dir: string): Finding[] {
  const out: Finding[] = [];
  const stl = join(dir, `${c.name}.stl`);
  const defs = Object.entries(c.set).flatMap(([k, v]) => ['-D', `${k}=${typeof v === 'number' ? v : JSON.stringify(v)}`]);
  const started = performance.now();
  const r = spawnSync(scad[0]!, [...scad.slice(1), '-o', stl, '--export-format', 'binstl', ...defs, MODEL_PATH], { encoding: 'utf8' });
  const seconds = (performance.now() - started) / 1000;
  if (r.status !== 0 || !existsSync(stl)) return [{ name: c.name, problem: `did not render: ${(r.stderr || r.stdout).trim().split('\n').slice(-3).join(' | ')}` }];
  if (seconds > RENDER_BUDGET_S) out.push({ name: c.name, problem: `took ${seconds.toFixed(1)}s to render (budget ${RENDER_BUDGET_S}s)` });

  const { bodies, sizeMm } = measure(readStl(readFileSync(stl)));
  if (bodies !== 1) out.push({ name: c.name, problem: `is ${bodies} separate bodies, not one` });
  // Plan extents are compared as a pair either way round: a piece is not turned in the file, but its frame is the planner's.
  const want = c.expect.sizeMm;
  const off = [Math.abs(sizeMm[0] - want[0]), Math.abs(sizeMm[1] - want[1]), Math.abs(sizeMm[2] - want[2])];
  if (off[0]! > PLAN_TOLERANCE_MM || off[1]! > PLAN_TOLERANCE_MM || off[2]! > HEIGHT_TOLERANCE_MM) {
    out.push({ name: c.name, problem: `is ${sizeMm.map((n) => n.toFixed(2)).join(' x ')} mm, the library makes it ${want.join(' x ')}` });
  }

  if (c.exceptions) {
    const from = join(EXCEPTIONS, `${c.exceptions}.exceptions.json`);
    if (!existsSync(from)) out.push({ name: c.name, problem: `has no recorded exceptions at ${from}` });
    else copyFileSync(from, join(dir, `${c.name}.exceptions.json`));
  }
  const f = spawnSync(fdm[0]!, [...fdm.slice(1), stl], { encoding: 'utf8' });
  const said = `${f.stdout}${f.stderr}`;
  const verdict = said.split('\n').find((l) => l.startsWith('VERDICT:')) ?? '';
  if (!verdict.startsWith('VERDICT: PASS')) {
    const why = said.split('\n').filter((l) => /^\s+(FAIL|warn)\s/.test(l)).slice(0, 3).map((l) => l.trim()).join(' | ');
    out.push({ name: c.name, problem: `FDM check: ${verdict || 'no verdict'} ${why}`.trim() });
  }
  return out;
}

/** A value out of range must stop the render with its sentence, not make a shape. */
function checkRefusal(scad: string[], dir: string, set: Record<string, string | number>, sentence: string): Finding[] {
  const defs = Object.entries(set).flatMap(([k, v]) => ['-D', `${k}=${typeof v === 'number' ? v : JSON.stringify(v)}`]);
  const stl = join(dir, 'refused.stl');
  rmSync(stl, { force: true });
  const r = spawnSync(scad[0]!, [...scad.slice(1), '-o', stl, '--export-format', 'binstl', ...defs, MODEL_PATH], { encoding: 'utf8' });
  const said = `${r.stdout}${r.stderr}`;
  const name = `refusal ${JSON.stringify(set)}`;
  if (r.status === 0 || existsSync(stl)) return [{ name, problem: 'rendered a shape instead of refusing' }];
  return said.includes(sentence) ? [] : [{ name, problem: `refused without its sentence "${sentence}": ${said.trim().split('\n').slice(-2).join(' | ')}` }];
}

export async function main(argv: readonly string[]): Promise<number> {
  try {
    if (argv.includes('--fetch')) await fetchOpenscad();
    const scad = openscad();
    const fdm = fdmCheck();
    const dir = mkdtempSync(join(tmpdir(), 'track-scad-'));
    const cases: Case[] = [
      ...printSet().map((p): Case => ({ name: p.id, set: { piece: p.id }, expect: p, ...(p.ramp ? { exceptions: p.id } : {}) })),
      ...customCases(),
    ];
    const findings = [
      ...cases.flatMap((c) => checkCase(c, scad, fdm, dir)),
      ...checkRefusal(scad, dir, { piece: CUSTOM.straight, length: 3, start_end: 'socket', far_end: 'socket' }, 'a straight must be at least'),
      ...checkRefusal(scad, dir, { piece: CUSTOM.curve, steps: 16 }, 'between 1 and 15 whole steps'),
      ...checkRefusal(scad, dir, { piece: CUSTOM.ramp, ramp_rise: 0 }, 'rise must be more than 0'),
      ...checkRefusal(scad, dir, { piece: 'A', clearance: 2 }, 'Clearance must be between 0 and 1'),
      ...checkRefusal(scad, dir, { piece: 'no-such-piece' }, 'There is no piece called'),
    ];
    rmSync(dir, { recursive: true, force: true });
    for (const f of findings) console.error(`FAIL  ${f.name}: ${f.problem}`);
    console.log(`${cases.length} pieces rendered and checked on OpenSCAD ${OPENSCAD.version}, 5 refusals tried: ${findings.length === 0 ? 'all good' : `${findings.length} problems`}`);
    return findings.length === 0 ? 0 : 1;
  } catch (e) {
    if (e instanceof ToolMissingError) { console.error(`CANNOT CHECK: ${e.message}`); return 2; }
    throw e;
  }
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
