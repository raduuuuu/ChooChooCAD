/**
 * What the verdict line renders, derived from a `GraphResult`.
 *
 * There was briefly a `solveViaGraph.ts` that flattened a GraphResult into
 * the old chain-shaped `SolveResult`. Its own docblock said that was honest
 * only while the UI could not build a branch: every graph it produced had
 * rank 0 or 1, so there were no per-cycle figures to lose. Free-end clicking
 * made that false, so it was deleted rather than left to quietly discard
 * them, and this takes its place.
 *
 * Pure, so the rules below are testable without a DOM. The ORDER of them is
 * the product's whole claim about what outranks what:
 *
 *   1. Impossible geometry beats everything, including an exact closure.
 *      Sixteen large curves close perfectly and run the same circle twice.
 *   2. The worst run leads (design 3A): a run beyond the joints' bend
 *      outranks one that closes, and a run the model could not check is
 *      never hidden behind a pass.
 *   3. A joint's give is spent once, however many loops use it (the bend
 *      model solves a run's loops together; docs/designs/joint-bend.md).
 *
 * Rotation no longer beats give. A loop that comes back turned is one whose
 * joints must turn it back, and the bend model weighs that like any other
 * miss (eng review D4).
 */

import type { GraphResult } from '../../engine/src/graph/solve.js';
import { bendWords, type BendWords } from '../../engine/src/joints/bendWords.js';
import { bendLimit } from '../../engine/data/bendLimit.js';
import type { PlankOverlap } from '../../engine/src/graph/overlap.js';
import type { Part } from '../../engine/src/parts/schema.js';
import { bridgeOpenings, deckOpenings, tunnelOpenings } from '../../engine/src/graph/openings.js';
import { nameInSentence } from './verdictAction.js';
import { CLEARANCE } from '../../engine/data/rampSeeds.js';
import { STRUCTURE_WORDS } from '../../engine/data/structureSeeds.js';
import type { BridgeNote, SupportNote } from './VerdictLine.js';
import type { SupportReport } from '../../engine/src/graph/supports.js';

export type VerdictKind =
  | 'NOTHING'
  | 'NO_CYCLE'
  | 'BEND_UNCHECKED'
  | 'TOO_MANY_LOOPS'
  | 'TOO_BIG_TO_CHECK'
  | 'NUMERIC'
  | 'IMPOSSIBLE'
  | 'EXACT'
  | 'NEEDS_GIVE'
  | 'EXCEEDS';

export interface VerdictView {
  readonly kind: VerdictKind;
  readonly detail: string;
  /**
   * The worst loop's gap, millimetres -- ONLY when `gapKnown`.
   *
   * On a refusal this is a filler zero, and a zero filler read as a
   * measurement is what printed "The loop does close" over layouts whose
   * loops were never examined. Check `gapKnown` before saying anything about
   * closure.
   */
  readonly gapMm: number;
  /**
   * True when `gapMm` came from a real measurement.
   *
   * False on every refusal, because `EMPTY` fills them with zero. The engine
   * decides closure from exact residuals; a refusal never got that far.
   */
  readonly gapKnown: boolean;
  /**
   * What the bend model says about the run that leads, built once in the
   * engine (eng review D7). Null on refusals and when nothing loops.
   */
  readonly bend: BendWords | null;
  /** Independent loops in the layout: E - V + CC. */
  readonly rank: number;
  /** How many looped runs need more bend than their joints are credited with. */
  readonly failingLoops: number;
  readonly clashCount: number;
  /** Places where one plank runs over another, ends nowhere near (overlap.ts). */
  readonly overlapCount: number;
  readonly polarityCount: number;
  /** Joints whose ends sit on different levels: the loop never comes back down. */
  readonly levelMismatchCount: number;
  /** Ramps, and stations with raised roads, that would reach a third level. */
  readonly thirdLevelCount: number;
  /** How many of those are stations, not ramps. Absent means none. */
  readonly thirdLevelStations?: number;
  /** Places where raised track crosses floor track: bridges, for the clearance note. */
  readonly bridgeCount: number;
  /** Any track off the floor, for the supports note (design 3A). */
  readonly raised: boolean;
  /** Welds where two sockets meet, each needing a male-male adapter. Never changes the kind. */
  readonly adapterCount: number;
  /** Runs of track with no loop in them (TODO "Multiple independent components"). */
  readonly openRuns: number;
  /** Runs of track that hold a loop. */
  readonly loopRuns: number;
  /**
   * The loop the headline speaks about, named by its lowest piece number --
   * ONLY when there is more than one run with a loop, so "the loop" alone
   * would not say which. Null otherwise.
   */
  readonly loopAt: number | null;
  /** Joints in the worst loop, which is the number the gap is spread across. */
  readonly jointCount: number;
  /**
   * The gap in pieces (task X6): the one straight that closes the one
   * failing loop, added or taken out. Only on EXCEEDS, and only when every
   * guard in `engine/src/graph/repair.ts` passed; null means say millimetres.
   */
  readonly pieces: {
    readonly direction: 'short' | 'long';
    readonly name: string;
    readonly lengthMm: number;
    readonly partNumber: string | null;
  } | null;
}

