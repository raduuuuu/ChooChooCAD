# Design system

`app/src/tokens.css` **is** the design system. Every colour, type role, spacing
step and motion value lives there and nowhere else, and nothing outside that
file hardcodes a colour.

This document holds no values. It exists for the rules a token cannot express:
the ones a contributor breaks by writing perfectly reasonable CSS that happens
to violate a decision nobody wrote down. If you want to know what a colour *is*,
read `tokens.css`. If you want to know what you are allowed to do with it, read
this.

Changing a value is a change to `tokens.css`. Changing a rule below is a change
to this file, and both deserve the same scrutiny, because the rules are the part
that keeps the values meaning anything.

## 1. Colour is spent only on verdicts

Colour carries meaning in exactly one place: whether a layout can be built.
Thumbnails, chrome, labels, buttons and the palette get none. The track's warmth
is data, not decoration: it is the only non-verdict colour on screen and it
exists because the thing being designed is made of beech.

Adding an accent colour to a control is the most likely way to break this
product's one piece of visual grammar. If something needs emphasis, it gets
weight, size or space.

In the 3D view only, a piece measured from a real one may wear that piece's
paint, each paint at least ΔE2000 20 from `--fail` and each with a line colour
that reads at 3:1 on it; the 2D plan, part cards and chrome stay as above
(paint plan 2026-11-07). The paints live in `tokens.css` as `--paint-*`.

## 2. No verdict may be colour-only

