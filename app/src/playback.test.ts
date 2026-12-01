import { describe, expect, it } from 'vitest';
import { BUILT_IN, makeResolver } from '../../engine/data/library.js';
import { brandFit } from '../../engine/data/thirdParty.js';
import { placeAll } from '../../engine/src/graph/frames.js';
import { portsOf, type Graph, type Piece } from '../../engine/src/graph/model.js';
import type { Opening } from '../../engine/src/graph/openings.js';
import { renderGraph } from '../../engine/src/graph/render.js';
import { ENGINE_HALF_MM, roadKey, walkRoute, type Route } from '../../engine/src/graph/route.js';
import { TRAIN_CARS } from './trainShape.js';
import { solveGraph } from '../../engine/src/graph/solve.js';
import { loose, run } from '../test/trainSentences.js';
import { distanceAfter, journeyWords, leadLength, runWords, startOf, STEP_MS, TRAIN_SPEED_MM_S, trainAt } from './playback.js';
import { presetByLabel } from './presets.js';
import { presetGraph } from './presetVerdict.js';
import { planRun } from './trainRun.js';

/*
 * A TRAIN RUN: PLACE AND WORDS (plan 2026-11-14, E5, step 6). Each pin names
 * the change that fails it, and each was run.
 */

const resolve = makeResolver(BUILT_IN);
const ports = (p: Piece) => portsOf(resolve(p.partId), p.turn);
const drawn = (graph: Graph) => renderGraph(graph, ports, resolve, placeAll(graph, ports));
const route = (graph: Graph, index: number, port = 0, open: readonly Opening[] = []) =>
  walkRoute(graph, ports, drawn(graph), { pieceId: graph.pieces[index]!.pieceId, port }, open);
const plan = (graph: Graph, selected: string | null = null, seed?: number) => {
  const render = drawn(graph);
  const slop = new Map(graph.pieces.map((p) => [p.pieceId, resolve(p.partId).slop.axialMm]));
  const result = solveGraph(graph, ports, resolve, (id: string) => slop.get(id) ?? 0, placeAll(graph, ports), { parts: BUILT_IN, brandFit }, render.segments, render.bodies);
  return planRun({ graph, ports, resolve, drawn: render, result, selected, ...(seed === undefined ? {} : { seed }) });
};
const CIRCLE_MM = 2 * Math.PI * (182 + 20);

describe('one run, one journey', () => {
  /** A straight into a switch, then a long straight on its main road: the two roads end in different places. */
  const forked = () => run(['A', 'L', 'D']);
  /** Where the engine has stopped, long after the run began. */
  const endOf = (seed?: number) => {
    const at = plan(forked(), null, seed)!.at(60_000)!;
    return `${at.pieceId}@${Math.round(at.pose.x)},${Math.round(at.pose.y)}`;
  };

  /*
   * A NEW JOURNEY EACH PRESS; ONE JOURNEY A RUN (owner, 2026-11-15).
   *
   * MUTATION PROOFS, run:
   * - the seed not handed to the dice (`dice(1)` whatever `input.seed`):
   *   `expected 1 to be 2` (twenty seeds, one journey).
   * - the run asked twice gives two journeys (a fresh journey per `carsAt`
   *   call): `expected 'p2@…' to be 'p3@…'`-like, the plan and the 3D view
   *   shown different trains.
   */
  it('a seed fixes where the train goes, and other seeds send it the other way', () => {
    expect(endOf(11)).toBe(endOf(11));
    expect(new Set(Array.from({ length: 20 }, (_, seed) => endOf(seed))).size).toBe(2);
    const one = plan(forked(), null, 3)!;
    const early = one.carsAt(60_000).map((c) => c.pieceId);
    expect(one.carsAt(60_000).map((c) => c.pieceId)).toEqual(early);
    expect(one.at(60_000)!.done).toBe(true);
  });

  it('with no seed given, rolls its own: twenty presses do not all go one way', () => {
    expect(new Set(Array.from({ length: 20 }, () => endOf())).size).toBe(2);
  });
});

