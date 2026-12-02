/**
 * STRUCTURES THROUGH THE REAL APP (plan 2026-11-02; design decisions 1, 2, 3).
 *
 * Value: protects=the library's Structures group comes after the track and
 * says what each carries and that its size is a guess; a pier, double-clicked,
 * lands selected with the strip telling how to move it, and the canvas draws
 * its body and a target for it where an empty-floor message would otherwise be
 * Value: fails_when=structures mix into the track list, the notes go, a pier
 * is placed unselected or reads as a run, or a canvas with only a pier shows
 * "Nothing on the floor yet"
 * Value: why_new=no structures existed in the app
 * Value: seam=jsdom plus user-event, App mounted in StrictMode
 * Value: no_claim=how bodies look (no paint in jsdom; checked in the browser)
 */

import { StrictMode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from './App.js';

const mount = () => {
  const user = userEvent.setup();
  const { container } = render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  return { user, container };
};

/** The plain track's row: the one under the "Track" heading, after Featured. */
const trackRow = (container: HTMLElement): HTMLElement => {
  const heading = [...container.querySelectorAll('.palette-parts h3')].find((h) => h.textContent === 'Track')!;
  return heading.nextElementSibling as HTMLElement;
};
const labelsOf = (group: HTMLElement) => within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label'));

describe('the featured pieces', () => {
  /*
   * FEATURED (owner, 2026-12-02): the stations added by hand, and the track
   * that comes with one, are the first group in the list and are shown once.
   * Value: protects=the Featured group is first, holds the eight pieces in shelf order, and none is repeated in another group
   * Value: fails_when=a featured piece stays in Track, Structures or Decorated, or the group is not shown or not first
   * Value: why_new=the group did not exist
   * Value: seam=none
   * Value: no_claim=how the group looks on a narrow screen
   * MUTATION PROOFS, run:
   * - `partsByBrand` keeping featured pieces in the track list: `expected
   *   [ …(6) ] to deeply equal [ Array(1) ]`.
   * - the Featured group never shown (`featured.length > 0` as `> 99`):
   *   `expected [ 'Structures', 'Decorated' ] to deeply equal [ 'Featured',
   *   'Track', …(2) ]`.
   */
  it('come first, under their own heading, and nowhere else in the list', () => {
    const { container } = mount();
    const headings = [...container.querySelectorAll('.palette-parts h3')].map((h) => h.textContent);
    expect(headings).toEqual(['Featured', 'Track', 'Structures', 'Decorated']);
    const featured = screen.getByRole('heading', { name: 'Featured' }).nextElementSibling as HTMLElement;
    expect(labelsOf(featured)).toEqual([
      'Add Gstaad station. Unverified size.',
      'Add Lausanne station. Unverified size.',
      'Add Zürich HB station. Unverified size.',
      'Add Zürich HB track fan. Unverified size.',
      'Add Embarcadero station. Floor roads and raised roads. Unverified size.',
      'Add Elevated station. Raised road. Unverified size.',
      'Add Action Tunnel Station. Unverified size.',
      'Add Metro station. Works like D, Long straight. Unverified size.',
    ]);
    // Each is in the list once: none is repeated under Track, Structures or Decorated.
    const rest = ['Track', 'Structures', 'Decorated'].flatMap((name) => labelsOf(screen.getByRole('heading', { name }).nextElementSibling as HTMLElement));
    expect(rest.filter((label) => /station|track fan/i.test(label ?? ''))).toEqual(['Add Station straight. Works like A, Medium straight. Unverified size.']);
  });
});

describe('structures in the library and on the floor', () => {
  /*
   * MUTATION PROOFS, run:
   * - `partsByBrand` keeping structures in the track list: fails with
   *   `expected 7 to be +0` (the track list's own cards).
   * - 'Estimated size' left off the card: fails with `Unable to find an
   *   element with the text: Estimated size`.
   */
  it('come last, under their own heading, each saying what it carries and that its size is estimated', () => {
    const { container } = mount();
    const heading = screen.getByRole('heading', { name: 'Structures' });
    const group = heading.nextElementSibling as HTMLElement;
    const names = within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    // The Elevated station and the Embarcadero station are structures too, and are under Featured.
    expect(names).toEqual([
      'Add Riser. Raised road. Unverified size.',
      'Add Track support. Holds raised track. Unverified size.',
      'Add Tunnel with overpass. Raised road. Unverified size.',
      'Add Stone arch bridge. Road over, track passes under. Unverified size.',
      'Add Suspension bridge. Road over, track passes under. Unverified size.',
      'Add Harbour arch bridge. Road over, track passes under. Unverified size.',
      'Add Bowstring bridge. Road over, track passes under. Unverified size.',
    ]);
    expect(within(group).getAllByText('Estimated size')).toHaveLength(7);
    const trackList = trackRow(container);
    // Every structure by name (the Action Tunnel Station is track, and stays there).
    expect(within(trackList).queryAllByRole('button', { name: /^Add (Elevated station|Riser|Track support|Tunnel with overpass|Stone arch bridge|Suspension bridge|Harbour arch bridge|Bowstring bridge|Embarcadero station)\./ }).length).toBe(0);
  });

  /*
   * MUTATION PROOF, run: decorated pieces left in the track list fails with
   * `expected 1 to be +0`; the works-like line left off the card fails with
   * `Unable to find an element with the text: Works like HP, Crossing, printed`.
   */
  it('decorated pieces have their own heading after Structures, each saying what it works like (decorated-pieces design 1A, 2A)', () => {
    const { container } = mount();
    const heading = screen.getByRole('heading', { name: 'Decorated' });
    const group = heading.nextElementSibling as HTMLElement;
    const names = within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual([
      'Add Level crossing. Works like HP, Crossing, printed. Unverified size.',
      'Add Station straight. Works like A, Medium straight. Unverified size.',
      'Add Tunnel straight. Works like D, Long straight. Unverified size.',
      'Add Metro tunnel. Works like D, Long straight. Unverified size.',
    ]);
    expect(within(group).getByText('Works like HP, Crossing, printed')).toBeTruthy();
    expect(within(group).getAllByRole('button')[0]!.getAttribute('title')).toContain('Works like HP, Crossing, printed.');
    const trackList = trackRow(container);
    expect(within(trackList).queryAllByRole('button', { name: /Level crossing/ }).length).toBe(0);
    expect(within(trackList).queryAllByRole('button', { name: /^Add Crossing, printed/ }).length).toBe(1);
  });

  /*
   * MUTATION PROOF, run: roofs left in their level's pass fails with
   * `expected 3 to be greater than 4`: the tunnel's roof, which starts at the
   * floor, was drawn under the track it covers.
   */
  it("a tunnel straight's roof hatch is drawn over its track (DESIGN.md 11)", async () => {
    const { user, container } = mount();
    await user.dblClick(screen.getByRole('button', { name: /^Add Tunnel straight\./ }));
    // The canvas's own drawing: the svg holding the roof, not a library card's.
    const canvas = container.querySelector('path.body-roof')!.closest('svg')!;
    const paths = [...canvas.querySelectorAll('path')];
    const roof = paths.findIndex((p) => p.classList.contains('body-roof'));
    // A plank layer: a stroked path with no fill (TrackLayers).
    const track = paths.findIndex((p) => p.getAttribute('stroke-width') !== null && p.getAttribute('fill') === 'none');
    expect(track).toBeGreaterThan(-1);
    expect(roof).toBeGreaterThan(track);
  });

  /*
   * MUTATION PROOF, run: bodies left out of the canvas's level passes fails
   * with `expected  to have a length of 4 but got +0`: no legs drawn.
   */
  it('a riser, double-clicked, stands on its four legs; floor track can pass under it', async () => {
    const { user, container } = mount();
    await user.dblClick(screen.getByRole('button', { name: /^Add Riser\./ }));
    expect(container.querySelector('.canvas-empty-lead')).toBeNull();
    expect(container.querySelectorAll('path.body')).toHaveLength(4);
  });

  /*
   * MUTATION PROOF, run: the station sentence dropped from the placing strip
   * fails with `Unable to find an element with the text: /Placing this
   * station raises this run of track \(2 pieces\)\. Add a ramp to keep the
   * rest on the floor\./`.
   */
  it('a station picked at the end of floor track says it will raise that run (design decision 4)', async () => {
    const { user } = mount();
    await user.dblClick(screen.getByRole('button', { name: /^Add Medium straight\. Measured\.$/ }));
    await user.dblClick(screen.getByRole('button', { name: /^Add Medium straight\. Measured\.$/ }));
    await user.click(screen.getByRole('button', { name: /^Add Elevated station\./ }));
    const strip = screen.getByRole('group', { name: 'Placing a piece' });
    expect(
      within(strip).getByText(/Placing this station raises this run of track \(2 pieces\)\. Add a ramp to keep the rest on the floor\./),
    ).toBeTruthy();
  });

  /*
   * A station on two levels says the same when it is turned to go on by one
   * of its raised ends. MUTATION PROOF, run: App.tsx building the sentence
   * only for a raised deck (`|| hasRaisedEnd(part)` removed): `expected
   * false to be true`.
   */
  it('a two-level station turned to join by a raised end says it will raise that run', async () => {
    const { user } = mount();
    await user.dblClick(screen.getByRole('button', { name: /^Add Medium straight\. Measured\.$/ }));
    await user.dblClick(screen.getByRole('button', { name: /^Add Medium straight\. Measured\.$/ }));
    await user.click(screen.getByRole('button', { name: /^Add Embarcadero station\./ }));
    const said = () => screen.getByRole('group', { name: 'Placing a piece' }).textContent ?? '';
    // By its first end, a floor one, nothing is raised.
    expect(said()).not.toContain('raises this run');
    let found = false;
    for (let k = 0; k < 8 && !found; k++) {
      await user.keyboard('r');
      found = /Placing this station raises this run of track \(2 pieces\)\. Add a ramp to keep the rest on the floor\./.test(said());
    }
    expect(found).toBe(true);
  });

  /*
   * MUTATION PROOFS, run: the outlines left out of the canvas fails with
   * `expected  to have a length of 2 but got +0`; the arch's springing
   * points not read (decorated-pieces T7) fails with `expected [] to have
   * a length of 2 but got +0`.
   */
  it('a stone arch bridge is outlined, with the passage edges across its road (bridges design DD3)', async () => {
    const { user, container } = mount();
    await user.dblClick(screen.getByRole('button', { name: /^Add Stone arch bridge\./ }));
    const outlines = container.querySelectorAll('path.bridge-outline');
    expect(outlines).toHaveLength(2);
    // Two lines across the road, one where the arch springs at each end of the passage.
    expect(outlines[1]!.getAttribute('d')!.match(/M /g) ?? []).toHaveLength(2);
    expect(container.querySelectorAll('path.body')).toHaveLength(2);
  });
});
