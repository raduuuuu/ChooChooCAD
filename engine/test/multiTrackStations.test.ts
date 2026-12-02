/**
 * THE ZÜRICH HB AND EMBARCADERO STATIONS (2026-11-30): two printed stations
 * of four tracks each, read off the printable designs' meshes. The first is
 * a terminus, its tracks dead-end roads (schema.ts `Stub`); the second has
 * two of its roads one level up (schema.ts `EndSpec.level`).
 *
 * Value: protects=where each station's ends are and what they are; a
 * dead-end road is drawn to its buffer and a train runs in to it and stops;
 * a raised road is drawn, joined and run on one level up, and needs no
 * supports of its own; a straight joins every end clear of the station;
 * track cannot lie on the platforms or cross the buildings; each links to
 * its own model page
 * Value: fails_when=an end, a stub or a level drifts; the route goes back to
 * "no road" at a dead end; a raised end loses its level in the ports, the
 * render or the mirror; a shape stops colliding; a model number is wrong
 * Value: why_new=neither piece, nor either kind of road, existed
 * Value: seam=the real library, `placeAll`, `renderGraph`, `findPlankOverlaps`,
 * `walkRoute`, `startJourney`, `journeyEnds`, `originOf`
 * Value: no_claim=how close the figures are to a printed one (unverified),
 * and how they look (the renders in the pull request)
 */

import { describe, expect, it } from 'vitest';
import { BUILT_IN, isStructure, makeResolver } from '../data/library.js';
import { originOf, originUrl } from '../data/origins.js';
import { add, fromInt, scale, zetaPow, type Cyc } from '../src/geom/cyclotomic.js';
import { connectorSites } from '../src/graph/feasible.js';
import { findLevelFaults, placeAll } from '../src/graph/frames.js';
import { levelOf, portsOf, type Frame, type Graph, type Piece, type Port, type Weld } from '../src/graph/model.js';
import { deckOpening, openings, type TrainFigures } from '../src/graph/openings.js';
import { findBridges, findPlankOverlaps } from '../src/graph/overlap.js';
import { renderGraph } from '../src/graph/render.js';
import { BUFFER_STANDOFF_MM, journeyEnds, passesOpening, segmentLength, startJourney, walkRoute } from '../src/graph/route.js';
import { solveGraph } from '../src/graph/solve.js';

const resolve = makeResolver(BUILT_IN);
const ports = (piece: Piece): readonly Port[] => portsOf(resolve(piece.partId), piece.turn);
const half = (id: string) => resolve(id).plankWidthMm / 2;
const at = (x: number, y: number, heading: number): Frame => ({ pos: add(fromInt(x), scale(zetaPow(4), y)) as Cyc, heading });
const multi = (id: string) => {
  const part = resolve(id);
  if (part.kind !== 'multi-road') throw new Error(`${id} is a multi-road part`);
  return part;
};

/** The station at the origin, a medium straight's peg in each of the ends named, others anchored. */
function scene(id: string, ends: readonly number[], anchored: readonly (readonly [string, string, Frame])[] = []) {
  const pieces: Piece[] = [{ pieceId: 'p', partId: id, turn: 'left' }, ...ends.map((k) => ({ pieceId: `s${k}`, partId: 'A', turn: 'left' as const })), ...anchored.map(([pieceId, partId]) => ({ pieceId, partId, turn: 'left' as const }))];
  const welds: Weld[] = ends.map((k) => ({ a: { pieceId: 'p', port: k }, b: { pieceId: `s${k}`, port: 1 } }));
  const graph: Graph = { pieces, welds, anchors: new Map([['p', at(0, 0, 0)], ...anchored.map(([pieceId, , frame]) => [pieceId, frame] as const)]) };
  const placement = placeAll(graph, ports);
  const render = renderGraph(graph, ports, resolve, placement);
  const clashes = findPlankOverlaps(graph, [...render.segments, ...render.bodies], half, connectorSites(graph, ports, placement)).map((o) => [o.a, o.b].sort().join(' '));
  return { graph, placement, render, clashes };
}

