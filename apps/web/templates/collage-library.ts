/**
 * The collage library: seed templates generated from eight layouts (plus three for video thumbnails), eleven palettes
 * and five type pairings, filled with copy written for each use. Every layout keeps the collage set's rules
 * (docs/design/collage-set.md): a 12-column grid with margins of 1/15 of the width, a flat colour block offset behind
 * the photo, one loud display face against small labels, one handwritten aside, one piece placed slightly off on
 * purpose, and a texture layer on top. Sizes are authored for a 1080 px wide page and scaled by `u`.
 */
import { FORMATS, type BlendMode, type Doc, type Filters, type Node, type ShapeNode, type StaticFormatKey, type TextNode, type TextureKind } from "@vash/schema";
import {
  ASTERISK_PATH,
  PEN_ARROW_PATH,
  PEN_CIRCLE_PATH,
  PEN_STAR_PATH,
  SCRIBBLE_PATH,
  SPARKLE_PATH,
  TICKET_PATH,
  TORN_SCRAP_PATH,
  TORN_STRIP_PATH,
  WASHI_PATH,
} from "../src/frontend/lib/collage-catalog";
import { ARCH, ellipse, path, photo, piece, rect, round, solid, template, text, textureLayer, treated, type Box } from "./builders";

type Format = StaticFormatKey;

interface Palette {
  id: string;
  label: string;
  ground: string;
  ink: string;
  /** Accent 1 fills colour blocks; `onA1` is the text colour on it. */
  a1: string;
  onA1: string;
  a2: string;
  onA2: string;
  /** Tape, torn paper and photo cards. */
  paper: string;
  /** Pen marks and handwriting on the ground: the accent where it reads, else the ink. */
  mark: string;
  dark: boolean;
  film: Partial<Filters>;
}

const PALETTES: readonly Palette[] = [
  { id: "clay", label: "Clay and sage", ground: "#E9DCCB", ink: "#2E2A24", a1: "#B8644A", onA1: "#F6EFE3", a2: "#8FA58A", onA2: "#2E2A24", paper: "#F6EFE3", mark: "#B8644A", dark: false, film: { warmth: 0.12, contrast: -0.05, shadows: 0.12, grain: 0.3 } },
  { id: "night", label: "Navy and citrus", ground: "#10223B", ink: "#F3EEE3", a1: "#F7B32B", onA1: "#10223B", a2: "#E9572B", onA2: "#F3EEE3", paper: "#F3EEE3", mark: "#F7B32B", dark: true, film: { contrast: 0.15, saturation: -0.1, grain: 0.25 } },
  { id: "riso", label: "Riso pink and blue", ground: "#F5F1E8", ink: "#1F3A93", a1: "#FF48B0", onA1: "#1F3A93", a2: "#FFE800", onA2: "#1F3A93", paper: "#FFFFFF", mark: "#FF48B0", dark: false, film: { contrast: 0.1, grain: 0.2 } },
  { id: "chrome", label: "Silver and oxblood", ground: "#E4E1DC", ink: "#1B1B1B", a1: "#6B1E23", onA1: "#F4F2EE", a2: "#B9B6B0", onA2: "#1B1B1B", paper: "#F4F2EE", mark: "#6B1E23", dark: false, film: { contrast: 0.2, saturation: -0.6, grain: 0.3 } },
  { id: "acid", label: "Acid on bone", ground: "#EFE9DD", ink: "#141414", a1: "#C8F03C", onA1: "#141414", a2: "#FF4F1F", onA2: "#141414", paper: "#FFFFFF", mark: "#FF4F1F", dark: false, film: { contrast: 0.12, saturation: -0.15, grain: 0.2 } },
  { id: "butter", label: "Butter and ink", ground: "#F6E7A8", ink: "#1A1A1A", a1: "#E2533A", onA1: "#1A1A1A", a2: "#3D6FB6", onA2: "#FFF9E6", paper: "#FFF9E6", mark: "#3D6FB6", dark: false, film: { warmth: 0.1, grain: 0.25 } },
  { id: "bubblegum", label: "Bubblegum and charcoal", ground: "#F7C9D4", ink: "#232323", a1: "#E8412C", onA1: "#232323", a2: "#FFF1A8", onA2: "#232323", paper: "#FFF6F8", mark: "#232323", dark: false, film: { warmth: 0.06, contrast: 0.08, grain: 0.2 } },
  { id: "olive", label: "Olive and cream", ground: "#EFEAD8", ink: "#2F3320", a1: "#6B7A3A", onA1: "#FBF8EE", a2: "#D98E4A", onA2: "#2F3320", paper: "#FBF8EE", mark: "#6B7A3A", dark: false, film: { warmth: 0.1, saturation: -0.1, grain: 0.3 } },
  { id: "tomato", label: "Tomato and newsprint", ground: "#EDEAE3", ink: "#1D1D1B", a1: "#E2412B", onA1: "#FFFFFF", a2: "#F2C14E", onA2: "#1D1D1B", paper: "#FFFFFF", mark: "#E2412B", dark: false, film: { contrast: 0.15, grain: 0.25 } },
  { id: "forest", label: "Forest and peach", ground: "#1F3B2D", ink: "#F4E9DC", a1: "#F5A98A", onA1: "#1F3B2D", a2: "#D9C27A", onA2: "#1F3B2D", paper: "#F4E9DC", mark: "#F5A98A", dark: true, film: { warmth: 0.08, shadows: 0.1, grain: 0.3 } },
  { id: "graphite", label: "Graphite and lime", ground: "#232427", ink: "#EDEDED", a1: "#D4F25A", onA1: "#232427", a2: "#FF6A3D", onA2: "#232427", paper: "#EDEDED", mark: "#D4F25A", dark: true, film: { contrast: 0.18, saturation: -0.25, grain: 0.25 } },
];

interface Pairing {
  id: string;
  /** `width` is the face's average glyph width in ems for the case used, to size headlines to a column. */
  display: { family: string; weight: number; italic: boolean; upper: boolean; width: number; lineHeight: number };
  serif: { family: string; weight: number; italic: boolean };
  label: { family: string; weight: number; tracking: number };
}

const PAIRINGS: readonly Pairing[] = [
  {
    id: "condensed",
    display: { family: "Anton", weight: 400, italic: false, upper: true, width: 0.5, lineHeight: 0.9 },
    serif: { family: "Instrument Serif", weight: 400, italic: true },
    label: { family: "JetBrains Mono", weight: 500, tracking: 2 },
  },
  {
    id: "editorial",
    display: { family: "Instrument Serif", weight: 400, italic: false, upper: false, width: 0.44, lineHeight: 0.92 },
    serif: { family: "Instrument Serif", weight: 400, italic: true },
    label: { family: "Inter", weight: 600, tracking: 2 },
  },
  {
    id: "poster",
    display: { family: "Bebas Neue", weight: 400, italic: false, upper: true, width: 0.42, lineHeight: 0.92 },
    serif: { family: "DM Serif Display", weight: 400, italic: true },
    label: { family: "JetBrains Mono", weight: 500, tracking: 2 },
  },
  {
    id: "heavy",
    display: { family: "Archivo Black", weight: 400, italic: false, upper: true, width: 0.78, lineHeight: 0.95 },
    serif: { family: "Playfair Display", weight: 400, italic: true },
    label: { family: "JetBrains Mono", weight: 500, tracking: 1 },
  },
  {
    id: "classic",
    display: { family: "Abril Fatface", weight: 400, italic: false, upper: true, width: 0.7, lineHeight: 0.95 },
    serif: { family: "Lora", weight: 400, italic: true },
    label: { family: "JetBrains Mono", weight: 500, tracking: 2 },
  },
];

interface Copy {
  key: string;
  title: string;
  category: string;
  tags: string[];
  eyebrow: string;
  /** One or two short lines, separated by "\n". */
  headline: string;
  /** Names and the like must stay whole: no layout may cover part of the headline. */
  wholeHeadline?: boolean;
  sub: string;
  details: string;
  notes: [string, string, string];
  aside: string;
  sticker: string;
  handle: string;
  /** Sample photo keys (templates/samples.json), used in the order a layout's frames appear. */
  photos: [string, string, string];
}

