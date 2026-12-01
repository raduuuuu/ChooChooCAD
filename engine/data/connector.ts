/**
 * THE PEG AND THE SOCKET, AS FIGURES (plan 2026-11-30, the printable model).
 *
 * Until now a joint was a polarity and a stretch: nothing needed the shape of
 * the peg. The printable model (engine/tools/scad.ts) cuts one, so every
 * figure of it is here once, each with where it came from, as every other
 * size in the library is held.
 *
 *   the end face of a piece ──┐
 *                             │◀── reach ──▶│
 *   ══════════════════════════╡━━━━━━━━◯    │   neck: `pegNeckWidthMm` across
 *                             │        └ head: `pegHeadDiameterMm` across,
 *                             │          its far side `pegReachMm` from the face
 *
 *   a socket is the same outline cut into the other piece, wider:
 *   `socketThroatWidthMm` at the face, `socketHoleDiameterMm` round the head.
 *
 * WHAT IS KNOWN AND WHAT IS NOT. The neck, the throat and the reach were read
 * off one piece, the owner's (measurements.ts, Q3). The head is published.
 * The published guide also puts the head on a 7mm neck, which would reach
 * 18.5mm against the 17 read here: the reading is used, and the difference is
 * one of four readings still asked for (the head across, the reach, the
 * socket hole across, the socket's depth). The socket hole has no reading at
 * all: its figure is an estimate, the head plus half a millimetre of play
 * either side, and says so.
 */

import { MEASUREMENTS } from './measurements.js';

export type ConnectorOrigin = 'measured' | 'published' | 'estimated';

export interface ConnectorFigure {
  readonly mm: number;
  readonly origin: ConnectorOrigin;
  readonly note: string;
}

/** A reading the model cannot be cut without: named when it is missing, never guessed. */
function reading(name: 'overallMm' | 'withoutPegMm' | 'pegNeckDiameterMm' | 'socketThroatWidthMm'): number {
  const mm = MEASUREMENTS.q3[name];
  if (mm === null) throw new Error(`connector: measurements.ts q3.${name} has no reading`);
  return mm;
}

/** How far the peg's tip is from its piece's end face: overall less the length without it. */
const REACH_MM = reading('overallMm') - reading('withoutPegMm');

export const GENERIC_CONNECTOR = {
  pegHeadDiameterMm: { mm: 11.5, origin: 'published', note: 'the published track guide; not yet read off a piece' },
  pegNeckWidthMm: { mm: reading('pegNeckDiameterMm'), origin: 'measured', note: 'one piece, the 216mm straight (Q3)' },
  pegReachMm: { mm: REACH_MM, origin: 'measured', note: 'one piece: 233 overall less 216 without the peg (Q3); the published neck and head add up to 18.5' },
  socketThroatWidthMm: { mm: reading('socketThroatWidthMm'), origin: 'measured', note: 'one piece, the 216mm straight (Q3)' },
  socketHoleDiameterMm: { mm: 12.5, origin: 'estimated', note: 'no reading: the published head plus 0.5 of play either side' },
} as const satisfies Record<string, ConnectorFigure>;

/** True while any figure the printable model cuts a joint from is not a reading. */
export const connectorUnmeasured = (): boolean =>
  Object.values(GENERIC_CONNECTOR).some((f) => f.origin !== 'measured');