All four verdict colours flatten into one narrow greyscale band, which is
measured and recorded in `tokens.css` next to the values. A printed plan and a
colour-blind reader therefore get nothing from the hue. The glyph shapes
`O`, `/\`, `X` and `?` carry the entire signal, and the sentence beside them
says it in words.

The glyph is `aria-hidden`, because read aloud "slash backslash" is noise in
front of a sentence that already names the verdict. Print and screen readers
need opposite things here; that is why there are three channels and not one.

## 3. Grey is not green

A check that could not run renders grey and says it could not run. It never
renders as a pass, and it never renders as a near-pass. A threshold comparison
against a missing number quietly yields "fine", which is the single most
dangerous output this product could produce.

Related: never claim more than was checked. The middle verdict is deliberately
hedged, because the engine knows a gap fits inside the joints' total give and
does not know that the give can be distributed to absorb it.

A folded note never hides a not-checked or adapter note (share plan, design
4A, eng D69). The verdict strip always shows its glyph, its sentence, the next
step, and anything the track physically needs or was not checked for:
adapters, raised track's unchecked supports, brands that do not join, and
how many pieces have sizes nobody has measured. Only the explanations (which
parts, where a limit comes from, what the answer rests on) fold behind
"N notes".

## 4. Every number is a measurement

Numbers get `.num`: the mono face with tabular figures. Not for looks. A
measurement column that reflows while you read it is a column you cannot
compare down.

Four units, and only four (amended 2026-10-30, design review 7A, when joint
bend reached the verdict):

- millimetres, for lengths, gaps, stretch and clearance;
- part counts;
- degrees, to one decimal, for bend and turn;
- percent, as a whole number, for a joint's bend against its own limit.

A piece's own angle is not a reading: it is an exact count of 22.5-degree
steps, and it is written as the piece's name writes it, `45°` and `22.5°`,
never `45.0°` (design review 2026-11-24, D13). One decimal is for bend and
turn, which are worked out.

The unit sits inside `.num` with its figure, as `mm` always has. A figure is
rounded the way that never understates it: a leftover of 0.51mm reads 0.6,
not 0.5. Verdicts come from the unrounded value, never from what is shown.

This is also why `font-display` is `optional` and never `swap`. Swap repaints
those columns in a different face mid-load, which is the exact jitter tabular
figures exist to prevent. `optional` either has the face by first paint or skips
it for that load, so the columns never move.

## 5. Contrast is measured against the surface the thing actually sits on

Every colour in `tokens.css` carries its measured ratio in a comment, against
the specific ground it appears on, not against the page background by default.
A verdict colour is measured against the band it sits in. The plank edge is
measured against the floor, and the floor is a different colour from the paper
for exactly this reason.

Floors: 4.5:1 for text, 3:1 for a graphical object you must see to understand
the content (WCAG 1.4.11). A new colour arrives with its ratio or it does not
arrive. Three colours in this file have already been corrected once for failing
a floor nobody had checked.

A colour may sit below those floors only when it is decorative, and then its
comment says so and names what carries the meaning instead. The floor grid is
the one such colour: 1.24:1, faint on purpose, with the scale stated in words
by the caption under the canvas. "Decorative" is a claim to defend in the
comment, not an escape from measuring.

## 6. The product is light, and says so

`color-scheme: light` is declared. There is no dark theme, and that is a
decision with a recorded ceiling, not an omission: see `dec-2508388b`. Every
ratio in rule 5 is measured against a light ground, so a dark mode means
re-deriving all of them. An unmeasured dark palette is worse than none, because
it drops verdict text below the readable floor silently.

## 7. Copy names no direction

No sentence in the UI says "below", "on the right", or "above". Copy that names
a position has a dependency on a breakpoint, and nothing asserts that
dependency, so it goes silently wrong the next time the layout moves. It already
did once: the empty state pointed at a palette that had become a right-hand
rail.

Words for track HEIGHT are allowed: floor, raised, climbs, comes down. They
are physical facts about the track, not screen positions, and no layout can
make them wrong. "Above" and "below" stay banned even for height, because
they read as screen positions (design review of the two-layer plan, 7A,
2026-10-23).

`app/src/copyPosition.test.ts` holds the rule: it reads every text node and
string literal with the TypeScript parser and fails on a position word.
Comments and movement ("turning left", "arrows turn") are not copy.

## 8. Two authored motions

Two things move, both on purpose, and `prefers-reduced-motion` turns both off.
Nothing else animates. A drafting tool that moves while you are reading a
measurement is working against its own purpose.

The first is the settle (design 15A): a piece placed on its own drops its
last 2mm into place over `--motion-settle-ms` (160ms), ease-out, from 0.85 to
full strength. A preset, a load or a whole run arriving does not move, and
build mode stays cut (rule 12).

The second is a train run (owner, 2026-11-14; plan
docs/plan/2026-11-14-additions-eng.md, choice C3). It is the one motion that
lasts, so it is held to four conditions, and a motion that does not meet all
four is still forbidden:

- **The user starts it.** "Run a train" is pressed; nothing ever starts a run
  for them, and no run plays on load.
- **Any edit ends it**, and so does hiding the tab or pressing Stop. Nothing
  moves while a layout is being changed or a number is being read off it.
- **One mark moves**: the train. The track, the marks and the verdict stay
  still, and the page is not redrawn per frame. In the 3D view the picture
  is drawn again each frame while a run lasts, because that is the only way
  one thing in it can move; the camera does not move, and when the run is
  over the view draws only on change again.
- **Under reduced motion nothing moves**: the run's sentences are shown and
  the train is not drawn.

## 9. Browser surfaces carry the design too

Selection, caret, focus ring and scrollbars ship with defaults that belong to no
design system. They are themed in `tokens.css`. Leaving them at their defaults
is the cheapest tell that a page was assembled rather than designed, and it is
the thing a reviewer notices without being able to say why.

The identity line is one of these surfaces (design 2A): the mark,
ChooChooCAD and "wooden railway layouts", start-aligned at the top of every
screen (editor, a friend's screen, a first visit), so a screenshot always
says which tool it is.

## 10. Touch targets have a floor, unconditionally on data entry

Coarse pointers raise every target to the 44px floor. The data-entry form holds
that floor at every pointer type, because a mis-tapped number in an inventory is
a wrong answer the user will not know is wrong.

## 11. Every mark on the canvas means one thing

Each state on the canvas owns one channel, and a new mark takes a channel
nothing else uses:

- **Dashed means the cursor**, where the next piece attaches. Nothing else on
  the canvas is dashed.
- **Weight means importance.** The armed end's 3px ring is the heaviest port
  mark; a selection is drawn by line weight, not by a new colour. The
  selected piece is 3px `--ink` along both plank edges over a wider `--paper`
  halo, drawn above both levels so it shows through a bridge; the rest of its
  run is 1px `--ink-soft` (plan 2026-11-01, design DR1, DR6). Never a tint:
  wood that changes colour reads as a preview.
- **A preview is translucent wood with a SOLID edge** (`--ghost-opacity`).
  Only its wood is translucent; its edge, glyph and words stay opaque, so no
  contrast depends on the opacity.
  A piece preview (a sent piece opened from its `#p1.` link) draws solid
  wood, as placed track; the ghost stays the placement cursor's
  (contributor-brief plan, D11).