describe('the clock of a run', () => {
  /*
   * Fails when: the distance follows the raw time, not whole steps (the
   * `Math.floor` dropped): two moments inside one step then give two
   * distances, and a run looks different at another frame rate. Run.
   */
  it('moves in fixed steps, so a moment inside a step is the step', () => {
    expect(distanceAfter(0)).toBe(0);
    expect(distanceAfter(-50)).toBe(0);
    expect(distanceAfter(STEP_MS * 0.9)).toBe(0);
    expect(distanceAfter(STEP_MS * 3 + 1)).toBe(distanceAfter(STEP_MS * 3 + 9));
    expect(distanceAfter(STEP_MS * 60 + 0.01)).toBeCloseTo(TRAIN_SPEED_MM_S, 9);
    expect(distanceAfter(STEP_MS * 6 + 0.01)).toBeCloseTo(TRAIN_SPEED_MM_S / 10, 9);
  });
});

describe('where the train is', () => {
  /*
   * Fails when: a loop is not gone round again (the `%` on the loop's
   * length dropped): after one lap the train sits at the loop's end for
   * ever. One lap and a quarter must be where a quarter lap is. Run.
   */
  it('goes round a loop for as long as it is asked, and is never done', () => {
    const r = route(presetGraph(presetByLabel('Circle')), 0);
    const quarter = trainAt(r, CIRCLE_MM / 4)!;
    const later = trainAt(r, CIRCLE_MM * 3 + CIRCLE_MM / 4)!;
    expect(later.pose.x).toBeCloseTo(quarter.pose.x, 6);
    expect(later.pose.y).toBeCloseTo(quarter.pose.y, 6);
    expect(later.pieceId).toBe(quarter.pieceId);
    expect(later.done).toBe(false);
    // A quarter of the way round eight curves is the start of the third.
    expect(r.loop.findIndex((l) => l.pieceId === trainAt(r, CIRCLE_MM / 4 + 1)!.pieceId)).toBe(2);
  });

  /*
   * Fails when: a route that ends is run past its end (the `Math.min(run,
   * lead)` dropped, so the place is asked for beyond the last leg), or is
   * never reported done. Run for the second: `done` fixed false.
   */
  it('runs an open run to its end, stays there, and says it is done', () => {
    const open = run(['A', 'D', 'A']);
    const r = route(open, 0);
    expect(trainAt(r, 100)!.done).toBe(false);
    expect(trainAt(r, 100)!.pose.x).toBeCloseTo(100, 9);
    const end = trainAt(r, 504)!;
    expect(end.done).toBe(true);
    expect(end.pose.x).toBeCloseTo(504, 9);
    expect(trainAt(r, 99999)!.pose.x).toBeCloseTo(504, 9);
    expect(trainAt(r, 99999)!.pieceId).toBe(open.pieces[2]!.pieceId);
  });

  /*
   * Fails when: a blocked train is run to the end of the piece it is stopped
   * on (`stopAtMm` ignored in `leadLength`): under raised track it would be
   * drawn 108mm past the crossing it does not fit under. Run.
   */
  it('stops where it is blocked, not at the end of that piece', () => {
    const graph = loose(run(['N', 'D']), 'D', 324, -108, 4);
    const low: Opening = { kind: 'raised', over: graph.pieces[1]!.pieceId, under: graph.pieces[2]!.pieceId, at: [324, 0], openingMm: 61, estimated: false, marginMm: -6, fits: false };
    const r = route(graph, 2, 0, [low]);
    expect(r.end).toBe('blocked');
    expect(leadLength(r)).toBe(r.stopAtMm);
    expect(leadLength(r)).toBeLessThan(216);
    const stopped = trainAt(r, 5000)!;
    expect(stopped.done).toBe(true);
    // The loose straight runs up the page from y = -108; the crossing is at y = 0.
    expect(stopped.pose.y).toBeGreaterThan(-12);
    expect(stopped.pose.y).toBeLessThan(12);
  });

  /*
   * Fails when: the way in is run again on every lap (the loop's distance
   * measured from the start of the route, not from the end of the lead).
   * A tail into a loop through a switch: after the way in, only loop pieces. Run.
   */
  it('runs the way in once, then only the loop', () => {
    const piece = (pieceId: string, partId: string): Piece => ({ pieceId, partId, turn: 'left' });
    const join = (a: string, ap: number, b: string, bp: number) => ({ a: { pieceId: a, port: ap }, b: { pieceId: b, port: bp } });
    const graph: Graph = {
      pieces: [piece('tail', 'A'), piece('sw', 'L'), piece('a', 'A'), piece('b', 'A'), piece('c', 'A')],
      welds: [join('tail', 1, 'sw', 2), join('sw', 0, 'a', 0), join('a', 1, 'b', 0), join('b', 1, 'c', 0), join('c', 1, 'sw', 1)],
    };
    const r = walkRoute(graph, ports, drawn(graph), { pieceId: 'tail', port: 0 });
    const lead = leadLength(r);
    expect(trainAt(r, 10)!.pieceId).toBe('tail');
    const seen = new Set<string>();
    for (let mm = lead + 1; mm < lead + 3000; mm += 20) seen.add(trainAt(r, mm)!.pieceId);
    expect([...seen].sort()).toEqual(['a', 'b', 'c', 'sw']);
    expect(trainAt(r, lead + 3000)!.done).toBe(false);
  });

  it('has nowhere to be on a route with no legs', () => {
    const none: Route = { lead: [], loop: [], end: 'no road' };
    expect(trainAt(none, 100)).toBe(null);
  });
});

