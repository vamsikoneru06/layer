# Collage set: style guide and build notes

Five portrait posts (1080 × 1350) in a scrapbook and editorial collage style, plus the editor features they needed.
Source: `apps/web/templates/seed-templates.ts` (section "Collage set"); pieces: `apps/web/src/lib/collage-catalog.ts`.

## 1. Style DNA

- **Composition:** one dominant photo or type mass, a secondary cluster that pulls against it, and a margin that
  carries small notes. Pieces overlap on purpose; nothing floats alone in the middle.
- **Layering order (back to front):** ground colour, flat colour block, photo frame, tape and paper, display type,
  pen marks and stamps, small type, texture. The texture is always the top layer.
- **Colour:** a paper ground, one ink, two accents, one wash. Accents appear as flat blocks offset behind photos, never
  as soft gradients. Multiply is used where two inks overlap, as on a press.
- **Type hierarchy:** one loud display face (condensed or serif), a mono for every label and note, a hand face for one
  aside only.
- **Texture:** one generated layer per design (grain, halftone, paper fibre or scan lines) at 8 to 18% opacity.
- **Photo treatment:** film (warmth, grain, lifted shadows) or print (duotone, high contrast).
- **Register:** handmade but edited; warm, specific, a little dry.
- **Recognisable by:** tilted tape over a photo corner; a colour block offset behind the photo; mono margin notes.
- **Avoid:** soft drop shadows; everything centred; rounded "app card" corners on photos.

## 2. Trend upgrades used

Type collage (Anton, Instrument Serif, JetBrains Mono, Caveat); type cropped by a frame (Night Market); flat colour
blocking behind photos (all five); halftone, grain and scan lines; risograph misregistration with Multiply (Riso Supper
Club); a chrome accent (Chrome Note); torn paper and tape (Field Notes, Summer Edit); one grid violation per design;
hand annotation; extreme scale contrast (380 px display against 16 px notes).

## 3. Palettes (ground / ink / accent 1 / accent 2 / photo wash)

| Design | Ground | Ink | Accent 1 | Accent 2 | Wash | Contrast strategy |
|---|---|---|---|---|---|---|
| Field Notes (clay and sage) | `#E9DCCB` | `#2E2A24` | `#B8644A` | `#8FA58A` | `#D9C3A5` | Dark ink on warm paper; light type only on the photo |
| Night Market (deep navy and citrus) | `#10223B` | `#F3EEE3` | `#F7B32B` | `#E9572B` | `#10223B` | Light on dark; the texture is screened, not multiplied |
| Riso Supper Club (riso overprint) | `#F5F1E8` | `#1F3A93` | `#FF48B0` | `#FFE800` | `#FF48B0` | Two inks multiply to a third where they overlap |
| Chrome Note (chrome and oxblood) | `#E4E1DC` | `#1B1B1B` | `#6B1E23` | chrome bands | `#6B1E23` | Near-black on silver paper; oxblood for small type |
| Summer Edit (acid on bone) | `#EFE9DD` | `#141414` | `#C8F03C` | `#FF4F1F` | `#EFE9DD` | Black on bone; acid only behind black type |

VASH has no brand kit in this build, so swatches are applied as colours, not by reference. Every colour of a design
appears in the colour picker's "Design colours" row, which serves the same purpose while editing.

## 4. Type

The brief's paid faces are replaced by free, self-hosted Google Fonts (VASH must stay free):

| Role | Brief | VASH |
|---|---|---|
| High-contrast serif | Instrument Serif, PP Editorial New | **Instrument Serif** (added) |
| Condensed display | Druk, PP Formula Condensed | **Anton** (added), Bebas Neue |
| Mono | Berkeley Mono, JetBrains Mono | **JetBrains Mono** (added) |
| Hand | hand and stamp | **Caveat** |

Sizes: display 168 to 380 px with line height 0.88 to 0.95 and 0 tracking; subheads 44 to 92 px; mono labels 16 to
22 px with 1 to 3 px tracking; hand notes 44 to 48 px. Only display type may break the grid.

## 5. Imagery

Bundled Pexels sample photos sit in every photo frame and are meant to be replaced. Tape, torn paper, tickets, pen marks
and textures are vector shapes or generated patterns, so there are no AI images and nothing to source. The texture is
always one full-page layer on top.

## 6. Layouts

| Design | Layout | Focal point | Second read | Dead space | Off on purpose |
|---|---|---|---|---|---|
| Field Notes | Margin-annotation poster | Photo | Torn-strip headline | Right column below the notes | Ticket tips past the right margin |
| Night Market | Broken 12-column grid | NIGHT, cropped by the photo | MARKET and the time | Top right, beside the ring | Second photo hangs off the grid |
| Riso Supper Club | Diagonal type run with a clustered counterweight | SUPPER CLUB | Photo cluster | Top right corner | Yellow disc off the photo's centre |
| Chrome Note | Off-axis centre stack (axis at x 600) | Quote | Arch photo | Both side margins | Small sparkle sits on the first word |
| Summer Edit | Editorial three bands, full-bleed photo band | LINEN SEASON | Photo band | Right of "is open." | Sticker cuts across two bands |

Grid: 72 px margins, 12 columns of 56 px with 24 px gutters (`col(i) = 72 + 80i`, `span(n) = 80n - 24`).