- **An offset shadow means raised.** Track on the raised level casts a
  shadow onto the floor (`--track-shadow`, 3.03:1 on `--floor`), a ramp's
  tapering from its low end to its high end; floor track casts none. Depth,
  not hue, because colour is spent on verdicts. Where raised track crosses
  floor track, a gap in the floor plank (the bridge casing) says it too.
  A raised free end's dot casts the same shadow, thrown the same way and
  shorter so it stays joined to its dot (design review 2026-12-01, D3): on
  a station with ends on two levels a floor end and a raised end sit 10mm
  apart, and without it the two dots read as one. Such a station's ends
  also say "on the floor" or "raised" in their names (D1); a ramp's two
  ends do not.
  Every end's shadow lies under every end's dot, so no dot is ever covered;
  the dot of an end beside it can hide the shadow, at about a third of the
  ways such a station can be turned, and then the raised end is told by
  lying on top and by its name (second design review 2026-12-01, D6). A
  shadow dims with its end when that end can't be joined (D5).
- **Solid ink cars lying ALONG the track, each with a paper edge, are the
  train** of a run (rule 8): an engine, told by its chimney (the one paper
  disc), and two wagons behind it (owner, 2026-11-15). They are the only
  marks that lie along the plank and the only ones that move; each is placed
  by its own middle, so the train bends where the road does. It is there
  only while a run is, and it is no part of the layout. The buffer's beam,
  the other solid ink block, lies across the plank at an end and never moves.
  In the 3D view the same train is ink shapes with paper edges: the engine
  has a cab, a boiler and a chimney whose top is as high as the train the
  verdict measures with, and the wagons are lower. Ink and paper only, like
  the plan's.
- **At a switch a run takes any road, each with the same chance** (owner,
  2026-11-15), and each press of Run a train rolls its own dice. So the
  sentences beside a run say what CAN happen, worked out before any dice
  (rule 3): that it keeps running whichever road it takes, or where the
  roads that end stop it. They never report one journey's luck.
- **A solid ink block across the plank means a buffer stop**: the beam at
  its far end, 6mm deep, in the wood's millimetres. Ends are circles and
  seams hairlines, so nothing else on the canvas is a filled bar; round
  buffers were tried and read as port dots.
- **A part card's drawing is the canvas in miniature, in ink** (part
  previews, 2026-10-30): one schematic track width, a peg a filled disc and a
  socket a ring as on the canvas's free ends, a buffer's beam, a ramp's
  chevron. No beech and no grooves: the palette gets no colour (rule 1). The
  drawing follows the card's text colour, so a greyed card has a greyed
  drawing.
- **A flat slab with a 1px `--ink-soft` edge is wood that is not track**
  (structures, plan 2026-11-02, design 1A): a station's footprint, a pier, a
  tunnel's walls, in `--slab-side`, drawn under its level's track. Never
  wood, filled ink, dashed or shadowed: only track casts a shadow. The fill
  is decorative (1.70:1 on `--floor`); the edge carries it, 4.64:1 on
  `--floor` (WCAG relative luminance, measured 2026-11-03).
- **A diagonal ink hatch with no fill is a roof** (design 1A): drawn over the
  floor track and under the raised track, so the road it covers and the deck
  it shelters both still read. `--ink-soft` lines, 4.64:1 on `--floor` and
  3.22:1 on `--track-fill` (measured 2026-11-03).
- **A library card's marks each mean one thing** (verified-mark plan,
  2026-11-03, 12A), and a new card mark takes a sign none of these use:
  a **drawn tick after the code** means measured, a check on a real piece
  backs every figure the piece is using; a **`*` after the code with a
  dotted border** means unverified size; a **dashed border with grey text**
  means more than you own. The tick is drawn, never typed (the code's font
  has no U+2713), in the card's text colour: 13.43:1 `--ink` on `--paper`,
  5.21:1 `--ink-soft` on `--paper` on a greyed card (measured 2026-11-03).
  A **drawn print nozzle on a small button joined to the card's right
  edge** means a printable model of this part exists, and the button opens
  its page in a new tab (printable-mark plan, 2026-11-03); it is never a mark
  inside the card, and follows the card's colour like the tick. One line
  under the track list keys all three: the tick, the `*` and the nozzle.