const EMPTY: VerdictView = {
  gapKnown: false,
  kind: 'NOTHING',
  detail: '',
  gapMm: 0,
  bend: null,
  rank: 0,
  failingLoops: 0,
  clashCount: 0,
  overlapCount: 0,
  polarityCount: 0,
  levelMismatchCount: 0,
  thirdLevelCount: 0,
  bridgeCount: 0,
  raised: false,
  adapterCount: 0,
  openRuns: 0,
  loopRuns: 0,
  loopAt: null,
  jointCount: 0,
  pieces: null,
};

/** Track in a place it cannot be: ends piled up, planks crossing, ends that do not fit, or levels that do not. */
const impossible = (r: GraphResult): boolean =>
  r.clashes.length > 0 ||
  r.overlaps.length > 0 ||
  r.polarityViolations.length > 0 ||
  r.levelMismatches.length > 0 ||
  r.thirdLevels.length > 0;

/** The level counts, on every branch: faults outrank closure, and the notes need the rest. */
const levelsOf = (r: GraphResult) => ({
  levelMismatchCount: r.levelMismatches.length,
  thirdLevelCount: r.thirdLevels.length,
  thirdLevelStations: r.thirdLevels.filter((t) => t.station).length,
  bridgeCount: r.bridges.length,
  raised: r.raised,
  openRuns: r.runs.open,
  loopRuns: r.runs.loops.length,
});

export function viewOf(result: GraphResult | null): VerdictView {
  if (!result) return EMPTY;

  if (!result.ok) {
    /*
     * IMPOSSIBLE OUTRANKS "no loop yet".
     *
     * Two runs lying on top of each other is a definite, locatable problem
     * whether or not anything is closed. Reporting NO_CYCLE there told the
     * user the one thing that was not wrong and stayed silent about the one
     * that was.
     */
    if (impossible(result)) {
      return {
        ...EMPTY,
        kind: 'IMPOSSIBLE',
        rank: result.rank,
        clashCount: result.clashes.length,
        overlapCount: result.overlaps.length,
        polarityCount: result.polarityViolations.length,
        adapterCount: result.adapterJoints.length,
        ...levelsOf(result),
      };
    }
    return {
      ...EMPTY,
      kind: result.reason,
      detail: result.detail,
      rank: result.rank,
      adapterCount: result.adapterJoints.length,
      ...levelsOf(result),
    };
  }

  const base = {
    detail: '',
    // Measured: this is the solved branch, so the engine traced the cycles.
    gapKnown: true,
    gapMm: result.gapMm,
    bend:
      result.lead === null
        ? null
        : bendWords(result.lead, bendLimit(), result.bend.filter((b) => b.status === 'beyond').length, result.bend.length),
    rank: result.rank,
    failingLoops: result.bend.filter((b) => b.status === 'beyond').length,
    clashCount: result.clashes.length,
    overlapCount: result.overlaps.length,
    polarityCount: result.polarityViolations.length,
    adapterCount: result.adapterJoints.length,
    ...levelsOf(result),
    jointCount: result.worst?.welds.length ?? 0,
    loopAt:
      result.runs.loops.length > 1
        ? (result.runs.loops.find((l) => l.pieces.includes(result.worst?.pieces[0] ?? ''))?.firstPiece ?? null)
        : null,
    pieces: null,
  };

  // 1. Impossible outranks closure. Checked first for that reason.
  if (impossible(result)) {
    return { ...base, kind: 'IMPOSSIBLE' };
  }
  if (result.closesExactly) return { ...base, kind: 'EXACT' };
  if (result.withinBound) return { ...base, kind: 'NEEDS_GIVE' };
  const r = result.repair;
  return {
    ...base,
    kind: 'EXCEEDS',
    pieces: r
      ? {
          direction: r.direction,
          name: r.part.name,
          lengthMm: r.part.lengthMm,
          partNumber: r.partNumber,
        }
      : null,
  };
}

/**
 * Each bridge track passes under, once, for its clearance sentence (bridges
 * design DD5): a hump's opening, or a raised deck's stated one (R2).
 */