## The collage library (128 more)

`apps/web/templates/collage-library.ts` generates 128 further templates in the same style, ids starting `c-`. Shared
template helpers live in `apps/web/templates/builders.ts`.

- **Copy:** 32 sets written for real uses, four per gallery category except video thumbnails (four sets) and
  invitations (three). Each has an eyebrow, a short headline, a subhead, details, three notes, a handwritten aside, a
  sticker word, a handle and three fitting sample photos.
- **Layouts:** eight for posts, stories, posters and invitations, built on the same 12-column grid scaled to the page
  width (`u = width / 1080`), each with its one piece off on purpose:

  | Layout | Idea | Off on purpose |
  |---|---|---|
  | Notes | Photo with numbered margin notes, headline on a torn strip | A ticket stub runs off the right edge |
  | Cutout | The photo covers the lower part of the headline | A second photo card hangs off the grid |
  | Overprint | Headline in two offset ink plates (Multiply, or Screen on dark), duotone photos | The disc sits off the photo's centre |
  | Stack | Off-axis centre stack under an arch photo | A sparkle lands on the first word |
  | Bands | Type band, full-bleed photo band, colour band with a torn edge | The sticker crosses two bands |
  | Scrapbook | Photo cards over a torn scrap, hand caption | A pen star overlaps the first card's edge |
  | Split | Colour half and photo half, headline on torn paper across the seam | Tape runs down the seam |
  | Stub | Photo over a large ticket stub holding the type | The sticker disc hangs over the ticket's edge |

  Three more (Cutout, Overprint, Scrapbook) are drawn for the 1280 × 720 thumbnail.
- **Palettes:** the five above plus butter and ink, bubblegum and charcoal, olive and cream, tomato and newsprint,
  forest and peach (dark) and graphite and lime (dark). Each lists the text colour for each accent and a mark colour
  for pen and handwriting that reads on its ground.
- **Type pairings:** Anton with Instrument Serif italic; Instrument Serif with Inter labels; Bebas Neue with DM Serif
  Display italic; Archivo Black with Playfair Display italic; Abril Fatface with Lora italic. Labels are JetBrains Mono
  (Inter in the second pairing) and handwriting is Caveat. Headlines are sized to their column from each face's average glyph
  width, and text boxes shrink to fit when edited.
- **Variants:** each copy set appears four times, each time with a different layout, palette, pairing and size. The
  texture rotates through grain, halftone, paper and scan lines.

The build checks that every text and photo box sits on the page; `seed.test.ts` checks the rest.

## Editor features added for this set

- **Blend modes** on every layer (Normal, Multiply, Screen, Overlay, Darken, Lighten). A group's mode reaches its children.
- **Textures** on shapes: grain, halftone dots, paper fibre, scan lines, with size and colour. Generated from a fixed
  seed, so they look the same in the editor and in exports.
- **Collage panel** in the editor's left rail: tape, torn paper, ticket stub, pen marks, stamps, four full-page
  textures and a colour wash.
- **Portrait post format** (1080 × 1350) in the create list and the template gallery filter.
- **Fonts:** Instrument Serif, Anton, JetBrains Mono.

## Where this differs from the brief

- Layer names are plain words ("Photo", "Display type, pink plate") rather than `01_PHOTO`; the Layers panel order is
  the stacking order, and the names are what users see.
- Text styles are not saved per design: VASH has no saved text styles yet. The text presets cover heading, subheading
  and body.
- No locked master page or blank duplicates: a template already is the master, and each "Use this template" makes a
  fresh copy.
- One portrait size only; Resize in the editor covers 9:16, 1:1 and poster sizes.
- Three palettes were asked for five concepts; each concept has its own palette.

## The studio set (49 more)

`templates/studio-library.ts` adds 22 layouts for work that is not a social post. Each is drawn once and coloured by two
or three themes (ivory, noir, blush, sage, cobalt, citrus, signal red, forest). Every name, place and line of copy is
original placeholder text; the styles take cues from common genres, not from any one template.

| Kind | Layouts | Size |
|---|---|---|
| Magazine covers | full-bleed cover with masthead and cover lines; arch "edit" cover with contents | Poster, Portrait post, Story |
| Fashion posters | stacked headline around a photo; lookbook with an arch and two side photos | Poster, Portrait post, Story |
| Presentation slides | title, portfolio cover, case study gallery, agenda, section divider, thank you | Presentation |
| Intro pages | "Hello, I'm ..." with a round portrait, bio, skill tags and links | Presentation, Portrait post |
| Resumes | sidebar, classic serif, header band; each with experience, projects, education, skills, languages | A4 document |
| Thumbnails | podcast word behind the guest; mini vlog with photo cards; daily vlog split | YouTube thumbnail |
| Save the dates | arch photo with script names; full photo with a shade | Invitation, Story |
| Moodboards | "what's on my mind" photo cards; moodboard slide with swatches and colour codes | Post, Portrait post, Presentation |
| Film poster | lowercase title over a three-frame film strip with credits | Poster, Story |

New formats: **Presentation** (1920 × 1080) and **A4 document** (794 × 1123, A4 at 96 px per inch, so a 3× export is
close to 300 dpi). New gallery categories: **Magazine covers** (Creators), and a **Work and study** group with
**Presentations** and **Resumes and portfolios**.