- **A seam is a 2.5px `--seam` line that runs past both plank edges** (seams
  and join review, 26A, 2026-10-31), so pieces in a straight run can be
  counted; inside the plank it vanished into the grooves.
- **A thin ink ring inside an end means "a join can go here"**, shown only
  while joining (27A): 2px against the armed end's 3px, so the armed end stays
  the heaviest port mark.
- **A small paper button with an ink edge between two ends is a join on
  offer** (28B): the only button drawn on the track.
- **In the 3D view, a mark is the canvas's own glyph on a paper disc, facing
  the camera, a fixed size on screen and drawn over the wood** (3D plan,
  design 14A, 15A), and **a thin red upright line between two heights is a
  level mismatch** (16A): the one 3D-only mark, so it takes a shape nothing
  else on screen has.
- **Strokes keep their device size** (`vector-effect: non-scaling-stroke`),
  because the canvas fits the whole layout into a fixed box and a stroke in
  millimetres thins to nothing on a big board.
- **Marks keep a floor size.** The fault marks and the adapter diamond stop
  shrinking below 0.75px per millimetre (`MARK_MIN_PX_PER_MM`), all by one
  factor, so on a big board they stay findable and keep their sizes relative
  to each other. Above that zoom they keep their size on the wood.

Controls for a mode the canvas is in (placing a piece, a selected piece) live
in a strip on the canvas edge, not in the parts rail, so they sit next to the
thing they act on. The strip speaks in one order: placing, joining, the
selected piece, a refused move, what the last removal did (with Undo), and
last, until a piece has been selected once in this browser, the one-line
hint that pieces can be selected and removed (design DR2, DR3, DR4).

## 12. Build mode is read from the floor

Build mode (docs/plan/2026-10-31-build-mode.md) is used kneeling, with a tablet
about 60cm away and often a child tapping. Its rules follow from that:

- **Weight, not hue, marks the next piece.** What is down is muted to
  `--slab-side`. The next piece is full wood with a 3px `--ink` edge. Where
  track in front hides it, its top shows through in the preview's look
  (translucent wood, solid edge), and only there. Rule 1 holds: no accent.
- **The ring on the end it clips onto is the armed end's ring** (3px), so a
  ring keeps one meaning (rule 11).
- **Text never shrinks for the picture.** `--build-name`, `--build-code` and
  `--build-meta` are sized for 60cm. The picture takes the space that is left.
- **Notes that are verdicts look like verdicts:** glyph, colour and sentence
  (rule 2). A run that closes by bending is plain ink.
- **A painted piece greys like any placed wood**; the next piece to place keeps
  its paint (paint plan 2026-11-07).
- **Nothing animates** (rule 8). Steps cut.

## 13. A shared railway is an invitation

A friend opening a link is someone's guest, usually on a phone, often unsure
what they were sent (share plan, design 1A, 8A, 10A). So the screen says what
arrived before anything else:

- **One order:** the title ("A wooden railway · 14 pieces"), the plan as the
  anchor, the verdict, Build it as the one solid button, the parts folded,
  then the quiet ways out.
- **Exits say where they go:** "Back to my layout" when the friend has one,
  "Start your own" when they do not.
- **It says what the check rests on:** "Checked with catalogue sizes." is
  always shown under the verdict, never folded. When pieces nobody has
  measured are in the layout it says so: "and estimates for the pieces nobody
  has measured", or "estimated sizes" when that is every piece.
- **Read-only on every screen, with the same way out on every screen:** a
  phone is offered Open in editor, and its ask-before-replacing step, as a
  wide screen is (plan 2026-11-14, design DD12).

## 14. A phone edits on one screen that never scrolls

A phone, and any touch screen under 500px tall, gets the editor in a layout
of its own (plan 2026-11-14, E4; `docs/plan/2026-11-14-additions-eng.md`,
design DD1 to DD14). It is the same editor, from the same state; only where
things sit differs.