describe('where a run starts', () => {
  /*
   * Fails when: the selected piece is ignored (`startOf` always taking the
   * first piece): the user picks where the train starts by selecting a
   * piece. Also fails when a buffer is started on (the road check removed).
   * Both run.
   */
  it('starts on the selected piece when it has a road, or else on the first that has', () => {
    const graph = run(['A', 'D', 'S']);
    const [a, d, buffer] = graph.pieces.map((p) => p.pieceId);
    expect(startOf(graph, ports, null)).toEqual({ pieceId: a, port: 0 });
    expect(startOf(graph, ports, d!)).toEqual({ pieceId: d, port: 0 });
    expect(startOf(graph, ports, buffer!)).toEqual({ pieceId: a, port: 0 });
    expect(startOf(graph, ports, 'gone')).toEqual({ pieceId: a, port: 0 });
    expect(startOf({ pieces: [], welds: [] }, ports, null)).toBe(null);
    expect(startOf(run(['S']), ports, null)).toBe(null);
    /*
     * Not on a terminus station while another piece has a road: from its
     * first end a train only reaches the buffer inside it. Fails when the
     * dead-end check is removed from `startOf`: `expected { pieceId: 'p0',
     * port: +0 } to deeply equal { pieceId: 'p1', port: +0 }`. Run.
     */
    const terminus: Graph = { pieces: [{ pieceId: 'p0', partId: 'ZH', turn: 'left' }, { pieceId: 'p1', partId: 'A', turn: 'left' }], welds: [{ a: { pieceId: 'p0', port: 0 }, b: { pieceId: 'p1', port: 1 } }] };
    expect(startOf(terminus, ports, null)).toEqual({ pieceId: 'p1', port: 0 });
    expect(startOf(terminus, ports, 'p0')).toEqual({ pieceId: 'p1', port: 0 });
  });

  /*
   * MUTATION PROOFS, run:
   * - `startOf` never starting on a poor piece when nothing is selected (its
   *   last line as `return null`): `expected null to deeply equal {
   *   pieceId: 'p0', port: +0 }`.
   * - a station on two levels counted a good start (`|| twoLevels`
   *   removed): `expected { pieceId: 'p0', port: +0 } to deeply equal {
   *   pieceId: 'p1', port: +0 }`.
   */
  it('a terminus or a two-level station alone still gets a run; beside other track, the run starts there', () => {
    const alone = (partId: string): Graph => ({ pieces: [{ pieceId: 'p0', partId, turn: 'left' }], welds: [] });
    expect(startOf(alone('ZH'), ports, null)).toEqual({ pieceId: 'p0', port: 0 });
    expect(plan(alone('ZH'))!.words[0]).toBe('A train runs to the buffer in piece 1.');
    expect(startOf(alone('EM'), ports, null)).toEqual({ pieceId: 'p0', port: 0 });
    expect(plan(alone('EM'))!.words[0]).toBe('The train stops at piece 1: it may not pass under the deck of the Embarcadero station.');
    // The station laid first and selected, a straight on one of its raised ends: the run starts on the straight.
    const withTrack: Graph = { pieces: [{ pieceId: 'p0', partId: 'EM', turn: 'left' }, { pieceId: 'p1', partId: 'A', turn: 'left' }], welds: [{ a: { pieceId: 'p0', port: 4 }, b: { pieceId: 'p1', port: 1 } }] };
    expect(startOf(withTrack, ports, null)).toEqual({ pieceId: 'p1', port: 0 });
    expect(startOf(withTrack, ports, 'p0')).toEqual({ pieceId: 'p1', port: 0 });

    /*
     * Selected, it is passed over only for a piece joined to it, never for a
     * separate run that does not reach it. Fails when `startOf`, finding
     * nothing joined to the selected piece, takes the first good piece laid
     * anywhere (its `return at(selected)` preceded by a `graph.pieces.find`
     * of a good piece): `expected { pieceId: 'far', port: +0 } to deeply
     * equal { pieceId: 'zh', port: +0 }`. Run.
     */
    const apart: Graph = {
      pieces: [{ pieceId: 'far', partId: 'D', turn: 'left' }, { pieceId: 'zh', partId: 'ZH', turn: 'left' }, { pieceId: 'near', partId: 'A', turn: 'left' }],
      welds: [{ a: { pieceId: 'zh', port: 0 }, b: { pieceId: 'near', port: 1 } }],
    };
    expect(startOf(apart, ports, 'zh')).toEqual({ pieceId: 'near', port: 0 });
    expect(startOf(apart, ports, null)).toEqual({ pieceId: 'far', port: 0 });
    const lone: Graph = { pieces: apart.pieces.slice(0, 2), welds: [] };
    expect(startOf(lone, ports, 'zh')).toEqual({ pieceId: 'zh', port: 0 });

    /*
     * And the train goes in by the joined piece's end AWAY from the station,
     * so it runs into it: a two-peg straight joins a socket by its first
     * end. Fails when `startOf` enters the joined piece by its first end
     * whatever that is (`port: far` as `port: 0`): `expected { pieceId: 'b',
     * port: +0 } to deeply equal { pieceId: 'b', port: 1 }`. Run.
     */
    const pegs: Graph = {
      pieces: [{ pieceId: 'zh', partId: 'ZH', turn: 'left' }, { pieceId: 'b', partId: 'B2', turn: 'left' }],
      welds: [{ a: { pieceId: 'zh', port: 0 }, b: { pieceId: 'b', port: 0 } }],
    };
    expect(startOf(pegs, ports, 'zh')).toEqual({ pieceId: 'b', port: 1 });
    expect(plan(pegs, 'zh')!.words[0]).toBe('A train runs to the buffer in piece 1.');
  });

  /*
   * A switch joined to the selected station has no "other end": the train
   * goes in by the end whose road leads to the joined one. Joined by a
   * branch, that is the heel; joined by the heel, a branch.
   *
   * Value: protects=a run from a selected terminus joined to a switch starts
   * on the switch, at the end whose road leads into the station;
   * fails_when=`startOf` reads only two-ended neighbours, or enters the
   * switch by an end with no road to the joint; why_new=the pins above join
   * the station to straights only, which take the `1 - near.port` branch;
   * seam=none; no_claim=which road the dice pick once the train is running
   *
   * MUTATION PROOF, run: `startOf` passing over a joined piece with more
   * than two ends (`far` as `ends.length === 2 ? 1 - near.port : -1`):
   * `expected [ { pieceId: 'zh', port: +0 }, …(1) ] to deeply equal [ {
   * pieceId: 'l', port: +0 }, …(1) ]`.
   */
  it('a selected terminus joined to a switch: the run starts at the switch end that leads to it', () => {
    const joinedBy = (port: number): Graph => ({
      pieces: [{ pieceId: 'zh', partId: 'ZH', turn: 'left' }, { pieceId: 'l', partId: 'L', turn: 'left' }],
      welds: [{ a: { pieceId: 'zh', port: 0 }, b: { pieceId: 'l', port } }],
    });
    // The switch's ends: the heel (0), then its two branches.
    expect([startOf(joinedBy(1), ports, 'zh'), startOf(joinedBy(0), ports, 'zh')]).toEqual([{ pieceId: 'l', port: 0 }, { pieceId: 'l', port: 1 }]);
  });
});