describe('the Zürich HB station, a terminus', () => {
  const zh = multi('ZH');

  /*
   * MUTATION PROOF, run: the second track 60 from the first, not 92
   * (ZH_TRACKS' -34 made -66): `expected [ [ 'socket', +0, +0, 8 ], …(3) ]
   * to deeply equal [ [ 'socket', +0, +0, 8 ], …(3) ]`.
   */
  it('has four socket ends side by side, 92, 68 and 92 apart, and four roads 236 long that end inside it', () => {
    expect(zh.ports.map((p) => [p.polarity, p.at.pos[0], p.at.pos[4], p.at.heading])).toEqual([
      ['socket', 0, 0, 8], ['socket', 0, 92, 8], ['socket', 0, 160, 8], ['socket', 0, 252, 8],
    ]);
    expect(zh.roads).toEqual([]);
    expect(zh.stubs).toEqual([0, 1, 2, 3].map((from) => ({ from, lengthMm: 236 })));
    expect(zh.dimensions.status).toBe('unverified');
    expect(isStructure(zh)).toBe(false);
  });

  /*
   * MUTATION PROOF, run: render.ts no longer drawing stubs (the `for (const
   * stub of stubsOf(part))` loop skipped): `expected [] to deeply equal [
   * [ +0, 236, true ], …(3) ]`.
   */
  it('each road is drawn from its end to its buffer, as a buffer stop\'s body is', () => {
    const { render } = scene('ZH', []);
    const own = render.segments.filter((s) => s.pieceId === 'p');
    expect(own.map((s) => [Math.round(s.from.x), Math.round(segmentLength(s)), s.stop])).toEqual([[0, 236, true], [0, 236, true], [0, 236, true], [0, 236, true]]);
    expect(own.map((s) => Math.round(s.from.y))).toEqual([0, 92, 160, 252]);
    expect(render.stubs?.map((r) => [r.from, r.to, r.count])).toEqual([[0, 0, 1], [1, 1, 1], [2, 2, 1], [3, 3, 1]]);
    expect(render.roads.filter((r) => r.pieceId === 'p')).toEqual([]);
  });

  /*
   * MUTATION PROOFS, run:
   * - route.ts `deadEndLeg` returning null always: `expected 'no road' to
   *   be 'buffer'`.
   * - BUFFER_STANDOFF_MM at 0: `expected 236 to be 186`.
   */
  it('a train runs in along a track and stops in front of its buffer', () => {
    const { graph, render } = scene('ZH', [2]);
    const route = walkRoute(graph, ports, render, { pieceId: 's2', port: 0 });
    expect(route.end).toBe('buffer');
    expect(route.lead.map((l) => [l.pieceId, l.from, l.to, Math.round(l.lengthMm)])).toEqual([['s2', 0, 1, 144], ['p', 2, 2, 236]]);
    expect(route.stopAtMm).toBe(236 - BUFFER_STANDOFF_MM);
    expect(route.stopAtMm).toBe(186);

    const journey = startJourney(graph, ports, render, { pieceId: 's2', port: 0 }, [], () => 0);
    journey.extendTo(10_000);
    expect(journey.stop).toEqual({ end: 'buffer', pieceId: 'p', inside: true });
    expect(Math.round(journey.lengthMm)).toBe(144 + 186);

    const ends = journeyEnds(graph, ports, render, { pieceId: 's2', port: 0 });
    expect(ends.stops).toEqual([{ end: 'buffer', pieceId: 'p', inside: true }]);
    expect(ends.runsOn).toBe(false);
    expect([...ends.pieces].sort()).toEqual(['p', 's2']);
  });

  /*
   * MUTATION PROOFS, run:
   * - none of the station's shapes solid (`designBox` and `designPrism`):
   *   `expected [] to deeply equal [ 'on p' ]`. A platform alone is not
   *   pinned: its furniture stands wherever a straight could lie on it.
   * - the columns not solid: `expected [] to deeply equal [ 'p up' ]`.
   * - the platform roofs solid (ZH_ROOF emptied): `expected [ 'p under' ]
   *   to deeply equal []`.
   */
  it('a straight joins every end; track cannot lie on a platform or cross a column one level up, and passes under the roof between them', () => {
    expect(scene('ZH', [0, 1, 2, 3]).clashes).toEqual([]);
    // On the floor along the platform between the first two tracks (46 across, the piece's frame).
    expect(scene('ZH', [], [['on', 'A', at(20, 46, 0)]]).clashes).toEqual(['on p']);
    // One level up across the tracks, 63 along: through that platform's first column, over nothing else that tall.
    expect(scene('ZH', [], [['up', 'A', { ...at(63, -30, 4), level: 1 }]]).clashes).toEqual(['p up']);
    // One level up over the third track (160 across), between the columns' rows: under the roof, nothing in the way.
    expect(scene('ZH', [], [['under', 'A', { ...at(20, 160, 0), level: 1 }]]).clashes).toEqual([]);
  });
});