const COPY: readonly Copy[] = [
  // Menus and specials
  {
    key: "supper-club", title: "Sunday Supper", category: "menus", tags: ["menu", "dinner", "supper club"],
    eyebrow: "SUPPER CLUB / SEASON TWO", headline: "SUNDAY\nSUPPER", sub: "Five courses at one long table",
    details: "Sundays from 7 pm\nBook a seat at the counter", notes: ["Bread and cultured butter", "Slow tomatoes, basil", "Olive oil cake"],
    aside: "bring a friend", sticker: "BYO", handle: "@longtable.supper", photos: ["plated-dish", "dinner-table", "pasta-bowl"],
  },
  {
    key: "coffee-bar", title: "Slow Pour", category: "menus", tags: ["menu", "coffee", "cafe"],
    eyebrow: "THE COFFEE LIST", headline: "SLOW\nPOUR", sub: "Single origin, brewed to order",
    details: "Open 7 am to 3 pm daily\nBeans to take home", notes: ["Filter of the week", "Flat white", "Iced oat latte"],
    aside: "ask for the guest roast", sticker: "NEW BEANS", handle: "@slowpour.bar", photos: ["latte-art", "coffee-cup", "cafe-interior"],
  },
  {
    key: "tea-room", title: "Tea at Four", category: "menus", tags: ["menu", "tea", "afternoon tea"],
    eyebrow: "AFTERNOON TEA", headline: "TEA\nAT FOUR", sub: "Loose leaf, warm scones, good jam",
    details: "Wednesday to Sunday\nTables from 3 to 6 pm", notes: ["Darjeeling first flush", "Raspberry jam", "Clotted cream"],
    aside: "the jam is ours", sticker: "4 PM", handle: "@thetearoom", photos: ["tea-cup", "cafe-interior", "coffee-cup"],
  },
  {
    key: "market-lunch", title: "Market Lunch", category: "menus", tags: ["menu", "lunch", "market"],
    eyebrow: "FROM THE MARKET", headline: "MARKET\nLUNCH", sub: "Whatever came in this morning",
    details: "Weekdays 12 to 3 pm\nThe menu changes daily", notes: ["Charred greens", "Citrus salad", "Herb rice bowl"],
    aside: "veg from the stall", sticker: "TODAY", handle: "@marketlunch", photos: ["vegetables", "fruit", "plated-dish"],
  },
  // Sales and new stock
  {
    key: "sneaker-drop", title: "Fresh Pairs", category: "sales", tags: ["sale", "sneakers", "restock"],
    eyebrow: "RESTOCK / LIMITED PAIRS", headline: "FRESH\nPAIRS", sub: "Low tops back in every size",
    details: "Online and in store Friday\nOne pair per customer", notes: ["Off-white leather", "Gum sole", "Sizes 5 to 12"],
    aside: "these go fast", sticker: "DROP", handle: "@yourstore", photos: ["sneakers", "city-street", "fashion-model"],
  },
  {
    key: "vintage-rack", title: "The Rack", category: "sales", tags: ["sale", "vintage", "clothes"],
    eyebrow: "SECONDHAND / SORTED BY HAND", headline: "THE\nRACK", sub: "Every piece cleaned and mended",
    details: "A new rail every Thursday\nTry-ons welcome", notes: ["Wool coats", "Denim, all washes", "Silk scarves"],
    aside: "one of each only", sticker: "30% OFF", handle: "@therack.vintage", photos: ["clothes-rack", "fashion-model", "city-street"],
  },
  {
    key: "plant-sale", title: "Plant Sale", category: "sales", tags: ["sale", "plants", "garden"],
    eyebrow: "GREENHOUSE CLEAR-OUT", headline: "PLANT\nSALE", sub: "Cuttings, pots and big leafy ones",
    details: "Saturday 9 am to 2 pm\nBring your own bag", notes: ["Pothos cuttings", "Terracotta pots", "Monstera, two sizes"],
    aside: "free cuttings at noon", sticker: "SALE", handle: "@greenhouse.co", photos: ["plants", "golden-hour", "forest-trail"],
  },
  {
    key: "book-swap", title: "Book Swap", category: "sales", tags: ["books", "swap", "community"],
    eyebrow: "BRING ONE, TAKE ONE", headline: "BOOK\nSWAP", sub: "Paperbacks, poetry, cookbooks",
    details: "First Sunday of the month\nFree, everyone welcome", notes: ["Fiction shelf", "Poetry corner", "Kids' table"],
    aside: "leave a note inside", sticker: "FREE", handle: "@bookswap.club", photos: ["books", "cafe-interior", "coffee-cup"],
  },
  // Announcements
  {
    key: "now-open", title: "Now Open", category: "announcements", tags: ["opening", "shop", "announcement"],
    eyebrow: "OPENING WEEK", headline: "NOW\nOPEN", sub: "Come in and have a look around",
    details: "Doors open Friday at 10 am\nOn the corner of Mill Lane", notes: ["Coffee on us", "Walk-ins welcome", "Dogs welcome"],
    aside: "finally!", sticker: "HELLO", handle: "@yourshop", photos: ["cafe-interior", "arch-window", "modern-building"],
  },
  {
    key: "new-hours", title: "Later Nights", category: "announcements", tags: ["hours", "cafe", "announcement"],
    eyebrow: "WINTER HOURS", headline: "LATER\nNIGHTS", sub: "Open until 10 pm from Thursday",
    details: "Mon to Wed 8 am to 6 pm\nThu to Sun 8 am to 10 pm", notes: ["Late kitchen", "Evening pastries", "Same team"],
    aside: "see you after work", sticker: "TILL 10", handle: "@yourcafe", photos: ["city-street", "cafe-interior", "coffee-cup"],
  },
  {
    key: "hiring", title: "Now Hiring", category: "announcements", tags: ["hiring", "jobs", "team"],
    eyebrow: "JOIN THE TEAM", headline: "NOW\nHIRING", sub: "Baristas and a weekend cook",
    details: "Part time and full time\nApply in person or by message", notes: ["Paid training", "Shared tips", "Lunch on shift"],
    aside: "say hi at the counter", sticker: "HIRING", handle: "@yourteam", photos: ["team-office", "cafe-interior", "presenter"],
  },
  // Event posters
  {
    key: "late-market", title: "Late Market", category: "events", tags: ["market", "night", "event"],
    eyebrow: "NIGHT MARKET / AFTER DARK", headline: "LATE\nMARKET", sub: "Food stalls, records and lights",
    details: "Fridays 6 pm to midnight\nCar park behind the station", notes: ["Street food", "Records and prints", "Free entry"],
    aside: "bring cash", sticker: "FREE", handle: "@latemarket", photos: ["concert", "fruit", "city-street"],
  },
  {
    key: "live-set", title: "Live Tonight", category: "events", tags: ["gig", "music", "event"],
    eyebrow: "ONE NIGHT ONLY", headline: "LIVE\nTONIGHT", sub: "A full band set, doors at 8",
    details: "Saturday, doors 8 pm\nTickets at the door", notes: ["Support act at 8:30", "Main set at 9:30", "Bar open late"],
    aside: "standing room", sticker: "LIVE", handle: "@thevenue", photos: ["concert", "speaker", "city-street"],
  },
  {
    key: "film-club", title: "Film Night", category: "events", tags: ["film", "screening", "event"],
    eyebrow: "FILM CLUB / SCREENING", headline: "FILM\nNIGHT", sub: "A double bill under the arches",
    details: "Thursday, first film at 7 pm\nBring a cushion", notes: ["Popcorn at the door", "Short film first", "Talk after"],
    aside: "blankets provided", sticker: "ADMIT ONE", handle: "@filmclub", photos: ["arch-window", "couple-sunset", "city-street"],
  },
  {
    key: "run-club", title: "Run Club", category: "events", tags: ["running", "club", "event"],
    eyebrow: "RUN CLUB / ALL PACES", headline: "RUN\nCLUB", sub: "A 5 km loop, coffee after",
    details: "Every Sunday at 8 am\nMeet at the park gates", notes: ["All paces", "No sign-up", "Coffee after"],
    aside: "nobody gets left", sticker: "SUNDAY", handle: "@runclub", photos: ["forest-trail", "workout", "sunrise-mountains"],
  },
  // Invitations
  {
    key: "wedding", title: "Anna and Ravi", category: "invitations", tags: ["wedding", "invitation"],
    eyebrow: "TOGETHER WITH THEIR FAMILIES", headline: "ANNA\n& RAVI", wholeHeadline: true, sub: "invite you to their wedding",
    details: "Saturday 14 June at 4 pm\nThe Old Mill, Riverside", notes: ["Ceremony at 4", "Dinner at 6", "Dancing late"],
    aside: "please RSVP by May", sticker: "SAVE IT", handle: "RSVP by 1 May", photos: ["wedding-couple", "couple-sunset", "golden-hour"],
  },
  {
    key: "baby-shower", title: "Baby Shower", category: "invitations", tags: ["baby shower", "invitation"],
    eyebrow: "A LITTLE ONE IS COMING", headline: "BABY\nSHOWER", sub: "for Maya, with tea and cake",
    details: "Sunday 3 March at 2 pm\nAt our place", notes: ["Tea and cake", "Games at 3", "No gifts needed"],
    aside: "comfy shoes", sticker: "OH BABY", handle: "RSVP to Leela", photos: ["baby-toys", "family-lights", "tea-cup"],
  },
  {
    key: "dinner-party", title: "Come to Dinner", category: "invitations", tags: ["dinner", "party", "invitation"],
    eyebrow: "YOU'RE INVITED", headline: "COME TO\nDINNER", sub: "A long table and too much food",
    details: "Friday 8 November at 7:30 pm\nBring something to drink", notes: ["Drinks at 7:30", "Dinner at 8", "Dessert whenever"],
    aside: "dress: cosy", sticker: "RSVP", handle: "RSVP by Monday", photos: ["dinner-table", "plated-dish", "pasta-bowl"],
  },
  // Video thumbnails
  {
    key: "road-vlog", title: "Six Days, No Signal", category: "thumbnails", tags: ["thumbnail", "travel", "vlog"],
    eyebrow: "ROAD TRIP / PART 2", headline: "SIX DAYS\nNO SIGNAL", sub: "One tent, one car, no plan",
    details: "Road trip, part 2", notes: ["Day one", "Day three", "Day six"],
    aside: "we got lost twice", sticker: "PART 2", handle: "@yourchannel", photos: ["road-trip", "forest-trail", "mountain-lake"],
  },
  {
    key: "studio-tour", title: "My New Studio", category: "thumbnails", tags: ["thumbnail", "studio", "tour"],
    eyebrow: "STUDIO TOUR", headline: "MY NEW\nSTUDIO", sub: "Where everything gets made",
    details: "Studio tour", notes: ["The desk", "The shelves", "The light"],
    aside: "finally moved in", sticker: "TOUR", handle: "@yourchannel", photos: ["modern-building", "plants", "team-office"],
  },
  {
    key: "recipe", title: "One-Pan Pasta", category: "thumbnails", tags: ["thumbnail", "recipe", "cooking"],
    eyebrow: "15 MINUTE DINNER", headline: "ONE-PAN\nPASTA", sub: "No cream, one pan, done",
    details: "Recipe video", notes: ["Pasta", "Tomatoes", "Basil"],
    aside: "save the pasta water", sticker: "EASY", handle: "@yourchannel", photos: ["pasta-bowl", "plated-dish", "vegetables"],
  },
  {
    key: "podcast", title: "Why I Quit", category: "thumbnails", tags: ["thumbnail", "podcast", "interview"],
    eyebrow: "PODCAST / EPISODE 12", headline: "WHY I\nQUIT", sub: "A long talk about starting over",
    details: "Episode 12", notes: ["The job", "The leap", "The year after"],
    aside: "full episode out now", sticker: "EP 12", handle: "@yourpodcast", photos: ["podcast-mic", "speaker", "presenter"],
  },
  // Quotes and tips
  {
    key: "slow-down", title: "Slow Down", category: "quotes-tips", tags: ["quote", "rest", "note to self"],
    eyebrow: "NOTE TO SELF", headline: "SLOW\nDOWN", sub: "Most things can wait until Monday.",
    details: "Save this for a busy week", notes: ["Close the laptop", "Walk without a podcast", "Eat sitting down"],
    aside: "the hard part", sticker: "READ ME", handle: "@yourname", photos: ["golden-hour", "tea-cup", "books"],
  },
  {
    key: "make-things", title: "Make Things", category: "quotes-tips", tags: ["quote", "making", "creativity"],
    eyebrow: "A REMINDER", headline: "MAKE\nTHINGS", sub: "Finished beats perfect, every time.",
    details: "Pin it above the desk", notes: ["Start small", "Share it on Friday", "Keep a notebook"],
    aside: "even ugly ones", sticker: "DO IT", handle: "@yourname", photos: ["portrait-bw", "books", "modern-building"],
  },
  {
    key: "study-notes", title: "Study Notes", category: "quotes-tips", tags: ["tips", "study", "students"],
    eyebrow: "THREE HABITS THAT STICK", headline: "STUDY\nNOTES", sub: "Small habits, better exam weeks",
    details: "Save for exam season", notes: ["25 minutes on, 5 off", "Teach it out loud", "Sleep before exams"],
    aside: "it works", sticker: "TIPS", handle: "@yourname", photos: ["books", "coffee-cup", "team-office"],
  },
  // Celebrations
  {
    key: "birthday", title: "Birthday Party", category: "celebrations", tags: ["birthday", "party", "kids"],
    eyebrow: "IT'S A PARTY", headline: "BIRTHDAY\nGIRL", sub: "Cake, balloons and everyone we love",
    details: "Saturday from 3 pm\nIn the back garden", notes: ["Cake at 4", "Games all day", "Bring a jumper"],
    aside: "she picked the cake", sticker: "YAY", handle: "@yourfamily", photos: ["birthday-child", "family-lights", "kid-balloons"],
  },
  {
    key: "graduation", title: "We Did It", category: "celebrations", tags: ["graduation", "celebration"],
    eyebrow: "GRADUATION DAY", headline: "WE\nDID IT", sub: "Four years, one very good day",
    details: "Celebration lunch after the ceremony\nEveryone welcome", notes: ["Ceremony", "Photos", "Lunch"],
    aside: "caps in the air", sticker: "GRAD", handle: "@yourname", photos: ["graduate", "family-lights", "golden-hour"],
  },
  {
    key: "anniversary", title: "Ten Years", category: "celebrations", tags: ["anniversary", "love", "celebration"],
    eyebrow: "HAPPY ANNIVERSARY", headline: "TEN\nYEARS", sub: "Of you, me and the dog",
    details: "Same beach, same sunset\nStill the best decision", notes: ["First date", "First flat", "Ten years"],
    aside: "here's to ten more", sticker: "10", handle: "@us", photos: ["couple-sunset", "wedding-couple", "beach-day"],
  },
  // Photo posts and recaps
  {
    key: "summer-dump", title: "Summer Dump", category: "photo-posts", tags: ["photo dump", "summer", "recap"],
    eyebrow: "CAMERA ROLL / AUGUST", headline: "SUMMER\nDUMP", sub: "Salt, sun, too many photos",
    details: "A week by the sea\nNo plans, no alarms", notes: ["Day one: rain", "Day two: sea", "Day three: more sea"],
    aside: "best week", sticker: "AUG", handle: "@yourname", photos: ["beach-day", "sea-swim", "ocean-waves"],
  },
  {
    key: "mountain-week", title: "Up High", category: "photo-posts", tags: ["photo dump", "mountains", "travel"],
    eyebrow: "A WEEK IN THE ALPS", headline: "UP\nHIGH", sub: "Thin air and very big views",
    details: "Lakes, peaks and one blister\nWould do it again", notes: ["Lake swim", "Summit day", "Rest day"],
    aside: "legs still hurt", sticker: "ALPS", handle: "@yourname", photos: ["mountain-lake", "snowy-peaks", "sunrise-mountains"],
  },
  {
    key: "city-walk", title: "City Walk", category: "photo-posts", tags: ["photo dump", "city", "walk"],
    eyebrow: "SUNDAY / ON FOOT", headline: "CITY\nWALK", sub: "Twelve kilometres and no plan",
    details: "Old town to the river\nCoffee stops included", notes: ["Old town", "The arches", "The river"],
    aside: "found a new cafe", sticker: "12 KM", handle: "@yourname", photos: ["city-street", "modern-building", "arch-window"],
  },
  {
    key: "desert-days", title: "Desert Days", category: "photo-posts", tags: ["photo dump", "desert", "travel"],
    eyebrow: "ROAD NOTES / THE DUNES", headline: "DESERT\nDAYS", sub: "Sand in everything, no regrets",
    details: "Three nights under the stars\nOne very long drive", notes: ["Sunrise", "Dunes", "Stars"],
    aside: "still finding sand", sticker: "HOT", handle: "@yourname", photos: ["desert-dunes", "road-trip", "golden-hour"],
  },
];

