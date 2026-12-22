/**
 * The editorial set: moodboards, specimens, contact sheets, exhibition posters and journal covers in the quiet style of
 * image-collecting apps. Lots of empty page, small captions, one strong picture or a loose cluster. Every layout and
 * every line of copy is original; the photos are the bundled samples.
 */
import type { Doc, Node } from "@vash/schema";
import { rect, solid } from "./builders";
import { block, BW, F, FILM, grain, line, para, paperTexture, pic, px, renderLayouts, type, type Layout, type Theme } from "./studio-library";

const T = {
  bone: { id: "bone", label: "Bone", bg: "#EFEBE4", ink: "#1A1917", muted: "#6A655D", accent: "#8A3B22", onAccent: "#F8F4EC", paper: "#FBF9F4" },
  chalk: { id: "chalk", label: "Chalk", bg: "#FAFAF8", ink: "#111111", muted: "#666663", accent: "#111111", onAccent: "#FAFAF8", paper: "#FFFFFF" },
  graphite: { id: "graphite", label: "Graphite", bg: "#161616", ink: "#EDEBE7", muted: "#9C9993", accent: "#C9BFAE", onAccent: "#161616", paper: "#232322", dark: true },
  moss: { id: "moss", label: "Moss", bg: "#2B3327", ink: "#EEF0E4", muted: "#B0B79F", accent: "#D8DDA8", onAccent: "#2B3327", paper: "#39432F", dark: true },
  clay: { id: "clay", label: "Clay", bg: "#C9694A", ink: "#1E0F09", muted: "#3E1D12", accent: "#FBE9DC", onAccent: "#1E0F09", paper: "#F6E3D6" },
  butter: { id: "butter", label: "Butter", bg: "#F3E3A9", ink: "#241E0C", muted: "#665A33", accent: "#7A2E1D", onAccent: "#FBF3D4", paper: "#FCF6DF" },
  sky: { id: "sky", label: "Pale sky", bg: "#CBD9E4", ink: "#13202B", muted: "#475B6B", accent: "#1F4E79", onAccent: "#EEF4F8", paper: "#F1F6F9" },
  oxblood: { id: "oxblood", label: "Oxblood", bg: "#4A1518", ink: "#F5E6DF", muted: "#D0A89F", accent: "#E9B7A5", onAccent: "#4A1518", paper: "#5D2024", dark: true },
} satisfies Record<string, Theme>;

/** Design units: 1 at a 1080 px short side, so captions stay the same size on wide and tall pages. */
const unit = (W: number, H: number) => Math.min(W, H) / 1080;
const wide = (W: number, H: number) => W > H;
/** The larger of a few whole-page fractions as pixels: [x, y, w, h] of the page. */
const at = (W: number, H: number, [x, y, w, h]: readonly [number, number, number, number]) => ({ x: W * x, y: H * y, w: W * w, h: H * h });

const small = (id: string, name: string, content: string, x: number, y: number, w: number, u: number, color: string, align: "left" | "center" | "right" = "left") =>
  type(id, name, F.inter, content, { x, y, w, size: px(25 * u) }, { color, align, lh: 1.3 });