describe('the Embarcadero station, on two levels', () => {
  const em = multi('EM');

  /*
   * MUTATION PROOF, run: the first raised track on the floor (`raised:
   * false` in EM_ROADS): `expected [ [ +0, +0, +0 ], …(7) ] to deeply equal
   * [ [ +0, +0, +0 ], …(7) ]`.
   */
  it('has four roads 216 long, a socket at every end: two on the floor 84 apart, two one level up', () => {
    expect(em.ports.map((p) => p.polarity)).toEqual(Array(8).fill('socket'));
    expect(portsOf(em, 'left').map((p) => [p.at.pos[0], p.at.pos[4], levelOf(p.at)])).toEqual([
      [0, 0, 0], [216, 0, 0], [0, 84, 0], [216, 84, 0],
      [0, -10, 1], [216, -10, 1], [0, 64, 1], [216, 64, 1],
    ]);
    expect(em.roads.map((r) => [r.from, r.to, r.shape])).toEqual([0, 1, 2, 3].map((k) => [2 * k, 2 * k + 1, { kind: 'straight', lengthMm: 216 }]));
    expect(isStructure(em)).toBe(true);
  });

  /*
   * MUTATION PROOF, run: model.ts `portsOf` dropping the level of a piece
   * placed 'right' (level 0 when `turn === 'right'`): `expected [ +0, +0,
   * +0, +0, +0, +0, +0, +0 ] to deeply equal [ +0, +0, +0, +0, 1, 1, 1, 1 ]`.
   */
  it('its raised ends stay raised when the piece is placed the other way up', () => {
    expect(portsOf(em, 'right').map((p) => levelOf(p.at))).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
    expect(portsOf(em, 'right').map((p) => p.at.pos[4])).toEqual([0, 0, -84, -84, 10, 10, -64, -64]);
  });

  /*
   * MUTATION PROOF, run: render.ts `levelsFrom` returning the piece's own
   * level for every road: `expected [ +0, +0, +0, +0 ] to deeply equal [
   * +0, +0, 1, 1 ]`.
   */
  it('each road is drawn on its own level, and a straight joined to a raised end is raised', () => {
    const { render, placement, clashes } = scene('EM', [0, 1, 2, 3, 4, 5, 6, 7]);
    expect(render.segments.filter((s) => s.pieceId === 'p').map((s) => s.level ?? 0)).toEqual([0, 0, 1, 1]);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((k) => levelOf(placement.frames.get(`s${k}`)!))).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
    expect(clashes).toEqual([]);
  });

  /*
   * MUTATION PROOF, run: the same `levelsFrom` change: `expected 'step' to
   * be 'open end'` (the raised straight meets a road drawn on the floor).
   */
  it('a train crosses the deck from one raised straight to the next without a step', () => {
    const { graph, render } = scene('EM', [4, 5]);
    const route = walkRoute(graph, ports, render, { pieceId: 's4', port: 0 });
    expect(route.end).toBe('open end');
    expect(route.lead.map((l) => [l.pieceId, l.path[0]!.level ?? 0])).toEqual([['s4', 1], ['p', 1], ['s5', 1]]);
  });

  /*
   * MUTATION PROOF, run: frames.ts unchanged, the station joined by a raised
   * end to a straight on the floor is the check; with `EndSpec.level` not
   * read in `portsOf` (level 0 always): `expected [ +0, +0 ] to deeply
   * equal [ +0, 1 ]`.
   */
  it('joined only by a raised end, it still stands on the floor and lifts what it is joined to', () => {
    const pieces: Piece[] = [{ pieceId: 's', partId: 'A', turn: 'left' }, { pieceId: 'p', partId: 'EM', turn: 'left' }];
    const graph: Graph = { pieces, welds: [{ a: { pieceId: 's', port: 1 }, b: { pieceId: 'p', port: 4 } }] };
    const placement = placeAll(graph, ports);
    expect(['p', 's'].map((id) => levelOf(placement.frames.get(id)!))).toEqual([0, 1]);
  });

  /*
   * MUTATION PROOF, run: the clock tower not solid (`emTower`'s slabs
   * `solid: false`): `expected [] to deeply equal [ 'p tower' ]`.
   */
  it('nothing crosses its clock tower, which stands higher than everything else on the deck', () => {
    // Two levels up, where only the tower reaches: across the tracks through it (28 along, 104 across).
    expect(scene('EM', [], [['tower', 'A', { ...at(28, 40, 4), level: 2 }]]).clashes).toEqual(['p tower']);
    // The same height over the raised platform's shelters: clear.
    expect(scene('EM', [], [['clear', 'A', { ...at(36, 23, 0), level: 2 }]]).clashes).toEqual([]);
  });
});

