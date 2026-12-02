/**
 * THE FEATURED PIECES (owner, 2026-12-02): the stations the owner added by
 * hand, from their own measurements or their own printable designs, and the
 * track that comes with one of them. The piece list shows them first, under
 * their own heading, and nowhere else.
 *
 * The order here is the order on the shelf: the owner's designs, each with
 * what comes with it, then the stations taken from measurements.
 *
 * A list of ids, not a field on the part: being featured says nothing about
 * how a piece joins, climbs or collides, and a piece sent by someone else
 * can never claim it.
 */
import type { Part } from '../src/parts/schema.js';

export const FEATURED_IDS: readonly string[] = ['GS', 'LS', 'ZH', 'ZF', 'EM', 'ST', 'AT', 'MS'];

const FEATURED = new Set(FEATURED_IDS);
export const isFeatured = (part: Part): boolean => FEATURED.has(part.id);

/** The featured pieces a library holds, in shelf order. */
export const featuredOf = (library: readonly Part[]): readonly Part[] =>
  FEATURED_IDS.flatMap((id) => library.filter((p) => p.id === id));