export function bridgeNotesOf(
  underBridges: GraphResult['underBridges'],
  partIdOf: (pieceId: string) => string,
  resolve: (partId: string) => Part,
  numberOf: (pieceId: string) => number,
): BridgeNote[] {
  const seen = new Set<string>();
  return bridgeOpenings(underBridges, (pieceId) => resolve(partIdOf(pieceId)), CLEARANCE).flatMap((o) => {
    if (seen.has(o.over)) return [];
    seen.add(o.over);
    return [{
      name: resolve(partIdOf(o.over)).name.toLowerCase(),
      piece: numberOf(o.over),
      clearanceMm: o.openingMm,
      ...(o.estimated ? { estimated: true } : {}),
    }];
  });
}

/**
 * The room over the train in each tunnel piece (decorated-pieces eng D7):
 * floor to the underside of its LOWEST vault, said as the train going
 * through. A tunnel can be several vaults (the metro tunnel's two portals
 * and the tube between them, 71 and 69): the first one found overstated the
 * room by 2mm. An opening read off photos, not a ruler, is an estimate. Its
 * inside width is stored on the shape, not said: no train width exists yet.
 */
export function tunnelNotesOf(
  pieces: readonly { readonly pieceId: string; readonly partId: string }[],
  resolve: (partId: string) => Part,
  numberOf: (pieceId: string) => number,
): BridgeNote[] {
  const partId = new Map(pieces.map((p) => [p.pieceId, p.partId]));
  return tunnelOpenings(pieces, resolve, CLEARANCE).map((o) => ({
    name: resolve(partId.get(o.over)!).name.toLowerCase(),
    piece: numberOf(o.over),
    clearanceMm: o.openingMm,
    through: true as const,
    ...(o.estimated ? { estimated: true } : {}),
  }));
}

/**
 * The room under each piece's own deck (a two-level station's floor roads),
 * said once per piece however many roads run under it.
 */
export function deckNotesOf(
  pieces: readonly { readonly pieceId: string; readonly partId: string }[],
  resolve: (partId: string) => Part,
  numberOf: (pieceId: string) => number,
): BridgeNote[] {
  const partId = new Map(pieces.map((p) => [p.pieceId, p.partId]));
  const seen = new Set<string>();
  return deckOpenings(pieces, resolve, CLEARANCE).flatMap((o) => {
    if (seen.has(o.over)) return [];
    seen.add(o.over);
    return [{
      name: `deck of the ${nameInSentence(resolve(partId.get(o.over)!))}`,
      piece: numberOf(o.over),
      clearanceMm: o.openingMm,
      ...(o.estimated ? { estimated: true } : {}),
    }];
  });
}

/**
 * WHAT THE SUPPORTS NOTE SAYS (supports.ts; owner decisions 2026-11-06), in
 * piece numbers. Null while F4 is unmeasured: the note then says supports are
 * not checked, as it always has. Each dead end once, in piece order.
 */
export function supportNoteOf(
  report: SupportReport | null,
  numberOf: (pieceId: string) => number,
): SupportNote | null {
  if (!report) return null;
  return {
    spanMm: report.spanMm,
    unheld: report.unheld.map((u) => ({ piece: numberOf(u.pieceId), lengthMm: u.lengthMm })),
    openEnds: [...new Set(report.openEnds.map((o) => numberOf(o.pieceId)))].sort((a, b) => a - b),
  };
}

/** What a structure is called in a sentence: the floor/raised words only (design decision 5, rule 7). */
export function buildingWord(part: Part): string {
  return STRUCTURE_WORDS[part.id]?.word ?? (part.kind === 'block' ? 'pier' : 'building');
}

/**
 * THE SENTENCE FOR TRACK THAT RUNS INTO A BUILDING (design decision 5). It
 * names the building and the part of it, and says "Move either piece": never
 * the crossing or ramp advice, which cannot fix a footprint. Null when the
 * overlap is track over track.
 */
export function buildingClashSentence(
  o: PlankOverlap,
  numberOf: (pieceId: string) => number | undefined,
  partOf: (pieceId: string) => Part,
): string | null {
  if (!o.body) return null;
  const building = o.body.pieceId;
  const other = o.a === building ? o.b : o.a;
  const word = buildingWord(partOf(building));
  const n = numberOf(other);
  const m = numberOf(building);
  const what =
    o.body.role === 'roof'
      ? `the ${word} roof`
      : word === 'pier'
        ? 'the pier'
        : o.body.role === 'wall'
          ? `the ${word}'s wall`
          : word === 'bridge'
            ? "the bridge's abutment"
            : `the ${word}'s footprint`;
  const head = o.body.role === 'roof' ? `Raised track at piece ${n} hits ${what}` : `Piece ${n} runs into ${what}`;
  return `${head} (piece ${m}). Move either piece.`;
}