/** The owner's measured figures (measurements.ts): a 55 train does not fit under 61 of rise on 12 of plank. */
const TALL: TrainFigures = { riseMm: 61, plankMm: 12, trainMm: 55 };
/** A train low enough to pass under the same. */
const LOW: TrainFigures = { riseMm: 61, plankMm: 12, trainMm: 44 };

/** The layout's openings as the app finds them: the crossings on the plan, then what each piece states. */
function openingsOf(s: ReturnType<typeof scene>, f: TrainFigures) {
  const crossings = findBridges(s.graph, s.render.segments, half, connectorSites(s.graph, ports, s.placement));
  return openings({ bridges: crossings, underBridges: [], crossings }, s.graph.pieces, resolve, s.render.segments, f);
}

describe('a train under the wood of a station', () => {
  /*
   * MUTATION PROOFS, run:
   * - openings.ts `openings` leaving out `deckOpenings`: `expected [] to
   *   deeply equal [ [ 'deck', 'p', 'p', …(2) ], …(1) ]`.
   * - `deckOpening` naming every road (its `filter` dropped): `expected {
   *   Object (openingMm, estimated, ...) } to deeply equal { Object
   *   (openingMm, estimated, ...) }`, the roads being four, not two.
   * - route.ts `firstBlock` ignoring `o.road`: `expected 'blocked' to be
   *   'open end'` (the run across the deck).
   * - the seed stating no `deckClearanceMm`: `expected undefined to deeply
   *   equal { Object (openingMm, estimated, ...) }`.
   */
  it('the Embarcadero\'s deck is an opening over its two floor roads, and over neither raised one', () => {
    expect(deckOpening(resolve('EM'))).toEqual({ openingMm: 61, estimated: true, roads: [[0, 1], [2, 3]] });
    expect(deckOpening(resolve('ZH'))).toBeUndefined();

    // A straight in each end of the first floor road. (Straights on the raised ends too would cross over these, 10 to the side.)
    const s = scene('EM', [0, 1]);
    const tall = openingsOf(s, TALL);
    expect(tall.map((o) => [o.kind, o.over, o.under, o.road, o.fits])).toEqual([['deck', 'p', 'p', [0, 1], false], ['deck', 'p', 'p', [2, 3], false]]);

    // In by the floor straight: stopped where the road goes under the deck, the station's own end.
    const floor = walkRoute(s.graph, ports, s.render, { pieceId: 's0', port: 0 }, tall);
    expect([floor.end, floor.blockedBy?.kind, floor.stopAtMm, floor.lead.map((l) => l.pieceId)]).toEqual(['blocked', 'deck', 0, ['s0', 'p']]);
    // And met from the road's other end.
    expect(walkRoute(s.graph, ports, s.render, { pieceId: 's1', port: 0 }, tall).end).toBe('blocked');
    // A train that fits runs through on the floor.
    expect(walkRoute(s.graph, ports, s.render, { pieceId: 's0', port: 0 }, openingsOf(s, LOW)).end).toBe('open end');

    // Across the deck, a straight in each end of the first raised road: nothing is over it.
    const deck = scene('EM', [4, 5]);
    expect(walkRoute(deck.graph, ports, deck.render, { pieceId: 's4', port: 0 }, openingsOf(deck, TALL)).end).toBe('open end');
  });

  /*
   * MUTATION PROOFS, run:
   * - route.ts `firstBlock` reading the crossing's one middle (`o.places ??
   *   [o.at]` as `[o.at]`): `expected [ 'buffer', 'blocked', 'buffer',
   *   …(1) ] to deeply equal [ 'blocked', 'blocked', …(2) ]`.
   * - overlap.ts keeping no places (`entry.places.set` removed): `expected
   *   [ Array(1) ] to deeply equal [ [ 'raised', 'over', 'p', 3 ] ]`.
   */
  it('raised track across three of the terminus\'s tracks stops a train on each, and not on the fourth', () => {
    // A long straight one level up, across the tracks 108 along: over the first three, short of the fourth.
    const s = scene('ZH', [0, 1, 2, 3], [['over', 'D', { ...at(108, -30, 4), level: 1 }]]);
    expect(s.clashes).toEqual([]);
    const tall = openingsOf(s, TALL);
    expect(tall.map((o) => [o.kind, o.over, o.under, o.places?.length])).toEqual([['raised', 'over', 'p', 3]]);
    const runs = [0, 1, 2, 3].map((k) => walkRoute(s.graph, ports, s.render, { pieceId: `s${k}`, port: 0 }, tall));
    expect(runs.map((r) => r.end)).toEqual(['blocked', 'blocked', 'blocked', 'buffer']);
    // Each where its own track goes under, 108 along the station, to the sampling step.
    for (const r of runs.slice(0, 3)) expect(Math.abs(r.stopAtMm! - 108)).toBeLessThanOrEqual(5);
    // A train that fits runs to every buffer.
    const low = openingsOf(s, LOW);
    expect([0, 1, 2, 3].map((k) => walkRoute(s.graph, ports, s.render, { pieceId: `s${k}`, port: 0 }, low).end)).toEqual(['buffer', 'buffer', 'buffer', 'buffer']);
  });

  /*
   * MUTATION PROOFS, run:
   * - route.ts counting a block on a dead-end road only before where the
   *   train would stand (`overTrain(dead, block)` as `block.atMm <
   *   dead.stopAtMm` in `walkRoute`): `expected [ 'buffer', 'buffer',
   *   'buffer' ] to deeply equal [ 'blocked', 'blocked', 'blocked' ]`; the
   *   same in `startJourney`: `expected [ 'buffer', 330 ] to deeply equal [
   *   'blocked', 330 ]`; and in `journeyEnds`: `expected [ 'buffer' ] to
   *   deeply equal [ 'blocked' ]`.
   * - stopping at the crossing's place, not the nearer of the two
   *   (`Math.min(block.atMm, dead.stopAtMm)` as `block.atMm` in `walkRoute`):
   *   `expected [ 215, 215, 215 ] to deeply equal [ 186, 186, 186 ]`.
   */
  it('raised track over the last of a terminus track stops the train too, where it would have stood', () => {
    // 215 along: past where the engine's middle stops (186), over its nose.
    const s = scene('ZH', [0, 1, 2], [['over', 'D', { ...at(215, -30, 4), level: 1 }]]);
    expect(s.clashes).toEqual([]);
    const tall = openingsOf(s, TALL);
    const runs = [0, 1, 2].map((k) => walkRoute(s.graph, ports, s.render, { pieceId: `s${k}`, port: 0 }, tall));
    expect(runs.map((r) => r.end)).toEqual(['blocked', 'blocked', 'blocked']);
    expect(runs.map((r) => r.stopAtMm)).toEqual([186, 186, 186]);
    const journey = startJourney(s.graph, ports, s.render, { pieceId: 's1', port: 0 }, tall, () => 0);
    journey.extendTo(10_000);
    expect([journey.stop?.end, Math.round(journey.lengthMm)]).toEqual(['blocked', 144 + 186]);
    expect(journeyEnds(s.graph, ports, s.render, { pieceId: 's1', port: 0 }, tall).stops.map((x) => x.end)).toEqual(['blocked']);
  });

  /*
   * The engine's middle stops 50 short of the buffer and its nose 18 short
   * (236 - 186 - 32). Wood whose near edge is beyond the nose is over the
   * buffer, not the train.
   * MUTATION PROOFS, run:
   * - route.ts `overTrain` always true: `expected [ [ 'blocked', 186 ],
   *   …(1) ] to deeply equal [ [ 'buffer', 186 ], …(1) ]`.
   * - `overTrain` taking the wood's middle for its near edge (`nearEdgeMm`
   *   as `middleMm`): `expected [ Array(2) ] to deeply equal [ [ 'buffer',
   *   186 ], …(1) ]`, the second run being 'buffer' too.
   */
  it('raised track over only the last of a terminus track, past the engine\'s nose, does not stop the train', () => {
    // A short straight one level up across the second and third tracks. 239 along, its plank is from 219: past the nose at 218.
    const past = scene('ZH', [1], [['over', 'A1', { ...at(239, 72, 4), level: 1 }]]);
    // 230 along, its plank is from 210: over the nose.
    const over = scene('ZH', [1], [['over', 'A1', { ...at(230, 72, 4), level: 1 }]]);
    expect([past.clashes, over.clashes]).toEqual([[], []]);
    const run = (s: ReturnType<typeof scene>) => {
      const r = walkRoute(s.graph, ports, s.render, { pieceId: 's1', port: 0 }, openingsOf(s, TALL));
      return [r.end, r.stopAtMm];
    };
    expect([run(past), run(over)]).toEqual([['buffer', 186], ['blocked', 186]]);
  });

  /*
   * MUTATION PROOF, run: overlap.ts keeping every piece of shared wood as a
   * place, however small (the `area >= OVERLAP_MIN_AREA_MM2` test dropped):
   * `expected [ 4 ] to deeply equal [ 2 ]`.
   */
  it('raised track that only nicks a track\'s edge does not stop a train on it', () => {
    // From 18 across to 234: 2 into the first track's plank and 2 into the fourth's, right over the two between.
    const s = scene('ZH', [0, 1, 2, 3], [['over', 'D', { ...at(108, 18, 4), level: 1 }]]);
    expect(s.clashes).toEqual([]);
    const tall = openingsOf(s, TALL);
    expect(tall.map((o) => o.places?.length)).toEqual([2]);
    expect([0, 1, 2, 3].map((k) => walkRoute(s.graph, ports, s.render, { pieceId: `s${k}`, port: 0 }, tall).end)).toEqual(['buffer', 'blocked', 'blocked', 'buffer']);
  });

  /*
   * MUTATION PROOF, run: route.ts `passesOpening` not reading the road (its
   * last line as `return true`): `expected [ true, true ] to deeply equal [
   * false, true ]`.
   */
  it('a run across the Embarcadero\'s deck passes no opening; one on its floor passes the deck', () => {
    const passes = (ends: readonly number[], from: string) => {
      const s = scene('EM', ends);
      const way = journeyEnds(s.graph, ports, s.render, { pieceId: from, port: 0 }, []);
      return openingsOf(s, TALL).some((o) => passesOpening(o, way.pieces, way.roads));
    };
    expect([passes([4, 5], 's4'), passes([0, 1], 's0')]).toEqual([false, true]);
  });

  /*
   * Raised track lying BESIDE a track, along the platform between two of
   * them, has its plank over each track's edge by a few millimetres and
   * nothing over a train. Neither track is stopped.
   * MUTATION PROOF, run: route.ts counting any of a crossing's places within
   * the one middle's reach (OVER_TRAIN_MM at 30): `expected [ 'blocked',
   * 'blocked' ] to deeply equal [ 'buffer', 'buffer' ]`.
   */
  it('raised track along the platform between two terminus tracks stops a train on neither', () => {
    // Tracks 2 and 3 are at 92 and 160 across; the straight runs along 126, its plank from 106 to 146.
    const s = scene('ZH', [1, 2], [['beside', 'A', { ...at(20, 126, 0), level: 1 }]]);
    const tall = openingsOf(s, TALL);
    expect(tall.map((o) => [o.kind, o.places?.length])).toEqual([['raised', 2]]);
    expect([1, 2].map((k) => walkRoute(s.graph, ports, s.render, { pieceId: `s${k}`, port: 0 }, tall).end)).toEqual(['buffer', 'buffer']);
  });

  /*
   * The same with ONE place: raised track beside a single track, its plank
   * 2mm over the track's edge, is 19 from the centreline with nothing over
   * the train, and does not stop it. Right over the track, it does.
   * MUTATION PROOF, run: route.ts allowing a crossing's one middle 30 again
   * (`nearestOf(leg, o.places ?? [o.at], …)` as `o.places ? nearestOf(leg,
   * o.places, OVER_TRAIN_MM) : nearestOf(leg, [o.at], 30)`): `expected [
   * 'blocked', 'blocked' ] to deeply equal [ 'open end', 'blocked' ]`.
   */
  it('raised track beside one track, over its edge, does not stop a train; over the track, it does', () => {
    const run = (across: number) => {
      const pieces: Piece[] = [{ pieceId: 'low', partId: 'A', turn: 'left' }, { pieceId: 'high', partId: 'A', turn: 'left' }];
      const graph: Graph = { pieces, welds: [], anchors: new Map([['low', at(0, 0, 0)], ['high', { ...at(0, across, 0), level: 1 }]]) };
      const placement = placeAll(graph, ports);
      const render = renderGraph(graph, ports, resolve, placement);
      const tall = openingsOf({ graph, placement, render, clashes: [] }, TALL);
      expect(tall.map((o) => [o.kind, o.places?.length])).toEqual([['raised', undefined]]);
      return walkRoute(graph, ports, render, { pieceId: 'low', port: 0 }, tall).end;
    };
    expect([run(38), run(6)]).toEqual(['open end', 'blocked']);
  });

  /*
   * A curve is drawn as one segment and cut into several quads to find the
   * wood it shares. It is still ONE crossing place, its middle, so a train
   * under a raised curve stops where it always has, not at the first slice.
   * MUTATION PROOF, run: overlap.ts keeping a place per pair of quads (the
   * key `${p.seg},${q.seg}` as `${i},${j}`): `expected 8 to be 1`.
   */
  it('a curve over a curve is one crossing place, the same as its middle', () => {
    const pieces: Piece[] = [{ pieceId: 'low', partId: 'E', turn: 'left' }, { pieceId: 'high', partId: 'E', turn: 'left' }];
    const graph: Graph = { pieces, welds: [], anchors: new Map([['low', at(0, 0, 0)], ['high', { ...at(0, 0, 0), level: 1 }]]) };
    const placement = placeAll(graph, ports);
    const render = renderGraph(graph, ports, resolve, placement);
    const [crossing, ...rest] = findBridges(graph, render.segments, half, connectorSites(graph, ports, placement));
    expect(rest).toEqual([]);
    expect(crossing!.places!.length).toBe(1);
    expect(crossing!.places![0]!.map(Math.round)).toEqual(crossing!.at.map(Math.round));
  });

  /*
   * MUTATION PROOF, run: the platforms stopping at 128 along again
   * (trackDecorSeeds.ts, the three `zb(-108, 137, …, 'platform')`):
   * `expected [ false, false, false ] to deeply equal [ true, true, true ]`.
   */
  it('the terminus\'s platforms run to the concourse: one floor, no slot between them', () => {
    // 132 along the design is 240 from the tracks' ends; 0, 80 and 155 across it are 126, 206 and 281 from the first track.
    const floorAt = (along: number, across: number) =>
      (multi('ZH').decor ?? []).some((d) => d.kind === 'slab' && d.bottomMm === 0 && d.topMm >= 16
        && Math.abs(along - d.atMm[0]) <= d.lengthMm / 2 && Math.abs(across - d.atMm[1]) <= d.widthMm / 2);
    expect([floorAt(240, 126), floorAt(240, 206), floorAt(240, 281)]).toEqual([true, true, true]);
  });
});

