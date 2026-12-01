/**
 * The verdict line. Second in the visual hierarchy, and the place the product
 * makes its promise.
 *
 * Three rules it must never break:
 *
 *   GREY IS NOT GREEN. A failed check renders grey and says it could not check.
 *   It must never be mistaken for a pass, because a threshold comparison
 *   against a missing number quietly yields "fine".
 *
 *   NEVER CLAIM MORE THAN WAS CHECKED. The middle state is deliberately hedged.
 *   The engine knows the gap is within the joints' total give; it does NOT know
 *   that the give can actually be distributed to absorb it, and it does not
 *   pretend to. See decision R21.
 *
 *   NAME WHAT IS NOT VERIFIED. Joint give is `estimated`, not measured, and the
 *   line says so rather than letting a confident number imply otherwise.
 *
 * There is no per-joint ratio here any more. The minimax LP that produced one
 * was deleted at R21: it manufactured precision from guessed tolerances, and
 * every measured defect in the engine lived in it.
 */

import { Children, cloneElement, createContext, Fragment, isValidElement, useContext, useState, type ReactNode } from 'react';
import type { TrustIssue } from '../../engine/src/joints/trust.js';
import type { VerdictView } from './verdictView.js';
import type { BendWords } from '../../engine/src/joints/bendWords.js';
import { CLEARANCE } from '../../engine/data/rampSeeds.js';
import { trainMargin } from '../../engine/src/graph/openings.js';
import {
  ACTION_FOR_FAILURE,
  ACTION_FOR_VERDICT,
  ACTION_WHEN_BUILDING,
  ACTION_WHEN_CROSSING,
  ACTION_WHEN_LEVEL_MISMATCH,
  ACTION_WHEN_RAISED,
  thirdLevelAction,
  actionWhenOpenRuns,
  isJoinAction,
  FAILURE_COPY,
  isFailure,
  uncheckedSentence,
} from './verdictAction.js';
import { stripWords, TOUCH_QUERY } from './stripWords.js';
import { useMatchMedia } from './useMatchMedia.js';

/*
 * The copy table and the predicate moved to `verdictAction.ts`, which is a
 * `.ts` module and therefore testable: this file is `.tsx` and the suite
 * collects `.test.ts` only, in a node environment with no DOM.
 */

/**
 * The trust register.
 *
 * Replaces the old Hedge, which said one fixed sentence about estimated give.
 * The library made that insufficient: a layout can now also contain sizes
 * nobody measured, sizes resting on one person's word, and brands that do not
 * physically join. Each is a different reason to discount the same verdict, so
 * each gets its own line rather than being averaged into a disclaimer.
 */
const isSerious = (t: TrustIssue) =>
  t.kind === 'unverified-size' ||
  t.kind === 'brands-do-not-join' ||
  // T3b's ruling, closed rather than conditional: a modelled switch is
  // strictly less grounded than an unverified published figure.
  t.kind === 'modelled-switch';

/*
 * THE TRUST LIST, IN FULL (share plan, design 4A). It used to stop at two
 * lines and count the rest ("and 1 more note"), because every line sat under
 * the verdict on every edit. The list now lives behind the "N notes" fold,
 * where it is read only when asked for, so it is never cut short.
 *
 * Serious first, then the rest (Y1 decision 4). SERIOUS IS PER ITEM, not per
 * list: an earlier version repainted every marker red whenever one item was
 * serious, and the benign notes claimed the verdict was misleading.
 */
function Trust({ trust }: { trust: readonly TrustIssue[] }) {
  if (trust.length === 0) return null;
  const ordered = [...trust].sort((a, b) => Number(isSerious(b)) - Number(isSerious(a)));
  return (
    <ul className="verdict-trust">
      {ordered.map((t) => (
        <li key={t.kind + t.detail} className={isSerious(t) ? 'is-serious' : undefined}>
          {t.detail}
        </li>
      ))}
    </ul>
  );
}

/*
 * NEVER FOLDED (share plan, design 4A; eng D69; DESIGN.md rule 3). A folded
 * note never hides what was not checked or what the track physically needs:
 * the adapter and raised-track notes, brands that do not join, and how many
 * pieces have sizes nobody has measured. The reasons behind those (which
 * parts, where a limit comes from) are in the fold.
 */
const kept = (t: TrustIssue) => t.kind === 'brands-do-not-join';

function Unmeasured({ n }: { n: number }) {
  return (
    <p className="verdict-unmeasured">
      <span className="num">{n}</span> {n === 1 ? 'piece has a size' : 'pieces have sizes'} nobody has measured.
    </p>
  );
}