- **Seen first: the plan. Second: the verdict. Third: Pieces.** Pieces is the
  heaviest button in its row by weight, never by colour (rule 1).
- **The plan never moves while you aim.** The row for the placing, joining
  and selection strips is always reserved, so a strip appearing does not
  resize the plan. The notes open over the plan and close again.
- **The verdict sentence and the next step are never cut, unless the person
  folds them.** Anything a person must act on is in one of those two, never
  only in a note. "Show less" folds the verdict to its mark and the start of
  its sentence, so the plan gets the height; "Show all" brings it back
  (owner, 2026-11-15). It starts whole, the choice lasts the session, and
  folded it is cut by the stylesheet only, so a screen reader hears it whole.
- **Pieces and More are sheets:** the browser's own dialog over the controls,
  with the plan still in view, a name and Close in a first row that does not
  scroll, and no motion (rule 8). In the Pieces sheet a card is picked by a
  tap and nothing else, so scrolling never grabs a piece.
- **The same piece stays ready after Place**, while the piece just placed has
  a free end. Where free ends crowd under one fingertip, Next end steps the
  choice round them.
- **A warning takes one line** under the identity line, the most serious
  first, with its own buttons; "and 1 more" opens the rest. A failed save is
  never hidden.
- **Panels are full screen** with their name and Done in a row that does not
  scroll. My layouts is one of them (plan 2026-11-16): a saved layout is a
  copy that changes only by "Update"; opening one puts the layout on screen
  aside first and asks before replacing a put-aside layout that is kept
  nowhere else; a refusal is a sentence, never a colour.
- **On a touch screen no sentence names a key or a click** (design DD8):
  "Tap another free end", "Place", "Cancel".

## 15. A static page answers first, and wears the planner's rules

The pages a search engine reads (`app/src/pages/`) are built without the
app, so none of the rules here reach them unless the shared page style says
so (design review 2026-11-24, of the page of sizes). What that review
settled, for every such page:

- **The answer comes before the explanation.** A reader arrives with one
  question. On a reference page the first screen of a phone holds a figure:
  one sentence, the list of sections, then the tables. What the marks mean
  and how the figures were arrived at come after (D3). On a phone the list
  of sections is one line that slides, a name cut at the edge showing there
  is more, so it never pushes the first figure off the first screen. Anything true of a
  whole section is said once in that section's note, never in every row (D11).
- **A line leads with its figure,** set as rule 4 sets it, unit inside (D12).
- **A table never shrinks its type to fit a phone.** Under 30rem a row
  stacks: its name, code and mark on one line, its sizes across the full
  width on the next, at the page's own size. The table's roles are written
  into the markup so a screen reader still hears rows and columns (D15).
- **How far a figure can be trusted is a word, always** (D18): Measured with
  the planner's tick and a heavier weight, Published plain, Unverified in
  `--ink-soft`. Never a hue (rule 1), never the tick or the shade alone.
- **What is only reported is called Reported** (design review 2026-11-26, of
  the page on which makes fit). Where a line rests on a published guide and
  owners' word and not on a figure a reference states, its word is Reported,
  in the full ink and defined beside the table. Published keeps its strict
  meaning. A table whose first column is a short label gives the room to
  the answer.
- **A visited link takes `--ink-soft`** (D6). It is ink receding, not a
  colour. The identity line and the one solid button keep the full ink.
- **Every link meets rule 10's floor on a coarse pointer** (D17). A link in
  a sentence grows its tap area with padding, which moves no line; a link
  that is a line of its own grows the line to 44px.
- **The identity line carries the mark** (rule 9; D14), drawn exactly as the
  planner draws it; a test holds the two together.
- **On paper a page is its content** (D7): no jump list, no buttons, and a
  row is never split across two sheets.
- **A credit is not a source** (D16). A piece taken from a printable design
  is credited once, in a section of its own that says the link is where to
  print one. The row carries a marker to that section and nothing else.

## What is NOT settled

Nothing in the editor's operability. The canvas, its ends and joints are
operable from the keyboard through the layout list, and every action is
announced in its own polite region (tasks U7a and U7b, `dec-cc66dbf5`). What
remains open is recorded with its decision in `docs/plan/`, not here.