describe('what else the two change', () => {
  /*
   * MUTATION PROOF, run: route.ts not checking a dead-end road against the
   * openings (`firstBlock(dead.leg, openings)` as `null` in `walkRoute`):
   * `expected 'buffer' to be 'blocked'`.
   */
  it('a train on a terminus track stops at an opening it does not fit, before the buffer', () => {
    const { graph, render } = scene('ZH', [2]);
    const low = { kind: 'raised', over: 'x', under: 'p', at: [100, 160], openingMm: 40, estimated: false, marginMm: -15, fits: false } as const;
    const route = walkRoute(graph, ports, render, { pieceId: 's2', port: 0 }, [low]);
    expect(route.end).toBe('blocked');
    expect(route.stopAtMm).toBe(100);
    const journey = startJourney(graph, ports, render, { pieceId: 's2', port: 0 }, [low], () => 0);
    journey.extendTo(10_000);
    expect(journey.stop).toEqual({ end: 'blocked', pieceId: 'p', blockedBy: low });
    expect(journeyEnds(graph, ports, render, { pieceId: 's2', port: 0 }, [low]).stops).toEqual([{ end: 'blocked', pieceId: 'p', blockedBy: low }]);
  });

  /*
   * MUTATION PROOF, run: frames.ts never marking a station (`own.length >
   * 2` as `false`): `expected [ [ 'e', undefined ] ] to deeply equal [ [
   * 'e', true ] ]`.
   */
  it('a two-level station on a ramp\'s high end reaches a third level, and is named a station, not a ramp', () => {
    const pieces: Piece[] = [{ pieceId: 'n', partId: 'N', turn: 'left' }, { pieceId: 'e', partId: 'EM', turn: 'left' }];
    const graph: Graph = { pieces, welds: [{ a: { pieceId: 'n', port: 1 }, b: { pieceId: 'e', port: 0 } }] };
    const faults = findLevelFaults(graph, ports, placeAll(graph, ports));
    expect(faults.thirdLevels.map((t) => [t.pieceId, t.station])).toEqual([['e', true]]);
  });
});