/** The fold's open state, kept for the session so it does not snap shut on every edit (4A). */
const FOLD_KEY = 'generic.verdict.notes.open';
const foldWasOpen = () => {
  try {
    return sessionStorage.getItem(FOLD_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * "N notes", a text button that opens the explanations in place (design 4A).
 * The folded block stays in the markup with `hidden`, so `aria-describedby`
 * still reaches it and a static render still carries every sentence.
 */
function Fold({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(foldWasOpen);
  const toggle = () => {
    setOpen(!open);
    try {
      sessionStorage.setItem(FOLD_KEY, open ? '0' : '1');
    } catch {
      // The fold still works; it just forgets on reload.
    }
  };
  return (
    <>
      <button type="button" className="verdict-fold" aria-expanded={open} aria-controls="verdict-folded" onClick={toggle}>
        <span className="num">{count}</span> {count === 1 ? 'note' : 'notes'}
      </button>
      <div id="verdict-folded" className="verdict-folded" hidden={!open}>
        {children}
      </div>
    </>
  );
}

/**
 * The action register. One imperative, visually quietest of the three, because
 * it is the last thing read rather than the first. Never rendered empty: a
 * state with nothing to suggest returns null instead of an empty box.
 */
function Action({ action }: { action: string | null }) {
  const startJoin = useContext(JoinStart);
  const touch = useMatchMedia(TOUCH_QUERY);
  if (!action) return null;
  // The one action that says how to point: a touch screen has nothing to click (design DD8).
  const shown = touch && action === ACTION_FOR_FAILURE.NO_CYCLE ? stripWords(true).joinTwoEnds : action;
  // The join instruction is also the control that starts one (design review 28A).
  return (
    <p className="verdict-action">
      {shown}
      {startJoin && isJoinAction(action) && (
        <button type="button" className="verdict-join" onClick={startJoin}>
          Join two ends
        </button>
      )}
    </p>
  );
}

/**
 * THE LIVE REGION (task W1, decision D3).
 *
 * Every branch below renders through this one wrapper, so a new verdict state
 * cannot ship unannounced: there is no second place to forget. The element is
 * the same `div.verdict` it always was, carrying the same classes, because at
 * 1000px and up `.verdict` is a grid child of `.shell` (see the
 * `@media (min-width: 1000px)` block in app.css) and an extra wrapper would
 * have taken its placement. Cited by selector, not by line: a line number in a
 * cross-file comment goes stale on every edit above it, and this one already
 * did.
 *
 * `role="status"` already implies polite, and both are written anyway: the
 * implication is exactly what a future edit drops without noticing.
 *
 * `aria-atomic` is TRUE on purpose. A verdict is only true whole. "Needs 12mm
 * absorbed across 8 joints, which give 16mm between them" read in fragments is
 * worse than silence, because every fragment is a number without its referent.
 * Polite plus atomic also means eight fast placements collapse into one
 * announcement of the final state rather than eight interruptions, which is the
 * behaviour D3 chose over announcing each graph mutation.
 *
 * AND BECAUSE IT IS ATOMIC, IT HOLDS THE SENTENCE AND NOTHING ELSE (task X2a,
 * Y1 decision 2). Task W1 put `aria-atomic="true"` here and left `<Trust>` and
 * `<Action>` rendering inside it, so atomic did exactly what it says: a user
 * placing a piece heard the verdict plus every trust line, every time. Task
 * T3b adds a fifth trust kind. Those two facts together land on precisely the
 * user this a11y work exists for.
 *
 * The notes are now a SIBLING element, pointed at by `aria-describedby`, so
 * they are reachable on demand and never re-read on an edit. The id is a
 * constant rather than generated: there is exactly one verdict line on the
 * page, and `useId` would make the rendered markup unstable for X2b's
 * assertions without buying anything.
 *
 * The shortcut recorded here as dec-cc66dbf5 ("the result is audible, the
 * editor is not operable") was retired by U7b on 2026-10-22: the graph
 * listing is operable from the keyboard, and every piece, end and joint
 * action is announced in its own region (`announce.ts`, the `sr-only` status
 * in App.tsx), separate from this one.
 */
const NOTES_ID = 'verdict-notes';

/**
 * The notes node, or `undefined` when there would be nothing in it.
 *
 * `Boolean(notes)` on a ReactNode is not the same question: a fragment whose
 * children all render null is still truthy, which would leave
 * `aria-describedby` pointing at an empty element. That is worse than omitting
 * it, because a screen reader announces a description that is not there.
 *
 * Deciding it from the DATA rather than the node keeps the invariant checkable:
 * every non-empty verdict currently has an action (`verdictAction.ts` has no
 * null outside `ACTION_WHEN_EMPTY`), but relying on that silently is how the
 * live region ended up holding the trust list in the first place.
 */
function notesFor(
  trust: readonly TrustIssue[],
  action: string | null,
  basis = false,
  adapters = 0,
  unmarked = 0,
  raised: { readonly bridges: number; readonly supports: SupportNote | null } | null = null,
  bend: BendWords | null = null,
  bridges: readonly BridgeNote[] = [],
) {
  if (trust.length === 0 && !action && adapters === 0 && !raised && !bend && bridges.length === 0) return undefined;
  return <Notes trust={trust} action={action} basis={basis} adapters={adapters} unmarked={unmarked} raised={raised} bend={bend} bridges={bridges} />;
}

/**
 * WHERE THERE IS LITTLE ROOM (plan 2026-11-14, design DD3; eng ED5). True in
 * the phone's editor, where the verdict has a few lines under the plan. The
 * sentence, the next step and every must-read statement still show whole;
 * what moves behind "N notes" there is the one kind of line that is neither:
 * a train fit that PASSES ("about 12mm to spare"). False everywhere today.
 */
export const VerdictCompact = createContext(false);

/** True when the measured train clears an opening this high (the sentence `TrainFit` would write is a pass). */
const fits = (openingMm: number) => trainMargin(openingMm, CLEARANCE) > 0;

/*
 * THE VERDICT'S NOTES, IN TWO SETS (design 4A, DD3; eng ED5).
 *
 *   MUST-READ, never folded            EXPLANATIONS, behind "N notes"
 *   ──────────────────────────         ──────────────────────────────
 *   adapters needed                    where each bend limit comes from
 *   raised track: supports, mid-air    "Exact to the catalogue."
 *   a train that may NOT fit           the other trust lines
 *   sizes nobody has measured          a train fit that passes   (compact only)
 *   systems that do not join
 *   the next step
 *
 * The left set is what the track physically needs, what was not checked, and
 * what to do now (DESIGN.md rule 3). It is decided here, in one place, from
 * the data: a caller cannot fold a must-read line by where it puts the block.
 * `mustReadSurvivesFold` in verdictLine.test.ts holds each one outside the
 * fold, compact or not.
 */
function Notes({
  trust,
  action,
  basis,
  adapters,
  unmarked,
  raised,
  bend,
  bridges,
}: {
  trust: readonly TrustIssue[];
  action: string | null;
  basis: boolean;
  adapters: number;
  unmarked: number;
  raised: { readonly bridges: number; readonly supports: SupportNote | null } | null;
  bend: BendWords | null;
  bridges: readonly BridgeNote[];
}) {
  const compact = useContext(VerdictCompact);
  const unmeasured = trust.find((t) => t.kind === 'unverified-size')?.pieces ?? 0;
  const folded = trust.filter((t) => !kept(t));
  const limits = bend ? bend.limits.length + (bend.overlapNote ? 1 : 0) : 0;
  // A passing train fit is an explanation where room is short; one that fails is never folded.
  const foldFit = (openingMm: number) => compact && fits(openingMm);
  const raisedFit = raised !== null && raised.bridges > 0;
  const raisedFitFolded = raisedFit && foldFit(CLEARANCE.riseMm);
  const fitsFolded = bridges.filter((b) => foldFit(b.clearanceMm));
  const foldCount = limits + (basis ? 1 : 0) + folded.length + fitsFolded.length + (raisedFitFolded ? 1 : 0);
  return (
    <>
      {adapters > 0 && <AdapterNote n={adapters} unmarked={unmarked} />}
      {raised && <RaisedNote supports={raised.supports} />}
      {raised && raisedFit && !raisedFitFolded && <RaisedFit bridges={raised.bridges} />}
      {bridges.map((b, i) => (foldFit(b.clearanceMm) ? null : <BridgeClearance key={i} note={b} />))}
      {unmeasured > 0 && <Unmeasured n={unmeasured} />}
      <Trust trust={trust.filter(kept)} />
      <Action action={action} />
      {foldCount > 0 && (
        <Fold count={foldCount}>
          {raised && raisedFitFolded && <RaisedFit bridges={raised.bridges} />}
          {fitsFolded.map((b, i) => <BridgeClearance key={i} note={b} />)}
          {bend && <BendNotes words={bend} />}
          {basis && <Basis />}
          <Trust trust={folded} />
        </Fold>
      )}
    </>
  );
}

/**
 * THE BEND HEADLINE, from the engine's parts (eng review D7). Joined, the
 * parts are exactly `BendWords.line`; numbers go in the number face (DESIGN.md
 * rule 4). The turned clause and the run count follow in the same live line
 * (design 2A, 9A, 3A).
 */
function BendLine({ words }: { words: BendWords | null }) {
  if (!words) return null;
  return (
    <>
      {words.segments.map((x, i) => (typeof x === 'string' ? x : <span key={i} className="num">{x.num}</span>))}
      {words.turned && <> {words.turned}</>}
      {words.runs && <> {words.runs}</>}
    </>
  );
}

/**
 * WHERE THE LIMITS COME FROM, first in the notes and outside the trust cap
 * (design 2A, 5A): Generic's limit with its provenance, then each other brand's
 * estimate by part id, then the overlap note for a run that needs bend
 * (11A), which says the drawing is unbent whether or not anything overlaps.
 */
function BendNotes({ words }: { words: BendWords }) {
  if (words.limits.length === 0 && !words.overlapNote) return null;
  return (
    <>
      {words.limits.map((l) => (
        <p key={l.who} className="verdict-limits">
          {l.text}
        </p>
      ))}
      {words.overlapNote && <p className="verdict-limits">{words.overlapNote}</p>}
    </>
  );
}

/**
 * THE ADAPTER NOTE (socket adapter plan, R3). Two sockets meeting is
 * buildable with a male-male adapter, so the verdict keeps whatever kind it
 * would have and this line says what to have ready. On every verdict with a
 * layout, failures included: an adapter joint is a fact about the track
 * whatever else is wrong with it.
 */
/**
 * The note as markup (design review DR9, DR11, DR1): the counts in the number
 * face, led by the ◇ that keys the canvas mark (aria-hidden: the words say it),
 * and, when a red mark holds some adapter spots, how many are not drawn.
 */
function AdapterNote({ n, unmarked }: { n: number; unmarked: number }) {
  return (
    <p className="verdict-adapters">
      <span className="adapter-glyph" aria-hidden="true">◇</span> Needs <span className="num">{n}</span> male-male{' '}
      {n === 1 ? 'adapter' : 'adapters'}: two sockets meet at <span className="num">{n}</span>{' '}
      {n === 1 ? 'joint' : 'joints'}.
      {unmarked > 0 && (
        <>
          {' '}
          <span className="num">{unmarked}</span> {unmarked === 1 ? 'is' : 'are'} not marked, because{' '}
          {unmarked === 1 ? 'a clash is' : 'clashes are'} drawn there.
        </>
      )}
    </p>
  );
}

/** A bridge that track passes under, for its clearance sentence (design DD5). */
export interface BridgeNote {
  /** The bridge's name, as the sentence says it: "stone arch bridge". */
  readonly name: string;
  /** Its piece number in the layout. */
  readonly piece: number;
  /** Floor to the underside of its arch at the crown (eng D7). */
  readonly clearanceMm: number;
  /** True when that opening is an estimate, not read off the piece. */
  readonly estimated?: boolean;
  /** True for a tunnel: the train goes through it, not under it. */
  readonly through?: boolean;
}

/**
 * WHETHER THE TRAIN PASSES UNDER (design DD5; app-focus review 2026-11-04,
 * CEO D2, eng D1 and D2): one sentence for every opening a train runs
 * under, a bridge's arch, a tunnel's vault or plain raised track. The margin
 * is the opening less the track under it and the tallest train, and it is
 * judged UNROUNDED: rounding first let -0.2mm read as "about 0mm to spare".
 * At 0mm or less the roof touches, so it is said in the fail register, in
 * words with the X (rule 2), as "may not pass": the wheels ride 3mm down in
 * the grooves, which calibration F2 will measure. The layout's verdict is
 * unchanged, since the layout can be built and only the train cannot pass.
 * Every number in the number face (rule 4).
 */
function TrainFit({ under, through, openingMm, estimate }: { under: ReactNode; through?: boolean; openingMm: number; estimate: string }) {
  const { plankMm, trainMm } = CLEARANCE;
  // The engine's subtraction (openings.ts), which the route reads too: not worked out again here.
  const margin = trainMargin(openingMm, CLEARANCE);
  const opening = Math.round(openingMm);
  // A tunnel is said as the train going through it (owner, 2026-11-10).
  if (through) {
    return margin <= 0 ? (
      <p className="verdict-raised verdict-fail">
        <span aria-hidden="true">X </span>Your <span className="num">{trainMm}</span>mm train may not fit through {under}:{' '}
        <span className="num">{opening}</span>mm opening.{estimate}
      </p>
    ) : (
      <p className="verdict-raised">
        Your <span className="num">{trainMm}</span>mm train fits through {under} with about{' '}
        <span className="num">{Math.round(margin)}</span>mm to spare over its roof (<span className="num">{opening}</span>mm
        opening, <span className="num">{plankMm}</span>mm track).{estimate}
      </p>
    );
  }
  if (margin <= 0) {
    return (
      <p className="verdict-raised verdict-fail">
        <span aria-hidden="true">X </span>Your <span className="num">{trainMm}</span>mm train may not pass under {under}:{' '}
        <span className="num">{opening}</span>mm opening.{estimate}
      </p>
    );
  }
  return (
    <p className="verdict-raised">
      Under {under}: about <span className="num">{Math.round(margin)}</span>mm to spare (
      <span className="num">{opening}</span>mm opening, <span className="num">{plankMm}</span>mm track, <span className="num">{trainMm}</span>mm train).{estimate}
    </p>
  );
}

const trainEstimate = () => (CLEARANCE.trainMeasured ? '' : " The train's height is an estimate.");

function BridgeClearance({ note }: { note: BridgeNote }) {
  return (
    <TrainFit
      under={<>the {note.name} (piece <span className="num">{note.piece}</span>)</>}
      through={note.through}
      openingMm={note.clearanceMm}
      estimate={(note.estimated ? ' The opening is an estimate.' : '') + trainEstimate()}
    />
  );
}

/** Whether raised track is held up, in piece numbers (`supportNoteOf`). */
export interface SupportNote {
  /** Calibration F4: the gap two joined straights held between two supports. */
  readonly spanMm: number;
  /** Raised track longer than that with no support, longest first. */
  readonly unheld: readonly { readonly piece: number; readonly lengthMm: number }[];
  /** Pieces whose raised track ends in mid-air: reported, never judged. */
  readonly openEnds: readonly number[];
}

const pieceList = (ns: readonly number[]) => (
  <>
    {ns.length === 1 ? 'piece' : 'pieces'}{' '}
    {ns.map((n, i) => (
      <span key={n}>
        {i > 0 && (i === ns.length - 1 ? ' and ' : ', ')}
        <span className="num">{n}</span>
      </span>
    ))}
  </>
);

/**
 * THE SUPPORTS LINES (owner decisions 2026-11-06). A stretch past F4 is a
 * warning with the X (rule 2) naming its piece, never a fault: the layout
 * builds and closes, the track may sag. Its length rounds UP and F4 shows as
 * read (rule 4). A dead end says it was not checked (rule 3), since F4 does
 * not measure track reaching past a support.
 */
function SupportLines({ note }: { note: SupportNote }) {
  const span = <span className="num">{Math.round(note.spanMm)}mm</span>;
  return (
    <>
      {note.unheld.map((u, i) => (
        <p key={i} className="verdict-raised verdict-fail">
          <span aria-hidden="true">X </span>Raised track may sag at piece <span className="num">{u.piece}</span>:{' '}
          <span className="num">{Math.ceil(u.lengthMm)}mm</span> with no support, past the {span} tested.
        </p>
      ))}
      {note.unheld.length === 0 && <p className="verdict-raised">Raised track: supports checked, every gap within the {span} tested.</p>}
      {note.openEnds.length > 0 && (
        <p className="verdict-raised">
          Raised track ends in mid-air at {pieceList(note.openEnds)}: how far it can reach past a support is not checked.
        </p>
      )}
    </>
  );
}

/**
 * THE RAISED-TRACK NOTE (two-layer plan, L3 and design decision 3A). Never
 * truncated, like the adapter note: it is a green verdict's only word on what
 * was NOT checked, and folding it into "and 1 more note" would claim more
 * than was checked (DESIGN.md rule 3). Supports whenever any track is
 * raised; where plain raised track crosses floor track, whether the train
 * passes under it, through the bridges' sentence: the opening is the rise,
 * floor to the raised plank's underside (rampSeeds.ts `CLEARANCE`).
 */
function RaisedNote({ supports }: { supports: SupportNote | null }) {
  return supports ? <SupportLines note={supports} /> : <p className="verdict-raised">Raised track: supports are not checked.</p>;
}

/** Whether the train passes under plain raised track, where it crosses floor track. Its own line, so it can be folded apart from the supports (eng ED5). */
function RaisedFit({ bridges }: { bridges: number }) {
  return (
    <TrainFit
      under={<>raised track (<span className="num">{bridges}</span> {bridges === 1 ? 'place' : 'places'})</>}
      openingMm={CLEARANCE.riseMm}
      estimate={trainEstimate()}
    />
  );
}

/**
 * IMPOSSIBLE's action, matched to the one cause the sentence names. The
 * sentence shows, in order, refused ends, then piled-up ends, then crossing
 * planks, then the two level faults; the action follows the same order.
 */
function impossibleAction(e: VerdictView, buildings: number): string {
  if (e.polarityCount > 0 || e.clashCount > 0) return ACTION_FOR_VERDICT.IMPOSSIBLE;
  if (e.overlapCount > 0) return buildings === e.overlapCount ? ACTION_WHEN_BUILDING : ACTION_WHEN_CROSSING;
  if (e.levelMismatchCount > 0) return ACTION_WHEN_LEVEL_MISMATCH;
  if (e.thirdLevelCount > 0) return thirdLevelAction(e.thirdLevelCount, e.thirdLevelStations ?? 0);
  return ACTION_FOR_VERDICT.IMPOSSIBLE;
}

/** "N is not marked, because a clash is drawn there", the adapter note's clause (DR1). */
function Unmarked({ n }: { n: number }) {
  if (n === 0) return null;
  return (
    <>
      {' '}
      <span className="num">{n}</span> {n === 1 ? 'is' : 'are'} not marked, because {n === 1 ? 'a clash is' : 'clashes are'}{' '}
      drawn there.
    </>
  );
}

/** The facts the raised-track note needs, or null when nothing is off the floor. */
const raisedOf = (e: VerdictView, supports: SupportNote | null) => (e.raised ? { bridges: e.bridgeCount, supports } : null);

/**
 * WHAT THE VERDICT RESTS ON, stated once (task T3b).
 *
 * Every disclosure below it lowers confidence. This clause says what the
 * answer IS grounded in: the closure arithmetic is exact against the
 * catalogue's figures. It used to add "joint give estimated/measured"; that
 * compared a give TOTAL that is gone, and on a verdict that needs bend the
 * limits note now says where each joint's figure comes from (design 5A, 8A).
 * So this stays on the exact verdict only, where no give is needed.
 */
function Basis() {
  return <p className="verdict-basis">Exact to the catalogue.</p>;
}

/**
 * WHAT THE VERDICT IS ABOUT, when that is not obvious (decision 3A of the
 * 2026-10-22 editing plan). While a piece is being placed the verdict still
 * judges only the track already placed, and a green line beside a red preview
 * would read as a contradiction; the prefix "Placed track:" says which is
 * which. Provided by App; empty means no prefix.
 */
export const VerdictScope = createContext<string | null>(null);

/**
 * Starts joining mode, when the layout has two or more free ends (design
 * review 28A); null otherwise, and the action line stays text only.
 */
export const JoinStart = createContext<(() => void) | null>(null);

function Verdict({
  tone,
  notes,
  children,
}: {
  tone: string;
  /** Trust and action. Rendered OUTSIDE the live region, by contract. */
  notes?: ReactNode;
  children: ReactNode;
}) {
  const hasNotes = Boolean(notes);
  const scope = useContext(VerdictScope);
  /*
   * The scope goes INSIDE the sentence's own span, at its start, so it flows
   * as part of the sentence: "O Placed track: This works." As a sibling it
   * became its own cell of the verdict's grid and sat under the glyph (seen
   * in a browser, 2026-10-22).
   */
  let inserted = false;
  const parts = Children.toArray(children).map((child) => {
    if (inserted || !scope || !isValidElement<{ className?: string; children?: ReactNode }>(child)) return child;
    if (child.props.className !== 'verdict-text') return child;
    inserted = true;
    return cloneElement(
      child,
      {},
      <span className="verdict-scope" key="scope">
        {scope}{' '}
      </span>,
      ...Children.toArray(child.props.children),
    );
  });
  return (
    <>
      <div
        className={`verdict verdict-${tone}`}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-describedby={hasNotes ? NOTES_ID : undefined}
      >
        {parts}
      </div>
      {hasNotes && (
        <div id={NOTES_ID} className="verdict-notes">
          {notes}
        </div>
      )}
    </>
  );
}

/*
 * The glyph is hidden from assistive tech. It exists so the four verdicts stay
 * distinguishable on paper, where they flatten into one greyscale band; read
 * aloud, "slash backslash" is noise in front of a sentence that already states
 * the verdict in words.
 */
function Mark({ glyph }: { glyph: string }) {
  return (
    <span className="verdict-mark" aria-hidden="true">
      {glyph}
    </span>
  );
}

/*
 * SEVERAL RUNS OF TRACK (TODO "Multiple independent components"). A layout can
 * hold runs that share no joint. Beside a loop's verdict, say how many other
 * runs are still open, so "This works" is never read as the whole layout, and
 * when several runs hold loops, name the one a figure is about by its lowest
 * piece number, as the layout list numbers them.
 */
function OpenRuns({ n }: { n: number }) {
  if (n === 0) return null;
  return (
    <>
      {' '}
      <span className="num">{n}</span> other {n === 1 ? 'run of track is' : 'runs of track are'} not a loop yet.
    </>
  );
}

function LoopAt({ at }: { at: number | null }) {
  if (at === null) return null;
  return (
    <>
      {' '}In the loop through piece <span className="num">{at}</span>.
    </>
  );
}

/** What reaches a third level: ramps, stations with raised roads of their own, or both. */
export function thirdLevelWord(count: number, stations: number): string {
  const word = stations === 0 ? 'ramp' : stations === count ? 'station' : 'piece';
  return count === 1 ? word : `${word}s`;
}

export function VerdictLine({
  view,
  trust = [],
  adaptersUnmarked = 0,
  levelUnmarked = 0,
  polarityUnmarked = 0,
  buildings = [],
  bridgeNotes = [],
  supportNote = null,
}: {
  view: VerdictView;
  /** Why this verdict is worth less than it looks. See engine/joints/trust.ts. */
  trust?: readonly TrustIssue[];
  /** Adapter joints the canvas does not mark because a red mark holds the spot (DR1). */
  adaptersUnmarked?: number;
  /** Level faults the canvas does not mark because a clash holds the spot (eng re-run D4). */
  levelUnmarked?: number;
  /** Refused joints the canvas does not mark because a clash holds every end of them (`badJointMarks`). */
  polarityUnmarked?: number;
  /** Track running into a building, one sentence each (design decision 5; `buildingClashSentence`). */
  buildings?: readonly string[];
  /** Bridges track passes under, one clearance sentence each (design DD5). */
  bridgeNotes?: readonly BridgeNote[];
  /** Whether raised track is held up; null while F4 is unmeasured (`supportNoteOf`). */
  supportNote?: SupportNote | null;
}) {
  const e = view;

  /*
   * EMPTY IS ITS OWN STATE (task X2a, Y1 decision 1, gate d5 = b).
   *
   * It used to render `verdict-unknown` with a `?` mark, identical to the
   * FailureKinds: "I have not started" and "the solver looked and this is
   * broken" were the same grey with the same glyph.
   *
   * NO MARK, because every glyph on this line means a verdict was reached.
   * NO ACTION LINE, and no instruction, because the gate kept design D10:
   * `verdictAction.ts` records that the empty state already carries the one
   * primary action on the CANVAS, and a second invitation here is exactly what
   * D10 removed. `ACTION_WHEN_EMPTY` stays null and is not rendered.
   *
   * What remains is a statement of fact, which is not an invitation.
   */
  if (e.kind === 'NOTHING') {
    return (
      <Verdict tone="empty">
        <span className="verdict-text">Nothing to check yet.</span>
      </Verdict>
    );
  }

  // Every failure is GREY. Never green, never styled as a near-pass.
  //
  // The part register rides here too (QA 2026-11-01, owner's answer A). It
  // was empty on every failure, so a small-peg piece on Generic track said nothing
  // until the loop closed, though the small-peg shelf promises the verdict says
  // what it means. What the parts are is true whether or not a loop exists.
  if (isFailure(e.kind)) {
    // The checker's own limit is said as one sentence that already ends with "build it and see" (R2).
    const unchecked = e.kind === 'BEND_UNCHECKED' ? uncheckedSentence(e.detail) : null;
    return (
      <Verdict
        tone="unknown"
        notes={notesFor(trust, unchecked ? null : (ACTION_FOR_FAILURE[e.kind] ?? null), false, e.adapterCount, adaptersUnmarked, raisedOf(e, supportNote), undefined, bridgeNotes)}
      >
        <Mark glyph="?" />
        <span className="verdict-text">
          {unchecked ?? (
            <>
              {FAILURE_COPY[e.kind]}{' '}
              <span className="verdict-detail">{e.detail}</span>
            </>
          )}
        </span>
      </Verdict>
    );
  }

  // The trust register rides with EVERY verdict, including EXACT. An exact
  // closure over unmeasured sizes is the case that most needs saying.
  switch (e.kind) {
    // Before EXACT, matching the engine. A double circle closes perfectly.
    // Two causes, and they need different sentences: an unjoinable END is about
    // the pieces themselves, a shared POSITION is about where they ended up.
    case 'IMPOSSIBLE':
      return (
        <Verdict
          tone="fail"
          notes={notesFor(
            trust,
            impossibleAction(e, buildings.length),
            false,
            e.adapterCount,
            adaptersUnmarked,
            raisedOf(e, supportNote),
            // A run that needs bend carries the overlap note (design 11A).
            e.bend && e.bend.tier !== 'exact' ? e.bend : null,
            bridgeNotes,
          )}
        >
          <Mark glyph="X" />
          {e.polarityCount > 0 ? (
            <span className="verdict-text">
              Can&rsquo;t be built. <span className="num">{e.polarityCount}</span>{' '}
              {e.polarityCount === 1 ? 'joint puts' : 'joints put'} two ends of
              the same kind together, and those do not fit.
              <Unmarked n={polarityUnmarked} />
              {/*
                * The clashes and crossings too, when there are both: the
                * canvas draws every kind of red mark, and the words used to
                * account for one (generic-TODOS.md P2, the polarity marker's
                * limit 2).
                */}
              {e.clashCount > 0 && (
                <>
                  {' '}And <span className="num">{e.clashCount}</span>{' '}
                  {e.clashCount === 1
                    ? 'spot has two or more track ends on top of each other.'
                    : 'spots have two or more track ends on top of each other.'}
                </>
              )}
              {e.overlapCount > 0 && (
                <>
                  {' '}And <span className="num">{e.overlapCount}</span>{' '}
                  {e.overlapCount === 1 ? 'place has track running over other track.' : 'places have track running over other track.'}
                </>
              )}
            </span>
          ) : e.clashCount === 0 && e.overlapCount > 0 ? (
            <span className="verdict-text">
              {/*
                * Planks crossing mid-span (overlap.ts). One record per PAIR
                * of pieces, which is also what the canvas marks. Flat track
                * only crosses on a crossing piece or a bridge.
                */}
              {/*
                * Design 11A: overlaps are found on the DRAWN shape, which is
                * unbent. When the run needs bend the built track sits up to a
                * few mm from the drawing, so the headline says where the
                * overlap was found instead of "can't be built"; the notes give
                * the distance. Exact runs keep the plain claim.
                */}
              {e.bend && e.bend.tier !== 'exact' ? 'Track overlaps in the catalogue shape.' : <>Can&rsquo;t be built.</>}
              {e.overlapCount > buildings.length && (
                <>
                  {' '}
                  <span className="num">{e.overlapCount - buildings.length}</span>{' '}
                  {e.overlapCount - buildings.length === 1
                    ? 'place has track running over other track. Track can only cross on a crossing piece, or raised on ramps over the other track.'
                    : 'places have track running over other track. Track can only cross on a crossing piece, or raised on ramps over the other track.'}
                </>
              )}
              {/* Track into a building names the building (design decision 5). */}
              {buildings.map((b, i) => (
                <Fragment key={i}>
                  {' '}
                  {/* Piece numbers in the number face (DESIGN.md rule 4). */}
                  {b.split(/(\d+)/).map((x, j) => (j % 2 === 1 ? <span key={j} className="num">{x}</span> : x))}
                </Fragment>
              ))}
            </span>
          ) : e.clashCount === 0 && e.levelMismatchCount > 0 ? (
            <span className="verdict-text">
              {/* Design decision 8A; the unmarked clause is eng re-run D4. */}
              Can&rsquo;t be built. <span className="num">{e.levelMismatchCount}</span>{' '}
              {e.levelMismatchCount === 1 ? 'joint joins' : 'joints join'} track at two different levels: the loop
              climbs and never comes back down.
              <Unmarked n={levelUnmarked} />
            </span>
          ) : e.clashCount === 0 && e.thirdLevelCount > 0 ? (
            <span className="verdict-text">
              Can&rsquo;t be built. <span className="num">{e.thirdLevelCount}</span>{' '}
              {thirdLevelWord(e.thirdLevelCount, e.thirdLevelStations ?? 0)} would lift track to a third level. Only two levels are
              supported.
              <Unmarked n={levelUnmarked} />
            </span>
          ) : (
            <span className="verdict-text">
              {/*
                * SPOTS, because that is what is counted. `findVertexClashes`
                * reports one record per PLACE where ends land together, which
                * is also what `clashMarkers` draws, so the number and the
                * picture agree. It used to count pairs of joined-up ends,
                * which matched the dots only when each spot held exactly two
                * of them; `graph/feasible.ts` records how the count got
                * from ports to pairs to places, with the fixtures and
                * the figures.
                */}
              Can&rsquo;t be built. <span className="num">{e.clashCount}</span>{' '}
              {e.clashCount === 1
                ? 'spot has two or more track ends on top of each other, so pieces would have to share it.'
                : 'spots have two or more track ends on top of each other, so pieces would have to share them.'}
              {/*
                * Only when there IS a loop. `viewOf` reports a gap of 0 on the
                * failure branch, so keying this on gapMm alone printed "the
                * loop does close" over a layout with no loop at all, which a
                * user read in a bug report.
                */}
              {/*
                * `gapKnown` as well as rank, because `gapMm` is a FILLER zero
                * on every refusal. Keyed on rank and gap alone, this printed
                * "the loop does close" over a TOO_MANY_LOOPS, a
                * TOO_BIG_TO_CHECK, a NUMERIC and even a HEADING_MISMATCH --
                * where the engine had just determined the track does NOT come
                * back aligned. Measured through `viewOf` at rank 7 with one
                * clash: every one of them rendered the sentence.
                */}
              {e.rank > 0 &&
                e.gapKnown &&
                e.gapMm === 0 &&
                (e.rank === 1
                  ? ' The loop does close; that does not help.'
                  : ' The loops do close; that does not help.')}
              <span className="verdict-detail">
                {' '}Only exact overlaps like this are checked. Pieces crossing mid-span are not.
              </span>
            </span>
          )}
        </Verdict>
      );

    case 'EXACT':
      return (
        <Verdict
          tone="pass"
          notes={notesFor(
            trust,
            e.openRuns > 0 ? actionWhenOpenRuns(e.openRuns) : e.raised ? ACTION_WHEN_RAISED : ACTION_FOR_VERDICT.EXACT,
            true,
            e.adapterCount,
            adaptersUnmarked,
            raisedOf(e, supportNote),
            undefined,
            bridgeNotes,
          )}
        >
          <Mark glyph="O" />
          <span className="verdict-text">
            This works.{' '}
            {e.loopRuns > 2 ? (
              <>
                All <span className="num">{e.loopRuns}</span> loops close
              </>
            ) : e.loopRuns === 2 ? (
              'Both loops close'
            ) : (
              'Closes'
            )}{' '}
            exactly, no give needed at any joint.
            <OpenRuns n={e.openRuns} />
          </span>
        </Verdict>
      );

    case 'NEEDS_GIVE':
      return (
        <Verdict
          tone="tight"
          notes={notesFor(trust, ACTION_FOR_VERDICT[e.kind], false, e.adapterCount, adaptersUnmarked, raisedOf(e, supportNote), e.bend, bridgeNotes)}
        >
          <Mark glyph={'/\\'} />
          <span className="verdict-text">
            {/*
              * "Tight." leads, so severity survives the loss of colour.
              *
              * The mark is aria-hidden and `verdict-tight` against
              * `verdict-fail` may be a hue-only distinction for low colour
              * discrimination, which is WCAG 1.4.1. Every other kind already
              * states its severity in words ("This works", "Exceeds the
              * modelled give", "Can't be built", "Could not check"); this one
              * opened with a measurement and left the reader to infer it.
              */}
            <BendLine words={e.bend} />
            <LoopAt at={e.loopAt} />
            <OpenRuns n={e.openRuns} />
          </span>
        </Verdict>
      );

    case 'EXCEEDS':
      return (
        /*
         * THE GLYPH AND TONE STAY `X` AND `fail`, and that was reviewed rather
         * than left alone. Recorded so it is not reopened every time the
         * sentence below changes.
         *
         * The worry: `X` shares both glyph and tone with IMPOSSIBLE, which IS
         * a definite refusal, while this verdict no longer claims to be one.
         * Does the glyph then overclaim for a reader who cannot use colour?
         *
         * No, because DESIGN.md rule 2's channels are CUMULATIVE, not
         * fallbacks: "The glyph shapes `O`, `/\`, `X` and `?` carry the entire
         * signal, and the sentence beside them says it in words." The glyph
         * exists because the four verdict colours flatten into one greyscale
         * band, so a printed plan or a colour-blind reader loses the COLOUR,
         * never the text. They read "Exceeds the modelled give" too. The glyph
         * separates refusals from passes in greyscale; the words carry which
         * kind of refusal and how certain it is. Encoding certainty in the
         * glyph would need a fifth shape, and rule 2 enumerates four.
         *
         * And rule 3 points the other way from the worry: it forbids
         * UNDERSTATING ("it never renders as a pass, and it never renders as a
         * near-pass"). `tight` is NEEDS_GIVE's near-pass tone, so moving this
         * verdict to it would break rule 3. `fail` is what rule 3 requires;
         * what rule 3 forbade was the CLAIM, which the sentence below fixes.
         */
        <Verdict
          tone="fail"
          notes={notesFor(trust, ACTION_FOR_VERDICT[e.kind], false, e.adapterCount, adaptersUnmarked, raisedOf(e, supportNote), e.bend, bridgeNotes)}
        >
          <Mark glyph="X" />
          <span className="verdict-text">
            {/*
              * "BEYOND THE TESTED BEND", NOT "WON'T FIT" (design 1A). The
              * limit is a LOWER bound on what joints do: the Q1 loop showed
              * real joints bending at least that far and carrying a train
              * (`engine/data/bendLimit.ts`). Past it the model has stopped
              * vouching, which is all this says; the hedge in the same line
              * says building it is the test. DESIGN.md rule 3.
              */}
            <BendLine words={e.bend} />
            <LoopAt at={e.loopAt} />
            {/*
              * THE GAP IN PIECES (task X6), only when `repair.ts` proved it
              * exactly. It sits AFTER the measurement rather than replacing
              * it: the plan's frozen copy opened "Won't fit.", which is the
              * overclaim the headline above was rewritten to remove, so the
              * pieces sentence joins the scoped claim instead of displacing
              * it. What it says is geometry, not give: adding or removing
              * that straight closes the loop exactly.
              */}
            {e.pieces && (
              <>
                {' '}This loop is one {e.pieces.name} (
                <span className="num">{e.pieces.lengthMm}mm</span>
                {e.pieces.partNumber && (
                  <>
                    , part <span className="num">{e.pieces.partNumber}</span>
                  </>
                )}
                ) {e.pieces.direction === 'short' ? 'short: add it and the loop closes exactly.' : 'too long: take it out and the loop closes exactly.'}
              </>
            )}
            <OpenRuns n={e.openRuns} />
          </span>
        </Verdict>
      );

  }
}