const cluster: Layout = {
  id: "cluster",
  title: "Image cluster",
  category: "photo-posts",
  tags: ["moodboard", "collection", "aesthetic", "minimal"],
  copy: { title: "Things I keep\ncoming back to", meta: "Saved this spring", count: "Six pictures, no order" },
  variants: [
    { theme: T.bone, format: "ig-portrait", photos: ["arch-window", "tea-cup", "books", "golden-hour", "plants", "desert-dunes"] },
    { theme: T.graphite, format: "ig-portrait", photos: ["portrait-bw", "city-street", "modern-building", "concert", "snowy-peaks", "podcast-mic"], copy: { title: "After dark,\nin the city", meta: "Saved in winter" } },
    { theme: T.sky, format: "ig-story", photos: ["ocean-waves", "sea-swim", "snowy-peaks", "mountain-lake", "sunrise-mountains", "beach-day"], copy: { title: "Anywhere\nnear water", meta: "Saved on trips" } },
    { theme: T.butter, format: "poster", photos: ["fruit", "pasta-bowl", "vegetables", "coffee-cup", "plated-dish", "latte-art"], copy: { title: "What I want\nto cook next", meta: "Saved while hungry" } },
    { theme: T.moss, format: "ig-post", photos: ["forest-trail", "plants", "golden-hour", "cafe-interior", "flowers-vase", "road-trip"], copy: { title: "A slower\nkind of green", meta: "Saved outdoors" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = W * 0.06;
    const spots = [[0.06, 0.06, 0.27, 0.32], [0.06, 0.4, 0.27, 0.19], [0.365, 0.12, 0.27, 0.17], [0.365, 0.31, 0.27, 0.34], [0.67, 0.06, 0.27, 0.23], [0.67, 0.31, 0.27, 0.28]] as const;
    const title = type("title", "Title", F.serif, c.title!, { x: m, y: 0, w: W * 0.56, max: 136 * u }, { color: t.ink });
    const y = H - m - title.height / 2;
    return {
      nodes: [
        ...spots.map((s, i) => pic(`photo${i + 1}`, at(W, H, s), "rect", 6 * u, FILM)),
        { ...title, transform: { ...title.transform, y: px(y) } },
        small("meta", "Note", c.meta!, W * 0.62, H - m - 74 * u, W * 0.32, u, t.ink, "right"),
        small("count", "Count", c.count!, W * 0.62, H - m - 40 * u, W * 0.32, u, t.muted, "right"),
      ],
    };
  },
};

const specimen: Layout = {
  id: "specimen",
  title: "Single specimen",
  category: "photography",
  tags: ["minimal", "gallery", "single photo", "caption"],
  copy: { tl: "No. 12", tr: "Kept for its light", title: "Arch, late afternoon", bl: "Film scan", br: "Private collection" },
  variants: [
    { theme: T.chalk, format: "ig-portrait", photos: ["arch-window"] },
    { theme: T.graphite, format: "ig-post", photos: ["portrait-bw"], copy: { tl: "No. 04", tr: "Kept for the eyes", title: "Portrait, no name" } },
    { theme: T.clay, format: "poster", photos: ["desert-dunes"], copy: { tl: "No. 31", tr: "Kept for the line", title: "Dune, before the wind" } },
    { theme: T.sky, format: "presentation", photos: ["mountain-lake"], copy: { tl: "No. 18", tr: "Kept for the quiet", title: "Lake, first morning" } },
    { theme: T.butter, format: "ig-story", photos: ["flowers-vase"], copy: { tl: "No. 27", tr: "Kept for the orange", title: "Flowers, shop window" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 60 * u;
    const ph = H * (wide(W, H) ? 0.62 : 0.5);
    const pw = Math.min(W * 0.6, ph * (wide(W, H) ? 1.25 : 0.76));
    const py = (H - ph) / 2 - 30 * u;
    return {
      nodes: [
        pic("photo", { x: (W - pw) / 2, y: py, w: pw, h: ph }, "rect", 0, t.id === "graphite" ? BW : FILM),
        type("title", "Title", F.serifItalic, c.title!, { x: W * 0.15, y: py + ph + 34 * u, w: W * 0.7, size: px(46 * u) }, { color: t.ink, align: "center" }),
        small("tl", "Number", c.tl!, m, m, W * 0.35, u, t.ink),
        small("tr", "Reason", c.tr!, W - m - W * 0.45, m, W * 0.45, u, t.muted, "right"),
        small("bl", "Medium", c.bl!, m, H - m - 32 * u, W * 0.35, u, t.muted),
        small("br", "Source", c.br!, W - m - W * 0.45, H - m - 32 * u, W * 0.45, u, t.muted, "right"),
      ],
    };
  },
};

const index: Layout = {
  id: "index",
  title: "Numbered index",
  category: "newsletters",
  tags: ["list", "contents", "editorial", "type"],
  copy: { head: "Index", sub: "Notes from the studio", list: "A chair worth repairing\nThe case for one good lamp\nWalking home the long way\nHow to photograph bread\nA drawer full of maps\nLetters nobody posted\nWhat the tide left" },
  variants: [
    { theme: T.bone, format: "ig-portrait", photos: ["books"] },
    { theme: T.chalk, format: "document", photos: ["modern-building"], copy: { sub: "Reading list, first half", list: "Rooms with two doors\nConcrete in soft light\nStairs that slow you down\nWindows for sitting in\nThe shape of a courtyard\nBricks laid by hand\nRoofs you can walk on" } },
    { theme: T.oxblood, format: "poster", photos: ["dinner-table"], copy: { sub: "A winter supper club", list: "Bread and cultured butter\nCharred leeks\nBeans with sage\nRoast squash\nA very good cheese\nPoached pears\nCoffee, then stories" } },
    { theme: T.moss, format: "presentation", photos: ["forest-trail"], copy: { sub: "A field guide", list: "Finding the path\nTrees by their bark\nReading the weather\nWhat to carry\nWhere to rest\nLeaving no trace\nThe walk back" } },
    { theme: T.sky, format: "ig-story", photos: ["sea-swim"], copy: { sub: "Cold water club", list: "Start in summer\nGo with a friend\nGet in slowly\nBreathe out first\nStay close to shore\nGet out early\nTea, immediately" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 70 * u;
    const w = wide(W, H);
    const rows = c.list!.split("\n");
    const head = type("head", "Title", F.serif, c.head!, { x: m, y: m * 0.7, w: W * 0.5, max: 190 * u }, { color: t.ink });
    const top = head.transform.y + head.height / 2 + 40 * u;
    const listW = w ? W * 0.5 : W - m * 2;
    const step = Math.min(92 * u, (H - top - m) / rows.length);
    const listH = step * rows.length;
    const photo = w ? { x: W * 0.62, y: m, w: W * 0.38 - m, h: H - m * 2 } : { x: W * 0.5, y: top + listH + 30 * u, w: W * 0.5 - m, h: H - top - listH - 30 * u - m };
    return {
      nodes: [
        head,
        small("sub", "Subtitle", c.sub!, w ? m + W * 0.3 : W * 0.5, m + 20 * u, w ? W * 0.2 : W * 0.5 - m, u, t.muted, "right"),
        ...rows.flatMap((row, i): Node[] => [
          line(`rule${i + 1}`, { x: m, y: top + i * step, w: listW, h: Math.max(1, 2 * u) }, t.ink),
          type(`num${i + 1}`, "Number", F.mono, String(i + 1).padStart(2, "0"), { x: m, y: top + i * step + step * 0.3, w: 70 * u, size: px(22 * u) }, { color: t.muted }),
          type(`item${i + 1}`, "Entry", F.serif, row, { x: m + 100 * u, y: top + i * step + step * 0.18, w: listW - 100 * u, max: 50 * u }, { color: t.ink, maxChars: 48 }),
        ]),
        pic("photo", photo, "rect", 0, FILM),
      ],
    };
  },
};

const contact: Layout = {
  id: "contact-sheet",
  title: "Contact sheet",
  category: "photography",
  tags: ["film", "contact sheet", "grid", "portfolio"],
  copy: { roll: "ROLL 09", stock: "400 ISO, PUSHED ONE STOP", title: "Twelve frames\nfrom one walk" },
  variants: [
    { theme: T.graphite, format: "ig-portrait", photos: ["city-street", "arch-window", "modern-building", "portrait-bw", "cafe-interior", "coffee-cup", "sneakers", "fashion-model", "clothes-rack", "books", "flowers-vase", "concert"] },
    { theme: T.chalk, format: "poster", photos: ["ocean-waves", "sea-swim", "beach-day", "snowy-peaks", "mountain-lake", "sunrise-mountains", "golden-hour", "forest-trail", "road-trip", "desert-dunes", "couple-sunset", "plants"], copy: { roll: "ROLL 22", title: "Twelve frames\nfrom one summer" } },
    { theme: T.oxblood, format: "ig-story", photos: ["dinner-table", "family-lights", "birthday-child", "kid-balloons", "wedding-couple", "graduate", "concert", "team-office", "couple-sunset", "beach-day", "presenter", "speaker"], copy: { roll: "ROLL 31", title: "Twelve frames\nof good company" } },
    { theme: T.bone, format: "presentation", photos: ["fruit", "vegetables", "pasta-bowl", "plated-dish", "latte-art", "coffee-cup", "tea-cup", "cafe-interior", "dinner-table", "plants", "flowers-vase", "books"], copy: { roll: "ROLL 14", title: "Twelve frames\nfrom one kitchen" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 56 * u;
    const w = wide(W, H);
    const cols = w ? 4 : 3;
    const rows = 12 / cols;
    const gx = w ? W * 0.34 : m;
    const gy = w ? m : m + 60 * u;
    const gap = 14 * u;
    const label = 30 * u;
    const title = type("title", "Title", F.serif, c.title!, { x: m, y: 0, w: w ? W * 0.3 - m : W * 0.62, max: 120 * u }, { color: t.ink });
    const gridBottom = w ? H - m : H - m - title.height - 30 * u;
    const cw = (W - m - gx - gap * (cols - 1)) / cols;
    const ch = (gridBottom - gy - gap * (rows - 1)) / rows;
    return {
      nodes: [
        small("roll", "Roll", c.roll!, m, m, W * 0.25, u, t.ink),
        small("stock", "Film stock", c.stock!, w ? m : W * 0.4, w ? m + 40 * u : m, w ? W * 0.3 - m : W * 0.6 - m, u, t.muted, w ? "left" : "right"),
        ...Array.from({ length: 12 }, (_, i): Node[] => {
          const x = gx + (i % cols) * (cw + gap);
          const y = gy + Math.floor(i / cols) * (ch + gap);
          return [
            pic(`photo${i + 1}`, { x, y, w: cw, h: ch - label }, "rect", 0, t.id === "graphite" ? BW : FILM),
            type(`frame${i + 1}`, "Frame number", F.mono, `${i + 1}A`, { x, y: y + ch - label + 4 * u, w: 90 * u, size: px(17 * u) }, { color: t.muted, lh: 1.1 }),
          ];
        }).flat(),
        { ...title, transform: { ...title.transform, y: px(H - m - title.height / 2) } },
      ],
    };
  },
};

const overprint: Layout = {
  id: "overprint",
  title: "Word over picture",
  category: "events",
  tags: ["poster", "type", "exhibition", "bold"],
  copy: { word: "SOFT", second: "HOURS", date: "12 to 28 March", place: "Room 3, Harbour Hall", note: "Open late on Thursdays" },
  variants: [
    { theme: T.bone, format: "poster", photos: ["golden-hour"] },
    { theme: T.graphite, format: "ig-portrait", photos: ["concert"], copy: { word: "LOUD", second: "ROOMS", date: "Friday 9 May", place: "The Old Print Works", note: "Doors at eight" } },
    { theme: T.clay, format: "ig-story", photos: ["desert-dunes"], copy: { word: "SLOW", second: "SAND", date: "4 to 19 June", place: "Gallery Two", note: "Free entry" } },
    { theme: T.sky, format: "ig-post", photos: ["snowy-peaks"], copy: { word: "THIN", second: "AIR", date: "Until 30 January", place: "Upper Floor", note: "Bring a coat" } },
    { theme: T.butter, format: "presentation", photos: ["fruit"], copy: { word: "RIPE", second: "FRUIT", date: "Saturday 2 August", place: "Market Square", note: "From seven in the morning" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 60 * u;
    const w = wide(W, H);
    const pw = W * (w ? 0.4 : 0.56);
    const ph = H * 0.68;
    const px0 = (W - pw) / 2;
    const py = H * 0.12;
    const word = type("word", "Word", F.anton, c.word!, { x: m, y: py + ph * 0.1, w: W - m * 2, max: (w ? 330 : 400) * u }, { color: t.ink });
    const second = type("second", "Second word", F.anton, c.second!, { x: m, y: 0, w: W - m * 2, max: (w ? 330 : 400) * u }, { color: t.accent, align: "right" });
    return {
      nodes: [
        pic("photo", { x: px0, y: py, w: pw, h: ph }, "rect", 0, t.id === "graphite" ? BW : FILM),
        word,
        { ...second, transform: { ...second.transform, y: px(py + ph * 0.94 - second.height / 2) } },
        small("date", "Date", c.date!, m, m * 0.8, W * 0.4, u, t.ink),
        small("place", "Place", c.place!, W * 0.6 - m, m * 0.8, W * 0.4, u, t.ink, "right"),
        small("note", "Note", c.note!, m, H - m - 32 * u, W * 0.6, u, t.muted),
        grain(W, H, t, 0.1),
      ],
    };
  },
};

const diptych: Layout = {
  id: "diptych",
  title: "Two pictures",
  category: "photo-posts",
  tags: ["diptych", "pair", "minimal", "photo"],
  copy: { left: "Left: the wave", right: "Right: the dune", title: "Same shape,\ndifferent weather" },
  variants: [
    { theme: T.chalk, format: "ig-portrait", photos: ["ocean-waves", "desert-dunes"] },
    { theme: T.graphite, format: "ig-post", photos: ["modern-building", "portrait-bw"], copy: { left: "Left: the wall", right: "Right: the look", title: "Two kinds\nof stillness" } },
    { theme: T.bone, format: "presentation", photos: ["books", "tea-cup"], copy: { left: "Left: chapter four", right: "Right: second cup", title: "An afternoon,\nin two parts" } },
    { theme: T.moss, format: "ig-story", photos: ["forest-trail", "plants"], copy: { left: "Left: outside", right: "Right: inside", title: "Green, twice" } },
    { theme: T.oxblood, format: "poster", photos: ["wedding-couple", "flowers-vase"], copy: { left: "Left: the vows", right: "Right: the flowers", title: "Small details,\nlong day" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 56 * u;
    const gap = 20 * u;
    const title = type("title", "Title", F.serif, c.title!, { x: m, y: 0, w: W * 0.7, max: 128 * u }, { color: t.ink });
    const pw = (W - m * 2 - gap) / 2;
    const ph = H - m * 2 - title.height - 100 * u;
    return {
      nodes: [
        pic("photo1", { x: m, y: m, w: pw, h: ph }, "rect", 0, t.id === "graphite" ? BW : FILM),
        pic("photo2", { x: m + pw + gap, y: m, w: pw, h: ph }, "rect", 0, t.id === "graphite" ? BW : FILM),
        small("left", "Left caption", c.left!, m, m + ph + 18 * u, pw, u, t.muted),
        small("right", "Right caption", c.right!, m + pw + gap, m + ph + 18 * u, pw, u, t.muted),
        { ...title, transform: { ...title.transform, y: px(H - m - title.height / 2) } },
      ],
    };
  },
};

/** Swatches are the main colours of each photo, measured from the file. */
const palette: Layout = {
  id: "colour-study",
  title: "Colour study",
  category: "photo-posts",
  tags: ["palette", "colour", "swatches", "moodboard"],
  copy: { title: "Grass at dusk", note: "Five colours from one photo", hex: "#F2E5DD #E6C6B3 #D09E7D #A59182 #997B63" },
  variants: [
    { theme: T.chalk, format: "ig-portrait", photos: ["golden-hour"] },
    { theme: T.graphite, format: "ig-post", photos: ["ocean-waves"], copy: { title: "Open water", hex: "#A7A8AE #7D8F9A #4C6676 #063E60 #041123" } },
    { theme: T.bone, format: "presentation", photos: ["desert-dunes"], copy: { title: "Sahara, noon", hex: "#AE9A8E #957A72 #585363 #884616 #643008" } },
    { theme: T.butter, format: "ig-story", photos: ["fruit"], copy: { title: "Market citrus", hex: "#E5AC07 #AE7A09 #915E07 #724205 #511A04" } },
    { theme: T.sky, format: "poster", photos: ["mountain-lake"], copy: { title: "Alpine morning", hex: "#F2F5F5 #D2D9DB #9DAEA5 #3B5453 #263330" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 56 * u;
    const w = wide(W, H);
    const colours = c.hex!.split(" ");
    const title = type("title", "Title", F.serif, c.title!, { x: m, y: 0, w: w ? W * 0.4 : W * 0.6, max: 88 * u }, { color: t.ink });
    const stripW = w ? W * 0.38 : W - m * 2;
    const stripX = w ? W - m - stripW : m;
    const sw = stripW / 5;
    const swH = w ? H - m * 2 - 40 * u : H * 0.15;
    const footer = title.height + 24 * u;
    const swY = w ? m : H - m - footer - 44 * u - swH;
    const photo = w ? { x: m, y: m, w: W - m * 2 - stripW - 24 * u, h: H - m * 2 - footer } : { x: m, y: m, w: W - m * 2, h: swY - m - 20 * u };
    return {
      nodes: [
        pic("photo", photo, "rect", 0),
        ...colours.flatMap((hex, i): Node[] => [
          block(`swatch${i + 1}`, "Swatch", { x: stripX + i * sw, y: swY, w: sw, h: swH }, hex),
          type(`hex${i + 1}`, "Colour code", F.mono, hex, { x: stripX + i * sw, y: swY + swH + 12 * u, w: sw, size: px(19 * u) }, { color: t.muted, lh: 1.1 }),
        ]),
        { ...title, transform: { ...title.transform, y: px(H - m - title.height / 2) } },
        small("note", "Note", c.note!, w ? W * 0.34 : W * 0.6, H - m - 44 * u, w ? W * 0.22 : W * 0.4 - m, u, t.muted, "right"),
      ],
    };
  },
};

const letter: Layout = {
  id: "letterform",
  title: "Big letter",
  category: "covers",
  tags: ["type", "letter", "cover", "graphic"],
  copy: { letter: "A", title: "is for arches", text: "A small alphabet of buildings, one letter at a time.", foot: "Alphabet, part one" },
  variants: [
    { theme: T.clay, format: "poster", photos: ["arch-window"] },
    { theme: T.chalk, format: "ig-portrait", photos: ["books"], copy: { letter: "B", title: "is for books", text: "The ones read twice, and the ones lent out and never returned.", foot: "Alphabet, part two" } },
    { theme: T.moss, format: "ig-post", photos: ["plants"], copy: { letter: "G", title: "is for green", text: "Every plant that survived the winter gets a page.", foot: "Alphabet, part three" } },
    { theme: T.sky, format: "ig-story", photos: ["sea-swim"], copy: { letter: "S", title: "is for sea", text: "Notes on swimming outdoors, in all of its temperatures.", foot: "Alphabet, part four" } },
    { theme: T.butter, format: "document", photos: ["pasta-bowl"], copy: { letter: "P", title: "is for pasta", text: "Shapes, sauces and the right amount of salt in the water.", foot: "Alphabet, part five" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 60 * u;
    const big = type("letter", "Letter", F.abril, c.letter!, { x: m * 0.5, y: m * 0.2, w: W * 0.8, size: px(Math.min(W * 0.88, H * 0.66)) }, { color: t.accent, maxChars: 2 });
    const pw = W * 0.4;
    const ph = Math.min(H * 0.4, pw * 1.35);
    const py = H - m - ph - 70 * u;
    return {
      nodes: [
        big,
        pic("photo", { x: W - m - pw, y: py, w: pw, h: ph }, "rect", 0, FILM),
        type("title", "Title", F.serifItalic, c.title!, { x: m, y: py + ph - 250 * u, w: W - m * 3 - pw, max: 84 * u }, { color: t.ink }),
        para("text", "Text", F.inter, c.text!, { x: m, y: py + ph - 130 * u, w: W - m * 3 - pw, h: 130 * u }, px(24 * u), { color: t.ink, lh: 1.35 }),
        line("rule", { x: m, y: H - m - 42 * u, w: W - m * 2, h: Math.max(1, 2 * u) }, t.ink),
        small("foot", "Footer", c.foot!, m, H - m - 28 * u, W * 0.6, u, t.muted),
      ],
    };
  },
};

const pullQuote: Layout = {
  id: "margin-note",
  title: "Margin note",
  category: "quotes-tips",
  tags: ["quote", "words", "note", "serif"],
  copy: { quote: "Leave a little\nroom in the day\nfor nothing\nat all.", by: "Note to self, Sunday" },
  variants: [
    { theme: T.bone, format: "ig-portrait", photos: ["golden-hour"] },
    { theme: T.oxblood, format: "ig-post", photos: ["dinner-table"], copy: { quote: "Set one more\nplace than\nyou need.", by: "Note to self, before guests" } },
    { theme: T.sky, format: "ig-story", photos: ["ocean-waves"], copy: { quote: "Go in before\nyou have\ndecided\nit is cold.", by: "Note to self, at the shore" } },
    { theme: T.moss, format: "poster", photos: ["forest-trail"], copy: { quote: "Take the path\nthat takes\nlonger.", by: "Note to self, on foot" } },
    { theme: T.chalk, format: "presentation", photos: ["modern-building"], copy: { quote: "Remove one thing,\nthen look again.", by: "Note to self, at the desk" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 76 * u;
    const w = wide(W, H);
    const size = w ? 150 : 170;
    const quote = type("quote", "Quote", F.serif, c.quote!, { x: m, y: m, w: w ? W * 0.66 : W - m * 2, max: size * u }, { color: t.ink });
    const pw = w ? W * 0.2 : W * 0.3;
    const ph = pw * 1.25;
    return {
      nodes: [
        quote,
        pic("photo", { x: W - m - pw, y: H - m - ph, w: pw, h: ph }, "rect", 0, FILM),
        small("by", "Source", c.by!, m, H - m - 32 * u, W * 0.5, u, t.muted),
        paperTexture(W, H, t),
      ],
    };
  },
};

const journal: Layout = {
  id: "journal",
  title: "Journal cover",
  category: "covers",
  tags: ["magazine", "journal", "cover", "independent"],
  copy: { name: "Plainly", issue: "Issue 7", theme: "The shelter issue", list: "Living with less space\nA house built by neighbours\nThe last thatcher in town", price: "Printed twice a year" },
  variants: [
    { theme: T.bone, format: "poster", photos: ["modern-building"] },
    { theme: T.graphite, format: "ig-portrait", photos: ["fashion-model"], copy: { name: "Overcoat", issue: "Issue 3", theme: "The winter issue", list: "Wool, explained\nThree tailors, one jacket\nDressing for rain" } },
    { theme: T.clay, format: "ig-story", photos: ["plated-dish"], copy: { name: "Second Helping", issue: "Issue 11", theme: "The table issue", list: "Cooking for one\nBorrowed recipes\nA defence of leftovers" } },
    { theme: T.moss, format: "document", photos: ["mountain-lake"], copy: { name: "Understory", issue: "Issue 5", theme: "The long walk issue", list: "Four days without signal\nMaps drawn by hand\nThe sound of a frozen lake" } },
    { theme: T.butter, format: "ig-post", photos: ["books"], copy: { name: "Dog Ear", issue: "Issue 9", theme: "The rereading issue", list: "Books that change with you\nNotes in other people’s margins\nOn giving up at page fifty" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 56 * u;
    const name = type("name", "Name", F.serif, c.name!, { x: m, y: m * 0.5, w: W - m * 2, max: 250 * u }, { color: t.ink });
    const top = name.transform.y + name.height / 2 + 10 * u;
    const listH = 150 * u;
    const photoY = top + 56 * u;
    const photoH = H - photoY - m - listH;
    return {
      nodes: [
        name,
        line("rule", { x: m, y: top, w: W - m * 2, h: Math.max(1, 2 * u) }, t.ink),
        small("issue", "Issue", c.issue!, m, top + 12 * u, W * 0.3, u, t.ink),
        small("theme", "Theme", c.theme!, W * 0.4, top + 12 * u, W * 0.6 - m, u, t.ink, "right"),
        pic("photo", { x: m, y: photoY, w: W - m * 2, h: photoH }, "rect", 0, t.id === "graphite" ? BW : FILM),
        type("list", "Contents", F.serif, c.list!, { x: m, y: H - m - listH + 24 * u, w: W * 0.6, size: px(34 * u) }, { color: t.ink, lh: 1.12 }),
        small("price", "Small print", c.price!, W * 0.64, H - m - 32 * u, W * 0.36 - m, u, t.muted, "right"),
      ],
    };
  },
};

const wallLabel: Layout = {
  id: "wall-label",
  title: "Framed print and label",
  category: "photography",
  tags: ["gallery", "frame", "print", "exhibition"],
  copy: { name: "Untitled (Tide)", year: "Archival print, 50 × 50 cm", text: "Photographed from above on the first calm day in a week of storms." },
  variants: [
    { theme: T.bone, format: "ig-portrait", photos: ["ocean-waves"] },
    { theme: T.sky, format: "ig-post", photos: ["snowy-peaks"], copy: { name: "Untitled (Ridge)", text: "Taken from the last lift of the season, an hour before it closed." } },
    { theme: T.clay, format: "poster", photos: ["desert-dunes"], copy: { name: "Untitled (Heat)", text: "The horizon moved a little every time the shutter opened." } },
    { theme: T.moss, format: "presentation", photos: ["golden-hour"], copy: { name: "Untitled (Grass)", text: "Eleven minutes of light, and one frame that kept it." } },
    { theme: T.oxblood, format: "ig-story", photos: ["portrait-bw"], copy: { name: "Untitled (Sitter)", text: "Made in one sitting, with a single window for light." } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const w = wide(W, H);
    const fw = w ? H * 0.72 : W * 0.72;
    const fh = w ? H * 0.72 : Math.min(H * 0.6, fw * 1.15);
    const fx = w ? W * 0.12 : (W - fw) / 2;
    const fy = w ? (H - fh) / 2 : H * 0.09;
    const mat = fw * 0.12;
    const edge = 12 * u;
    const lw = 400 * u;
    const lx = w ? fx + fw + 90 * u : fx + fw - lw;
    const ly = w ? fy + fh - 210 * u : fy + fh + 50 * u;
    return {
      nodes: [
        rect("shadow", "Shadow", { x: px(fx + 10 * u), y: px(fy + 16 * u), w: px(fw), h: px(fh), opacity: 0.18 }, solid("#000000"), { radius: px(4 * u) }),
        block("frame", "Frame", { x: fx, y: fy, w: fw, h: fh }, "#1B1815"),
        block("mat", "Mat", { x: fx + edge, y: fy + edge, w: fw - edge * 2, h: fh - edge * 2 }, "#FAF8F3"),
        pic("photo", { x: fx + mat, y: fy + mat, w: fw - mat * 2, h: fh - mat * 2 }, "rect", 0, FILM),
        block("label", "Label", { x: lx, y: ly, w: lw, h: 210 * u }, "#FAF8F3"),
        type("name", "Title", F.serifItalic, c.name!, { x: lx + 26 * u, y: ly + 20 * u, w: lw - 52 * u, max: 40 * u }, { color: "#1B1815" }),
        type("year", "Details", F.inter, c.year!, { x: lx + 26 * u, y: ly + 72 * u, w: lw - 52 * u, size: px(19 * u) }, { color: "#66615A", lh: 1.2 }),
        para("text", "Text", F.inter, c.text!, { x: lx + 26 * u, y: ly + 108 * u, w: lw - 52 * u, h: 84 * u }, px(20 * u), { color: "#1B1815", lh: 1.3 }),
      ],
    };
  },
};

const programme: Layout = {
  id: "programme",
  title: "Exhibition programme",
  category: "events",
  tags: ["exhibition", "programme", "schedule", "swiss"],
  copy: { day: "14", month: "October", title: "Objects at rest", rows: "10:00  Doors open\n11:30  Walk through with the curator\n14:00  Drawing hour\n18:00  Closing drinks", place: "East Gallery, ground floor" },
  variants: [
    { theme: T.chalk, format: "poster", photos: ["flowers-vase"] },
    { theme: T.clay, format: "ig-portrait", photos: ["cafe-interior"], copy: { day: "03", month: "May", title: "Hands and clay", rows: "09:00  Coffee and warm up\n10:00  Pinch pots\n13:00  Lunch together\n15:00  Glaze table", place: "Studio Four, back yard" } },
    { theme: T.graphite, format: "ig-story", photos: ["concert"], copy: { day: "27", month: "November", title: "Low light sessions", rows: "19:00  Doors\n19:45  First set\n21:00  Second set\n22:30  Records until late", place: "Basement, Mill Street" } },
    { theme: T.moss, format: "document", photos: ["vegetables"], copy: { day: "08", month: "June", title: "The growers’ day", rows: "08:00  Market opens\n10:30  Seed swap\n12:00  Shared lunch\n15:00  Soil questions answered", place: "Town green, by the well" } },
    { theme: T.sky, format: "ig-post", photos: ["books"], copy: { day: "21", month: "January", title: "Reading aloud", rows: "17:00  Tea\n17:30  First readers\n18:30  Open chair\n19:30  Books to swap", place: "Upstairs at the library" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 60 * u;
    const day = type("day", "Day", F.anton, c.day!, { x: m, y: m * 0.6, w: W * 0.44, max: 440 * u }, { color: t.ink });
    const top = day.transform.y + day.height / 2;
    const rowsH = Math.ceil(4 * 27 * u * 1.55 + 10 * u);
    const title = type("title", "Title", F.serif, c.title!, { x: m, y: 0, w: W - m * 2, max: 128 * u }, { color: t.ink });
    const infoY = H - m - rowsH;
    const titleY = infoY - title.height - 34 * u;
    return {
      nodes: [
        day,
        type("month", "Month", F.interBold, c.month!, { x: m, y: top + 6 * u, w: W * 0.4, size: px(44 * u) }, { color: t.ink }),
        pic("photo", { x: W * 0.52, y: m, w: W * 0.48 - m, h: titleY - m - 34 * u }, "rect", 0, t.id === "graphite" ? BW : FILM),
        { ...title, transform: { ...title.transform, y: px(titleY + title.height / 2) } },
        line("rule", { x: m, y: infoY - 18 * u, w: W - m * 2, h: Math.max(1, 2 * u) }, t.ink),
        type("rows", "Schedule", F.inter, c.rows!, { x: m, y: infoY, w: W * 0.6, size: px(27 * u) }, { color: t.ink, lh: 1.55 }),
        small("place", "Place", c.place!, W * 0.64, H - m - 32 * u, W * 0.36 - m, u, t.muted, "right"),
      ],
    };
  },
};

const shelf: Layout = {
  id: "saved-list",
  title: "Saved list",
  category: "newsletters",
  tags: ["recommendations", "list", "favourites", "digest"],
  copy: {
    title: "Saved this week",
    n1: "Slow mornings", d1: "Tea first, phone later", n2: "A brighter shelf", d2: "Plants on the north wall",
    n3: "One long read", d3: "Two chapters before bed", n4: "Window seats", d4: "The café on the corner",
  },
  variants: [
    { theme: T.chalk, format: "ig-portrait", photos: ["tea-cup", "plants", "books", "cafe-interior"] },
    { theme: T.butter, format: "ig-story", photos: ["fruit", "pasta-bowl", "vegetables", "latte-art"], copy: { title: "Eaten this week", n1: "Blood oranges", d1: "Four for the price of three", n2: "Red bowl pasta", d2: "Tomato, basil, nothing else", n3: "Market greens", d3: "Go before nine", n4: "One good coffee", d4: "Standing at the bar" } },
    { theme: T.graphite, format: "poster", photos: ["concert", "podcast-mic", "city-street", "portrait-bw"], copy: { title: "Heard this week", n1: "A loud second set", d1: "Better than the first", n2: "A two hour interview", d2: "Worth both hours", n3: "The street at six", d3: "Record it, play it later", n4: "A voice, no band", d4: "Track four, on repeat" } },
    { theme: T.sky, format: "document", photos: ["mountain-lake", "snowy-peaks", "road-trip", "sea-swim"], copy: { title: "Places to go back to", n1: "The still lake", d1: "Walk round it anticlockwise", n2: "The high ridge", d2: "Only on a clear day", n3: "The wooded site", d3: "Pitch near the birches", n4: "The deep bay", d4: "Swim out, float back" } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 64 * u;
    const title = type("title", "Title", F.serif, c.title!, { x: m, y: m * 0.7, w: W - m * 2, max: 130 * u }, { color: t.ink });
    const top = title.transform.y + title.height / 2 + 24 * u;
    const step = (H - top - m) / 4;
    const thumb = Math.min(step - 36 * u, W * 0.34);
    return {
      nodes: [
        title,
        ...[1, 2, 3, 4].flatMap((n, i): Node[] => {
          const y = top + i * step;
          const tx = m + thumb + 40 * u;
          return [
            line(`rule${n}`, { x: m, y, w: W - m * 2, h: Math.max(1, 2 * u) }, t.ink),
            pic(`photo${n}`, { x: m, y: y + 18 * u, w: thumb, h: step - 36 * u }, "rect", 4 * u, t.id === "graphite" ? BW : FILM),
            type(`name${n}`, "Name", F.serif, c[`n${n}`]!, { x: tx, y: y + 24 * u, w: W - m - tx, max: 60 * u }, { color: t.ink }),
            type(`note${n}`, "Note", F.inter, c[`d${n}`]!, { x: tx, y: y + 100 * u, w: W - m - tx, size: px(25 * u) }, { color: t.muted, lh: 1.3 }),
          ];
        }),
      ],
    };
  },
};

const horizon: Layout = {
  id: "horizon",
  title: "Wide horizon",
  category: "hospitality",
  tags: ["travel", "panorama", "landscape", "calm"],
  copy: { title: "North, slowly", text: "Nine days by train and on foot, with no fixed plan for the last three.", meta: "Trip notes" },
  variants: [
    { theme: T.chalk, format: "presentation", photos: ["snowy-peaks"] },
    { theme: T.sky, format: "ig-portrait", photos: ["mountain-lake"], copy: { title: "The far shore", text: "Rent the small boat. Take bread, a jumper and more time than you think." } },
    { theme: T.clay, format: "ig-post", photos: ["desert-dunes"], copy: { title: "Past the road", text: "Leave before sunrise and be back in the shade by ten." } },
    { theme: T.moss, format: "poster", photos: ["road-trip"], copy: { title: "Camp two", text: "Water from the stream, wood from the ground, stars from about nine." } },
    { theme: T.oxblood, format: "ig-story", photos: ["couple-sunset"], copy: { title: "Last light", text: "We stayed until the colour went, and then a little longer." } },
  ],
  build(W, H, t, c) {
    const u = unit(W, H);
    const m = 64 * u;
    const ph = H * (wide(W, H) ? 0.52 : 0.42);
    const py = H * 0.13;
    const title = type("title", "Title", F.serif, c.title!, { x: m, y: py + ph + 44 * u, w: wide(W, H) ? W * 0.5 : W - m * 2, max: 170 * u }, { color: t.ink });
    return {
      nodes: [
        small("meta", "Heading", c.meta!, m, m * 0.8, W * 0.5, u, t.ink),
        pic("photo", { x: 0, y: py, w: W, h: ph }, "rect", 0, FILM),
        title,
        para("text", "Text", F.inter, c.text!, wide(W, H) ? { x: W * 0.62, y: py + ph + 70 * u, w: W * 0.38 - m, h: 160 * u } : { x: m, y: H - m - 130 * u, w: W * 0.62, h: 130 * u }, px(28 * u), { color: t.ink, lh: 1.4 }),
      ],
    };
  },
};

export const editorialLibrary = (): Doc[] =>
  renderLayouts("e", [cluster, specimen, index, contact, overprint, diptych, palette, letter, pullQuote, journal, wallLabel, programme, shelf, horizon]);