/** Everything a layout needs to place one design. */
interface Ctx {
  W: number;
  H: number;
  /** Scale from the 1080 px reference width. */
  u: number;
  m: number;
  /** Left edge of grid column i (0 to 11) and the width of n columns. */
  c: (i: number) => number;
  s: (n: number) => number;
  p: Palette;
  t: Pairing;
  k: Copy;
  texture: TextureKind;
}

function context(format: Format, p: Palette, t: Pairing, k: Copy, texture: TextureKind): Ctx {
  const { width: W, height: H } = FORMATS[format];
  const u = W / 1080;
  const m = Math.round(72 * u);
  const g = 24 * u;
  const colW = (W - 2 * m - 11 * g) / 12;
  return { W, H, u, m, c: (i) => round(m + i * (colW + g)), s: (n) => round(n * colW + (n - 1) * g), p, t, k, texture };
}

/** Whole pixels, so boxes that meet the page edge end exactly on it. */
const box = (b: Box): Box => ({ ...b, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) });
const px = (n: number) => Math.round(n);

function mix(a: string, b: string, t: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(ch(a, i) * (1 - t) + ch(b, i) * t).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/** Text on tape, torn paper and photo cards. */
const onPaper = (x: Ctx) => (x.p.dark ? x.p.ground : x.p.ink);

const SMALL_WORDS = new Set(["a", "and", "at", "in", "of", "on", "the", "to"]);
function titleCase(s: string): string {
  let first = true;
  return s
    .split("\n")
    .map((line) =>
      line
        .split(" ")
        .map((w) => {
          const lower = w.toLowerCase();
          const out = !first && SMALL_WORDS.has(lower) ? lower : lower.charAt(0).toUpperCase() + lower.slice(1);
          first = false;
          return out;
        })
        .join(" "),
    )
    .join("\n");
}

const oneLine = (s: string) => s.replaceAll("\n", " ");

interface Measured {
  content: string;
  size: number;
  h: number;
  /** Estimated width of the longest line. */
  w: number;
}

/** Sizes display type to fill `width` (capped at `max`), from the face's average glyph width. */
function measure(x: Ctx, content: string, width: number, max: number, keepCase = false): Measured {
  const d = x.t.display;
  const cased = keepCase ? content : d.upper ? content.toUpperCase() : titleCase(content);
  const lines = cased.split("\n");
  const longest = Math.max(...lines.map((l) => l.length));
  const size = px(Math.min(max, width / (longest * d.width * 1.06)));
  return { content: cased, size, h: Math.ceil(lines.length * size * d.lineHeight + size * 0.12), w: longest * d.width * size };
}

function display(x: Ctx, id: string, name: string, m: Measured, at: { x: number; y: number; w: number; rotation?: number }, o: { color?: string; align?: TextNode["align"]; blend?: BlendMode } = {}): TextNode {
  const d = x.t.display;
  const node = text(id, name, m.content, box({ ...at, h: m.h }), {
    family: d.family,
    weight: d.weight,
    italic: d.italic,
    size: m.size,
    color: o.color ?? x.p.ink,
    align: o.align,
    lineHeight: d.lineHeight,
  });
  return o.blend ? { ...node, blend: o.blend } : node;
}

type TextOpts = { color?: string; align?: TextNode["align"] };

function label(x: Ctx, id: string, name: string, content: string, b: Box, size: number, o: TextOpts = {}): TextNode {
  const l = x.t.label;
  return text(id, name, content, box(b), { family: l.family, weight: l.weight, size: px(size), color: o.color ?? x.p.ink, align: o.align, lineHeight: 1.4, letterSpacing: px(l.tracking * x.u) });
}

function serif(x: Ctx, id: string, name: string, content: string, b: Box, size: number, o: TextOpts = {}): TextNode {
  const s = x.t.serif;
  return text(id, name, content, box(b), { family: s.family, weight: s.weight, italic: s.italic, size: px(size), color: o.color ?? x.p.ink, align: o.align, lineHeight: 1.15 });
}

function hand(x: Ctx, id: string, name: string, content: string, b: Box, size: number, o: TextOpts = {}): TextNode {
  return text(id, name, content, box(b), { family: "Caveat", weight: 700, size: px(size), color: o.color ?? x.p.mark, align: o.align, lineHeight: 1.05 });
}

/** A short sticker word, sized to its box. Kept in capitals as written ("4 PM", "12 KM"), whatever the pairing. */
function sticker(x: Ctx, id: string, b: Box, color: string): TextNode {
  const m = measure(x, x.k.sticker, b.w * 0.86, b.h * 0.9, true);
  return display(x, id, "Sticker text", m, { x: b.x, y: b.y + (b.h - m.h) / 2, w: b.w, rotation: b.rotation }, { color, align: "center" });
}

const pic = (x: Ctx, id: string, b: Box, shape: "rect" | "ellipse" | "arch" = "rect", filters: Partial<Filters> = x.p.film) => treated(photo(id, "Photo", box(b), shape), filters);
const block = (id: string, b: Box, color: string) => rect(id, "Colour block", box(b), solid(color));
const disc = (id: string, b: Box, color: string) => ellipse(id, "Sticker", box(b), solid(color));

function tape(x: Ctx, id: string, cx: number, cy: number, w: number, rotation: number, color = x.p.a2): ShapeNode {
  const h = w * 0.24;
  return piece(id, "Tape", box({ x: cx - w / 2, y: cy - h / 2, w, h, rotation, opacity: 0.88 }), path(WASHI_PATH), solid(color));
}

function paper(x: Ctx, id: string, name: string, d: string, b: Box, color = x.p.paper): ShapeNode {
  return piece(id, name, box(b), path(d), solid(color), { texture: { kind: "paper", color: mix(color, onPaper(x), 0.4), scale: 1 } });
}

function pen(id: string, name: string, b: Box, d: string, color: string, width: number, flip = false): ShapeNode {
  return piece(id, name, box(b), path(d), null, { stroke: { color, width: round(width) }, flip });
}

function stamp(x: Ctx, id: string, b: Box, color: string): ShapeNode {
  return piece(id, "Stamp ring", box(b), { kind: "ellipse" }, null, { stroke: { color, width: round(6 * x.u), dash: "dashed" } });
}

/** A photo on a white card (a polaroid), rotated about its own centre with the photo and caption turning with it. */
function card(x: Ctx, id: string, cx: number, cy: number, w: number, rotation: number, caption?: string): Node[] {
  const h = w * 1.2;
  const inset = w * 0.06;
  const side = w - inset * 2;
  const rad = (rotation * Math.PI) / 180;
  const place = (dy: number) => ({ x: cx - dy * Math.sin(rad), y: cy + dy * Math.cos(rad) });
  const pc = place(-h / 2 + inset + side / 2);
  const nodes: Node[] = [
    rect(`${id}-card`, "Photo card", box({ x: cx - w / 2, y: cy - h / 2, w, h, rotation }), solid(x.p.paper)),
    pic(x, `${id}-photo`, { x: pc.x - side / 2, y: pc.y - side / 2, w: side, h: side, rotation }),
  ];
  if (caption) {
    const strip = h - inset - side;
    const cc = place(h / 2 - strip / 2);
    nodes.push(hand(x, `${id}-caption`, "Caption", caption, { x: cc.x - w * 0.42, y: cc.y - strip * 0.4, w: w * 0.84, h: strip * 0.8, rotation }, Math.min(46 * x.u, strip * 0.42), { align: "center", color: onPaper(x) }));
  }
  return nodes;
}

/** The texture layer every design ends with: multiplied on light grounds, screened in the ink colour on dark ones. */
function grit(x: Ctx): ShapeNode {
  const strength: Record<TextureKind, number> = {
    grain: 0.16,
    halftone: 0.1,
    paper: 0.18,
    scanlines: 0.08,
    linen: 0.14,
    stipple: 0.14,
    contour: 0.12,
    wood: 0.14,
    terrazzo: 0.12,
    "noise-heavy": 0.2,
  };
  const opacity = round(strength[x.texture] * (x.p.dark ? 0.6 : 1));
  return textureLayer("texture", x.texture, x.p.ink, opacity, { w: x.W, h: x.H }, x.p.dark ? "screen" : "multiply");
}

// Layouts. Each returns its layers back to front, without the texture; photo frames take the copy's photos in order.

/** Margin notes: a photo with numbered notes in the right column and the headline on a torn strip. Off: a ticket runs off the page. */
function notes(x: Ctx): Node[] {
  const { W, H, u, m, c, s, p, k } = x;
  const hd = measure(x, oneLine(k.headline), s(12), Math.min(170 * u, H * 0.13));
  const detailsY = H - m - 64 * u;
  const subY = detailsY - 20 * u - 54 * u;
  const headY = subY - 18 * u - hd.h;
  const top = m + 64 * u;
  const ph = headY - 28 * u - top;
  const asideY = top + Math.max(450 * u, ph * 0.6);
  const ticket = { x: W - m - 150 * u, y: detailsY - 60 * u, w: 300 * u, h: 132 * u, rotation: -7 };
  return [
    block("block", { x: c(0) + 32 * u, y: top + 32 * u, w: s(8), h: ph }, p.a1),
    pic(x, "photo", { x: c(0), y: top, w: s(8), h: ph }),
    tape(x, "tape-1", c(0) + 30 * u, top + 8 * u, 200 * u, -38),
    tape(x, "tape-2", c(0) + s(8) - 24 * u, top + 4 * u, 170 * u, 32),
    label(x, "eyebrow", "Eyebrow", k.eyebrow, { x: c(0), y: m, w: s(8), h: 30 * u }, 18 * u),
    label(x, "handle", "Handle", k.handle, { x: c(8), y: m, w: s(4), h: 30 * u }, 18 * u, { align: "right" }),
    ...k.notes.flatMap((note, i) => {
      const y = top + 40 * u + i * 140 * u;
      return [
        label(x, `note-${i + 1}-number`, "Note number", `0${i + 1}`, { x: c(9), y, w: s(3), h: 26 * u }, 16 * u, { color: p.mark }),
        label(x, `note-${i + 1}`, "Note", note, { x: c(9), y: y + 30 * u, w: s(3), h: 84 * u }, 19 * u),
      ];
    }),
    // In ink: the arrow crosses the accent block, where the accent colour would vanish.
    pen("arrow", "Pen arrow", { x: c(8) - 40 * u, y: asideY - 84 * u, w: 110 * u, h: 80 * u }, PEN_ARROW_PATH, p.ink, 5 * u, true),
    hand(x, "aside", "Hand note", k.aside, { x: c(8) + 10 * u, y: asideY, w: s(4), h: 100 * u, rotation: -5 }, 46 * u),
    paper(x, "strip", "Torn paper", TORN_STRIP_PATH, { x: c(0) - 36 * u, y: headY - 26 * u, w: s(12) + 72 * u, h: hd.h + 52 * u, rotation: -1.2 }),
    display(x, "headline", "Headline", hd, { x: c(0), y: headY, w: s(12), rotation: -1.2 }, { color: onPaper(x) }),
    serif(x, "sub", "Subhead", k.sub, { x: c(0), y: subY, w: s(9), h: 54 * u }, 40 * u),
    label(x, "details", "Details", k.details, { x: c(0), y: detailsY, w: s(7), h: 64 * u }, 19 * u),
    piece("ticket", "Ticket stub", box(ticket), path(TICKET_PATH), solid(p.a1), { texture: { kind: "grain", color: mix(p.a1, p.onA1, 0.5), scale: 1 } }),
    sticker(x, "sticker", { x: ticket.x + 40 * u, y: ticket.y + 24 * u, w: Math.min(170 * u, W - ticket.x - 44 * u), h: 84 * u, rotation: -7 }, p.onA1),
  ];
}

/** Type cut by a photo: the photo covers the lower part of the headline. Off: a second photo hangs off the grid. */
function cutout(x: Ctx): Node[] {
  const { W, H, u, m, c, s, p, k } = x;
  const hd = measure(x, k.headline, s(12), Math.min(400 * u, H * 0.24));
  const headY = m + 56 * u;
  const photoY = k.wholeHeadline ? headY + hd.h + 24 * u : headY + hd.h * 0.74;
  const ph = H - m - 180 * u - photoY;
  const left = c(3);
  const cw = 300 * u;
  const cardCx = W - m - cw / 2;
  const cardCy = photoY + ph - 60 * u;
  const asideY = Math.max(photoY + ph * 0.3, headY + hd.h + 24 * u);
  return [
    label(x, "eyebrow", "Eyebrow", k.eyebrow, { x: c(0), y: m, w: s(7), h: 30 * u }, 18 * u),
    label(x, "handle", "Handle", k.handle, { x: c(7), y: m, w: s(5), h: 30 * u }, 18 * u, { align: "right" }),
    display(x, "headline", "Headline", hd, { x: c(0), y: headY, w: s(12) }),
    block("block", { x: left - 40 * u, y: photoY + 40 * u, w: W - left, h: ph }, p.a1),
    pic(x, "photo", { x: left, y: photoY, w: W - left, h: ph }),
    hand(x, "aside", "Hand note", k.aside, { x: c(0), y: asideY, w: left - c(0) - 56 * u, h: 120 * u, rotation: -7 }, 44 * u, { color: p.ink }),
    pen("arrow", "Pen arrow", { x: c(0) + 20 * u, y: asideY + 130 * u, w: 150 * u, h: 100 * u }, PEN_ARROW_PATH, p.mark, 5 * u),
    ...card(x, "card", cardCx, cardCy, cw, 5),
    tape(x, "tape", cardCx, cardCy - cw * 0.6, 160 * u, -4),
    stamp(x, "ring", { x: W - m - 210 * u, y: m + 40 * u, w: 210 * u, h: 210 * u, rotation: -12 }, p.mark),
    sticker(x, "sticker", { x: W - m - 195 * u, y: m + 85 * u, w: 180 * u, h: 120 * u, rotation: -12 }, p.mark),
    serif(x, "sub", "Subhead", k.sub, { x: c(0), y: H - m - 128 * u, w: s(7), h: 54 * u }, 40 * u),
    label(x, "details", "Details", k.details, { x: c(0), y: H - m - 62 * u, w: s(7), h: 62 * u }, 19 * u),
  ];
}

/** Riso overprint: the headline in two offset ink plates over a duotone photo. Off: the disc sits off the photo's centre. */
function overprint(x: Ctx): Node[] {
  const { W, H, u, m, c, s, p, k } = x;
  const hd = measure(x, k.headline, s(12) - 16 * u, Math.min(380 * u, H * 0.23));
  const headY = m + 60 * u;
  const blend: BlendMode = p.dark ? "screen" : "multiply";
  const duo = { duotone: p.dark ? { light: p.a1, dark: p.ground } : { light: p.paper, dark: p.ink }, contrast: 0.1 };
  const photoY = headY + hd.h - 30 * u;
  const ph = H - m - 160 * u - photoY;
  const small = s(4);
  const tag = { x: W - m - 230 * u, y: photoY + ph - 50 * u, w: 220 * u, h: 84 * u, rotation: 4 };
  return [
    label(x, "eyebrow", "Eyebrow", k.eyebrow, { x: c(0), y: m, w: s(7), h: 30 * u }, 18 * u),
    label(x, "handle", "Handle", k.handle, { x: c(7), y: m, w: s(5), h: 30 * u }, 18 * u, { align: "right" }),
    disc("disc", { x: c(2), y: photoY + ph * 0.3, w: s(5), h: s(5) }, p.a2),
    pic(x, "photo", { x: c(4), y: photoY, w: s(8), h: ph }, "rect", duo),
    display(x, "plate-a", "Display type, first plate", hd, { x: c(0), y: headY, w: s(12) - 16 * u, rotation: -3 }, { color: p.a1, blend }),
    display(x, "plate-b", "Display type, second plate", hd, { x: c(0) + 10 * u, y: headY + 8 * u, w: s(12) - 16 * u, rotation: -3 }, { color: p.dark ? p.a2 : p.ink, blend }),
    hand(x, "aside", "Hand note", k.aside, { x: c(0), y: photoY + 30 * u, w: s(4) - 20 * u, h: 110 * u, rotation: -6 }, 44 * u),
    pic(x, "photo-small", { x: c(0), y: H - m - small, w: small, h: small }, "ellipse", duo),
    piece("sparkle", "Sparkle", box({ x: c(0) + small - 70 * u, y: H - m - small - 20 * u, w: 90 * u, h: 90 * u }), path(SPARKLE_PATH), solid(p.a1)),
    block("tag", tag, p.a1),
    sticker(x, "sticker", { ...tag, x: tag.x + 10 * u, w: tag.w - 20 * u }, p.onA1),
    serif(x, "sub", "Subhead", k.sub, { x: c(5), y: H - m - 126 * u, w: s(7), h: 54 * u }, 38 * u, { align: "right" }),
    label(x, "details", "Details", k.details, { x: c(5), y: H - m - 62 * u, w: s(7), h: 62 * u }, 18 * u, { align: "right" }),
  ];
}

/** An off-axis centre stack under an arch photo. Off: a sparkle lands on the first word. */
function stack(x: Ctx): Node[] {
  const { W, H, u, m, c, s, p, k } = x;
  const axis = round(W * 0.56);
  const hd = measure(x, k.headline, s(10), Math.min(190 * u, H * 0.13));
  const detailsY = H - m - 60 * u;
  const scribY = detailsY - 40 * u - 46 * u;
  const subY = scribY - 10 * u - 54 * u;
  const headY = subY - 16 * u - hd.h;
  const top = m + 64 * u;
  const ah = headY - 40 * u - top;
  const aw = Math.min(s(H / W > 1.5 ? 7 : 5), ah * 0.78);
  const asideW = axis - aw / 2 - c(0) - 24 * u;
  const ring = { x: axis + aw / 2 + 10 * u, y: top + ah * 0.12, w: 180 * u, h: 180 * u, rotation: -14 };
  return [
    label(x, "eyebrow", "Eyebrow", k.eyebrow, { x: c(0), y: m, w: s(7), h: 30 * u }, 18 * u),
    label(x, "handle", "Handle", k.handle, { x: c(7), y: m, w: s(5), h: 30 * u }, 18 * u, { align: "right" }),
    piece("block", "Colour block", box({ x: axis - aw / 2 + 26 * u, y: top + 26 * u, w: aw, h: ah }), path(ARCH), solid(p.a1)),
    pic(x, "photo", { x: axis - aw / 2, y: top, w: aw, h: ah }, "arch"),
    hand(x, "aside", "Hand note", k.aside, { x: c(0), y: top + ah * 0.5, w: asideW, h: 110 * u, rotation: -7 }, 44 * u),
    pen("arrow", "Pen arrow", { x: c(0) + asideW * 0.4, y: top + ah * 0.5 - 90 * u, w: 120 * u, h: 80 * u }, PEN_ARROW_PATH, p.mark, 5 * u),
    stamp(x, "ring", ring, p.mark),
    sticker(x, "sticker", { x: ring.x + 10 * u, y: ring.y + 30 * u, w: ring.w - 20 * u, h: ring.h - 60 * u, rotation: -14 }, p.mark),
    display(x, "headline", "Headline", hd, { x: axis - s(10) / 2, y: headY, w: s(10) }, { align: "center" }),
    piece("sparkle", "Sparkle", box({ x: axis - Math.min(hd.w, s(10)) / 2 - 34 * u, y: headY - 34 * u, w: 72 * u, h: 72 * u }), path(SPARKLE_PATH), solid(p.mark)),
    serif(x, "sub", "Subhead", k.sub, { x: axis - s(8) / 2, y: subY, w: s(8), h: 54 * u }, 40 * u, { align: "center" }),
    pen("underline", "Pen underline", { x: axis - 170 * u, y: scribY, w: 340 * u, h: 46 * u }, SCRIBBLE_PATH, p.mark, 4 * u),
    label(x, "details", "Details", k.details, { x: axis - s(8) / 2, y: detailsY, w: s(8), h: 60 * u }, 18 * u, { align: "center" }),
  ];
}

/** Three editorial bands with a full-bleed photo in the middle. Off: the sticker crosses two bands. */
function bands(x: Ctx): Node[] {
  const { W, H, u, m, c, s, p, k } = x;
  const hd = measure(x, oneLine(k.headline), s(12), Math.min(170 * u, H * 0.11));
  const photoY = m + 46 * u + hd.h + 40 * u;
  const lower = 40 * u + 54 * u + 26 * u + 88 * u + 26 * u + 62 * u + m;
  const ph = H - photoY - lower;
  const edge = photoY + ph;
  const subY = edge + 40 * u;
  const notesY = subY + 54 * u + 26 * u;
  const scrap = { x: W - m - 320 * u, y: photoY + 30 * u, w: 320 * u, h: 140 * u, rotation: 4 };
  return [
    label(x, "eyebrow", "Eyebrow", k.eyebrow, { x: c(0), y: m, w: s(8), h: 30 * u }, 18 * u),
    label(x, "handle", "Handle", k.handle, { x: c(8), y: m, w: s(4), h: 30 * u }, 18 * u, { align: "right" }),
    display(x, "headline", "Headline", hd, { x: c(0), y: m + 46 * u, w: s(12) }),
    pic(x, "photo", { x: 0, y: photoY, w: W, h: ph }),
    tape(x, "tape", c(0) + 90 * u, photoY, 200 * u, -8),
    paper(x, "scrap", "Torn paper", TORN_SCRAP_PATH, scrap),
    hand(x, "aside", "Hand note", k.aside, { x: scrap.x + 24 * u, y: scrap.y + 22 * u, w: scrap.w - 48 * u, h: scrap.h - 44 * u, rotation: 4 }, 42 * u, { color: onPaper(x), align: "center" }),
    block("band", { x: 0, y: edge, w: W, h: H - edge }, p.a1),
    piece("band-edge", "Torn edge", box({ x: -20 * u, y: edge - 34 * u, w: W + 40 * u, h: 70 * u }), path(TORN_STRIP_PATH), solid(p.a1)),
    serif(x, "sub", "Subhead", k.sub, { x: c(0), y: subY, w: s(8), h: 54 * u }, 40 * u, { color: p.onA1 }),
    ...k.notes.map((note, i) => label(x, `note-${i + 1}`, "Note", `0${i + 1} / ${note}`, { x: c(i * 4), y: notesY, w: s(4) - 8 * u, h: 88 * u }, 19 * u, { color: p.onA1 })),
    label(x, "details", "Details", k.details, { x: c(0), y: H - m - 62 * u, w: s(8), h: 62 * u }, 18 * u, { color: p.onA1 }),
    disc("disc", { x: W - m - 230 * u, y: edge - 115 * u, w: 230 * u, h: 230 * u }, p.a2),
    sticker(x, "sticker", { x: W - m - 215 * u, y: edge - 60 * u, w: 200 * u, h: 120 * u, rotation: -10 }, p.onA2),
  ];
}

/** A scrapbook cluster of photo cards over a torn scrap, the headline below. Off: a pen star overlaps the first card's edge. */
function scrapbook(x: Ctx): Node[] {
  const { W, H, u, m, c, s, p, k } = x;
  const hd = measure(x, k.headline, s(9), Math.min(200 * u, H * 0.13));
  const detailsY = H - m - 62 * u;
  const headY = detailsY - 26 * u - hd.h;
  const top = m + 56 * u;
  const area = headY - 50 * u - top;
  const w1 = Math.min((area * 0.8) / 1.2, W * 0.52);
  const w2 = Math.min((area * 0.66) / 1.2, W * 0.42);
  const c1 = { x: c(0) + w1 / 2 + 6 * u, y: top + (w1 * 1.2) / 2 };
  const c2 = { x: W - m - w2 / 2 - 6 * u, y: top + area - (w2 * 1.2) / 2 };
  const third = H / W > 1.3;
  const w3 = W * 0.3;
  const c3 = { x: W - m - w3 / 2 - 20 * u, y: top + (w3 * 1.2) / 2 };
  const ring = { x: c(9), y: headY - 10 * u, w: s(3), h: s(3), rotation: -10 };
  return [
    label(x, "eyebrow", "Eyebrow", k.eyebrow, { x: c(0), y: m, w: s(8), h: 30 * u }, 18 * u),
    paper(x, "scrap", "Torn paper", TORN_SCRAP_PATH, { x: c(3), y: top + area * 0.15, w: s(8), h: area * 0.7, rotation: 4 }, p.a2),
    ...(third ? [...card(x, "card-3", c3.x, c3.y, w3, 3), tape(x, "tape-3", c3.x, c3.y - w3 * 0.6, 150 * u, 6, p.a1)] : []),
    ...card(x, "card-1", c1.x, c1.y, w1, -5),
    tape(x, "tape-1", c1.x - w1 * 0.05, c1.y - w1 * 0.6, 190 * u, -2, p.a1),
    pen("star", "Pen star", { x: c1.x + w1 / 2 - 60 * u, y: c1.y - w1 * 0.6 - 30 * u, w: 110 * u, h: 110 * u, rotation: 8 }, PEN_STAR_PATH, p.mark, 5 * u),
    ...card(x, "card-2", c2.x, c2.y, w2, 6, k.aside),
    tape(x, "tape-2", c2.x + w2 * 0.1, c2.y - w2 * 0.6, 170 * u, 10, p.a1),
    display(x, "headline", "Headline", hd, { x: c(0), y: headY, w: s(9) }),
    stamp(x, "ring", ring, p.mark),
    sticker(x, "sticker", { x: ring.x + 10 * u, y: ring.y + ring.h * 0.2, w: ring.w - 20 * u, h: ring.h * 0.6, rotation: -10 }, p.mark),
    label(x, "details", "Details", k.details, { x: c(0), y: detailsY, w: s(8), h: 62 * u }, 18 * u),
    label(x, "handle", "Handle", k.handle, { x: c(8), y: detailsY + 30 * u, w: s(4), h: 30 * u }, 18 * u, { align: "right" }),
  ];
}

/** A colour half and a photo half, with the headline on torn paper across the seam. Off: tape runs down the seam. */
function split(x: Ctx): Node[] {
  const { W, H, u, m, c, s, p, k } = x;
  const half = round(W * 0.5);
  const hd = measure(x, H / W < 1.2 ? oneLine(k.headline) : k.headline, s(12) - 20 * u, Math.min(260 * u, H * 0.17));
  const notesEnd = m + 80 * u + 3 * 110 * u + 30 * u;
  const headY = Math.max(H * 0.56 - hd.h / 2, notesEnd);
  const scrap = { x: half + 60 * u, y: m + 30 * u, w: 340 * u, h: 150 * u, rotation: 5 };
  return [
    block("block", { x: 0, y: 0, w: half, h: H }, p.a1),
    pic(x, "photo", { x: half, y: 0, w: W - half, h: H }),
    label(x, "eyebrow", "Eyebrow", k.eyebrow, { x: c(0), y: m, w: s(5), h: 30 * u }, 18 * u, { color: p.onA1 }),
    ...k.notes.map((note, i) => label(x, `note-${i + 1}`, "Note", `0${i + 1}  ${note}`, { x: c(0), y: m + 80 * u + i * 110 * u, w: s(5), h: 90 * u }, 20 * u, { color: p.onA1 })),
    paper(x, "scrap", "Torn paper", TORN_SCRAP_PATH, scrap),
    hand(x, "aside", "Hand note", k.aside, { x: scrap.x + 24 * u, y: scrap.y + 22 * u, w: scrap.w - 48 * u, h: scrap.h - 44 * u, rotation: 5 }, 42 * u, { color: onPaper(x), align: "center" }),
    tape(x, "tape", half, m + 250 * u, 220 * u, 84),
    paper(x, "strip", "Torn paper", TORN_STRIP_PATH, { x: -30 * u, y: headY - 30 * u, w: W + 60 * u, h: hd.h + 60 * u, rotation: -2 }),
    display(x, "headline", "Headline", hd, { x: c(0), y: headY, w: s(12) - 20 * u, rotation: -2 }, { color: onPaper(x) }),
    serif(x, "sub", "Subhead", k.sub, { x: c(0), y: headY + hd.h + 60 * u, w: s(5), h: 100 * u }, 36 * u, { color: p.onA1 }),
    label(x, "details", "Details", k.details, { x: c(0), y: H - m - 62 * u, w: s(5), h: 62 * u }, 17 * u, { color: p.onA1 }),
    disc("disc", { x: W - m - 220 * u, y: H - m - 240 * u, w: 220 * u, h: 220 * u }, p.a2),
    sticker(x, "sticker", { x: W - m - 205 * u, y: H - m - 190 * u, w: 190 * u, h: 120 * u, rotation: 8 }, p.onA2),
  ];
}

/** A photo over a big ticket stub that holds the type. Off: the sticker disc hangs over the ticket's top edge. */
function stub(x: Ctx): Node[] {
  const { W, H, u, m, c, s, p, k } = x;
  const hd = measure(x, k.headline, s(10), Math.min(220 * u, H * 0.13));
  const inside = 50 * u + 30 * u + 16 * u + hd.h + 24 * u + 4 * u + 28 * u + 100 * u + 50 * u;
  const ph = H - 2 * m - inside + 50 * u;
  const ticketY = m + ph - 50 * u;
  const headY = ticketY + 96 * u;
  const lineY = headY + hd.h + 24 * u;
  const tapeBox = { x: m + 40 * u, y: m + 30 * u, w: 340 * u, h: 86 * u, rotation: -4 };
  return [
    block("block", { x: m + 30 * u, y: m + 30 * u, w: W - 2 * m, h: ph }, p.a2),
    pic(x, "photo", { x: m, y: m, w: W - 2 * m, h: ph }),
    piece("tape", "Tape", box({ ...tapeBox, opacity: 0.94 }), path(WASHI_PATH), solid(p.paper)),
    hand(x, "aside", "Hand note", k.aside, { x: tapeBox.x + 30 * u, y: tapeBox.y + 8 * u, w: tapeBox.w - 60 * u, h: tapeBox.h - 16 * u, rotation: -4 }, 38 * u, { color: onPaper(x), align: "center" }),
    paper(x, "ticket", "Ticket stub", TICKET_PATH, { x: m - 10 * u, y: ticketY, w: W - 2 * m + 20 * u, h: H - m - ticketY }),
    label(x, "eyebrow", "Eyebrow", k.eyebrow, { x: c(1), y: ticketY + 50 * u, w: s(10), h: 30 * u }, 18 * u, { color: onPaper(x) }),
    display(x, "headline", "Headline", hd, { x: c(1), y: headY, w: s(10) }, { color: onPaper(x) }),
    piece("rule", "Dashed rule", box({ x: c(1), y: lineY, w: s(10), h: 4 * u }), path("M0 0.5 L1 0.5"), null, { stroke: { color: onPaper(x), width: round(3 * x.u), dash: "dashed" } }),
    serif(x, "sub", "Subhead", k.sub, { x: c(1), y: lineY + 28 * u, w: s(5), h: 100 * u }, 34 * u, { color: onPaper(x) }),
    label(x, "details", "Details", k.details, { x: c(6) + 12 * u, y: lineY + 30 * u, w: s(5) - 12 * u, h: 90 * u }, 17 * u, { color: onPaper(x) }),
    disc("disc", { x: W - m - 230 * u, y: ticketY - 120 * u, w: 210 * u, h: 210 * u }, p.a1),
    sticker(x, "sticker", { x: W - m - 220 * u, y: ticketY - 75 * u, w: 190 * u, h: 120 * u, rotation: -16 }, p.onA1),
    piece("asterisk", "Asterisk", box({ x: W - m - 60 * u, y: ticketY - 150 * u, w: 70 * u, h: 70 * u }), path(ASTERISK_PATH), null, { stroke: { color: p.paper, width: round(8 * u) } }),
  ];
}

// Thumbnails (1280 × 720): big type on the left, the photo on the right.

/** The headline on torn paper running into a full-height photo. */
function wideCutout(x: Ctx): Node[] {
  const { W, H, u, m, p, k } = x;
  const left = round(W * 0.42);
  const hd = measure(x, k.headline, W * 0.6 - m, H * 0.3);
  const headY = H * 0.16;
  const scrap = { x: W - 50 * u - 320 * u, y: H - 50 * u - 120 * u, w: 320 * u, h: 120 * u, rotation: -4 };
  return [
    block("block", { x: 0, y: H * 0.62, w: left + 40 * u, h: H * 0.38 }, p.a1),
    pic(x, "photo", { x: left, y: 0, w: W - left, h: H }),
    paper(x, "strip", "Torn paper", TORN_STRIP_PATH, { x: -20 * u, y: headY - 26 * u, w: W * 0.68, h: hd.h + 52 * u, rotation: -2 }),
    display(x, "headline", "Headline", hd, { x: m, y: headY, w: W * 0.6 - m, rotation: -2 }, { color: onPaper(x) }),
    label(x, "eyebrow", "Eyebrow", k.eyebrow, { x: m, y: 40 * u, w: left - m, h: 30 * u }, 18 * u),
    serif(x, "sub", "Subhead", k.sub, { x: m, y: H - m - 40 * u, w: left - m, h: 54 * u }, 34 * u, { color: p.onA1 }),
    disc("disc", { x: W - 50 * u - 190 * u, y: 40 * u, w: 190 * u, h: 190 * u }, p.a2),
    sticker(x, "sticker", { x: W - 50 * u - 180 * u, y: 75 * u, w: 170 * u, h: 120 * u, rotation: 8 }, p.onA2),
    paper(x, "scrap", "Torn paper", TORN_SCRAP_PATH, scrap),
    hand(x, "aside", "Hand note", k.aside, { x: scrap.x + 20 * u, y: scrap.y + 16 * u, w: scrap.w - 40 * u, h: scrap.h - 32 * u, rotation: -4 }, 40 * u, { color: onPaper(x), align: "center" }),
  ];
}

/** Two ink plates over a duotone photo disc. */
function wideOverprint(x: Ctx): Node[] {
  const { W, H, u, m, p, k } = x;
  const blend: BlendMode = p.dark ? "screen" : "multiply";
  const hd = measure(x, k.headline, W * 0.56 - m, H * 0.32);
  const headY = H * 0.18;
  const d = H * 0.72;
  const tag = { x: W - 50 * u - 230 * u, y: 36 * u, w: 220 * u, h: 80 * u, rotation: 6 };
  return [
    disc("disc", { x: W * 0.55, y: H * 0.1, w: H * 0.8, h: H * 0.8 }, p.a2),
    pic(x, "photo", { x: W * 0.58, y: H * 0.14, w: d, h: d }, "ellipse", { duotone: p.dark ? { light: p.a1, dark: p.ground } : { light: p.paper, dark: p.ink }, contrast: 0.1 }),
    label(x, "eyebrow", "Eyebrow", k.eyebrow, { x: m, y: 44 * u, w: W * 0.5, h: 30 * u }, 18 * u),
    display(x, "plate-a", "Display type, first plate", hd, { x: m, y: headY, w: W * 0.56 - m, rotation: -3 }, { color: p.a1, blend }),
    display(x, "plate-b", "Display type, second plate", hd, { x: m + 10 * u, y: headY + 8 * u, w: W * 0.56 - m, rotation: -3 }, { color: p.dark ? p.a2 : p.ink, blend }),
    serif(x, "sub", "Subhead", k.sub, { x: m, y: H - m - 40 * u, w: W * 0.5, h: 54 * u }, 34 * u),
    piece("sparkle", "Sparkle", box({ x: W * 0.53, y: H * 0.7, w: 80 * u, h: 80 * u }), path(SPARKLE_PATH), solid(p.a1)),
    block("tag", tag, p.a1),
    sticker(x, "sticker", { ...tag, x: tag.x + 10 * u, w: tag.w - 20 * u }, p.onA1),
  ];
}

/** Photo cards over a torn scrap, an arrow from the headline. */
function wideScrapbook(x: Ctx): Node[] {
  const { W, H, u, m, p, k } = x;
  const hd = measure(x, k.headline, W * 0.44 - m, H * 0.3);
  const headY = H * 0.16;
  const w1 = (H * 0.7) / 1.2;
  const w2 = (H * 0.55) / 1.2;
  return [
    paper(x, "scrap", "Torn paper", TORN_SCRAP_PATH, { x: W * 0.5, y: 40 * u, w: W * 0.46, h: H * 0.85, rotation: 3 }, p.a2),
    ...card(x, "card-1", W * 0.63, H * 0.48, w1, -6),
    tape(x, "tape-1", W * 0.63, H * 0.48 - w1 * 0.6, 160 * u, -3, p.a1),
    ...card(x, "card-2", W * 0.84, H * 0.56, w2, 7),
    tape(x, "tape-2", W * 0.84 + 10 * u, H * 0.56 - w2 * 0.6, 140 * u, 9, p.a1),
    label(x, "eyebrow", "Eyebrow", k.eyebrow, { x: m, y: 44 * u, w: W * 0.4, h: 30 * u }, 18 * u),
    display(x, "headline", "Headline", hd, { x: m, y: headY, w: W * 0.44 - m }),
    hand(x, "aside", "Hand note", k.aside, { x: m, y: headY + hd.h + 24 * u, w: W * 0.36, h: 80 * u, rotation: -4 }, 44 * u),
    pen("arrow", "Pen arrow", { x: W * 0.36, y: H * 0.64, w: 140 * u, h: 100 * u }, PEN_ARROW_PATH, p.mark, 5 * u),
    pen("circle", "Pen circle", { x: m - 20 * u, y: H - m - 80 * u, w: 230 * u, h: 100 * u }, PEN_CIRCLE_PATH, p.mark, 4 * u),
    label(x, "sticker", "Sticker text", k.sticker, { x: m, y: H - m - 56 * u, w: 190 * u, h: 40 * u }, 22 * u, { align: "center" }),
  ];
}

interface Layout {
  id: string;
  build: (x: Ctx) => Node[];
}

const LAYOUTS: readonly Layout[] = [
  { id: "notes", build: notes },
  { id: "cutout", build: cutout },
  { id: "overprint", build: overprint },
  { id: "stack", build: stack },
  { id: "bands", build: bands },
  { id: "scrapbook", build: scrapbook },
  { id: "split", build: split },
  { id: "stub", build: stub },
];
const WIDE: readonly Layout[] = [
  { id: "cutout", build: wideCutout },
  { id: "overprint", build: wideOverprint },
  { id: "scrapbook", build: wideScrapbook },
];

const POST_FORMATS: readonly Format[] = ["ig-post", "ig-portrait", "ig-story", "poster"];
const INVITE_FORMATS: readonly Format[] = ["invitation", "ig-portrait", "ig-story", "poster"];
const TEXTURES: readonly TextureKind[] = ["grain", "halftone", "paper", "scanlines"];
const VARIANTS = 4;

/** Text and photo boxes must sit on the page (seed.test.ts checks the same); fail the build early with the layer's id. */
function assertOnPage(doc: Doc): void {
  for (const n of Object.values(doc.nodes)) {
    if (n.type !== "text" && n.type !== "frame") continue;
    const l = n.transform.x - n.width / 2;
    const t = n.transform.y - n.height / 2;
    if (l < 0 || t < 0 || l + n.width > doc.artboard.width || t + n.height > doc.artboard.height) {
      throw new Error(`${doc.id}: ${n.id} is off the page (${round(l)}, ${round(t)}, ${n.width} × ${n.height})`);
    }
  }
}

/**
 * Four variants of every copy set. A copy set's variants differ in layout, palette, type pairing and size; the strides
 * keep neighbouring sets from repeating the same combination.
 */
export function collageLibrary(): Doc[] {
  return COPY.flatMap((k, i) =>
    Array.from({ length: VARIANTS }, (_, v) => {
      const wide = k.category === "thumbnails";
      const format: Format = wide ? "yt-thumbnail" : (k.category === "invitations" ? INVITE_FORMATS : POST_FORMATS)[(i + v) % 4]!;
      const layout = wide ? WIDE[(i + v) % WIDE.length]! : LAYOUTS[(i * 3 + v * 2) % LAYOUTS.length]!;
      const p = PALETTES[(i * 5 + v * 3) % PALETTES.length]!;
      const t = PAIRINGS[(i * 2 + v) % PAIRINGS.length]!;
      const x = context(format, p, t, k, TEXTURES[(i + v) % TEXTURES.length]!);
      const nodes = [...layout.build(x), grit(x)];
      const frames = nodes.filter((n) => n.type === "frame").length;
      const doc = template({
        id: `c-${k.key}-${layout.id}-${p.id}`,
        title: `${k.title}, ${p.label.toLowerCase()}`,
        format,
        category: k.category,
        tags: [...k.tags, "collage"],
        background: solid(p.ground),
        nodes,
        photos: Array.from({ length: frames }, (_, f) => k.photos[f % k.photos.length]!),
      });
      assertOnPage(doc);
      return doc;
    }),
  );
}