describe('the engine the route reasons about is the one drawn', () => {
  /*
   * route.ts stops a train at a buffer by how far the engine's nose reaches
   * (`ENGINE_HALF_MM`); trainShape.ts draws the engine. Two figures, held
   * together here, since the drawing cannot import the route.
   * Fails when either moves alone (ENGINE_HALF_MM at 30): `expected 64 to
   * be 60`. Run.
   */
  it('the drawn engine is twice the half length the route uses', () => {
    expect(TRAIN_CARS[0]!.lengthMm).toBe(2 * ENGINE_HALF_MM);
  });
});

describe('what a run says', () => {
  const words = (graph: Graph, selected: string | null = null) => plan(graph, selected)!.words;

  it('says it gets round, and names the train', () => {
    expect(words(presetGraph(presetByLabel('Stadium')))).toEqual([
      'A train gets all the way round.',
      'This is the 55mm train the app measures with; another train may differ.',
    ]);
  });

  /*
   * THE VERDICT'S OWN PHRASES. Fails when: the run words a blocked opening
   * its own way: each is compared with the phrase the verdict line prints
   * for the same opening (app/test/trainSentences.fixture.json: "may not pass
   * under raised track", "may not pass under the harbour arch bridge"). Run
   * with the raised phrase reworded.
   */
  it('says where it stops and why, in the verdict line\'s phrases', () => {
    const raised = loose(run(['N', 'D']), 'D', 324, -108, 4);
    expect(words(raised, raised.pieces[2]!.pieceId)[0]).toBe('The train stops at piece 3: it may not pass under raised track.');
    const harbour = loose(run(['HB']), 'D', 108, -108, 4);
    expect(words(harbour, harbour.pieces[1]!.pieceId)[0]).toBe(
      'The train stops at piece 2: it may not pass under the harbour arch bridge.',
    );
    // The same layouts, started on the track overhead: nothing stops it.
    expect(words(raised)[0]).toBe('A train runs to the end of the track at piece 2.');
  });

  /*
   * Fails when: an estimated opening on the way is not said (the `estimated`
   * line dropped): the tunnel straight's opening was read off a model, not a
   * ruler, and the verdict says so. Also fails when it is said of an opening
   * the train never meets. Run for the first.
   */
  it('says when an opening on its way is an estimate, and only then', () => {
    const tunnel = run(['A', 'TT', 'A']);
    expect(words(tunnel)).toContain('An opening on its way is an estimate.');
    const beside = loose(run(['A', 'D']), 'TT', 2000, 0, 0);
    expect(words(beside)).not.toContain('An opening on its way is an estimate.');
  });

  /*
   * A RUN TAKES ANY ROAD AT A SWITCH (owner, 2026-11-15), so it never says it
   * keeps to the main one; `runWords`, the fixed route's sentences, still does.
   *
   * Fails when: the chance sentence is shown on a layout with no switch, or
   * the main-road sentence is said of a run (`journeyWords` handing on
   * `runWords` unfiltered). Run: `expected [ …(3) ] to include 'At a switch
   * it takes any road, …'`.
   */
  it('says a run takes any road at a switch, only when it meets one with a choice', () => {
    const chance = 'At a switch it takes any road, each with the same chance, so no two runs need be alike.';
    expect(words(run(['A', 'L']))).toContain(chance);
    expect(words(run(['A', 'L']))).not.toContain('It keeps to the main road at switches.');
    expect(words(run(['A', 'D']))).not.toContain(chance);
    const fixed = runWords({ route: route(run(['A', 'L']), 0), openings: [], trainMm: 55, trainMeasured: true, numberOf: () => 1, nameOf: () => 'x', endsOf: () => 3 });
    expect(fixed).toContain('It keeps to the main road at switches.');
  });

  /*
   * A terminus station's buffer is inside the station (route.ts
   * `deadEndLeg`), so the run ends IN that piece, not after it.
   * Fails when: playback.ts says "after" for every buffer: `expected 'A
   * train runs to the buffer after piec…' to be 'A train runs to the
   * buffer in piece 2.'`. Run.
   */
  it('says a run into a terminus ends at the buffer in that piece', () => {
    expect(words(run(['A', 'ZH']))[0]).toBe('A train runs to the buffer in piece 2.');
  });

  /*
   * BEFORE THE DICE, past a switch with a choice, the run lists every place
   * it can stop (`journeyWords`), in its own words, not `runWords`'s: the
   * buffer inside a terminus and the deck of a two-level station are said
   * there too.
   *
   * Value: protects=past a switch, a stop at a terminus's buffer is said to
   * be IN that piece and a stop under a station's own deck names the deck;
   * fails_when=`journeyWords` says "after" for every buffer, or words a deck
   * as plain raised track; why_new=every station pin above goes through
   * `runWords` (no switch on the way); seam=none; no_claim=which of the
   * roads one run takes (the dice)
   *
   * MUTATION PROOFS, run:
   * - `journeyWords` saying "after" for every buffer (`s.inside ?` dropped):
   *   `expected 'It stops where the track ends at piec…' to be 'It stops
   *   where the track ends at piec…'`, the first sentence ending "there is a
   *   buffer after piece 3."
   * - `journeyWords` with no words for a deck (its `o.kind === 'deck'` line
   *   removed): the same message, the second sentence ending "it may not
   *   pass under raised track at piece 3."
   */
  it('past a switch, says the buffer is in the terminus, and names a station\'s deck', () => {
    expect(words(run(['A', 'L', 'ZH']))[1]).toBe('It stops where the track ends at piece 2; there is a buffer in piece 3.');
    expect(words(run(['A', 'L', 'EM']))[1]).toBe(
      'It stops where the track ends at piece 2; it may not pass under the deck of the Embarcadero station at piece 3.',
    );
  });

  /*
   * An opening over ONE road of a piece (a two-level station's deck over a
   * floor road) is on the train's way only when it takes that road.
   * Fails when: playback.ts `runWords` asks only whether the train is on the
   * piece (`passesOpening(o, on, roads)` as `on.has(o.under)`): `expected [
   * true, true ] to deeply equal [ true, false ]`; the same in
   * `journeyWords` (`ends.pieces.has(o.under)`): the same message. Both run.
   */
  it('says an opening is an estimate only when the train takes the road it is over', () => {
    const leg = route(run(['A']), 0).lead[0]!;
    const deck = (road: readonly [number, number]) =>
      ({ kind: 'deck', over: leg.pieceId, under: leg.pieceId, at: null, openingMm: 61, estimated: true, marginMm: 5, fits: true, road }) as const;
    const line = 'An opening on its way is an estimate.';
    const fixed = (road: readonly [number, number]) =>
      runWords({ route: { lead: [leg], loop: [], end: 'open end' }, openings: [deck(road)], trainMm: 44, trainMeasured: true, numberOf: () => 1, nameOf: () => 'x', endsOf: () => 2 }).includes(line);
    expect([fixed([leg.from, leg.to]), fixed([4, 5])]).toEqual([true, false]);
    // Before the dice, at a switch: the same question of every road it can take.
    const any = (road: readonly [number, number]) =>
      journeyWords({
        route: { lead: [leg], loop: [], end: 'open end' },
        ends: { choices: true, stops: [{ end: 'open end', pieceId: leg.pieceId }], runsOn: false, pieces: new Set([leg.pieceId]), roads: new Set([roadKey(leg.pieceId, leg.from, leg.to)]) },
        openings: [deck(road)], trainMm: 44, trainMeasured: true, numberOf: () => 1, nameOf: () => 'x', endsOf: () => 2,
      }).includes(line);
    expect([any([leg.from, leg.to]), any([4, 5])]).toEqual([true, false]);
  });

  it('says the other ways a run ends, and when the train is an estimate', () => {
    expect(words(run(['A', 'S']))[0]).toBe('A train runs to the buffer after piece 1.');
    const said = (r: Route, trainMeasured = true) =>
      runWords({ route: r, openings: [], trainMm: 44, trainMeasured, numberOf: () => 7, nameOf: () => 'thing', endsOf: () => 2 });
    const leg = route(run(['A']), 0).lead[0]!;
    expect(said({ lead: [leg], loop: [], end: 'step' })[0]).toBe('A train stops after piece 7: the next joint is a step between levels.');
    expect(said({ lead: [leg], loop: [leg], end: 'loop' })[0]).toBe('A train runs in, then gets all the way round, again and again.');
    expect(said({ lead: [leg], loop: [], end: 'open end' }, false)[1]).toBe(
      'This is the 44mm train the app measures with, whose height is an estimate; another train may differ.',
    );
  });
});