describe('the size on each station\'s card', () => {
  /*
   * A footprint in millimetres, written as a crossing's or a pier's is
   * (design review 2026-12-01, D2), and it is the footprint of what is
   * drawn: along and across, over every shape of the piece.
   * MUTATION PROOF, run: the Zürich station's label back at the count of
   * its tracks and their length (`4 × 236`): `expected [ '4 × 236',
   * '216×161' ] to deeply equal [ '326×320', '216×161' ]`.
   */
  it('is the footprint of what is drawn', () => {
    const footprint = (id: string) => {
      const xs: number[] = [], ys: number[] = [];
      for (const d of multi(id).decor ?? []) {
        if (d.kind === 'slab') { xs.push(d.atMm[0] - d.lengthMm / 2, d.atMm[0] + d.lengthMm / 2); ys.push(d.atMm[1] - d.widthMm / 2, d.atMm[1] + d.widthMm / 2); }
        if (d.kind === 'prism') { xs.push(d.fromMm, d.toMm); ys.push(...d.sectionMm.map(([y]) => y)); }
      }
      return `${Math.round(Math.max(...xs) - Math.min(...xs))}×${Math.round(Math.max(...ys) - Math.min(...ys))}`;
    };
    expect([multi('ZH').sizeLabel, multi('EM').sizeLabel]).toEqual([footprint('ZH'), footprint('EM')]);
    expect([multi('ZH').sizeLabel, multi('EM').sizeLabel]).toEqual(['326×320', '216×161']);
  });
});

describe('where the two come from', () => {
  /*
   * MUTATION PROOF, run: the two model numbers swapped in origins.ts:
   * `expected [ …(2) ] to deeply equal [ …(2) ]`.
   */
  it('each links to its own model page', () => {
    expect(['ZH', 'EM'].map((id) => originUrl(originOf(resolve(id))!))).toEqual([
      'https://makerworld.com/en/models/3718181',
      'https://makerworld.com/en/models/3718261',
    ]);
  });
});

/*
 * THE ZÜRICH HB TRACK FAN (2026-12-02): the switch that comes with the
 * terminus, one heel spreading to the station's four tracks.
 *
 * Value: protects=the fan's five ends are where the kit's are, it joins the
 * station by all four roads at once with nothing forced, and a train from
 * its heel reaches every platform's buffer
 * Value: fails_when=an end or a road drifts off the station's track
 * positions, or a road stops leading from the heel
 * Value: why_new=the piece did not exist
 * Value: seam=the real library, `placeAll`, `solveGraph`, `renderGraph`, `walkRoute`, `journeyEnds`
 * Value: no_claim=the shape of each road between its ends, which is drawn as
 * an S-bend and is approximate; how close the figures are to a printed one
 */
describe('the Zürich HB track fan, the switch that comes with the terminus', () => {
  const zf = multi('ZF');
  const joined = (roads: readonly number[]) => {
    const graph: Graph = {
      pieces: [{ pieceId: 'f', partId: 'ZF', turn: 'left' }, { pieceId: 'z', partId: 'ZH', turn: 'left' }],
      welds: roads.map((k) => ({ a: { pieceId: 'f', port: k }, b: { pieceId: 'z', port: k - 1 } })),
      anchors: new Map([['f', at(0, 0, 0)]]),
    };
    const placement = placeAll(graph, ports);
    return { graph, placement, render: renderGraph(graph, ports, resolve, placement) };
  };

  /*
   * MUTATION PROOF, run: the fan 240 long, not 243 (`ZF_LENGTH`):
   * `expected [ [ 'socket', +0, +0, 8 ], …(4) ] to deeply equal [ [ 'socket', +0, +0, 8 ], …(4) ]`.
   */
  it('has a heel and four socket ends 243 along, where the station\'s four tracks are', () => {
    expect(zf.ports.map((p) => [p.polarity, p.at.pos[0], p.at.pos[4], p.at.heading])).toEqual([
      ['socket', 0, 0, 8], ['socket', 243, -126, 0], ['socket', 243, -34, 0], ['socket', 243, 34, 0], ['socket', 243, 126, 0],
    ]);
    expect(zf.roads.map((r) => [r.from, r.to, r.shape])).toEqual(
      [-126, -34, 34, 126].map((offsetMm, k) => [0, k + 1, { kind: 's-bend', lengthMm: 243, offsetMm }]),
    );
    expect(zf.flip).toBeUndefined();
    expect(zf.dimensions.status).toBe('unverified');
    expect(originUrl(originOf(zf)!)).toBe(originUrl(originOf(multi('ZH'))!));
  });

  /*
   * MUTATION PROOF, run: the fan's second road ending 30 from its middle,
   * not 34 (`ZH_TRACKS.map((y, k)` giving `k === 1 ? -30 : y` in the fan's
   * ports and roads): `expected false to be true`, the four joints no
   * longer closing exactly.
   */
  it('joins the station by all four roads at once, exactly, and a train from its heel reaches every buffer', () => {
    const { graph, placement, render } = joined([1, 2, 3, 4]);
    const r = solveGraph(graph, ports, resolve, () => 0.8, placement);
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('unreachable');
    expect(r.closesExactly).toBe(true);
    expect(r.clashes).toEqual([]);
    expect(r.overlaps).toEqual([]);
    // The fixed run keeps to one road and stops at that track's buffer; every way on ends at one.
    expect(walkRoute(graph, ports, render, { pieceId: 'f', port: 0 }).end).toBe('buffer');
    const ends = journeyEnds(graph, ports, render, { pieceId: 'f', port: 0 });
    expect(ends.choices).toBe(true);
    expect(ends.runsOn).toBe(false);
    expect(ends.stops.map((st) => [st.end, st.pieceId, st.inside])).toEqual([['buffer', 'z', true]]);
  });
});
